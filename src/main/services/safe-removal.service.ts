import type { RemovalProgressPayload } from '../../shared/media-contracts';
import type {
  Folder,
  Video,
  WatchHistory,
  Favorite,
  VideoTag,
  PlaylistVideo, StudySource, StudyOverride,
} from '@prisma/client';
import path from 'node:path';
import fs from 'node:fs/promises';
import { app, BrowserWindow } from 'electron';
import { prisma } from '../db';
import { ScanPipelineEngine } from './pipeline/scan-pipeline-engine';
import { WatcherService } from './watcher.service';

export type { RemovalProgressPayload } from '../../shared/media-contracts';

export interface UndoBackupPayload {
  folder: Folder;
  videos: Video[];
  history: WatchHistory[];
  favorites: Favorite[];
  tags: VideoTag[];
  links: PlaylistVideo[];
  source: StudySource|null;
  choices: StudyOverride[];
  timestamp: number;
}

export class SafeLibraryRemovalService {
  private static instance: SafeLibraryRemovalService | null = null;
  private isLockAcquired = false;
  private mainWindow: BrowserWindow | null = null;
  private undoBuffer: Map<string, UndoBackupPayload> = new Map();
  private undoTimers: Map<string, NodeJS.Timeout> = new Map();

  public static getInstance(): SafeLibraryRemovalService {
    if (!SafeLibraryRemovalService.instance) {
      SafeLibraryRemovalService.instance = new SafeLibraryRemovalService();
    }
    return SafeLibraryRemovalService.instance;
  }

  public setMainWindow(win: BrowserWindow | null) {
    this.mainWindow = win;
  }

  public isRemovalLocked(): boolean {
    return this.isLockAcquired;
  }

  public async removeFolderSafely(
    folderId: string,
    watcherService: WatcherService,
    forceCancelActiveScan = false
  ): Promise<{ success: boolean; requiresScanPrompt?: boolean; error?: string }> {
    const pipelineEngine = ScanPipelineEngine.getInstance();
    const currentStatus = pipelineEngine.getStatus();


    const isScanning = pipelineEngine.busy;
    if (isScanning && !forceCancelActiveScan) {
      this.emitProgress({
        folderId,
        folderPath: currentStatus.currentFile || '',
        stage: 'PROMPT_ACTIVE_SCAN',
        stepMessage: 'An active scan is currently running for this folder.',
        progressPercent: 0,
      });
      return { success: false, requiresScanPrompt: true };
    }

    if (this.isLockAcquired) {
      console.warn(`[SafeRemoval] Removal lock already held by another operation.`);
      return { success: false, error: 'A library removal operation is already in progress.' };
    }

    this.isLockAcquired = true;

    try {
      // 1. Fetch folder record
      const folderRecord = await prisma.folder.findUnique({
        where: { id: folderId },
      });

      if (!folderRecord) {
        console.warn(`[SafeRemoval] Folder record ID ${folderId} not found in database.`);
        this.isLockAcquired = false;
        return { success: false, error: 'Folder not found in database.' };
      }

      const folderPath = folderRecord.path;

      // 2. Broadcast Step: Acquiring Lock & Stopping Workers
      this.emitProgress({
        folderId,
        folderPath,
        stage: 'ACQUIRING_LOCK',
        stepMessage: 'Acquiring removal lock...',
        progressPercent: 10,
      });

      if (isScanning) {
        this.emitProgress({
          folderId,
          folderPath,
          stage: 'STOPPING_WORKERS',
          stepMessage: 'Stopping worker threads & cancelling active scan...',
          progressPercent: 25,
        });
        await pipelineEngine.cancelAndWait();
      }

      // 3. Stop Chokidar Watchers with 3000ms Timeout Protection & Drain Queues
      this.emitProgress({
        folderId,
        folderPath,
        stage: 'DRAINING_QUEUES',
        stepMessage: 'Closing file handles & stopping folder watchers...',
        progressPercent: 40,
      });

      await watcherService.stopWatching(folderPath, folderRecord.profileId);
      this.emitProgress({
        folderId,
        folderPath,
        stage: 'DELETING_DATABASE_RECORDS',
        stepMessage: 'Cleaning metadata & database records...',
        progressPercent: 60,
      });
      const backup = await prisma.$transaction(
        async (tx) => {
          const where = { folderId, profileId: folderRecord.profileId };
          const videos = await tx.video.findMany({ where });
          const related = { video: where };
          const history = await tx.watchHistory.findMany({ where: related });
          const favorites = await tx.favorite.findMany({ where: related });
          const tags = await tx.videoTag.findMany({ where: related });
          const links = await tx.playlistVideo.findMany({ where: related });
          const source=await tx.studySource.findUnique({where:{folderId}});
          const choices=await tx.studyOverride.findMany({where:{OR:[{folderId},{video:where}]}});
          await tx.folder.delete({ where: { id: folderId } });
          return {
            folder: folderRecord,
            videos,
            history,
            favorites,
            tags,
            links,source,choices,
            timestamp: Date.now(),
          };
        },
        { timeout: 60000 }
      );
      this.storeUndoPayload(backup);

      // 8. Refresh Library & Finish
      this.emitProgress({
        folderId,
        folderPath,
        stage: 'REFRESHING_LIBRARY',
        stepMessage: 'Refreshing library...',
        progressPercent: 95,
      });

      await new Promise((r) => setTimeout(r, 150));
      await new Promise((r) => setImmediate(r));

      this.emitProgress({
        folderId,
        folderPath,
        stage: 'COMPLETED',
        stepMessage: 'Library removed successfully.',
        progressPercent: 100,
      });

      return { success: true };
    } catch (err) {
      console.error('[SafeRemoval] ❌ Removal pipeline failed:', err);
      this.emitProgress({
        folderId,
        folderPath: '',
        stage: 'FAILED',
        stepMessage: `Removal failed: ${(err as Error).message}`,
        progressPercent: 0,
        error: (err as Error).message,
      });
      return { success: false, error: (err as Error).message };
    } finally {
      this.isLockAcquired = false;
    }
  }

  private storeUndoPayload(payload: UndoBackupPayload) {
    const folderId = payload.folder.id;

    // Clear existing timer if any
    if (this.undoTimers.has(folderId)) {
      clearTimeout(this.undoTimers.get(folderId)!);
    }

    this.undoBuffer.set(folderId, payload);

    // 30-Second disposal timer
    const timer = setTimeout(() => {
      this.undoBuffer.delete(folderId);
      this.undoTimers.delete(folderId);
      void this.cleanExpiredThumbnails(payload).catch((error) =>
        console.warn('Cache cleanup failed', error)
      );
    }, 30000);

    this.undoTimers.set(folderId, timer);
  }

  private async cleanExpiredThumbnails(payload: UndoBackupPayload) {
    for (const video of payload.videos) {
      if (!video.thumbnail || !/^[\w-]+$/.test(video.id)) continue;
      const expected = path.join(app.getPath('userData'), 'thumbnails', video.id + '.jpg');
      if (
        expected === video.thumbnail &&
        !(await prisma.video.findUnique({ where: { id: video.id } }))
      ) {
        await fs.rm(expected, { force: true });
      }
    }
  }

  public async undoRemoveFolder(
    folderId: string,
    watcher: WatcherService
  ): Promise<{ success: boolean; error?: string }> {
    const backup = this.undoBuffer.get(folderId);
    if(backup){
      const active=await prisma.settings.findUnique({where:{id:'global_settings'}})
      if(active?.activeProfileId!==backup.folder.profileId)return {success:false,error:'Switch to the original profile to undo this change.'}
    }
    if (!backup) {
      return { success: false, error: 'Undo window has expired.' };
    }

    try {
      await prisma.$transaction(
        async (tx) => {
          await tx.folder.create({ data: backup.folder });
          await tx.video.createMany({ data: backup.videos });
          await tx.watchHistory.createMany({ data: backup.history });
          await tx.favorite.createMany({ data: backup.favorites });
          await tx.videoTag.createMany({ data: backup.tags });
          if(backup.source)await tx.studySource.create({data:backup.source});
          await tx.studyOverride.createMany({data:backup.choices});
          await tx.playlistVideo.createMany({ data: backup.links });
        },
        { timeout: 60000 }
      );
      clearTimeout(this.undoTimers.get(folderId));
      this.undoTimers.delete(folderId);
      this.undoBuffer.delete(folderId);
      if (backup.folder.watcherEnabled)
        await watcher.startWatching(backup.folder.profileId, backup.folder.path);
      return { success: true };
    } catch (err) {
      console.error('[SafeRemoval] Failed to undo folder removal:', err);
      return { success: false, error: (err as Error).message };
    }
  }

  private emitProgress(payload: RemovalProgressPayload) {
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send('folder:removal-progress', payload);
    }
  }
}
