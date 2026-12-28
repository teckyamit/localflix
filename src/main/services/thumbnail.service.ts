import { ownedVideo } from '../workspace';
import path from 'node:path';
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import { app } from 'electron';
import sharp from 'sharp';
import { prisma } from '../db';
import { runTool } from '../native-tools';
import { handle } from '../ipc';
import { AdaptiveHardwareEngine } from './pipeline/adaptive-hardware';
import { MediaClassifier } from '../../shared/services/mediaClassifier';

export type ArtworkRole = 'default' | 'hero' | 'landscape' | 'poster' | 'episode' | 'playlist' | 'cover';

export const ARTWORK_BOUNDS: Record<ArtworkRole, { width: number; height: number }> = {
  default: { width: 480, height: 270 },
  hero: { width: 1920, height: 1080 },
  landscape: { width: 640, height: 360 },
  cover: { width: 640, height: 360 },
  poster: { width: 400, height: 600 },
  episode: { width: 480, height: 270 },
  playlist: { width: 320, height: 180 },
};

const MAX_RETRIES = 2;
const MAX_FAILURE_CACHE_ENTRIES = 2000;
const FAILURE_CACHE_FILE = 'thumbnail-failures.json';

// Bound libvips cache and thread count to keep native memory lean during cold-cache generation
sharp.cache?.({ memory: 16, files: 4, items: 24 });
sharp.concurrency?.(1);

interface FailureRecord {
  key: string;
  attempts: number;
  updatedAt: number;
}

export interface ThumbnailMetrics {
  cacheHits: number;
  regenerated: number;
  embeddedArt: number;
  failures: number;
  retries: number;
  skippedUnavailable: number;
  skippedNegativeCache: number;
}

export type ThumbnailPriority = 'hero' | 'next' | 'prev' | 'high' | 'low';

interface QueuedJob {
  resolve: () => void;
  priority: ThumbnailPriority;
}

export function normalizeCacheDir(dir: string): string {
  return path.resolve(dir).toLowerCase();
}

export function isPathInCacheDir(filePath: string | null | undefined, cacheDir: string): boolean {
  if (!filePath || !path.isAbsolute(filePath)) return false;
  return normalizeCacheDir(path.dirname(filePath)) === normalizeCacheDir(cacheDir);
}

// File identity changes invalidate validation, even when a replacement keeps the same path.
const validated = new Map<string,string>();
export async function checkValidCacheFile(
  filePath: string | null | undefined,
  cacheDir: string
): Promise<boolean> {
  if (!filePath || !isPathInCacheDir(filePath, cacheDir)) return false;
  try {
    const st = await fs.stat(filePath);
    if (!st.isFile() || !st.size) return false;
    const key = [st.ino,st.size,st.ctimeMs,st.mtimeMs].join(':');
    if (validated.get(filePath)===key) return true;
    // Header-only reads miss truncated JPEGs. Decode a reduced image once per cache revision.
    await sharp(await fs.readFile(filePath),{failOn:'warning'}).resize(1,1).toBuffer();
    if(validated.size>=1024)validated.delete(validated.keys().next().value!);
    validated.set(filePath,key);
    return true;
  } catch {
    return false;
  }
}

export function candidateSeekOffsets(duration: number): number[] {
  if (!Number.isFinite(duration) || duration <= 0) return [0];
  if (duration <= 2) return [Number((duration * 0.25).toFixed(2)), 0];
  if (duration <= 10) {
    return [0.25, 0.5, 0.7].map((f) =>
      Math.max(0.5, Math.min(duration - 0.5, Number((duration * f).toFixed(2))))
    );
  }
  const fractions = [0.15, 0.25, 0.4, 0.6];
  const minIntroSkip = duration > 180 ? 45 : 0.5;
  return Array.from(
    new Set(
      fractions.map((f) =>
        Math.max(minIntroSkip, Math.min(duration - 1, Number((duration * f).toFixed(2))))
      )
    )
  );
}

export function frameVarianceScore(stats: sharp.Stats): { score: number; usable: boolean } {
  const channels = stats.channels.slice(0, 3);
  if (!channels.length) return { score: 0, usable: false };
  // 10-bit/12-bit MKVs can decode as 16-bit PNGs whose stats span 0–65535 instead of 0–255
  const is16Bit = channels.some((c) => (c.max ?? 0) > 255 || c.mean > 255);
  const scale = is16Bit ? 257 : 1;
  const mean = channels.reduce((sum, c) => sum + c.mean / scale, 0) / channels.length;
  const stdev = channels.reduce((sum, c) => sum + c.stdev / scale, 0) / channels.length;
  const entropy = typeof stats.entropy === 'number' ? stats.entropy : 5;
  // Reject near-black, near-white, flat solid backgrounds, and low-entropy intro/logo cards
  const usable = stdev >= 16 && mean >= 20 && mean <= 236 && entropy >= 4.2;
  const score = stdev + entropy * 8;
  return { score, usable };
}

/**
 * Lightweight frame quality analyzer using a tiny 64x36 RGB buffer via existing Sharp dependency.
 * Rejects black/white intro cards, high-contrast logos on solid black/white backgrounds, and flat frames.
 */
export async function analyzeFrameQuality(
  buffer: Buffer
): Promise<{ score: number; usable: boolean; darkRatio: number; brightRatio: number; midRatio: number }> {
  const base = sharp(buffer);
  const [stats, rawResult] = await Promise.all([
    base.clone().stats(),
    base.clone().resize(64, 36, { fit: 'fill' }).removeAlpha().raw().toBuffer({ resolveWithObject: true }),
  ]);
  const { score: statScore, usable: statUsable } = frameVarianceScore(stats);
  const data = rawResult.data;
  const pixels = rawResult.info.width * rawResult.info.height;
  const is16BitRaw = pixels > 0 && data.length >= pixels * 6;
  const stride = is16BitRaw ? 6 : 3;
  let darkCount = 0;
  let brightCount = 0;
  let midCount = 0;
  for (let i = 0; i + stride - 1 < data.length; i += stride) {
    const r = is16BitRaw ? data.readUInt16LE(i) / 257 : data[i];
    const g = is16BitRaw ? data.readUInt16LE(i + 2) / 257 : data[i + 1];
    const b = is16BitRaw ? data.readUInt16LE(i + 4) / 257 : data[i + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    if (lum < 26) darkCount++;
    else if (lum > 228) brightCount++;
    else midCount++;
  }
  const darkRatio = pixels > 0 ? darkCount / pixels : 1;
  const brightRatio = pixels > 0 ? brightCount / pixels : 1;
  const midRatio = pixels > 0 ? midCount / pixels : 0;
  // Logo cards typically sit on >70% pure black or >72% pure white with very few mid-tone pixels
  const likelyLogoCard =
    (darkRatio > 0.72 && midRatio < 0.25) ||
    (brightRatio > 0.72 && midRatio < 0.25) ||
    (darkRatio + brightRatio > 0.88 && midRatio < 0.12);
  const usable = statUsable && darkRatio <= 0.76 && brightRatio <= 0.78 && !likelyLogoCard;
  const score = statScore + midRatio * 40 - (likelyLogoCard ? 50 : 0);
  return { score, usable, darkRatio, brightRatio, midRatio };
}

export function cacheFileNameForRole(id: string, role: ArtworkRole): string {
  return role === 'hero' ? `${id}-hero.jpg` : `${id}.jpg`;
}

export function shouldUseEmbeddedCoverArt(file: string, attachedPicIndex: number): boolean {
  return attachedPicIndex >= 0 && MediaClassifier.isAudio(file);
}

export function normalizeArtworkRole(role?: string): ArtworkRole {
  if (
    role === 'hero' ||
    role === 'landscape' ||
    role === 'poster' ||
    role === 'episode' ||
    role === 'playlist' ||
    role === 'cover'
  ) {
    return role;
  }
  return 'default';
}

export class ThumbnailService {
  private static registered = false;
  private static pending = new Map<string, Promise<string | null>>();
  private static heroQueue: QueuedJob[] = [];
  private static nextQueue: QueuedJob[] = [];
  private static prevQueue: QueuedJob[] = [];
  private static highQueue: QueuedJob[] = [];
  private static lowQueue: QueuedJob[] = [];
  private static maxSlots = Math.min(
    2,
    Math.max(1, AdaptiveHardwareEngine.getInstance().getConfig().thumbnailWorkerConcurrency)
  );
  private static slots = ThumbnailService.maxSlots;
  private static running = false;
  private static playbackActive = false;
  private static compatActive = false;
  private static closed = false;
  private static failureCache = new Map<string, FailureRecord>();
  private static failureCacheLoadedFor = '';
  private static metrics: ThumbnailMetrics = {
    cacheHits: 0,
    regenerated: 0,
    embeddedArt: 0,
    failures: 0,
    retries: 0,
    skippedUnavailable: 0,
    skippedNegativeCache: 0,
  };

  private get dir(): string {
    return path.join(app.getPath('userData'), 'thumbnails');
  }

  constructor() {
    if (ThumbnailService.registered) return;
    ThumbnailService.registered = true;
    handle(
      'media:get-thumbnail',
      async (_event, id: string, _filePath?: string, role?: string, priority?: string) => {
        const v = await ownedVideo(id);
        return this.getOrGenerateThumbnail(
          id,
          v.filePath,
          false,
          normalizeArtworkRole(role),
          priority === 'hero' || priority === 'next' || priority === 'prev' || priority === 'low'
            ? priority
            : 'high'
        );
      }
    );
    handle('media:generate-all-thumbnails', () => {
      void this.generateAllThumbnailsInBackground();
      return { success: true };
    });
    handle('media:thumbnail-metrics', () => ThumbnailService.getMetrics());
  }

  public static setPlaybackActive(active: boolean) {
    this.playbackActive = active;
    if (!active) this.drainQueues();
  }

  public static setCompatActive(active: boolean) {
    this.compatActive = active;
    if (!active) this.drainQueues();
  }

  public static backgroundDeferred() {
    return this.playbackActive || this.compatActive;
  }

  public static isCompatActive(): boolean {
    return this.compatActive;
  }

  public static getMetrics(): ThumbnailMetrics {
    return { ...this.metrics };
  }

  public static resetMetrics() {
    this.metrics = {
      cacheHits: 0,
      regenerated: 0,
      embeddedArt: 0,
      failures: 0,
      retries: 0,
      skippedUnavailable: 0,
      skippedNegativeCache: 0,
    };
  }

  public static async close() {
    this.closed = true;
    // Release any queued waiters so shutdown never hangs
    for (const job of [
      ...this.heroQueue,
      ...this.nextQueue,
      ...this.prevQueue,
      ...this.highQueue,
      ...this.lowQueue,
    ]) {
      job.resolve();
    }
    this.heroQueue = [];
    this.nextQueue = [];
    this.prevQueue = [];
    this.highQueue = [];
    this.lowQueue = [];
    await Promise.allSettled(this.pending.values());
  }

  private static activeLimit(): number {
    // Pause background thumbnail extraction completely while FFmpeg compat playback runs
    if (this.compatActive) return 0;
    // Keep at most 1 thumbnail worker active during native playback to protect smooth decoding
    return this.playbackActive ? 1 : this.maxSlots;
  }

  private static drainQueues() {
    const allowedInFlight = this.activeLimit();
    while (this.maxSlots - this.slots < allowedInFlight && this.slots > 0 && !this.closed) {
      const next =
        this.heroQueue.shift() ||
        this.nextQueue.shift() ||
        this.prevQueue.shift() ||
        this.highQueue.shift() ||
        (!this.playbackActive ? this.lowQueue.shift() : undefined);
      if (!next) break;
      this.slots--;
      next.resolve();
    }
  }

  private static acquireSlot(priority: ThumbnailPriority): Promise<void> {
    const hasHigherWaiting =
      this.heroQueue.length > 0 ||
      this.nextQueue.length > 0 ||
      this.prevQueue.length > 0 ||
      this.highQueue.length > 0;
    const inFlight = this.maxSlots - this.slots;
    if (
      this.slots > 0 &&
      inFlight < this.activeLimit() &&
      (priority !== 'low' || (!hasHigherWaiting && !this.playbackActive))
    ) {
      this.slots--;
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      const job: QueuedJob = { resolve, priority };
      if (priority === 'hero') this.heroQueue.push(job);
      else if (priority === 'next') this.nextQueue.push(job);
      else if (priority === 'prev') this.prevQueue.push(job);
      // FIFO within visible tier so Up Next episodes (E02, E03, E04, E05...) resolve top-to-bottom
      else if (priority === 'high') this.highQueue.push(job);
      else this.lowQueue.push(job);
    });
  }

  private static releaseSlot() {
    this.slots = Math.min(this.maxSlots, this.slots + 1);
    this.drainQueues();
  }

  private loadFailureCache() {
    const cacheDir = this.dir;
    if (ThumbnailService.failureCacheLoadedFor === cacheDir) return;
    ThumbnailService.failureCacheLoadedFor = cacheDir;
    ThumbnailService.failureCache.clear();
    try {
      const file = path.join(cacheDir, FAILURE_CACHE_FILE);
      if (!fsSync.existsSync(file)) return;
      const parsed = JSON.parse(fsSync.readFileSync(file, 'utf8')) as Record<string, FailureRecord>;
      for (const [k, rec] of Object.entries(parsed)) {
        if (rec && typeof rec.attempts === 'number' && typeof rec.key === 'string') {
          ThumbnailService.failureCache.set(k, rec);
        }
      }
    } catch {
      // Ignore corrupt failure cache
    }
  }

  private async persistFailureCache() {
    try {
      const cacheDir = this.dir;
      await fs.mkdir(cacheDir, { recursive: true });
      const file = path.join(cacheDir, FAILURE_CACHE_FILE);
      const temp = file + '.' + crypto.randomUUID() + '.tmp';
      const payload = Object.fromEntries(ThumbnailService.failureCache.entries());
      await fs.writeFile(temp, JSON.stringify(payload), 'utf8');
      await fs.rename(temp, file);
    } catch {
      // Best effort negative cache persistence
    }
  }

  public getOrGenerateThumbnail(
    id: string,
    file: string,
    force = false,
    role: ArtworkRole = 'default',
    priority: ThumbnailPriority = 'low'
  ): Promise<string | null> {
    if (!/^[\w-]+$/.test(id) || ThumbnailService.closed) return Promise.resolve(null);
    const dedupeKey = role === 'hero' ? `${id}:hero` : id;
    const previous = ThumbnailService.pending.get(dedupeKey);
    if (previous) return previous;
    const task = this.generate(id, file, force, role, priority)
      .catch(() => null)
      .finally(() => ThumbnailService.pending.delete(dedupeKey));
    ThumbnailService.pending.set(dedupeKey, task);
    return task;
  }

  private async probeMedia(file: string): Promise<{
    duration: number;
    resolution?: string;
    codec?: string;
    attachedPicIndex: number;
  } | null> {
    try {
      const raw = await runTool('ffprobe', ['-show_streams', '-show_format', '-of', 'json', file]);
      const data = JSON.parse(raw.toString()) as {
        format?: { duration?: string | number };
        streams?: Array<{
          index?: number;
          codec_type?: string;
          codec_name?: string;
          width?: number;
          height?: number;
          disposition?: { attached_pic?: number };
        }>;
      };
      const streams = data.streams || [];
      const pic = streams.find((s) => s.disposition?.attached_pic === 1 && typeof s.index === 'number');
      const videoStream = streams.find(
        (s) => s.codec_type === 'video' && s.disposition?.attached_pic !== 1
      );
      const duration = data.format?.duration ? parseFloat(String(data.format.duration)) : 0;
      let resolution: string | undefined;
      if (videoStream?.width && videoStream?.height) {
        const { width: w, height: h } = videoStream;
        if (w >= 3840 || h >= 2160) resolution = '4K';
        else if (w >= 1920 || h >= 1080) resolution = '1080p';
        else if (w >= 1280 || h >= 720) resolution = '720p';
        else if (w >= 854 || h >= 480) resolution = '480p';
        else resolution = `${h}p`;
      }
      return {
        duration: Number.isFinite(duration) ? duration : 0,
        resolution,
        codec: videoStream?.codec_name,
        attachedPicIndex: pic?.index ?? -1,
      };
    } catch {
      return null;
    }
  }

  private async extractEmbeddedCover(file: string, streamIndex: number): Promise<Buffer | null> {
    try {
      const buf = await runTool('ffmpeg', [
        '-nostdin',
        '-i',
        file,
        '-map',
        `0:${streamIndex}`,
        '-frames:v',
        '1',
        '-f',
        'image2pipe',
        '-vcodec',
        'mjpeg',
        'pipe:1',
      ]);
      if (!buf.length) return null;
      await sharp(buf).metadata();
      return buf;
    } catch {
      return null;
    }
  }

  private async captureFrameAt(file: string, seekSeconds: number, isHero: boolean): Promise<Buffer | null> {
    try {
      const args = [
        '-nostdin',
        '-threads',
        '1',
        ...(seekSeconds > 0 ? ['-ss', String(seekSeconds)] : []),
        '-i',
        file,
        '-map',
        '0:v:0',
        '-frames:v',
        '1',
        '-vf',
        isHero ? "scale='min(1920,iw)':-2,format=rgb24" : 'scale=480:-2,format=rgb24',
        '-pix_fmt',
        'rgb24',
        '-threads',
        '1',
        '-f',
        'image2pipe',
        '-vcodec',
        'png',
        'pipe:1',
      ];
      const buf = await runTool('ffmpeg', args);
      return buf.length ? buf : null;
    } catch {
      return null;
    }
  }

  private async generate(
    id: string,
    file: string,
    force: boolean,
    role: ArtworkRole,
    priority: ThumbnailPriority
  ): Promise<string | null> {
    await ThumbnailService.acquireSlot(priority);
    try {
      if (ThumbnailService.closed) return null;
      this.loadFailureCache();
      const cacheDir = this.dir;
      await fs.mkdir(cacheDir, { recursive: true });
      const output = path.join(cacheDir, cacheFileNameForRole(id, role));
      const isHero = role === 'hero';

      if (!force && (await checkValidCacheFile(output, cacheDir))) {
        ThumbnailService.metrics.cacheHits++;
        if (!isHero) {
          const current = await prisma.video.findFirst({
            where: { id, filePath: file },
            select: { thumbnail: true },
          });
          if (current && current.thumbnail !== output) {
            await prisma.video.update({ where: { id }, data: { thumbnail: output } });
          }
        }
        return output;
      }

      const video = await prisma.video.findFirst({
        where: { id, filePath: file },
        select: { duration: true, thumbnail: true, resolution: true, codec: true },
      });
      if (!video) return null;

      let fileStat: fsSync.Stats;
      try {
        fileStat = await fs.stat(file);
        if (!fileStat.isFile()) {
          ThumbnailService.metrics.skippedUnavailable++;
          return null;
        }
      } catch {
        ThumbnailService.metrics.skippedUnavailable++;
        return null;
      }

      const failKey = `${id}|${role}`;
      const fingerprint = `${file}|${fileStat.mtimeMs}`;
      const previousFailure = ThumbnailService.failureCache.get(failKey);
      if (!force && previousFailure && previousFailure.key === fingerprint && previousFailure.attempts >= MAX_RETRIES) {
        ThumbnailService.metrics.skippedNegativeCache++;
        return null;
      }

      // 1. Probe duration and embedded cover art only when duration is missing or audio file
      // (avoids spawning an extra ffprobe process for every normal video during cold-cache load)
      let duration = video.duration || 0;
      let attachedPicIndex = -1;
      const shouldProbe = duration <= 0 || MediaClassifier.isAudio(file);
      const probed = shouldProbe ? await this.probeMedia(file) : null;
      if (probed) {
        attachedPicIndex = probed.attachedPicIndex;
        if (duration <= 0 && probed.duration > 0) {
          duration = probed.duration;
          const patch: { duration: number; resolution?: string; codec?: string } = { duration };
          if ((!video.resolution || video.resolution === 'Unknown') && probed.resolution) {
            patch.resolution = probed.resolution;
          }
          if ((!video.codec || video.codec === 'Unknown') && probed.codec) {
            patch.codec = probed.codec;
          }
          await prisma.video.update({ where: { id }, data: patch }).catch(() => {});
        }
      }

      let chosenBuffer: Buffer | null = null;

      // 2. Prefer embedded cover art (attached_pic) ONLY for audio files.
      // Video containers often embed small promotional/website logo PNGs as attached_pic streams.
      if (shouldUseEmbeddedCoverArt(file, attachedPicIndex)) {
        const embedded = await this.extractEmbeddedCover(file, attachedPicIndex);
        if (embedded) {
          chosenBuffer = embedded;
          ThumbnailService.metrics.embeddedArt++;
        }
      }

      // 3. Otherwise sample candidate offsets until we find a non-blank representative frame
      if (!chosenBuffer) {
        const offsets = candidateSeekOffsets(duration);
        let bestFallback: { buffer: Buffer; score: number } | null = null;
        for (const offset of offsets) {
          if (ThumbnailService.closed) return null;
          const candidate = await this.captureFrameAt(file, offset, isHero);
          if (!candidate) continue;
          try {
            const { score, usable } = await analyzeFrameQuality(candidate);
            if (usable) {
              chosenBuffer = candidate;
              break;
            }
            if (!bestFallback || score > bestFallback.score) {
              bestFallback = { buffer: candidate, score };
            }
          } catch {
            if (!bestFallback) bestFallback = { buffer: candidate, score: 0 };
          }
          ThumbnailService.metrics.retries++;
        }
        if (!chosenBuffer && bestFallback) {
          chosenBuffer = bestFallback.buffer;
        }
        // Final fallback to frame 0 when all positive offsets failed
        if (!chosenBuffer && !offsets.includes(0)) {
          chosenBuffer = await this.captureFrameAt(file, 0, isHero);
        }
      }

      if (!chosenBuffer) {
        if (ThumbnailService.closed) return null;
        const attempts =
          previousFailure && previousFailure.key === fingerprint ? previousFailure.attempts + 1 : 1;
        ThumbnailService.failureCache.set(failKey, {
          key: fingerprint,
          attempts,
          updatedAt: Date.now(),
        });
        if (ThumbnailService.failureCache.size > MAX_FAILURE_CACHE_ENTRIES) {
          const oldest = [...ThumbnailService.failureCache.entries()]
            .sort((a, b) => a[1].updatedAt - b[1].updatedAt)
            .slice(0, ThumbnailService.failureCache.size - MAX_FAILURE_CACHE_ENTRIES);
          for (const [oldKey] of oldest) ThumbnailService.failureCache.delete(oldKey);
        }
        ThumbnailService.metrics.failures++;
        await this.persistFailureCache();
        return null;
      }

      const target = isHero
        ? sharp(chosenBuffer)
            .rotate()
            .resize({ width: 1920, height: 1080, fit: 'inside', withoutEnlargement: true })
            .jpeg({ quality: 88 })
        : sharp(chosenBuffer)
            .rotate()
            .resize({ width: 480 })
            .jpeg({ quality: 85 });

      const image = await target.toBuffer();
      const temp = output + '.' + crypto.randomUUID() + '.tmp';
      await fs.writeFile(temp, image, { flag: 'wx' });
      await fs.rename(temp, output);

      // Clear any previous failure record on success
      if (ThumbnailService.failureCache.delete(failKey)) {
        await this.persistFailureCache();
      }
      ThumbnailService.metrics.regenerated++;

      if (!isHero && video.thumbnail !== output) {
        await prisma.video.update({ where: { id }, data: { thumbnail: output } });
      }
      return output;
    } finally {
      ThumbnailService.releaseSlot();
    }
  }

  public async generateAllThumbnailsInBackground() {
    if (ThumbnailService.running) return;
    ThumbnailService.running = true;
    try {
      // Yield briefly on startup so visible viewport artwork and initial playback acquire resources first
      await new Promise((r) => setTimeout(r, 4000));
      const cacheDir = this.dir;
      let last = '';
      while (!ThumbnailService.closed) {
        while ((ThumbnailService.playbackActive || ThumbnailService.compatActive) && !ThumbnailService.closed) {
          await new Promise((r) => setTimeout(r, 500));
        }
        if (ThumbnailService.closed) return;
        const rows = await prisma.video.findMany({
          where: { id: { gt: last } },
          select: { id: true, filePath: true, thumbnail: true },
          orderBy: { id: 'asc' },
          take: 50,
        });
        if (!rows.length) break;
        for (const row of rows) {
          if (ThumbnailService.closed) return;
          last = row.id;
          while (
            (ThumbnailService.playbackActive ||
              ThumbnailService.compatActive ||
              ThumbnailService.heroQueue.length > 0 ||
              ThumbnailService.nextQueue.length > 0 ||
              ThumbnailService.prevQueue.length > 0 ||
              ThumbnailService.highQueue.length > 0) &&
            !ThumbnailService.closed
          ) {
            await new Promise((r) => setTimeout(r, 250));
          }
          if (ThumbnailService.closed) return;
          if (await checkValidCacheFile(row.thumbnail, cacheDir)) {
            ThumbnailService.metrics.cacheHits++;
            continue;
          }
          const readable = await fs.access(row.filePath, fsSync.constants.R_OK).then(
            () => true,
            () => false
          );
          if (!readable) {
            ThumbnailService.metrics.skippedUnavailable++;
            continue;
          }
          await this.getOrGenerateThumbnail(row.id, row.filePath, false, 'default', 'low');
        }
      }
      console.info('[ThumbnailService] Background pass complete', ThumbnailService.getMetrics());
    } catch (error) {
      console.warn('Thumbnail queue unavailable', error);
    } finally {
      ThumbnailService.running = false;
    }
  }
}
