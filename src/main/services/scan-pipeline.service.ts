import * as fs from 'fs';
import * as path from 'path';
import { BrowserWindow } from 'electron';
import { prisma } from '../db';
import { MetadataService } from './metadata.service';
import { ThumbnailService } from './thumbnail.service';
import { MediaClassifier, VIDEO_EXTENSIONS } from '../../shared/services/mediaClassifier';

export interface ScanProgressStats {
  status: 'IDLE' | 'SCANNING' | 'PAUSED' | 'CANCELLED' | 'COMPLETED' | 'ERROR';
  foldersScanned: number;
  videosFound: number;
  metadataProcessed: number;
  thumbnailsGenerated: number;
  totalFiles: number;
  currentFile?: string;
  error?: string;
}

export type ScanProgressCallback = (stats: ScanProgressStats) => void;

class SimpleAsyncQueue<T> {
  private queue: T[] = [];
  private activeWorkers = 0;
  private isPaused = false;
  private isCancelled = false;

  constructor(
    private concurrency: number,
    private workerFn: (item: T) => Promise<void>
  ) {}

  public push(item: T) {
    if (this.isCancelled) return;
    this.queue.push(item);
    this.process();
  }

  public pushAll(items: T[]) {
    if (this.isCancelled) return;
    this.queue.push(...items);
    this.process();
  }

  public pause() {
    this.isPaused = true;
  }

  public resume() {
    if (!this.isPaused) return;
    this.isPaused = false;
    this.process();
  }

  public cancel() {
    this.isCancelled = true;
    this.queue = [];
  }

  public get pendingCount(): number {
    return this.queue.length;
  }

  public get activeCount(): number {
    return this.activeWorkers;
  }

  public async drain(): Promise<void> {
    while ((this.queue.length > 0 || this.activeWorkers > 0) && !this.isCancelled) {
      if (this.isPaused) {
        await new Promise((r) => setTimeout(r, 100));
        continue;
      }
      await new Promise((r) => setTimeout(r, 50));
    }
  }

  private process() {
    while (
      !this.isPaused &&
      !this.isCancelled &&
      this.activeWorkers < this.concurrency &&
      this.queue.length > 0
    ) {
      const item = this.queue.shift();
      if (!item) break;

      this.activeWorkers++;
      this.workerFn(item)
        .catch((err) => {
          console.warn('[ScanPipelineQueue] Worker execution error:', err);
        })
        .finally(() => {
          this.activeWorkers--;
          this.process();
        });
    }
  }
}

export class ScanPipelineService {
  private static instance: ScanPipelineService | null = null;

  private metadataService = new MetadataService();
  private thumbnailService = new ThumbnailService();

  private activeScanId: string | null = null;
  private status: ScanProgressStats['status'] = 'IDLE';
  private foldersScanned = 0;
  private videosFound = 0;
  private metadataProcessed = 0;
  private thumbnailsGenerated = 0;
  private totalFiles = 0;
  private currentFile = '';
  private error: string | undefined = undefined;

  private lastBroadcastTime = 0;
  private broadcastThrottleMs = 100;
  private mainWindow: BrowserWindow | null = null;

  private isPaused = false;
  private isCancelled = false;

  private dbBatchBuffer: Array<
    | { type: 'UPSERT_VIDEO'; data: {
        profileId: string;
        title: string;
        filePath: string;
        folder: string;
        mediaType: string;
        artist: string | null;
        album: string | null;
        genre: string | null;
        year: number | null;
        folderId: string | null;
        size: number;
        duration: number;
        resolution: string;
        codec: string;
        dateModified: Date;
      } }
    | { type: 'UPDATE_FOLDER_REL'; videoId: string; folderId?: string }
  > = [];
  private dbFlushTimer: NodeJS.Timeout | null = null;

  public static getInstance(): ScanPipelineService {
    if (!ScanPipelineService.instance) {
      ScanPipelineService.instance = new ScanPipelineService();
    }
    return ScanPipelineService.instance;
  }

  public setMainWindow(win: BrowserWindow | null) {
    this.mainWindow = win;
  }

  public getStatus(): ScanProgressStats {
    return {
      status: this.status,
      foldersScanned: this.foldersScanned,
      videosFound: this.videosFound,
      metadataProcessed: this.metadataProcessed,
      thumbnailsGenerated: this.thumbnailsGenerated,
      totalFiles: this.totalFiles,
      currentFile: this.currentFile,
      error: this.error,
    };
  }

  public pause(): boolean {
    if (this.status !== 'SCANNING') return false;
    this.status = 'PAUSED';
    this.isPaused = true;
    this.broadcastProgress(true);
    return true;
  }

  public resume(): boolean {
    if (this.status !== 'PAUSED') return false;
    this.status = 'SCANNING';
    this.isPaused = false;
    this.broadcastProgress(true);
    return true;
  }

  public cancel(): boolean {
    if (this.status !== 'SCANNING' && this.status !== 'PAUSED') return false;
    this.status = 'CANCELLED';
    this.isCancelled = true;
    this.isPaused = false;
    this.broadcastProgress(true);
    return true;
  }

  public async startScan(
    profileId: string,
    folderPath: string,
    onProgress?: ScanProgressCallback
  ): Promise<{ success: boolean; count: number; totalSize: number; error?: string }> {
    if (this.status === 'SCANNING' || this.status === 'PAUSED') {
      console.warn('[ScanPipeline] A scan is already running. Cancelling previous scan to start new scan.');
      this.cancel();
      await new Promise((r) => setTimeout(r, 200));
    }

    const scanId = `${profileId}:${folderPath}:${Date.now()}`;
    this.activeScanId = scanId;
    this.status = 'SCANNING';
    this.foldersScanned = 0;
    this.videosFound = 0;
    this.metadataProcessed = 0;
    this.thumbnailsGenerated = 0;
    this.totalFiles = 0;
    this.currentFile = folderPath;
    this.error = undefined;
    this.isPaused = false;
    this.isCancelled = false;
    this.dbBatchBuffer = [];

    this.broadcastProgress(true, onProgress);

    try {
      // Step 0: Fetch or ensure folder record in database
      let folderRecord = await prisma.folder.findUnique({
        where: { profileId_path: { profileId, path: folderPath } },
      }).catch(() => null);

      if (folderRecord) {
        await prisma.folder.update({
          where: { id: folderRecord.id },
          data: { status: 'SCANNING' },
        }).catch(() => {});
      }

      // Step 1: Pre-fetch existing database records for bulk caching lookup
      const existingVideos = await prisma.video.findMany({
        where: { profileId },
        select: {
          id: true,
          filePath: true,
          dateModified: true,
          size: true,
          duration: true,
          resolution: true,
          codec: true,
          thumbnail: true,
          isManualType: true,
          mediaType: true,
        },
      });

      const cacheMap = new Map<string, typeof existingVideos[0]>();
      for (const item of existingVideos) {
        cacheMap.set(item.filePath, item);
      }

      // Step 2: Async Non-Blocking Recursive Directory Walker
      const discoveredVideoFiles: { filePath: string; stat: fs.Stats }[] = [];

      await this.asyncWalkDirectory(folderPath, (fullPath, stat) => {
        discoveredVideoFiles.push({ filePath: fullPath, stat });
        this.videosFound++;
        this.totalFiles = this.videosFound;
        this.currentFile = fullPath;
        this.broadcastProgress(false, onProgress);
      });


      if (this.isCancelled) {
        this.finishScan(folderRecord, false);
        return { success: false, count: 0, totalSize: 0, error: 'Scan cancelled by user' };
      }

      // Prepare Queues with Configurable Limited Concurrency
      // 4 Metadata Workers & 2 Thumbnail Workers
      const itemsToProcess: Array<{
        filePath: string;
        stat: fs.Stats;
        cachedItem?: typeof existingVideos[0];
      }> = [];

      let totalSize = 0;

      for (const { filePath, stat } of discoveredVideoFiles) {
        if (this.isCancelled) break;
        totalSize += stat.size;

        const cached = cacheMap.get(filePath);
        // Cache hit check:
        // If file exists in DB with same size & mtime, and has non-zero duration & valid resolution
        const isMtimeMatch = cached && Math.abs(new Date(cached.dateModified).getTime() - stat.mtime.getTime()) < 2000;
        const isSizeMatch = cached && cached.size === stat.size;
        const isMetadataValid = cached && cached.duration > 0 && cached.resolution && cached.resolution !== 'Unknown';

        if (cached && isMtimeMatch && isSizeMatch && isMetadataValid) {

          this.metadataProcessed++;
          if (cached.thumbnail && fs.existsSync(cached.thumbnail)) {
            this.thumbnailsGenerated++;
          }
          // Enqueue for quick folder association check in DB batch queue
          this.dbBatchBuffer.push({
            type: 'UPDATE_FOLDER_REL',
            videoId: cached.id,
            folderId: folderRecord?.id,
          });
        } else {
          itemsToProcess.push({ filePath, stat, cachedItem: cached });
        }
      }


      // Metadata Queue (Concurrency: 4)
      const metadataQueue = new SimpleAsyncQueue<{
        filePath: string;
        stat: fs.Stats;
        cachedItem?: typeof existingVideos[0];
      }>(4, async (item) => {
        if (this.isCancelled) return;

        while (this.isPaused) {
          await new Promise((r) => setTimeout(r, 100));
          if (this.isCancelled) return;
        }

        this.currentFile = item.filePath;
        const filename = path.basename(item.filePath);
        const ext = path.extname(filename).toLowerCase();
        let title = path.basename(filename, ext);

        const meta = await this.metadataService.extractMetadata(item.filePath).catch(() => null);
        if (meta?.tagTitle) {
          title = meta.tagTitle;
        }

        const mediaType = item.cachedItem?.isManualType
          ? item.cachedItem.mediaType
          : MediaClassifier.classify(item.filePath, {
              duration: meta?.duration,
              artist: meta?.artist,
              album: meta?.album,
              genre: meta?.genre,
            });

        const videoData = {
          profileId,
          title,
          filePath: item.filePath,
          folder: path.dirname(item.filePath),
          mediaType,
          artist: meta?.artist || null,
          album: meta?.album || null,
          genre: meta?.genre || null,
          year: meta?.year || null,
          folderId: folderRecord ? folderRecord.id : null,
          size: item.stat.size,
          duration: meta?.duration || 0,
          resolution: meta?.resolution || '720p',
          codec: meta?.codec || 'Unknown',
          dateModified: item.stat.mtime,
        };

        // Push to DB Batch Buffer
        this.pushToDbBatchBuffer(videoData);

        this.metadataProcessed++;
        this.broadcastProgress(false, onProgress);

        // Enqueue to Thumbnail Worker Queue (Concurrency: 2)
        thumbnailQueue.push(videoData);
      });

      // Thumbnail Queue (Concurrency: 2)
      const thumbnailQueue = new SimpleAsyncQueue<{ profileId: string; filePath: string }>(2, async (videoData) => {
        if (this.isCancelled) return;

        while (this.isPaused) {
          await new Promise((r) => setTimeout(r, 100));
          if (this.isCancelled) return;
        }

        try {
          const videoRecord = await prisma.video.findUnique({
            where: { profileId_filePath: { profileId: videoData.profileId, filePath: videoData.filePath } },
            select: { id: true, thumbnail: true },
          });

          if (videoRecord) {
            if (!videoRecord.thumbnail || !fs.existsSync(videoRecord.thumbnail)) {
              const thumbPath = await this.thumbnailService.getOrGenerateThumbnail(
                videoRecord.id,
                videoData.filePath
              );
              if (thumbPath) {
                this.thumbnailsGenerated++;
              }
            } else {
              this.thumbnailsGenerated++;
            }
          }
        } catch {
          // Silent thumbnail error handling
        }

        this.broadcastProgress(false, onProgress);
      });

      // Start processing metadata queue
      metadataQueue.pushAll(itemsToProcess);

      // Await queues completion
      await metadataQueue.drain();
      await thumbnailQueue.drain();

      // Flush remaining DB Batch Buffer
      await this.flushDbBatchBuffer();

      if (this.isCancelled) {
        this.finishScan(folderRecord, false);
        return { success: false, count: this.metadataProcessed, totalSize, error: 'Scan cancelled by user' };
      }

      // Finish scan successfully
      this.status = 'COMPLETED';
      await this.finishScan(folderRecord, true, discoveredVideoFiles.length, totalSize);

      this.broadcastProgress(true, onProgress);

      return { success: true, count: discoveredVideoFiles.length, totalSize };
    } catch (err) {
      console.error('[ScanPipeline] Scan failed with error:', err);
      this.status = 'ERROR';
      this.error = (err as Error).message;
      this.broadcastProgress(true, onProgress);
      return { success: false, count: 0, totalSize: 0, error: (err as Error).message };
    } finally {
      if (this.dbFlushTimer) {
        clearInterval(this.dbFlushTimer);
        this.dbFlushTimer = null;
      }
    }
  }

  private async asyncWalkDirectory(
    dir: string,
    onFileFound: (fullPath: string, stat: fs.Stats) => void
  ): Promise<void> {
    if (this.isCancelled) return;

    while (this.isPaused) {
      await new Promise((r) => setTimeout(r, 100));
      if (this.isCancelled) return;
    }

    this.foldersScanned++;

    let entries: fs.Dirent[];
    try {
      entries = await fs.promises.readdir(dir, { withFileTypes: true });
    } catch (err) {
      console.warn(`[ScanPipeline] Could not read directory "${dir}":`, err);
      return;
    }

    for (const entry of entries) {
      if (this.isCancelled) return;

      if (entry.name.startsWith('.') || entry.name.startsWith('~$') || entry.name.startsWith('$')) {
        continue;
      }

      const fullPath = path.join(dir, entry.name);

      if (entry.isDirectory()) {
        await this.asyncWalkDirectory(fullPath, onFileFound);
        // Yield to event loop to keep UI thread smooth and responsive
        await new Promise((resolve) => setImmediate(resolve));
      } else if (entry.isFile()) {
        const ext = path.extname(entry.name).toLowerCase();
        if (VIDEO_EXTENSIONS.has(ext)) {
          try {
            const stat = await fs.promises.stat(fullPath);
            onFileFound(fullPath, stat);
          } catch {
            // Ignore stat errors
          }
        }
      }
    }
  }

  private pushToDbBatchBuffer(videoData: {
    profileId: string;
    title: string;
    filePath: string;
    folder: string;
    mediaType: string;
    artist: string | null;
    album: string | null;
    genre: string | null;
    year: number | null;
    folderId: string | null;
    size: number;
    duration: number;
    resolution: string;
    codec: string;
    dateModified: Date;
  }) {
    this.dbBatchBuffer.push({ type: 'UPSERT_VIDEO', data: videoData });
    if (this.dbBatchBuffer.length >= 50) {
      this.flushDbBatchBuffer();
    } else if (!this.dbFlushTimer) {
      this.dbFlushTimer = setTimeout(() => {
        this.flushDbBatchBuffer();
      }, 200);
    }
  }

  private async flushDbBatchBuffer() {
    if (this.dbFlushTimer) {
      clearTimeout(this.dbFlushTimer);
      this.dbFlushTimer = null;
    }

    if (this.dbBatchBuffer.length === 0) return;

    const currentBatch = [...this.dbBatchBuffer];
    this.dbBatchBuffer = [];

    try {
      const upsertOperations: ReturnType<typeof prisma.video.upsert>[] = [];
      const updateRelOperations: ReturnType<typeof prisma.video.update>[] = [];

      for (const item of currentBatch) {
        if (item.type === 'UPSERT_VIDEO') {
          const v = item.data;
          upsertOperations.push(
            prisma.video.upsert({
              where: {
                profileId_filePath: { profileId: v.profileId, filePath: v.filePath },
              },
              update: {
                title: v.title,
                mediaType: v.mediaType,
                artist: v.artist,
                album: v.album,
                genre: v.genre,
                year: v.year,
                size: v.size,
                duration: v.duration,
                resolution: v.resolution,
                codec: v.codec,
                dateModified: v.dateModified,
                folderId: v.folderId,
              },
              create: {
                profileId: v.profileId,
                title: v.title,
                filePath: v.filePath,
                folder: v.folder,
                mediaType: v.mediaType,
                artist: v.artist,
                album: v.album,
                genre: v.genre,
                year: v.year,
                folderId: v.folderId,
                size: v.size,
                duration: v.duration,
                resolution: v.resolution,
                codec: v.codec,
                dateAdded: new Date(),
                dateModified: v.dateModified,
              },
            })
          );
        } else if (item.type === 'UPDATE_FOLDER_REL') {
          if (item.folderId) {
            updateRelOperations.push(
              prisma.video.update({
                where: { id: item.videoId },
                data: { folderId: item.folderId },
              })
            );
          }
        }
      }

      if (upsertOperations.length > 0 || updateRelOperations.length > 0) {
        await prisma.$transaction([...upsertOperations, ...updateRelOperations]).catch((err) => {
          console.error('[ScanPipeline] Batch DB transaction error:', err);
        });

        // Notify renderer that a batch was committed so UI can update progressively if desired
        if (this.mainWindow && !this.mainWindow.isDestroyed()) {
          this.mainWindow.webContents.send('scan:batch-committed', { count: currentBatch.length });
        }
      }
    } catch (err) {
      console.error('[ScanPipeline] Error flushing DB batch buffer:', err);
    }
  }

  private async finishScan(
    folderRecord: { id: string } | null,
    isSuccess: boolean,
    totalFilesCount = 0,
    totalSizeSum = 0
  ) {
    if (folderRecord) {
      await prisma.folder
        .update({
          where: { id: folderRecord.id },
          data: {
            status: 'IDLE',
            lastScan: new Date(),
            totalFiles: totalFilesCount || this.videosFound,
            totalSize: totalSizeSum,
          },
        })
        .catch(() => {});
    }
  }

  private broadcastProgress(force = false, callback?: ScanProgressCallback) {
    const now = Date.now();
    if (force || now - this.lastBroadcastTime >= this.broadcastThrottleMs) {
      this.lastBroadcastTime = now;
      const stats = this.getStatus();

      if (callback) {
        try {
          callback(stats);
        } catch {}
      }

      if (this.mainWindow && !this.mainWindow.isDestroyed()) {
        this.mainWindow.webContents.send('media:scan-progress', stats);
      }
    }
  }
}
