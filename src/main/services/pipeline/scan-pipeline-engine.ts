import {studyPlaylists} from '../study-source';
import * as fs from 'fs';
import * as path from 'path';
import { app, BrowserWindow } from 'electron';
import { prisma } from '../../db';
import { MetadataWorkerPool } from '../../workers/metadata-worker-pool';
import { checkValidCacheFile, ThumbnailService } from '../thumbnail.service';
import { AsyncStreamScanner, DiscoveredFile } from './async-stream-scanner';
import { DatabaseQueue, VideoDbPayload } from './database-queue';
import {
  UIUpdateQueue,
  UIProgressStats,
  PipelineState,
  StallInfo,
  ScanFinalSummary,
} from './ui-update-queue';
import { EventLoopMonitor } from './event-loop-monitor';
import { AdaptiveHardwareEngine } from './adaptive-hardware';

export class ScanPipelineEngine {
  private static instance: ScanPipelineEngine | null = null;

  private metadataWorkerPool?: MetadataWorkerPool;
  private pending = Promise.resolve();
  private epoch = 0;
  private queued = 0;
  private thumbnailService = new ThumbnailService();
  private uiUpdateQueue = new UIUpdateQueue(
    AdaptiveHardwareEngine.getInstance().getConfig().ipcThrottleMs
  );

  private currentSessionId = '';
  private status: PipelineState = 'IDLE';
  private foldersScanned = 0;
  private videosFound = 0;
  private metadataProcessed = 0;
  private thumbnailsGenerated = 0;
  private dbWritesCount = 0;
  private totalFiles = 0;
  private currentFile = '';
  private error: string | undefined = undefined;
  private finalSummary: ScanFinalSummary | null = null;

  private startTime = 0;

  private activeMetadataWorkers = 0;
  private maxMetadataWorkers =
    AdaptiveHardwareEngine.getInstance().getConfig().metadataWorkerConcurrency;

  private activeThumbnailWorkers = 0;
  private maxThumbnailWorkers = Math.min(
    2,
    Math.max(1, AdaptiveHardwareEngine.getInstance().getConfig().thumbnailWorkerConcurrency)
  );

  private isPaused = false;
  private isCancelled = false;

  private activeScanner: AsyncStreamScanner | null = null;

  private activeFileMap = new Map<string, number>(); // filePath -> startTime
  private skipFileSet = new Set<string>();
  private failedFiles: string[] = [];

  private lastActiveProfileId = '';
  private lastActiveFolderPath = '';

  private isForceRescan = false;
  private isRebuildMetadata = false;
  private isRebuildThumbnails = false;

  private folderId = '';
  private sequence = 0;
  private thumbnailsQueued = 0;
  private thumbnailsFailed = 0;
  private thumbnailsSkipped = 0;
  private cacheHits = 0;
  private committed = false;
  private discoveryComplete = false;
  private totalBytes = 0;
  private identity() {
    return {folderId:this.folderId,profileId:this.lastActiveProfileId,sessionId:this.currentSessionId,sequence:++this.sequence};
  }

  public static getInstance(): ScanPipelineEngine {
    if (!ScanPipelineEngine.instance) {
      ScanPipelineEngine.instance = new ScanPipelineEngine();
    }
    return ScanPipelineEngine.instance;
  }

  public setMainWindow(win: BrowserWindow | null) {
    this.uiUpdateQueue.setMainWindow(win);
  }

  // Discovery and playlist writes can continue during playback. Only artwork
  // waits for the existing native/compatibility resource guard.
  public getStatus(): UIProgressStats {
    const now = Date.now();
    const isRunning =
      this.startTime > 0 &&
      (this.status === 'SCANNING' ||
        this.status === 'DISCOVERING' ||
        this.status === 'EXTRACTING_METADATA' ||
        this.status === 'GENERATING_THUMBNAILS' ||
        this.status === 'UPDATING_DATABASE' ||
        this.status === 'SYNCING_PLAYLIST' ||
        this.status === 'FINALIZING' ||
        this.status === 'PREPARING' ||
        this.status === 'PAUSED');

    const elapsedMs = isRunning ? now - this.startTime : (this.finalSummary?.totalDurationMs ?? 0);

    // Calculate throughput: items per minute
    let itemsPerMinute = 0;
    if (elapsedMs > 1000 && this.metadataProcessed > 0) {
      itemsPerMinute = Math.round((this.metadataProcessed / (elapsedMs / 1000)) * 60);
    }

    // Calculate ETA (estimated remaining ms)
    let estimatedRemainingMs = 0;
    const remainingItems = Math.max(0, this.videosFound - this.metadataProcessed);
    if (
      itemsPerMinute > 0 &&
      remainingItems > 0 &&
      this.status !== 'COMPLETED' &&
      this.status !== 'FINALIZING'
    ) {
      estimatedRemainingMs = Math.round((remainingItems / (itemsPerMinute / 60)) * 1000);
    }

    return {
      ...this.identity(),
      stage:this.status,
      waitingForPlayback:this.status==='GENERATING_THUMBNAILS'&&ThumbnailService.backgroundDeferred(),
      current:this.metadataProcessed,total:this.totalFiles,file:this.currentFile,
      thumbnailsQueued:this.thumbnailsQueued,
      thumbnailsFailed:this.thumbnailsFailed,
      thumbnailsSkipped:this.thumbnailsSkipped,
      cacheHits:this.cacheHits,committed:this.committed,
      discoveryComplete:this.discoveryComplete,totalBytes:this.totalBytes,
      status: this.isPaused ? 'PAUSED' : this.status,
      foldersScanned: this.foldersScanned,
      videosFound: this.videosFound,
      metadataProcessed: this.metadataProcessed,
      thumbnailsGenerated: this.thumbnailsGenerated,
      dbWritesCount: this.dbWritesCount,
      totalFiles: this.totalFiles,
      currentFile: this.currentFile,
      startTime: this.startTime,
      elapsedMs,
      estimatedRemainingMs,
      itemsPerMinute,
      workerStatus: {
        metadataActive: this.activeMetadataWorkers,
        metadataMax: this.maxMetadataWorkers,
        thumbnailActive: this.activeThumbnailWorkers,
        thumbnailMax: this.maxThumbnailWorkers,
      },
      stallInfo: this.getStallInfo(),
      failedCount: this.failedFiles.length,
      error: this.error,
      finalSummary: this.finalSummary,
      isPerformanceMode: EventLoopMonitor.getInstance().isPerformanceModeActive(),
      eventLoopLagMs: EventLoopMonitor.getInstance().getLagMs(),
    };
  }

  private getStallInfo(): StallInfo | null {
    const now = Date.now();
    for (const [filePath, start] of this.activeFileMap.entries()) {
      const fileElapsed = now - start;
      if (fileElapsed >= 30000) {
        return {
          filePath,
          elapsedMs: fileElapsed,
          isStalled30s: fileElapsed >= 30000,
          isExceeded2m: fileElapsed >= 120000,
        };
      }
    }
    return null;
  }

  public pause(): boolean {
    if (
      this.status !== 'SCANNING' &&
      this.status !== 'DISCOVERING' &&
      this.status !== 'EXTRACTING_METADATA' &&
      this.status !== 'GENERATING_THUMBNAILS'
    )
      return false;
    this.isPaused = true;
    if (this.activeScanner) this.activeScanner.pause();
    this.uiUpdateQueue.emitProgress(this.getStatus(), true);
    return true;
  }

  public resume(): boolean {
    if (!this.isPaused) return false;
    this.isPaused = false;
    if (this.activeScanner) this.activeScanner.resume();
    this.uiUpdateQueue.emitProgress(this.getStatus(), true);
    return true;
  }

  public cancel(): boolean {
    if (this.status === 'IDLE' || this.status === 'FAILED' || this.status === 'COMPLETED' || this.status === 'CANCELLED')
      return false;
    this.status = 'CANCELLED';
    this.isCancelled = true;
    this.isPaused = false;
    if (this.activeScanner) this.activeScanner.cancel();
    this.uiUpdateQueue.emitProgress(this.getStatus(), true);
    return true;
  }

  public skipCurrentFile(): boolean {
    if (this.currentFile) {
      this.skipFileSet.add(this.currentFile);
      this.activeFileMap.delete(this.currentFile);
      this.uiUpdateQueue.emitProgress(this.getStatus(), true);
      return true;
    }
    return false;
  }

  public async rebuild(
    profileId: string,
    mode: 'force' | 'metadata' | 'thumbnails',
    folderPath?: string
  ) {
    const folders = await prisma.folder.findMany({ where: { profileId, path: folderPath } });
    for (const folder of folders) void this.startScan(profileId, folder.path, mode);
    return { success: folders.length > 0 };
  }

  public async retryFailed(profileId: string) {
    if (!this.failedFiles.length || this.lastActiveProfileId !== profileId)
      return { success: false };
    return this.rebuild(profileId, 'force', this.lastActiveFolderPath);
  }

  public get busy() {
    return this.queued > 0;
  }
  public async cancelAndWait() {
    this.epoch++;
    this.cancel();
    await this.pending;
  }
  public static async shutdown() {
    const engine = this.instance;
    if (!engine) return;
    await Promise.all([engine.cancelAndWait(), engine.metadataWorkerPool?.terminate()]);
    EventLoopMonitor.getInstance().stopMonitoring();
  }

  public startScan(profileId: string, folderPath: string, mode = 'normal') {
    const epoch = this.epoch;
    this.queued++;
    const result = this.pending
      .then(() => {
        if (epoch !== this.epoch)
          return { success: false, count: 0, totalSize: 0, error: 'Scan cancelled' };
        this.isForceRescan = mode === 'force';
        this.isRebuildMetadata = mode === 'metadata';
        this.isRebuildThumbnails = mode === 'thumbnails';
        return this.runScan(profileId, folderPath);
      })
      .finally(() => {
        this.queued--;
      });
    this.pending = result.then(
      () => undefined,
      (error) => console.error('Scan failed', error)
    );
    return result;
  }

  private async runScan(profileId: string, folderPath: string) {
    this.failedFiles = [];
    this.currentSessionId = crypto.randomUUID();
    this.finalSummary = null;
    this.folderId='';
    this.totalBytes=this.thumbnailsQueued=this.thumbnailsFailed=this.thumbnailsSkipped=this.cacheHits=0;
    this.committed=this.discoveryComplete=false;
    this.lastActiveProfileId = profileId;
    this.lastActiveFolderPath = folderPath;

    this.status = 'DISCOVERING';
    this.startTime = Date.now();
    this.foldersScanned = 0;
    this.videosFound = 0;
    this.metadataProcessed = 0;
    this.thumbnailsGenerated = 0;
    this.dbWritesCount = 0;
    this.totalFiles = 0;
    this.currentFile = folderPath;
    this.error = undefined;
    this.isPaused = false;
    this.isCancelled = false;
    this.activeFileMap.clear();
    this.skipFileSet.clear();

    // Create Database Queue
    const dbQueue = new DatabaseQueue(
      AdaptiveHardwareEngine.getInstance().getConfig().dbQueueBatchSize,
      (count: number) => {
        this.dbWritesCount += count;
        this.uiUpdateQueue.emitBatchCommitted(count,this.identity());
        this.uiUpdateQueue.emitProgress(this.getStatus());
      }
    );

    const tasks = new Set<Promise<void>>();
    const thumbnails = new Set<string>();
    const changedFiles=new Set<string>();
    let lastSync=0;
    const sync=async()=>{
      lastSync=Date.now();
      const changed=await studyPlaylists.reconcile(profileId,folderPath);
      if(changed)for(const win of BrowserWindow.getAllWindows())
        if(!win.isDestroyed())win.webContents.send('study:changed',profileId);
    };
    try {
      folderPath = path.resolve(folderPath);
      const folderRecord = await prisma.folder.findFirst({
        where: { profileId, path: folderPath },
      });

      // Registration belongs to explicit import. A stale watcher or queued
      // rescan must never recreate a removed source.
      if (!folderRecord) throw new Error('Folder is no longer registered in this profile');

      this.folderId=folderRecord.id;
      this.status = 'DISCOVERING';
      this.uiUpdateQueue.emitProgress(this.getStatus(), true);
      await fs.promises.access(folderPath, fs.constants.R_OK);

      // Step 1: Pre-fetch existing video metadata
      const existingVideos = await prisma.video.findMany({
        where: {
          profileId,
          filePath: {
            startsWith: folderPath.endsWith(path.sep) ? folderPath : folderPath + path.sep,
          },
        },
        select: {
          id: true,
          folderId: true,
          filePath: true,
          dateModified: true,
          size: true,
          duration: true,
          resolution: true,
          thumbnail: true,
          isManualType: true,artist:true,album:true,genre:true,year:true,
          mediaType: true,
        },
      });

      const cacheMap = new Map<string, (typeof existingVideos)[0]>();
      for (const item of existingVideos) {
        cacheMap.set(item.filePath.toLowerCase(), item);
      }

      // Step 2: Stream Discovery
      this.activeScanner = new AsyncStreamScanner();
      const fileStream = this.activeScanner.streamScan(folderPath, (_dirPath) => {
        this.foldersScanned++;
        this.uiUpdateQueue.emitProgress(this.getStatus());
      });

      let totalSizeSum = 0;

      const processMetadataWorker = async (fileItem: DiscoveredFile) => {
        if (this.isCancelled) return;

        while (this.isPaused) {
          await new Promise((r) => setTimeout(r, 100));
          if (this.isCancelled) return;
        }

        this.currentFile = fileItem.filePath;
        this.activeFileMap.set(fileItem.filePath, Date.now());

        if (this.skipFileSet.has(fileItem.filePath)) {
          this.activeFileMap.delete(fileItem.filePath);
          return;
        }

        const cached = cacheMap.get(fileItem.filePath.toLowerCase());

        // Check Cache Hit
        const isMtimeMatch =
          cached &&
          Math.abs(new Date(cached.dateModified).getTime() - fileItem.stat.mtime.getTime()) < 2000;
        const isSizeMatch = cached && cached.size === fileItem.stat.size;
        const isMetadataValid =
          cached && cached.duration > 0 && cached.resolution && cached.resolution !== 'Unknown';

        const bypassCache = this.isForceRescan || this.isRebuildMetadata;

        if (!bypassCache && cached && isMtimeMatch && isSizeMatch && isMetadataValid) {
          // Cache hit: Fast path
          this.metadataProcessed++;
          if (
            !this.isRebuildThumbnails &&
            (await checkValidCacheFile(
              cached.thumbnail,
              path.join(app.getPath('userData'), 'thumbnails')
            ))
          ) {
            this.cacheHits++;
          } else thumbnails.add(cached.filePath);
          if (!cached.folderId && folderRecord?.id) {
            dbQueue.pushFolderRelationUpdate(cached.id, folderRecord.id);
          }
          this.activeFileMap.delete(fileItem.filePath);
          this.uiUpdateQueue.emitProgress(this.getStatus());
          return;
        }

        this.status = 'EXTRACTING_METADATA';

        // Extract metadata using Worker Threads pool
        this.metadataWorkerPool ??= new MetadataWorkerPool(this.maxMetadataWorkers);
        const meta = await this.metadataWorkerPool
          .extractMetadata(fileItem.filePath)
          .catch(() => null);

        if (this.skipFileSet.has(fileItem.filePath)) {
          this.activeFileMap.delete(fileItem.filePath);
          return;
        }

        if (this.isCancelled) return;
        if (!meta) {
          this.failedFiles.push(fileItem.filePath);
          if (cached) {
            this.activeFileMap.delete(fileItem.filePath);
            return;
          }
        }

        const filename = path.basename(fileItem.filePath);
        const ext = path.extname(filename).toLowerCase();
        const title = meta?.tagTitle || path.basename(filename, ext);

        const mediaType = cached?.isManualType ? cached.mediaType : meta?.mediaType || 'MOVIE';

        const videoPayload: VideoDbPayload = {
          profileId,
          title,
          filePath: cached?.filePath ?? fileItem.filePath,
          folder: path.dirname(fileItem.filePath),
          mediaType,
          artist: cached?.artist ?? meta?.artist ?? null,
          album: cached?.album ?? meta?.album ?? null,
          genre: cached?.genre ?? meta?.genre ?? null,
          year: cached?.year ?? meta?.year ?? null,
          folderId: cached?.folderId ?? folderRecord.id,
          size: fileItem.stat.size,
          duration: meta?.duration || 0,
          resolution: meta?.resolution || 'Unknown',
          codec: meta?.codec || 'Unknown',
          dateModified: fileItem.stat.mtime,
        };

        dbQueue.pushVideo(videoPayload);
        this.metadataProcessed++;
        this.activeFileMap.delete(fileItem.filePath);
        this.uiUpdateQueue.emitProgress(this.getStatus());

        if (meta) {
          if(cached && (!isMtimeMatch||!isSizeMatch))changedFiles.add(videoPayload.filePath);
          if(cached && !this.isRebuildThumbnails && !changedFiles.has(videoPayload.filePath) &&
            await checkValidCacheFile(cached.thumbnail,path.join(app.getPath('userData'),'thumbnails')))this.cacheHits++;
          else thumbnails.add(videoPayload.filePath);
        }
      };

      // Stream discovery
      let processedCounter = 0;
      for await (const fileItem of fileStream) {
        if (this.isCancelled) break;

        this.status = 'SCANNING';
        this.videosFound++;
        this.totalFiles = this.videosFound;
        totalSizeSum += fileItem.stat.size;
        this.totalBytes=totalSizeSum;
        processedCounter++;

        // Yield control to Chromium native OS message pump every 10 items
        if (processedCounter % 10 === 0) {
          await EventLoopMonitor.getInstance().yieldControl();
        }

        // Adaptive worker limit: Scale down to 2 workers if event loop lag > 100ms
        const effectiveMaxWorkers = ThumbnailService.backgroundDeferred()?1:EventLoopMonitor.getInstance().isPerformanceModeActive()
          ? 2
          : this.maxMetadataWorkers;

        if (tasks.size >= effectiveMaxWorkers) await Promise.race(tasks);
        if (this.isCancelled) break;
        if (dbQueue.full) {
          await dbQueue.flush();
          if(!this.isCancelled && Date.now()-lastSync>=2500)await sync();
        }
        this.activeMetadataWorkers++;
        const job = processMetadataWorker(fileItem)
          .catch((error) => {
            this.failedFiles.push(fileItem.filePath);
            console.warn('Metadata processing failed', error);
          })
          .finally(() => {
            this.activeMetadataWorkers--;
            tasks.delete(job);
          });
        tasks.add(job);
      }
      this.discoveryComplete=true;
      if(!this.isCancelled){
        this.status='EXTRACTING_METADATA';
        this.uiUpdateQueue.emitProgress(this.getStatus(),true);
      }
      await Promise.all(tasks);
      if(!this.isCancelled){
        this.status='UPDATING_DATABASE';
        this.uiUpdateQueue.emitProgress(this.getStatus(),true);
      }
      await dbQueue.flush();
      const paths = [...thumbnails];
      this.thumbnailsQueued=paths.length;
      if(!this.isCancelled) {
        this.committed=true;
        this.status='SYNCING_PLAYLIST';
        this.uiUpdateQueue.emitProgress(this.getStatus(),true);
        await sync();
        if(paths.length && !this.isCancelled){
          this.currentFile = '';
          this.status='GENERATING_THUMBNAILS';
          this.uiUpdateQueue.emitProgress(this.getStatus(),true);
        }
      }
      for (let i = 0; i < paths.length && !this.isCancelled; i += 100) {
        const records = await prisma.video.findMany({
          where: { profileId, filePath: { in: paths.slice(i, i + 100) } },
          select: { id: true, filePath: true },
        });
        this.thumbnailsSkipped+=Math.min(100,paths.length-i)-records.length;
        for (let j = 0; j < records.length && !this.isCancelled; j += this.maxThumbnailWorkers) {
          while ((this.isPaused||ThumbnailService.backgroundDeferred()) && !this.isCancelled) {
            this.currentFile = '';
            this.uiUpdateQueue.emitProgress(this.getStatus());
            await new Promise((r) => setTimeout(r, 300));
          }
          if (this.isCancelled) break;
          this.status = 'GENERATING_THUMBNAILS';
          await Promise.all(
            records.slice(j, j + this.maxThumbnailWorkers).map(async (row) => {
              this.activeThumbnailWorkers++;
              this.currentFile = row.filePath;
              try {
                const force=this.isRebuildThumbnails||changedFiles.has(row.filePath);
                if (await this.thumbnailService.getOrGenerateThumbnail(row.id, row.filePath, force))
                  this.thumbnailsGenerated++;
                else this.thumbnailsFailed++;
              } finally {
                this.activeThumbnailWorkers--;
                this.uiUpdateQueue.emitProgress(this.getStatus());
              }
            })
          );
        }
      }
      if (this.isCancelled) {
        this.status = 'CANCELLED';
        await this.finishScan(folderRecord, false);
        this.uiUpdateQueue.emitProgress(this.getStatus(),true);
        return {
          success: false,
          count: this.metadataProcessed,
          totalSize: totalSizeSum,
          error: 'Scan cancelled by user',
        };
      }

      // A pause can arrive while the last worker is settling. There is no
      // remaining work to resume and the terminal event must win.
      this.isPaused = false;
      this.status = 'FINALIZING';
      this.uiUpdateQueue.emitProgress(this.getStatus(), true);

      const totalDurationMs = Date.now() - this.startTime;
      this.finalSummary = {
        totalVideosIndexed: this.videosFound,
        totalSizeBytes: totalSizeSum,
        totalDurationMs,
        completedAt: Date.now(),
      };

      this.status = 'COMPLETED';
      await this.finishScan(folderRecord, true, this.videosFound, totalSizeSum);

      this.uiUpdateQueue.emitProgress(this.getStatus(), true);
      this.uiUpdateQueue.emitScanCompleted(this.identity(),folderPath, this.videosFound);

      return { success: true, count: this.videosFound, totalSize: totalSizeSum };
    } catch (err) {
      console.error('[ScanPipelineEngine] Scan error:', err);
      this.isPaused=false;
      this.status = 'FAILED';
      this.error = (err as Error).message;
      this.uiUpdateQueue.emitProgress(this.getStatus(), true);
      return { success: false, count: 0, totalSize: 0, error: (err as Error).message };
    } finally {
      this.isPaused = false;
      await Promise.allSettled(tasks);
      this.activeScanner = null;
      this.activeFileMap.clear();
      this.isForceRescan = false;
      this.isRebuildMetadata = false;
      this.isRebuildThumbnails = false;
    }
  }

  private async finishScan(
    folderRecord: { id: string },
    success: boolean,
    count = 0,
    totalSize = 0
  ) {
    await prisma.folder.update({
      where: { id: folderRecord.id },
      data: success
        ? {
            status: 'IDLE',
            lastScan: new Date(),
            totalFiles: count,
            totalSize,
            thumbnailCount: this.thumbnailsGenerated+this.cacheHits,
          }
        : { status: 'IDLE' },
    });
  }
}
