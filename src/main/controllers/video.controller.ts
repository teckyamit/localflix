import { ipcMain, dialog, BrowserWindow } from 'electron';
import { prisma } from '../db';
import { IPC_CHANNELS } from '../../shared/ipc-channels';
import { VideoRepository } from '../repositories/video.repository';
import { PlaylistRepository } from '../repositories/playlist.repository';
import { TagRepository } from '../repositories/tag.repository';
import { FolderRepository } from '../repositories/folder.repository';
import { ScannerService } from '../services/scanner.service';
import { WatcherService } from '../services/watcher.service';
import fs from 'fs';
import path from 'path';

import { ProfileRepository } from '../repositories/profile.repository';
import { PlaybackHistoryService } from '../services/playback-history.service';
import { MetadataService } from '../services/metadata.service';
import { MediaClassifier } from '../../shared/services/mediaClassifier';

import { ScanPipelineEngine } from '../services/pipeline/scan-pipeline-engine';
import { SafeLibraryRemovalService } from '../services/safe-removal.service';
import { duplicateDetectorService } from '../services/duplicate-detector.service';
import { autoCollectionsService } from '../services/auto-collections.service';
import { courseDetectorService } from '../services/course-detector.service';
import { folderHealthService } from '../services/folder-health.service';
import { missingFileRecoveryService } from '../services/missing-file-recovery.service';
import { libraryHealthScannerService } from '../services/library-health-scanner.service';
import { libraryAnalyticsService } from '../services/library-analytics.service';
import { DeveloperHubAutoLoggerService } from '../services/developer-hub-auto-logger.service';
import { universalSearchService } from '../services/universal-search.service';
import { searchHistoryAnalyticsService } from '../services/search-history-analytics.service';
import { playerNotesBookmarksService } from '../services/player-notes-bookmarks.service';

export class VideoController {
  private videoRepository = new VideoRepository();
  private playlistRepository = new PlaylistRepository();
  private tagRepository = new TagRepository();
  private folderRepository = new FolderRepository();
  private profileRepository = new ProfileRepository();
  private playbackHistoryService = new PlaybackHistoryService();
  private scannerService = new ScannerService();
  private metadataService = new MetadataService();
  private devHubLogger = new DeveloperHubAutoLoggerService();
  private watcherService: WatcherService;

  constructor(watcherService: WatcherService) {
    this.watcherService = watcherService;
  }

  private static hasRegistered = false;

  registerHandlers(mainWindow: BrowserWindow | null) {
    ScanPipelineEngine.getInstance().setMainWindow(mainWindow);
    SafeLibraryRemovalService.getInstance().setMainWindow(mainWindow);

    if (VideoController.hasRegistered) return;
    VideoController.hasRegistered = true;

    ipcMain.handle('media:scan-pause', async () => {
      return { success: ScanPipelineEngine.getInstance().pause() };
    });

    ipcMain.handle('media:scan-resume', async () => {
      return { success: ScanPipelineEngine.getInstance().resume() };
    });

    ipcMain.handle('media:scan-cancel', async () => {
      return { success: ScanPipelineEngine.getInstance().cancel() };
    });

    ipcMain.handle('media:scan-status', async () => {
      return ScanPipelineEngine.getInstance().getStatus();
    });

    ipcMain.handle('media:scan-skip-file', async () => {
      return { success: ScanPipelineEngine.getInstance().skipCurrentFile() };
    });

    ipcMain.handle('media:scan-force-rescan', async (_event, folderPath?: string) => {
      return await ScanPipelineEngine.getInstance().forceRescan(folderPath);
    });

    ipcMain.handle('media:scan-rebuild-metadata', async (_event, folderPath?: string) => {
      return await ScanPipelineEngine.getInstance().rebuildMetadata(folderPath);
    });

    ipcMain.handle('media:scan-rebuild-thumbnails', async (_event, folderPath?: string) => {
      return await ScanPipelineEngine.getInstance().rebuildThumbnails(folderPath);
    });

    ipcMain.handle('media:scan-retry-failed', async () => {
      return await ScanPipelineEngine.getInstance().retryFailed();
    });
    ipcMain.handle('folder:get-all', async () => {
      try {
        const active = await this.profileRepository.getActive();
        if (!active) return [];
        return await this.folderRepository.getAll(active.id);
      } catch (err) {
        console.error('[VideoController] Failed to get folders:', err);
        return [];
      }
    });

    ipcMain.handle('folder:create', async (_event, payload: { path: string }) => {
      console.info(`[VideoController] IPC folder:create — path: ${payload.path}`);
      try {
        const activeProfile = await this.profileRepository.getActive();
        if (!activeProfile) throw new Error('No active profile found');

        const folderPath = payload.path;
        const folderName = path.basename(folderPath) || folderPath;
        let folder = await this.folderRepository.getByPath(activeProfile.id, folderPath);
        if (!folder) {
          folder = await this.folderRepository.create({
            profileId: activeProfile.id,
            path: folderPath,
            name: folderName
          });
          console.info(`[VideoController]   ✓ Folder record created (id=${folder.id}) for profile ${activeProfile.name}: ${folderPath}`);
        } else {
          console.info(`[VideoController]   Folder already exists for profile ${activeProfile.name} (id=${folder.id})`);
        }

        return folder;
      } catch (err) {
        console.error('[VideoController] folder:create FAILED:', err);
        throw err;
      }
    });

    ipcMain.handle('folder:delete', async (_event, payload: { id: string; forceCancelActiveScan?: boolean } | string) => {
      const folderId = typeof payload === 'string' ? payload : payload.id;
      const forceCancel = typeof payload === 'object' ? payload.forceCancelActiveScan : false;
      console.info(`[VideoController] IPC folder:delete — id=${folderId}, forceCancel=${forceCancel}`);
      return await SafeLibraryRemovalService.getInstance().removeFolderSafely(
        folderId,
        this.watcherService,
        forceCancel
      );
    });

    ipcMain.handle('folder:undo-delete', async (_event, id: string) => {
      console.info(`[VideoController] IPC folder:undo-delete — id=${id}`);
      return await SafeLibraryRemovalService.getInstance().undoRemoveFolder(id);
    });

    ipcMain.handle('folder:toggle-watcher', async (_event, payload: { id: string; enabled: boolean }) => {
      try {
        const { id, enabled } = payload;
        const folder = await this.folderRepository.getById(id);
        if (folder) {
          await this.folderRepository.update(id, { watcherEnabled: enabled });
          if (enabled) {
            await this.watcherService.startWatching(folder.profileId, folder.path);
          } else {
            await this.watcherService.stopWatching(folder.path);
          }
        }
        return { success: true };
      } catch (err) {
        console.error('[VideoController] Failed to toggle folder watcher:', err);
        return { success: false, error: String(err) };
      }
    });

    ipcMain.handle('folder:rescan', async (_event, id: string) => {
      console.info(`[VideoController] IPC folder:rescan — id=${id}`);
      try {
        const folder = await this.folderRepository.getById(id);
        if (!folder) {
          console.warn(`[VideoController] folder:rescan — no folder record found for id=${id}`);
          return { success: false, error: 'Folder not found in database' };
        }

        console.info(`[VideoController] Starting rescan for: ${folder.path}`);
        // Await the full scan so the IPC reply carries the real count
        // and the renderer can reload immediately without a fixed delay.
        const result = await this.scannerService.scanFolder(folder.profileId, folder.path, (current, total, file) => {
          ScannerService.broadcastProgress(mainWindow, current, total, file);
        });

        console.info(`[VideoController] Rescan completed — ${result.count} file(s) in catalog`);

        // Notify the renderer that a scan has fully committed to the DB
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('scan:completed', { folderId: id, count: result.count });
        }

        return { success: true, count: result.count };
      } catch (err) {
        console.error('[VideoController] folder:rescan FAILED:', err);
        return { success: false, error: String(err) };
      }
    });

    ipcMain.handle(IPC_CHANNELS.GET_LIBRARY, async () => {
      const active = await this.profileRepository.getActive();
      console.info(`[VideoController] IPC media:get-library — fetching records for profile ${active?.id}`);
      const items = await this.videoRepository.getAll(active?.id);
      console.info(`[VideoController]   ✓ Returning ${items.length} video record(s) to renderer`);
      return items;
    });

    ipcMain.handle(IPC_CHANNELS.SELECT_FOLDER, async () => {
      console.info(`[VideoController] IPC media:select-folder — opening directory picker`);
      const win = mainWindow || BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0] || undefined;
      const result = await dialog.showOpenDialog(win as BrowserWindow, {
        title: 'Select Local Media Directory Target',
        buttonLabel: 'Select Folder',
        properties: ['openDirectory', 'createDirectory'],
      });
      if (result.canceled || !result.filePaths || result.filePaths.length === 0) {
        console.info(`[VideoController]   User cancelled directory picker`);
        return null;
      }
      console.info(`[VideoController]   ✓ Directory selected: ${result.filePaths[0]}`);
      return result.filePaths[0];
    });

    ipcMain.handle('media:validate-folder', async (_event, folderPath: string) => {
      try {
        if (!folderPath || typeof folderPath !== 'string') {
          return { valid: false, error: 'Invalid folder path provided.' };
        }
        if (!path.isAbsolute(folderPath)) {
          return { valid: false, error: 'Please select a full absolute folder path (e.g. C:\\...) using the Electron desktop app.' };
        }
        const stats = await fs.promises.stat(folderPath);
        if (!stats.isDirectory()) {
          return { valid: false, error: 'Selected path is not a valid directory.' };
        }
        await fs.promises.access(folderPath, fs.constants.R_OK);
        await fs.promises.readdir(folderPath);
        return { valid: true };
      } catch (err) {
        return { valid: false, error: `Folder access error: ${(err as Error).message}` };
      }
    });

    ipcMain.handle(IPC_CHANNELS.SCAN_FOLDER, async (_event, folderPath: string) => {
      console.info(`[VideoController] IPC media:scan-folder — path: ${folderPath}`);
      try {
        const active = await this.profileRepository.getActive();
        if (!active) throw new Error('No active profile found');

        console.info(`[VideoController]   Starting filesystem watcher for: ${folderPath}`);
        await this.watcherService.startWatching(active.id, folderPath);

        console.info(`[VideoController]   Launching full scan for: ${folderPath}`);
        const result = await this.scannerService.scanFolder(active.id, folderPath, (current, total, file) => {
          ScannerService.broadcastProgress(mainWindow, current, total, file);
        });

        console.info(`[VideoController]   ✓ Scan done — ${result.count} file(s) written to DB`);

        // Notify renderer that scan completed and DB is up-to-date
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('scan:completed', { folderPath, count: result.count });
        }

        return { success: true, count: result.count };
      } catch (err) {
        console.error('[VideoController] Scan FAILED:', err);
        return { success: false, error: String(err) };
      }
    });

    ipcMain.handle(IPC_CHANNELS.GET_PROGRESS, async (_event, videoId: string) => {
      const active = await this.profileRepository.getActive();
      if (!active) return null;
      return this.playbackHistoryService.getProgress(active.id, videoId);
    });

    ipcMain.handle(IPC_CHANNELS.SAVE_PROGRESS, async (_event, payload: { mediaItemId: string; currentTime: number; duration: number }) => {
      const { mediaItemId, currentTime, duration } = payload;
      const active = await this.profileRepository.getActive();
      if (active) {
        await this.playbackHistoryService.saveProgress(active.id, mediaItemId, currentTime, duration);
      }
      return { success: true };
    });

    ipcMain.handle('media:toggle-favorite', async (_event, videoId: string) => {
      const active = await this.profileRepository.getActive();
      if (!active) return false;
      return this.videoRepository.toggleFavorite(active.id, videoId);
    });

    ipcMain.handle('media:get-favorites', async () => {
      const active = await this.profileRepository.getActive();
      if (!active) return [];
      return this.videoRepository.getFavorites(active.id);
    });

    ipcMain.handle('playlist:create', async (_event, { name, description }) => {
      const active = await this.profileRepository.getActive();
      if (!active) return null;
      return this.playlistRepository.create(active.id, name, description);
    });

    ipcMain.handle('playlist:get-all', async () => {
      const active = await this.profileRepository.getActive();
      if (!active) return [];
      const playlists = await this.playlistRepository.getAll(active.id);
      let anyUpdated = false;
      for (const p of playlists) {
        if (p.videos) {
          for (const pv of p.videos) {
            if (pv.video) {
              const v = pv.video;
              const needsBackfill = !v.duration || v.duration === 0 || !v.resolution || v.resolution === 'Unknown' || !v.codec || v.codec === 'Unknown' || !v.size || v.size === 0;
              if (needsBackfill) {
                await this.metadataService.backfillVideo(v.id, v.filePath);
                anyUpdated = true;
              }
            }
          }
        }
      }
      if (anyUpdated) {
        return this.playlistRepository.getAll(active.id);
      }
      return playlists;
    });

    ipcMain.handle('playlist:get-by-id', async (_event, id: string) => {
      const playlist = await this.playlistRepository.getById(id);
      if (playlist && playlist.videos) {
        let anyUpdated = false;
        for (const pv of playlist.videos) {
          if (pv.video) {
            const v = pv.video;
            const needsBackfill = !v.duration || v.duration === 0 || !v.resolution || v.resolution === 'Unknown' || !v.codec || v.codec === 'Unknown' || !v.size || v.size === 0;
            if (needsBackfill) {
              await this.metadataService.backfillVideo(v.id, v.filePath);
              anyUpdated = true;
            }
          }
        }
        if (anyUpdated) {
          return this.playlistRepository.getById(id);
        }
      }
      return playlist;
    });

    ipcMain.handle('playlist:add-video', async (_event, { playlistId, videoId }) => {
      return this.playlistRepository.addVideo(playlistId, videoId);
    });

    ipcMain.handle('playlist:remove-video', async (_event, { playlistId, videoId }) => {
      return this.playlistRepository.removeVideo(playlistId, videoId);
    });

    ipcMain.handle('playlist:rename', async (_event, { id, name, description }) => {
      return this.playlistRepository.update(id, name, description);
    });

    ipcMain.handle('playlist:delete', async (_event, id: string) => {
      return this.playlistRepository.delete(id);
    });

    ipcMain.handle('playlist:duplicate', async (_event, id: string) => {
      return this.playlistRepository.duplicate(id);
    });

    ipcMain.handle('playlist:toggle-pin', async (_event, id: string) => {
      return this.playlistRepository.togglePin(id);
    });

    ipcMain.handle('playlist:toggle-favorite', async (_event, id: string) => {
      return this.playlistRepository.toggleFavorite(id);
    });

    ipcMain.handle('playlist:update-order', async (_event, { playlistId, videoOrders }) => {
      return this.playlistRepository.updateVideosOrder(playlistId, videoOrders);
    });

    ipcMain.handle('playlist:export', async (_event, id: string) => {
      if (!mainWindow) return { success: false, error: 'No active window' };
      const playlist = await this.playlistRepository.getById(id);
      if (!playlist) return { success: false, error: 'Playlist not found' };

      const result = await dialog.showSaveDialog(mainWindow, {
        title: 'Export Playlist',
        defaultPath: `${playlist.name}.json`,
        filters: [{ name: 'JSON Files', extensions: ['json'] }],
      });

      if (result.canceled || !result.filePath) return { success: false, canceled: true };

      const exportData = {
        name: playlist.name,
        description: playlist.description,
        videos: playlist.videos.map((v) => ({
          filePath: v.video.filePath,
          title: v.video.title,
          order: v.order,
        })),
      };

      await fs.promises.writeFile(result.filePath, JSON.stringify(exportData, null, 2), 'utf-8');
      return { success: true };
    });

    ipcMain.handle('playlist:import', async () => {
      if (!mainWindow) return { success: false, error: 'No active window' };
      const result = await dialog.showOpenDialog(mainWindow, {
        title: 'Import Playlist',
        filters: [{ name: 'JSON Files', extensions: ['json'] }],
        properties: ['openFile'],
      });

      if (result.canceled || result.filePaths.length === 0) return { success: false, canceled: true };

      const content = await fs.promises.readFile(result.filePaths[0], 'utf-8');
      const importData = JSON.parse(content) as {
        name: string;
        description?: string;
        videos: { filePath: string; title: string; order: number }[];
      };

      let importName = importData.name;
      let exists = true;
      let suffix = 1;
      while (exists) {
        const lists = await this.playlistRepository.getAll();
        const match = lists.find(l => l.name === importName);
        if (!match) {
          exists = false;
        } else {
          suffix++;
          importName = `${importData.name} (Imported ${suffix})`;
        }
      }

      const active = await this.profileRepository.getActive();
      if (!active) return { success: false, error: 'No active profile' };

      const playlist = await this.playlistRepository.create(active.id, importName, importData.description);
      const allVideos = await this.videoRepository.getAll(active.id);

      const importPromises = importData.videos.map(async (v: { filePath: string }) => {
        const localVideo = allVideos.find((lv) => lv.filePath === v.filePath);
        if (localVideo) {
          await this.playlistRepository.addVideo(playlist.id, localVideo.id);
        }
      });

      await Promise.all(importPromises);
      return { success: true, playlistId: playlist.id };
    });

    ipcMain.handle('tag:get-all', async () => {
      const active = await this.profileRepository.getActive();
      if (!active) return [];
      return this.tagRepository.getAll(active.id);
    });

    ipcMain.handle('tag:create', async (_event, name: string) => {
      const active = await this.profileRepository.getActive();
      if (!active) return null;
      return this.tagRepository.create(active.id, name);
    });

    ipcMain.handle('tag:delete', async (_event, id: string) => {
      return this.tagRepository.delete(id);
    });

    ipcMain.handle('tag:link', async (_event, { videoId, tagId }) => {
      return this.tagRepository.tagVideo(videoId, tagId);
    });

    ipcMain.handle('tag:unlink', async (_event, { videoId, tagId }) => {
      return this.tagRepository.untagVideo(videoId, tagId);
    });

    ipcMain.handle('tag:bulk', async (_event, { videoIds, tagNames }) => {
      const active = await this.profileRepository.getActive();
      if (!active) return { success: false };
      return this.tagRepository.tagVideosBulk(active.id, videoIds, tagNames);
    });

    ipcMain.handle('db:backup', async () => {
      if (!mainWindow) return { success: false, error: 'No active window' };
      const result = await dialog.showSaveDialog(mainWindow, {
        title: 'Backup Database',
        defaultPath: 'localflix-backup.db',
        filters: [{ name: 'SQLite Database', extensions: ['db'] }],
      });
      if (result.canceled || !result.filePath) return { success: false, canceled: true };

      const dbPath = path.join(process.cwd(), 'prisma', 'dev.db');
      await fs.promises.copyFile(dbPath, result.filePath);
      return { success: true };
    });

    ipcMain.handle('db:restore', async () => {
      if (!mainWindow) return { success: false, error: 'No active window' };
      const result = await dialog.showOpenDialog(mainWindow, {
        title: 'Restore Database Backup',
        filters: [{ name: 'SQLite Database', extensions: ['db'] }],
        properties: ['openFile'],
      });
      if (result.canceled || result.filePaths.length === 0) return { success: false, canceled: true };

      const dbPath = path.join(process.cwd(), 'prisma', 'dev.db');
      await fs.promises.copyFile(result.filePaths[0], dbPath);
      return { success: true };
    });

    ipcMain.handle('playlist:add-videos', async (_event, { playlistId, videoIds }: { playlistId: string; videoIds: string[] }) => {
      try {
        for (const videoId of videoIds) {
          const exists = await prisma.playlistVideo.findUnique({
            where: {
              playlistId_videoId: {
                playlistId,
                videoId
              }
            }
          });
          if (!exists) {
            await this.playlistRepository.addVideo(playlistId, videoId);
          }
        }
        return { success: true };
      } catch (err) {
        console.error('[VideoController] playlist:add-videos FAILED:', err);
        return { success: false, error: String(err) };
      }
    });

    ipcMain.handle('media:select-files', async () => {
      try {
        const win = mainWindow || BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0] || undefined;
        const result = await dialog.showOpenDialog(win as BrowserWindow, {
          title: 'Select Video Files to Import',
          buttonLabel: 'Import Files',
          filters: [
            { name: 'Video Files', extensions: ['mp4', 'mkv', 'avi', 'mov', 'webm', 'wmv', 'm4v', 'flv', 'mpeg', 'mpg', 'ts', 'm2ts', 'vob', '3gp'] },
            { name: 'All Files', extensions: ['*'] }
          ],
          properties: ['openFile', 'multiSelections'],
        });
        if (result.canceled || !result.filePaths || result.filePaths.length === 0) {
          return null;
        }
        return result.filePaths;
      } catch (err) {
        console.error('[VideoController] media:select-files FAILED:', err);
        return null;
      }
    });

    ipcMain.handle('media:import-file-records', async (_event, filePaths: string[]) => {
      try {
        const active = await this.profileRepository.getActive();
        if (!active) throw new Error('No active profile found');
        
        const importedVideos = [];
        for (const filePath of filePaths) {
          try {
            const stats = await fs.promises.stat(filePath);
            const filename = path.basename(filePath);
            const ext = path.extname(filename).toLowerCase();
            const title = path.basename(filename, ext);
            
            const meta = await this.metadataService.extractMetadata(filePath);
            
            const mediaType = MediaClassifier.classify(filePath, {
              duration: meta?.duration,
              artist: meta?.artist,
              album: meta?.album,
              genre: meta?.genre,
            });

            const video = await prisma.video.upsert({
              where: {
                profileId_filePath: { profileId: active.id, filePath },
              },
              update: {
                title: meta?.tagTitle || title,
                mediaType,
                artist: meta?.artist || null,
                album: meta?.album || null,
                genre: meta?.genre || null,
                year: meta?.year || null,
                size: stats.size,
                dateModified: stats.mtime,
                duration: meta?.duration || 0,
                resolution: meta?.resolution || 'Unknown',
                codec: meta?.codec || 'Unknown',
              },
              create: {
                profileId: active.id,
                title: meta?.tagTitle || title,
                filePath,
                folder: path.dirname(filePath),
                mediaType,
                artist: meta?.artist || null,
                album: meta?.album || null,
                genre: meta?.genre || null,
                year: meta?.year || null,
                size: stats.size,
                duration: meta?.duration || 0,
                resolution: meta?.resolution || 'Unknown',
                codec: meta?.codec || 'Unknown',
                dateAdded: new Date(),
                dateModified: stats.mtime,
              },
            });
            
            importedVideos.push(video);
          } catch (err) {
            console.error(`[VideoController] Failed to import file ${filePath}:`, err);
          }
        }
        return importedVideos;
      } catch (err) {
        console.error('[VideoController] media:import-file-records FAILED:', err);
        return [];
      }
    });

    ipcMain.handle('media:verify-files', async (_event, videoIds: string[]) => {
      try {
        const status: Record<string, boolean> = {};
        const videos = await prisma.video.findMany({
          where: { id: { in: videoIds } }
        });
        for (const v of videos) {
          status[v.id] = fs.existsSync(v.filePath);
        }
        return status;
      } catch (err) {
        console.error('[VideoController] media:verify-files FAILED:', err);
        return {};
      }
    });

    ipcMain.handle('app:reset', async () => {
      console.info('[VideoController] app:reset — wiping entire database...');
      await prisma.$transaction([
        prisma.watchHistory.deleteMany({}),
        prisma.favorite.deleteMany({}),
        prisma.playlistVideo.deleteMany({}),
        prisma.playlist.deleteMany({}),
        prisma.videoTag.deleteMany({}),
        prisma.tag.deleteMany({}),
        prisma.video.deleteMany({}),
        prisma.folder.deleteMany({}),
      ]);
      console.info('[VideoController] app:reset — database fully cleared');
      return { success: true };
    });

    // ==========================================
    // Phase 6 Intelligence IPC Handlers
    // ==========================================
    ipcMain.handle('duplicates:scan', async () => {
      const active = await this.profileRepository.getActive();
      return duplicateDetectorService.scanDuplicates(active?.id);
    });

    ipcMain.handle('duplicates:get', async () => {
      const active = await this.profileRepository.getActive();
      return duplicateDetectorService.scanDuplicates(active?.id);
    });

    ipcMain.handle('duplicates:action', async (_event, payload) => {
      return duplicateDetectorService.resolveDuplicateAction(payload);
    });

    ipcMain.handle('collections:get-auto', async () => {
      const active = await this.profileRepository.getActive();
      return autoCollectionsService.getAutoCollections(active?.id);
    });

    ipcMain.handle('course:get-all', async () => {
      const active = await this.profileRepository.getActive();
      return courseDetectorService.getCourses(active?.id);
    });

    ipcMain.handle('folder-health:check-all', async () => {
      const active = await this.profileRepository.getActive();
      return folderHealthService.checkFolderHealth(active?.id);
    });

    ipcMain.handle('folder-health:relocate', async (_event, payload: { folderId: string; newFolderPath: string }) => {
      return folderHealthService.relocateFolder(payload.folderId, payload.newFolderPath);
    });

    ipcMain.handle('missing-files:scan', async () => {
      const active = await this.profileRepository.getActive();
      return missingFileRecoveryService.scanMissingFiles(active?.id);
    });

    ipcMain.handle('missing-files:relink', async (_event, payload: { videoId: string; newFilePath: string }) => {
      return missingFileRecoveryService.relinkMissingFile(payload);
    });

    ipcMain.handle('health-scanner:diagnose', async () => {
      const active = await this.profileRepository.getActive();
      return libraryHealthScannerService.runHealthDiagnostics(active?.id);
    });

    ipcMain.handle('health-scanner:repair', async (_event, payload: { issueIds: string[]; action: string }) => {
      return libraryHealthScannerService.executeRepairAction(payload);
    });

    ipcMain.handle('analytics:get-library-dashboard', async () => {
      const active = await this.profileRepository.getActive();
      return libraryAnalyticsService.getDashboardAnalytics(active?.id);
    });

    ipcMain.handle('playback:notify-state', async (_event, payload: { isPlaying: boolean }) => {
      ScanPipelineEngine.getInstance().setPlaybackActive(payload.isPlaying);
      return { success: true };
    });

    ipcMain.handle('devhub:get-data', async () => {
      return this.devHubLogger.getFullDeveloperHubData();
    });

    ipcMain.handle('devhub:log-change', async (_event, payload: any) => {
      return this.devHubLogger.logChange(payload);
    });

    ipcMain.handle('devhub:rebuild-docs', async () => {
      return this.devHubLogger.rebuildDocs();
    });

    // Phase 7 Universal Search IPC Handlers
    ipcMain.handle('search:universal-query', async (_event, query: string) => {
      const active = await this.profileRepository.getActive();
      return universalSearchService.executeSearch(query, active?.id);
    });

    ipcMain.handle('search:get-suggestions', async (_event, prefix: string) => {
      return universalSearchService.getAutocompleteSuggestions(prefix);
    });

    ipcMain.handle('search:get-history', async () => {
      return searchHistoryAnalyticsService.getSearchHistory();
    });

    ipcMain.handle('search:add-history', async (_event, payload: { query: string; count?: number; latencyMs?: number }) => {
      return searchHistoryAnalyticsService.addSearchQuery(payload.query, payload.count, payload.latencyMs);
    });

    ipcMain.handle('search:pin-query', async (_event, payload: { id: string; isPinned: boolean }) => {
      return searchHistoryAnalyticsService.pinQuery(payload.id, payload.isPinned);
    });

    ipcMain.handle('search:delete-history', async (_event, id: string) => {
      return searchHistoryAnalyticsService.deleteSearchItem(id);
    });

    ipcMain.handle('search:clear-history', async () => {
      return searchHistoryAnalyticsService.clearSearchHistory();
    });

    ipcMain.handle('search:export-history', async () => {
      return searchHistoryAnalyticsService.exportSearchHistory();
    });

    ipcMain.handle('search:import-history', async (_event, jsonContent: string) => {
      return searchHistoryAnalyticsService.importSearchHistory(jsonContent);
    });

    ipcMain.handle('search:get-analytics', async () => {
      return searchHistoryAnalyticsService.getAnalytics();
    });

    ipcMain.handle('search:rebuild-index', async () => {
      const active = await this.profileRepository.getActive();
      return universalSearchService.buildSearchIndex(active?.id);
    });

    // Phase 8 Professional Player IPC Handlers
    ipcMain.handle('player:get-bookmarks', async (_event, videoId?: string) => {
      return playerNotesBookmarksService.getBookmarks(videoId);
    });

    ipcMain.handle('player:add-bookmark', async (_event, record: any) => {
      return playerNotesBookmarksService.addBookmark(record);
    });

    ipcMain.handle('player:delete-bookmark', async (_event, id: string) => {
      return playerNotesBookmarksService.deleteBookmark(id);
    });

    ipcMain.handle('player:get-notes', async (_event, videoId?: string) => {
      return playerNotesBookmarksService.getNotes(videoId);
    });

    ipcMain.handle('player:add-note', async (_event, record: any) => {
      return playerNotesBookmarksService.addNote(record);
    });

    ipcMain.handle('player:update-note', async (_event, payload: { id: string; updates: any }) => {
      return playerNotesBookmarksService.updateNote(payload.id, payload.updates);
    });

    ipcMain.handle('player:delete-note', async (_event, id: string) => {
      return playerNotesBookmarksService.deleteNote(id);
    });

    ipcMain.handle('player:get-video-settings', async (_event, videoId: string) => {
      return playerNotesBookmarksService.getVideoSettings(videoId);
    });

    ipcMain.handle('player:save-video-settings', async (_event, payload: { videoId: string; settings: any }) => {
      return playerNotesBookmarksService.saveVideoSettings(payload.videoId, payload.settings);
    });

    ipcMain.handle('player:save-screenshot', async (_event, payload: { videoId: string; dataUrl: string }) => {
      return playerNotesBookmarksService.saveScreenshot(payload.videoId, payload.dataUrl);
    });
  }
}
