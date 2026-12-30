import {studyPlaylists} from '../services/study-source';
import { isMedia } from '../server';
import { handle } from '../ipc';
import { dialog, BrowserWindow, shell } from 'electron';
import { watchUrl } from '../../shared/course-match';
import { backupBeforeChange, restoreStorage, snapshot } from '../storage';
import { databaseFile, schemaFile, prisma } from '../db';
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
import { ThumbnailService } from '../services/thumbnail.service';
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
import {catalogRevision} from '../catalogRevision';
import { searchIndex } from '../services/universal-search.service';
import { describeProfile,availability,searchForProfile, ownedVideo, currentProfile } from '../workspace';
import type {NewNote, NewBookmark, NoteUpdate, VideoSettingsUpdate} from '../../shared/media-contracts';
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

  private pickedFolders=new Set<string>();
  private pickedFiles=new Set<string>();

  private async approvedFolder(input:string){
    if(typeof input!=='string'||!path.isAbsolute(input)) throw new Error('Choose a folder in LocalFlix');
    const absolute=path.resolve(input);
    const active=await this.profileRepository.getActive();
    const existing=active?.folders.find(f=>path.resolve(f.path).toLowerCase()===absolute.toLowerCase());
    if(existing)return existing.path;
    if(!this.pickedFolders.has(absolute)) throw new Error('Choose a folder in LocalFlix');
    return absolute;
  }

  private static hasRegistered = false;

  registerHandlers(mainWindow: BrowserWindow | null) {
    ScanPipelineEngine.getInstance().setMainWindow(mainWindow);
    SafeLibraryRemovalService.getInstance().setMainWindow(mainWindow);

    if (VideoController.hasRegistered) return;
    VideoController.hasRegistered = true;

    handle('media:scan-pause', async () => {
      return { success: ScanPipelineEngine.getInstance().pause() };
    });

    handle('media:scan-resume', async () => {
      return { success: ScanPipelineEngine.getInstance().resume() };
    });

    handle('media:scan-cancel', async () => {
      return { success: ScanPipelineEngine.getInstance().cancel() };
    });

    handle('media:scan-status', async () => {
      return ScanPipelineEngine.getInstance().getStatus();
    });

    handle('media:scan-skip-file', async () => {
      return { success: ScanPipelineEngine.getInstance().skipCurrentFile() };
    });

    handle('media:scan-force-rescan', async (_event, folderPath?: string) => {
      return await ScanPipelineEngine.getInstance().rebuild((await this.profileRepository.getActive())!.id,'force',folderPath);
    });

    handle('media:scan-rebuild-metadata', async (_event, folderPath?: string) => {
      return await ScanPipelineEngine.getInstance().rebuild((await this.profileRepository.getActive())!.id,'metadata',folderPath);
    });

    handle('media:scan-rebuild-thumbnails', async (_event, folderPath?: string) => {
      return await ScanPipelineEngine.getInstance().rebuild((await this.profileRepository.getActive())!.id,'thumbnails',folderPath);
    });

    handle('media:scan-retry-failed', async () => {
      return await ScanPipelineEngine.getInstance().retryFailed((await this.profileRepository.getActive())!.id);
    });
    handle('folder:get-all', async () => {
      try {
        const active = await this.profileRepository.getActive();
        if (!active) return [];
        return await this.folderRepository.getAll(active.id);
      } catch (err) {
        console.error('[VideoController] Failed to get folders:', err);
        return [];
      }
    });

    handle('folder:create', async (_event, payload: { path: string }) => {
      console.info(`[VideoController] IPC folder:create — path: ${payload.path}`);
      try {
        const activeProfile = await this.profileRepository.getActive();
        if (!activeProfile) throw new Error('No active profile found');

        const folderPath = await this.approvedFolder(payload.path);
        const folderName = path.basename(folderPath) || folderPath;
        let folder = await this.folderRepository.getByPath(activeProfile.id, folderPath);
        if (!folder) {
          const study=describeProfile(activeProfile).kind==='study';
          if(study){
            const stat=await fs.promises.stat(folderPath);
            if(!stat.isDirectory())throw Error('Invalid Study directory');
            await fs.promises.access(folderPath,fs.constants.R_OK);
          }
          try {
            folder=await this.folderRepository.create({profileId:activeProfile.id,path:folderPath,name:folderName},study);
          }catch(error){
            folder=await this.folderRepository.getByPath(activeProfile.id,folderPath);
            if(!folder)throw error;
          }
          if(study)await studyPlaylists.apply(activeProfile.id,folder.id).catch(error=>console.warn('Retry Study playlist after scanning',error));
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

    handle('folder:delete', async (_event, payload: { id: string; forceCancelActiveScan?: boolean } | string) => {
      const folderId = typeof payload === 'string' ? payload : payload.id;
      const forceCancel = typeof payload === 'object' ? payload.forceCancelActiveScan : false;
      console.info(`[VideoController] IPC folder:delete — id=${folderId}, forceCancel=${forceCancel}`);
      return await SafeLibraryRemovalService.getInstance().removeFolderSafely(
        folderId,
        this.watcherService,
        forceCancel
      );
    });

    handle('folder:undo-delete', async (_event, id: string) => {
      console.info(`[VideoController] IPC folder:undo-delete — id=${id}`);
      return await SafeLibraryRemovalService.getInstance().undoRemoveFolder(id,this.watcherService);
    });

    handle('folder:toggle-watcher', async (_event, payload: { id: string; enabled: boolean }) => {
      try {
        const { id, enabled } = payload;
        const folder = await this.folderRepository.getById(id);
        if (folder) {
          await this.folderRepository.update(id, { watcherEnabled: enabled });
          if (enabled) {
            await this.watcherService.startWatching(folder.profileId, folder.path);
          } else {
            await this.watcherService.stopWatching(folder.path,folder.profileId);
          }
        }
        return { success: true };
      } catch (err) {
        console.error('[VideoController] Failed to toggle folder watcher:', err);
        return { success: false, error: String(err) };
      }
    });

    handle('folder:rescan', async (_event, id: string) => {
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
        const result = await this.scannerService.scanFolder(folder.profileId, folder.path);

        if(folder.watcherEnabled) await this.watcherService.startWatching(folder.profileId,folder.path);
        console.info(`[VideoController] Rescan completed — ${result.count} file(s) in catalog`);

        return { success: true, count: result.count };
      } catch (err) {
        console.error('[VideoController] folder:rescan FAILED:', err);
        return { success: false, error: String(err) };
      }
    });

    handle(IPC_CHANNELS.GET_LIBRARY, async () => {
      const active = await this.profileRepository.getActive();
      console.info(`[VideoController] IPC media:get-library — fetching records for profile ${active?.id}`);
      const items = await this.videoRepository.getAll(active?.id);
      console.info(`[VideoController]   ✓ Returning ${items.length} video record(s) to renderer`);
      return items;
    });

    handle(IPC_CHANNELS.SELECT_FOLDER, async () => {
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
      this.pickedFolders.add(path.resolve(result.filePaths[0]));
      return result.filePaths[0];
    });

    handle('media:validate-folder', async (_event, folderPath: string) => {
      try {
        if (!folderPath || typeof folderPath !== 'string') {
          return { valid: false, error: 'Invalid folder path provided.' };
        }
        if (!path.isAbsolute(folderPath)) {
          return { valid: false, error: 'Please select a full absolute folder path (e.g. C:\\...) using the Electron desktop app.' };
        }
        folderPath=await this.approvedFolder(folderPath);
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

    handle(IPC_CHANNELS.SCAN_FOLDER, async (_event, folderPath: string) => {
      console.info(`[VideoController] IPC media:scan-folder — path: ${folderPath}`);
      try {
        const active = await this.profileRepository.getActive();
        if (!active) throw new Error('No active profile found');

        console.info(`[VideoController]   Starting filesystem watcher for: ${folderPath}`);
        folderPath=await this.approvedFolder(folderPath);
        const registered=await this.folderRepository.getByPath(active.id,folderPath);
        if(!registered)throw new Error('Register the folder in this profile before scanning');
        if (registered.watcherEnabled) await this.watcherService.startWatching(active.id, folderPath);

        console.info(`[VideoController]   Launching full scan for: ${folderPath}`);
        const result = await this.scannerService.scanFolder(active.id, folderPath);

        console.info(`[VideoController]   ✓ Scan done — ${result.count} file(s) written to DB`);

        return { success: true, count: result.count };
      } catch (err) {
        console.error('[VideoController] Scan FAILED:', err);
        return { success: false, error: String(err) };
      }
    });

    handle('workspace:started',async (_event,id:string,duration:number)=>{
      if(!Number.isFinite(duration)||duration<=0)return;
      return this.playbackHistoryService.recordStart(await currentProfile(),id,duration);
    });

    handle(IPC_CHANNELS.GET_PROGRESS, async (_event, videoId: string) => {
      const active = await this.profileRepository.getActive();
      if (!active) return null;
      return this.playbackHistoryService.getProgress(active.id, videoId);
    });

    handle(IPC_CHANNELS.SAVE_PROGRESS, async (_event, payload: { mediaItemId: string; currentTime: number; duration: number }) => {
      const { mediaItemId, currentTime, duration } = payload;
      const active = await this.profileRepository.getActive();
      const progress=active && await this.playbackHistoryService.saveProgress(active.id,mediaItemId,currentTime,duration);
      return {success:Boolean(progress),progress};
    });

    handle('media:toggle-favorite', async (_event, videoId: string) => {
      const active = await this.profileRepository.getActive();
      if (!active) return false;
      return this.videoRepository.toggleFavorite(active.id, videoId);
    });

    handle('media:get-favorites', async () => {
      const active = await this.profileRepository.getActive();
      if (!active) return [];
      return this.videoRepository.getFavorites(active.id);
    });

    handle('folder:create-playlist', async (_event,id:string)=>{
      const profile=await this.profileRepository.getActive();
      if(!profile)throw Error('Select Study');
      return studyPlaylists.apply(profile.id,id,'create');
    });
    handle('playlist:source',async (_event,{playlistId,action}:{playlistId:string;action:'enable'|'disable'|'reset'})=>{
      if(!['enable','disable','reset'].includes(action))throw Error('Invalid playlist action');
      const profile=await this.profileRepository.getActive();
      if(!profile)throw Error('Select Study');
      const link=await prisma.studySource.findUniqueOrThrow({where:{playlistId}});
      return studyPlaylists.apply(profile.id,link.folderId,action,playlistId);
    });
    handle('playlist:sequence',async (_event,input:import('../../shared/course-import').SequenceRequest)=>{
      const active=await this.profileRepository.getActive();
      if(!active)throw Error('No active profile');
      return studyPlaylists.sequence(active.id,input);
    });
    handle('playlist:create', async (_event, { name, description }) => {
      const active = await this.profileRepository.getActive();
      if (!active) return null;
      return this.playlistRepository.create(active.id, name, description);
    });

    handle('playlist:get-all', async () => {
      const active = await this.profileRepository.getActive();
      if (!active) return [];
      const playlists = await this.playlistRepository.getAll(active.id);
      // Study scans own metadata. Reordering a course must never probe the library.
      if (describeProfile(active).kind === 'study') return playlists;
      let anyUpdated = false;
      for (const p of playlists) {
        if (p.studySource) continue;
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

    handle('playlist:get-by-id', async (_event, id: string) => {
      const playlist = await this.playlistRepository.getById(id);
      if (playlist && !playlist.studySource && playlist.videos) {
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

    handle('playlist:add-video', async (_event, { playlistId, videoId }) => {
      return this.playlistRepository.addVideo(playlistId, videoId);
    });

    handle('playlist:remove-video', async (_event, { playlistId, videoId }) => {
      return this.playlistRepository.removeVideo(playlistId, videoId);
    });

    handle('playlist:rename', async (_event, { id, name, description }) => {
      return this.playlistRepository.update(id, name, description);
    });

    handle('playlist:delete', async (_event, id: string) => {
      return this.playlistRepository.delete(id);
    });

    handle('playlist:duplicate', async (_event, id: string) => {
      return this.playlistRepository.duplicate(id);
    });

    handle('playlist:toggle-pin', async (_event, id: string) => {
      return this.playlistRepository.togglePin(id);
    });

    handle('playlist:toggle-favorite', async (_event, id: string) => {
      return this.playlistRepository.toggleFavorite(id);
    });

    handle('playlist:update-order', async (_event, { playlistId, videoOrders }) => {
      return this.playlistRepository.updateVideosOrder(playlistId, videoOrders);
    });

    handle('playlist:open-course-video',async (_event,{youtube})=>{
      const url=typeof youtube==='string'&&watchUrl(youtube);
      if(!url)throw Error('Invalid YouTube video ID.');
      await shell.openExternal(url);
    });
    handle('playlist:export-course-report',async (_event,{format,text})=>{
      if(!mainWindow||!['csv','json'].includes(format)||typeof text!=='string'||text.length>32*1024*1024)throw Error('Invalid report.');
      const result=await dialog.showSaveDialog(mainWindow,{
        title:'Export Report',defaultPath:'Course comparison.'+format,
        filters:[{name:format.toUpperCase(),extensions:[format]}]
      });
      if(result.canceled||!result.filePath)return false;
      if(path.extname(result.filePath).toLowerCase()!=='.'+format)throw Error('Check the report file extension.');
      await fs.promises.writeFile(result.filePath,text,'utf8');
      return true;
    });
    handle('playlist:export', async (_event, id: string) => {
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

      if(path.extname(result.filePath).toLowerCase()!=='.json')throw new Error('Use a .json file');
      await fs.promises.writeFile(result.filePath, JSON.stringify(exportData, null, 2), 'utf-8');
      return { success: true };
    });

    handle('playlist:import', async () => {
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

      const active = await this.profileRepository.getActive();
      if (!active) return {success:false};
      let importName = importData.name;
      let exists = true;
      let suffix = 1;
      while (exists) {
        const lists = await this.playlistRepository.getAll(active.id);
        const match = lists.find(l => l.name === importName);
        if (!match) {
          exists = false;
        } else {
          suffix++;
          importName = `${importData.name} (Imported ${suffix})`;
        }
      }

      const playlist = await this.playlistRepository.create(active.id, importName, importData.description);
      const allVideos = await this.videoRepository.getAll(active.id);

      for (const v of importData.videos.sort((a,b)=>a.order-b.order)) {
        const localVideo = allVideos.find((lv) => lv.filePath === v.filePath);
        if (localVideo) {
          await this.playlistRepository.addVideo(playlist.id, localVideo.id);
        }
      }
      return { success: true, playlistId: playlist.id };
    });

    handle('tag:get-all', async () => {
      const active = await this.profileRepository.getActive();
      if (!active) return [];
      return this.tagRepository.getAll(active.id);
    });

    handle('tag:create', async (_event, name: string) => {
      const active = await this.profileRepository.getActive();
      if (!active) return null;
      return this.tagRepository.create(active.id, name);
    });

    handle('tag:delete', async (_event, id: string) => {
      return this.tagRepository.delete(id);
    });

    handle('tag:link', async (_event, { videoId, tagId }) => {
      return this.tagRepository.tagVideo(videoId, tagId);
    });

    handle('tag:unlink', async (_event, { videoId, tagId }) => {
      return this.tagRepository.untagVideo(videoId, tagId);
    });

    handle('tag:bulk', async (_event, { videoIds, tagNames }) => {
      const active = await this.profileRepository.getActive();
      if (!active) return { success: false };
      return this.tagRepository.tagVideosBulk(active.id, videoIds, tagNames);
    });

    handle('db:backup', async () => {
      if (!mainWindow) return { success: false, error: 'No active window' };
      const result = await dialog.showSaveDialog(mainWindow, {
        title: 'Backup Database',
        defaultPath: 'localflix-backup.db',
        filters: [{ name: 'SQLite Database', extensions: ['db'] }],
      });
      if (result.canceled || !result.filePath) return { success: false, canceled: true };

      snapshot(databaseFile,result.filePath);
      return { success: true };
    });

    handle('db:restore', async () => {
      if (!mainWindow) return { success: false, error: 'No active window' };
      const result = await dialog.showOpenDialog(mainWindow, {
        title: 'Restore Database Backup',
        filters: [{ name: 'SQLite Database', extensions: ['db'] }],
        properties: ['openFile'],
      });
      if (result.canceled || result.filePaths.length === 0) return { success: false, canceled: true };

      await ScanPipelineEngine.getInstance().cancelAndWait();
      await this.watcherService.stopAll();
      await prisma.$disconnect();
      try { restoreStorage(databaseFile,result.filePaths[0],schemaFile); }
      finally { await prisma.$connect(); await this.watcherService.restore(); }
      mainWindow.reload();
      return { success: true };
    });

    handle('playlist:add-videos', async (_event, { playlistId, videoIds }: { playlistId: string; videoIds: string[] }) => {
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

    handle('media:select-files', async () => {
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
        for(const file of result.filePaths) if(isMedia(file))this.pickedFiles.add(file);
        return result.filePaths.filter(isMedia);
      } catch (err) {
        console.error('[VideoController] media:select-files FAILED:', err);
        return null;
      }
    });

    handle('media:import-file-records', async (_event, filePaths: string[]) => {
      try {
        const active = await this.profileRepository.getActive();
        if (!active) throw new Error('No active profile found');
        
        const importedVideos = [];
        for (const filePath of filePaths) {
          if(!this.pickedFiles.has(filePath)||!isMedia(filePath))continue;
          try {
            const stats = await fs.promises.stat(filePath);
            const filename = path.basename(filePath);
            const ext = path.extname(filename).toLowerCase();
            const title = path.basename(filename, ext);
            
            const meta = await this.metadataService.extractMetadata(filePath);
            
            const mediaType = MediaClassifier.classify(filePath, {
              title: meta?.tagTitle || title,
              duration: meta?.duration,
              artist: meta?.artist,
              album: meta?.album,
              genre: meta?.genre,
            });
            const existing = await prisma.video.findUnique({
              where: { profileId_filePath: { profileId: active.id, filePath } },
              select: { isManualType: true, mediaType: true },
            });
            const resolvedType = existing?.isManualType ? existing.mediaType : mediaType;

            const video = await prisma.video.upsert({
              where: {
                profileId_filePath: { profileId: active.id, filePath },
              },
              update: {
                title: meta?.tagTitle || title,
                mediaType: resolvedType,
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

    handle('media:verify-files', async (_event, videoIds: string[]) => {
      try {
        const status: Record<string, boolean> = {};
        const active=await this.profileRepository.getActive();
        if(!active || !Array.isArray(videoIds))return status;
        return availability(active.id,videoIds);
      } catch (err) {
        console.error('[VideoController] media:verify-files FAILED:', err);
        return {};
      }
    });

    handle('app:reset', async () => {
      backupBeforeChange(databaseFile);
      const active = await this.profileRepository.getActive();
      await prisma.$transaction([prisma.settings.deleteMany({where:{id:'global_settings'}}),
        prisma.settings.create({data:{activeProfileId:active?.id}})]);
      return { success: true };
    });

    // ==========================================
    // Phase 6 Intelligence IPC Handlers
    // ==========================================
    handle('duplicates:scan', async () => {
      const active = await this.profileRepository.getActive();
      return duplicateDetectorService.scanDuplicates(active?.id);
    });

    handle('duplicates:get', async () => {
      const active = await this.profileRepository.getActive();
      return duplicateDetectorService.scanDuplicates(active?.id);
    });

    handle('duplicates:action', async (_event, payload) => {
      return duplicateDetectorService.resolveDuplicateAction(payload);
    });

    handle('collections:get-auto', async () => {
      const active = await this.profileRepository.getActive();
      if(!active)return [];
      return autoCollectionsService.getAutoCollections(active.id,describeProfile(active).kind);
    });

    handle('course:get-all', async () => {
      const active = await this.profileRepository.getActive();
      return active&&describeProfile(active).kind==='study'?courseDetectorService.getCourses(active.id):[];
    });

    handle('folder-health:check-all', async () => {
      const active = await this.profileRepository.getActive();
      return folderHealthService.checkFolderHealth(active?.id);
    });

    handle('folder-health:relocate', async (_event, payload: { folderId: string; newFolderPath: string }) => {
      return folderHealthService.relocateFolder(payload.folderId, await this.approvedFolder(payload.newFolderPath));
    });

    handle('missing-files:scan', async () => {
      const active = await this.profileRepository.getActive();
      return missingFileRecoveryService.scanMissingFiles(active?.id);
    });

    handle('missing-files:relink', async (_event, payload: { videoId: string; newFilePath: string }) => {
      const profile=await this.profileRepository.getActive();
      if(!isMedia(payload.newFilePath)||(!this.pickedFiles.has(payload.newFilePath)&&!profile?.folders.some(f=>{
        const relative=path.relative(f.path,payload.newFilePath);
        return !relative.startsWith('..')&&!path.isAbsolute(relative);
      })))throw new Error('Choose a file in the library');
      return missingFileRecoveryService.relinkMissingFile(payload);
    });

    handle('health-scanner:diagnose', async () => {
      const active = await this.profileRepository.getActive();
      return libraryHealthScannerService.runHealthDiagnostics(active?.id);
    });

    handle('health-scanner:repair', async (_event, payload: { issueIds: string[]; action: string }) => {
      return libraryHealthScannerService.executeRepairAction(await currentProfile(),payload);
    });

    handle('analytics:get-library-dashboard', async () => {
      const active = await this.profileRepository.getActive();
      if(!active)throw Error('Select a profile');
      return libraryAnalyticsService.getDashboardAnalytics(active.id,describeProfile(active).kind);
    });

    handle('playback:notify-state', async (_event, payload: { isPlaying: boolean }) => {
      ThumbnailService.setPlaybackActive(Boolean(payload.isPlaying));
      return { success: true };
    });

    handle('devhub:get-data', async () => {
      return this.devHubLogger.getFullDeveloperHubData();
    });

    handle('devhub:log-change', async (_event, payload: unknown) => {
      return this.devHubLogger.logChange(payload as Parameters<DeveloperHubAutoLoggerService['logChange']>[0]);
    });

    handle('devhub:rebuild-docs', async () => {
      return this.devHubLogger.rebuildDocs();
    });

    // Phase 7 Universal Search IPC Handlers
    handle('search:universal-query', async (_event, query: string) => {
      const active = await this.profileRepository.getActive();
      if(!active)throw Error('Select a profile');
      return searchIndex(active.id,catalogRevision()).executeSearch(query, active.id,describeProfile(active).kind);
    });

    handle('search:get-suggestions', async (_event, prefix: string) => {
      const id=await currentProfile();
      return searchIndex(id,catalogRevision()).suggestions(prefix,id);
    });

    handle('search:get-history', async () => {
      return (await searchForProfile()).getSearchHistory();
    });

    handle('search:add-history', async (_event, payload: { query: string; count?: number; latencyMs?: number }) => {
      return (await searchForProfile()).addSearchQuery(payload.query, payload.count, payload.latencyMs);
    });

    handle('search:pin-query', async (_event, payload: { id: string; isPinned: boolean }) => {
      return (await searchForProfile()).pinQuery(payload.id, payload.isPinned);
    });

    handle('search:delete-history', async (_event, id: string) => {
      return (await searchForProfile()).deleteSearchItem(id);
    });

    handle('search:clear-history', async () => {
      return (await searchForProfile()).clearSearchHistory();
    });

    handle('search:export-history', async () => {
      return (await searchForProfile()).exportSearchHistory();
    });

    handle('search:import-history', async (_event, jsonContent: string) => {
      return (await searchForProfile()).importSearchHistory(jsonContent);
    });

    handle('search:get-analytics', async () => {
      return (await searchForProfile()).getAnalytics();
    });

    handle('search:rebuild-index', async () => {
      const active = await this.profileRepository.getActive();
      if(!active)throw Error('Select a profile');
      return searchIndex(active.id,catalogRevision()).buildSearchIndex(active.id,describeProfile(active).kind);
    });

    const ownedRecords=async <T extends {videoId:string}>(records:T[])=>{
      if(!records.length)return [];
      const profileId=await currentProfile();
      const ids=new Set((await prisma.video.findMany({where:{profileId},select:{id:true}})).map(v=>v.id));
      return records.filter(r=>ids.has(r.videoId));
    };
    handle('player:edit-bookmark',async(_event,id:string,title:string,description:string)=>{
      const saved=playerNotesBookmarksService.getBookmarks().find(b=>b.id===id);
      if(!saved)throw Error('Unknown bookmark');
      await ownedVideo(saved.videoId);
      return playerNotesBookmarksService.editBookmark(id,title,description);
    });

    handle('player:get-bookmarks', async (_event, videoId?: string) => {
      return ownedRecords(playerNotesBookmarksService.getBookmarks(videoId));
    });

    handle('player:add-bookmark', async (_event, record: NewBookmark) => {
      const v=await ownedVideo(record.videoId); return playerNotesBookmarksService.addBookmark({...record,profileId:v.profileId});
    });

    handle('player:delete-bookmark', async (_event, id: string) => {
      const old=playerNotesBookmarksService.getBookmarks().find(n=>n.id===id);
      if(!old)return false;
      await ownedVideo(old.videoId);
      return playerNotesBookmarksService.deleteBookmark(id);
    });

    handle('player:get-notes', async (_event, videoId?: string) => {
      return ownedRecords(playerNotesBookmarksService.getNotes(videoId));
    });

    handle('player:add-note', async (_event, record: NewNote) => {
      const v=await ownedVideo(record.videoId); return playerNotesBookmarksService.addNote({...record,profileId:v.profileId});
    });

    handle('player:update-note', async (_event, payload: { id: string; updates: NoteUpdate }) => {
      const old=playerNotesBookmarksService.getNotes().find(n=>n.id===payload.id);
      if(!old)return null;
      const v=await ownedVideo(old.videoId);
      return playerNotesBookmarksService.updateNote(payload.id,{...payload.updates,id:old.id,videoId:v.id,profileId:v.profileId} as NoteUpdate);
    });

    handle('player:delete-note', async (_event, id: string) => {
      const old=playerNotesBookmarksService.getNotes().find(n=>n.id===id);
      if(!old)return false;
      await ownedVideo(old.videoId);
      return playerNotesBookmarksService.deleteNote(id);
    });

    handle('player:get-video-settings', async (_event, videoId: string) => {
      await ownedVideo(videoId); return playerNotesBookmarksService.getVideoSettings(videoId);
    });

    handle('player:save-video-settings', async (_event, payload: VideoSettingsUpdate) => {
      await ownedVideo(payload.videoId); return playerNotesBookmarksService.saveVideoSettings(payload.videoId, payload.settings);
    });

    handle('player:save-screenshot', async (_event, payload: { videoId: string; dataUrl: string }) => {
      await ownedVideo(payload.videoId); return playerNotesBookmarksService.saveScreenshot(payload.videoId, payload.dataUrl);
    });
  }
}
