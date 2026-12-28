import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import { app } from 'electron';
import { spawn, type ChildProcessByStdio } from 'node:child_process';
import type { Readable } from 'node:stream';
import { resolveToolBinary, runTool } from '../native-tools';
import { ThumbnailService } from './thumbnail.service';
import {
  decidePlaybackPlan,
  formatAudioTrackLabel,
  HEVC_VIDEO_CODECS,
  isAudioCodecNative,
  type AudioStreamInfo,
  type MediaStreamProbe,
  type PlaybackPlan,
  type PlaybackPlanOptions,
} from '../../shared/media-compatibility';

const MAX_PROBE_CACHE = 300;
const PROBE_CACHE_SCHEMA_VERSION = 1;
const PROBE_CACHE_FILE = 'compat-probe-cache.json';
const COMPAT_RELEASE_COOLDOWN_MS = 1200;

interface ProbeCacheEntry {
  key: string;
  probe: MediaStreamProbe;
}

const probeCache = new Map<string, ProbeCacheEntry>();
const probeInFlight = new Map<string, Promise<MediaStreamProbe>>();
let cacheLoadedFor = '';
let cachePersistTimer: NodeJS.Timeout | null = null;
let cacheDirty = false;

const RUNTIME_CACHE_TAG = `${process.versions.electron || 'node'}:${process.versions.chrome || 'na'}`;

const COMPACT_PROBE_ENTRIES =
  'format=duration,format_name:stream=index,codec_type,codec_name,profile,codec_tag_string,pix_fmt,channels,channel_layout,sample_rate,sample_fmt,bit_rate,start_time,duration:stream_tags=language,title:stream_disposition=attached_pic,default,forced';

interface RawProbeData {
  format?: { duration?: string | number; format_name?: string };
  streams?: Array<{
    index?: number;
    codec_type?: string;
    codec_name?: string;
    profile?: string;
    codec_tag_string?: string;
    pix_fmt?: string;
    channels?: number;
    channel_layout?: string;
    sample_rate?: string | number;
    sample_fmt?: string;
    bit_rate?: string | number;
    start_time?: string | number;
    duration?: string | number;
    tags?: { language?: string; title?: string };
    disposition?: { attached_pic?: number; default?: number; forced?: number };
  }>;
}

export interface CompatStreamResult {
  child: ChildProcessByStdio<null, Readable, Readable>;
  plan: PlaybackPlan;
  probe: MediaStreamProbe;
  stop: () => void;
}

export interface FileStatLike {
  mtimeMs: number;
  size: number;
}

function getCacheFilePath(): string | null {
  try {
    const dir = app?.getPath?.('userData');
    return dir ? path.join(dir, PROBE_CACHE_FILE) : null;
  } catch {
    return null;
  }
}

function loadPersistentProbeCache(): void {
  const file = getCacheFilePath();
  if (!file || cacheLoadedFor === file) return;
  cacheLoadedFor = file;
  try {
    if (!fsSync.existsSync(file)) return;
    const raw = JSON.parse(fsSync.readFileSync(file, 'utf8')) as {
      version?: number;
      runtime?: string;
      entries?: Array<[string, ProbeCacheEntry]>;
    };
    if (raw.version !== PROBE_CACHE_SCHEMA_VERSION || raw.runtime !== RUNTIME_CACHE_TAG) return;
    if (!Array.isArray(raw.entries)) return;
    for (const [k, entry] of raw.entries.slice(-MAX_PROBE_CACHE)) {
      if (
        typeof k === 'string' &&
        entry &&
        typeof entry.key === 'string' &&
        entry.probe &&
        (entry.probe.hasVideo || entry.probe.hasAudio)
      ) {
        probeCache.set(k, entry);
      }
    }
  } catch {
    // Corrupt durable cache is safely ignored and rebuilt on demand
  }
}

function schedulePersistProbeCache(): void {
  cacheDirty = true;
  if (cachePersistTimer) return;
  cachePersistTimer = setTimeout(() => {
    cachePersistTimer = null;
    if (!cacheDirty) return;
    cacheDirty = false;
    const file = getCacheFilePath();
    if (!file) return;
    const payload = JSON.stringify({
      version: PROBE_CACHE_SCHEMA_VERSION,
      runtime: RUNTIME_CACHE_TAG,
      entries: Array.from(probeCache.entries()).slice(-MAX_PROBE_CACHE),
    });
    const tmp = `${file}.${process.pid}.tmp`;
    void fs
      .mkdir(path.dirname(file), { recursive: true })
      .then(() => fs.writeFile(tmp, payload, 'utf8'))
      .then(() => fs.rename(tmp, file))
      .catch(() => {
        // Best-effort durable cache persistence
      });
  }, 1500);
  cachePersistTimer.unref?.();
}

export function buildProbeCacheKey(file: string, stat: FileStatLike): string {
  return `${file}|${stat.mtimeMs}|${stat.size}|v${PROBE_CACHE_SCHEMA_VERSION}|${RUNTIME_CACHE_TAG}`;
}

function parseProbePayload(file: string, data: RawProbeData): MediaStreamProbe {
  const streams = data.streams || [];
  const videoStream = streams.find(
    (s) => s.codec_type === 'video' && s.disposition?.attached_pic !== 1
  );
  const rawAudios = streams.filter((s) => s.codec_type === 'audio');
  const durationVal = data.format?.duration ? parseFloat(String(data.format.duration)) : 0;

  const audioStreams: AudioStreamInfo[] = rawAudios.map((a, audioIndex) => {
    const codec = (a.codec_name || 'unknown').toLowerCase();
    const language = (a.tags?.language || 'und').toLowerCase();
    const channels = typeof a.channels === 'number' && Number.isFinite(a.channels) ? a.channels : 0;
    const sampleRate = a.sample_rate ? parseInt(String(a.sample_rate), 10) || 0 : 0;
    const bitRate = a.bit_rate ? parseInt(String(a.bit_rate), 10) || undefined : undefined;
    const startTime = a.start_time ? parseFloat(String(a.start_time)) || 0 : 0;
    const duration = a.duration ? parseFloat(String(a.duration)) || 0 : 0;
    const partial = {
      language,
      title: a.tags?.title || undefined,
      codec,
      profile: a.profile || undefined,
      channels,
      channelLayout: a.channel_layout || undefined,
    };
    return {
      streamIndex: typeof a.index === 'number' ? a.index : audioIndex,
      audioIndex,
      codec,
      profile: a.profile || undefined,
      codecTag: a.codec_tag_string || undefined,
      language,
      title: a.tags?.title || undefined,
      channels,
      channelLayout: a.channel_layout || undefined,
      sampleRate,
      sampleFormat: a.sample_fmt || undefined,
      bitRate,
      isDefault: Boolean(a.disposition?.default),
      isForced: Boolean(a.disposition?.forced),
      startTime,
      duration,
      nativeSupported: isAudioCodecNative(codec),
      label: formatAudioTrackLabel(partial, audioIndex),
    };
  });

  const primaryAudio = audioStreams.find((t) => t.isDefault) || audioStreams[0];
  const videoStartTime = videoStream?.start_time ? parseFloat(String(videoStream.start_time)) || 0 : 0;

  return {
    container: path.extname(file).toLowerCase(),
    videoCodec: videoStream?.codec_name?.toLowerCase() || null,
    videoProfile: videoStream?.profile || undefined,
    videoPixFmt: videoStream?.pix_fmt || undefined,
    videoStartTime,
    audioCodec: primaryAudio?.codec || null,
    audioStreams,
    duration: Number.isFinite(durationVal) && durationVal > 0 ? durationVal : 0,
    hasVideo: Boolean(videoStream),
    hasAudio: audioStreams.length > 0,
  };
}

export function buildFfmpegCompatArgs(
  file: string,
  plan: PlaybackPlan,
  probe: MediaStreamProbe,
  startSeconds = 0
): string[] {
  const safeStart = Number.isFinite(startSeconds) && startSeconds > 0 ? startSeconds : 0;
  const selectedTrack =
    plan.selectedAudio ||
    probe.audioStreams?.find((t) => t.audioIndex === plan.selectedAudioIndex) ||
    null;
  const audioIndex = Math.max(0, selectedTrack?.audioIndex ?? plan.selectedAudioIndex ?? 0);
  const selectedAudioCodec = (selectedTrack?.codec || probe.audioCodec || '').toLowerCase();
  const vCodec = (probe.videoCodec || '').toLowerCase();

  const args: string[] = [
    '-nostdin',
    '-v',
    'error',
    '-protocol_whitelist',
    'file,pipe',
    ...(safeStart > 0 ? ['-ss', safeStart.toFixed(3)] : []),
    '-i',
    file,
    '-sn',
    '-dn',
  ];

  if (probe.hasVideo) {
    args.push('-map', '0:v:0');
    if (plan.remuxVideo) {
      args.push('-c:v', 'copy');
      // Chromium fMP4 requires the hvc1 sample entry tag for HEVC stream copy
      if (HEVC_VIDEO_CODECS.has(vCodec)) {
        args.push('-tag:v', 'hvc1');
      }
    } else {
      args.push(
        '-c:v',
        'libx264',
        '-preset',
        'ultrafast',
        '-tune',
        'zerolatency',
        '-crf',
        '23',
        '-pix_fmt',
        'yuv420p',
        '-vf',
        'scale=trunc(iw/2)*2:trunc(ih/2)*2',
        '-g',
        '48',
        '-sc_threshold',
        '0',
        '-threads',
        '2'
      );
    }
  }

  if (probe.hasAudio && !plan.noAudio) {
    args.push('-map', `0:a:${audioIndex}`);
    if (plan.remuxAudio) {
      args.push('-c:a', 'copy');
      // MPEG-TS carries ADTS-framed AAC; MP4 muxer requires ASC framing
      if (
        selectedAudioCodec === 'aac' &&
        (probe.container === '.ts' || probe.container === '.m2ts')
      ) {
        args.push('-bsf:a', 'aac_adtstoasc');
      }
    } else {
      // Transcode only audio to stereo 48 kHz AAC-LC (192 kbps) with gentle async drift correction
      args.push(
        '-c:a',
        'aac',
        '-ac',
        '2',
        '-ar',
        '48000',
        '-b:a',
        '192k',
        '-af',
        'aresample=async=1'
      );
    }
  } else {
    args.push('-an');
  }

  // Emit playable 0.5s fragmented MP4 segments immediately (-frag_duration + -flush_packets)
  args.push(
    '-fflags',
    '+genpts',
    '-avoid_negative_ts',
    'make_zero',
    '-f',
    'mp4',
    '-movflags',
    'frag_keyframe+empty_moov+default_base_moof',
    '-frag_duration',
    '500000',
    '-flush_packets',
    '1',
    'pipe:1'
  );

  return args;
}

class CompatStreamService {
  private active = new Set<ChildProcessByStdio<null, Readable, Readable>>();
  private currentStream: CompatStreamResult | null = null;
  private compatReleaseTimer: NodeJS.Timeout | null = null;

  public getActiveProcessCount(): number {
    return this.active.size;
  }

  public getProbeCacheStats(): { size: number; inFlight: number } {
    return { size: probeCache.size, inFlight: probeInFlight.size };
  }

  public clearProbeCache(): void {
    probeCache.clear();
    probeInFlight.clear();
    cacheLoadedFor = '';
    cacheDirty = false;
    if (cachePersistTimer) {
      clearTimeout(cachePersistTimer);
      cachePersistTimer = null;
    }
  }

  private markCompatActive(): void {
    if (this.compatReleaseTimer) {
      clearTimeout(this.compatReleaseTimer);
      this.compatReleaseTimer = null;
    }
    ThumbnailService.setCompatActive(true);
  }

  private scheduleCompatRelease(immediate = false): void {
    if (this.active.size > 0) return;
    if (this.compatReleaseTimer) {
      clearTimeout(this.compatReleaseTimer);
      this.compatReleaseTimer = null;
    }
    if (immediate) {
      ThumbnailService.setCompatActive(false);
      return;
    }
    // Brief cooldown prevents thumbnail FFmpeg thrashing during consecutive seeks or episode switches
    this.compatReleaseTimer = setTimeout(() => {
      this.compatReleaseTimer = null;
      if (this.active.size === 0) ThumbnailService.setCompatActive(false);
    }, COMPAT_RELEASE_COOLDOWN_MS);
    this.compatReleaseTimer.unref?.();
  }

  public async probeFile(file: string, knownStat?: FileStatLike): Promise<MediaStreamProbe> {
    loadPersistentProbeCache();
    const stat = knownStat ?? (await fs.stat(file));
    const cacheKey = buildProbeCacheKey(file, stat);
    const cached = probeCache.get(file);
    if (cached && cached.key === cacheKey) {
      probeCache.delete(file);
      probeCache.set(file, cached);
      return cached.probe;
    }

    const existing = probeInFlight.get(cacheKey);
    if (existing) return existing;

    const promise = (async () => {
      const compactRaw = await runTool('ffprobe', [
        '-show_entries',
        COMPACT_PROBE_ENTRIES,
        '-of',
        'json',
        file,
      ]);
      let probe = parseProbePayload(file, JSON.parse(compactRaw.toString()) as RawProbeData);

      // Fallback to full probe if compact output returned no playable streams
      if (!probe.hasVideo && !probe.hasAudio) {
        const fullRaw = await runTool('ffprobe', [
          '-show_streams',
          '-show_format',
          '-of',
          'json',
          file,
        ]);
        probe = parseProbePayload(file, JSON.parse(fullRaw.toString()) as RawProbeData);
      }

      // Never permanently cache failed or empty probe results
      if (probe.hasVideo || probe.hasAudio) {
        if (probeCache.size >= MAX_PROBE_CACHE) {
          const oldest = probeCache.keys().next().value;
          if (oldest !== undefined) probeCache.delete(oldest);
        }
        probeCache.set(file, { key: cacheKey, probe });
        schedulePersistProbeCache();
      }
      return probe;
    })();

    probeInFlight.set(cacheKey, promise);
    try {
      return await promise;
    } finally {
      probeInFlight.delete(cacheKey);
    }
  }

  public async openStream(
    file: string,
    startSeconds = 0,
    optionsOrForceTranscode?: boolean | PlaybackPlanOptions,
    knownStat?: FileStatLike
  ): Promise<CompatStreamResult> {
    const probe = await this.probeFile(file, knownStat);
    if (!probe.hasVideo && !probe.hasAudio) {
      throw new Error('No playable audio or video streams found');
    }
    const plan = decidePlaybackPlan(probe, optionsOrForceTranscode);
    // Keep at most 1 active compatibility stream to prevent runaway CPU/RAM
    if (this.currentStream) {
      this.currentStream.stop();
      this.currentStream = null;
    }

    const effectivePlan: PlaybackPlan =
      plan.mode === 'direct'
        ? { ...plan, mode: 'remux', reason: 'Fallback remux to fragmented MP4' }
        : plan;
    const args = buildFfmpegCompatArgs(file, effectivePlan, probe, startSeconds);
    const binary = resolveToolBinary('ffmpeg');
    const child = spawn(binary, args, {
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    this.active.add(child);
    this.markCompatActive();

    let stopped = false;
    const stop = () => {
      if (stopped) return;
      stopped = true;
      this.active.delete(child);
      if (this.currentStream?.child === child) this.currentStream = null;
      this.scheduleCompatRelease(false);
      try {
        if (!child.killed && child.exitCode === null) child.kill('SIGKILL');
      } catch {
        // Process already exited
      }
    };

    child.once('close', () => {
      this.active.delete(child);
      if (this.currentStream?.child === child) this.currentStream = null;
      this.scheduleCompatRelease(false);
    });
    child.once('error', () => stop());

    const result: CompatStreamResult = { child, plan: effectivePlan, probe, stop };
    this.currentStream = result;
    return result;
  }

  public stopAll(): void {
    this.currentStream?.stop();
    this.currentStream = null;
    for (const child of [...this.active]) {
      try {
        if (!child.killed && child.exitCode === null) child.kill('SIGKILL');
      } catch {
        // Already terminated
      }
    }
    this.active.clear();
    this.scheduleCompatRelease(true);
    if (cachePersistTimer) {
      clearTimeout(cachePersistTimer);
      cachePersistTimer = null;
    }
  }
}

export const compatStreamService = new CompatStreamService();
