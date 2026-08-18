import { contextBridge, ipcRenderer } from 'electron';
import { IPC_CHANNELS } from '../shared/ipc-channels';

console.log('==================================================');
console.log('[PRELOAD] PRELOAD STARTED');
console.log('==================================================');

try {
  contextBridge.exposeInMainWorld('api', {
    ping: () => ipcRenderer.invoke(IPC_CHANNELS.PING),
    selectFolder: () => ipcRenderer.invoke(IPC_CHANNELS.SELECT_FOLDER),
    validateFolder: (path: string) => ipcRenderer.invoke('media:validate-folder', path),
    scanFolder: (path: string) => ipcRenderer.invoke(IPC_CHANNELS.SCAN_FOLDER, path),
    getLibrary: () => ipcRenderer.invoke(IPC_CHANNELS.GET_LIBRARY),
    getVideos: () => ipcRenderer.invoke(IPC_CHANNELS.GET_LIBRARY),
    getProgress: (mediaItemId: string) => ipcRenderer.invoke(IPC_CHANNELS.GET_PROGRESS, mediaItemId),
    saveProgress: (mediaItemId: string, currentTime: number, duration: number) =>
      ipcRenderer.invoke(IPC_CHANNELS.SAVE_PROGRESS, { mediaItemId, currentTime, duration }),
    playVideo: (path: string) => ipcRenderer.invoke('video:play', path),
    getThumbnail: (videoId: string, filePath: string) => ipcRenderer.invoke('media:get-thumbnail', videoId, filePath),
    openFileLocation: (filePath: string) => ipcRenderer.invoke('media:open-location', filePath),
    updateMediaType: (payload: { id: string; mediaType: string }) => ipcRenderer.invoke('video:update-media-type', payload),

    // Profile management APIs
    getProfiles: () => ipcRenderer.invoke('profile:get-all'),
    getActiveProfile: () => ipcRenderer.invoke('profile:get-active'),
    createProfile: (payload: { name: string; avatar?: string; isDefault?: boolean; folderIds?: string[] }) => ipcRenderer.invoke('profile:create', payload),
    updateProfile: (payload: { id: string; name?: string; avatar?: string; isDefault?: boolean; folderIds?: string[] }) => ipcRenderer.invoke('profile:update', payload),
    deleteProfile: (id: string) => ipcRenderer.invoke('profile:delete', id),
    setActiveProfile: (id: string) => ipcRenderer.invoke('profile:set-active', id),
    setDefaultProfile: (id: string) => ipcRenderer.invoke('profile:set-default', id),

    // Folder target DB APIs
    getFolders: () => ipcRenderer.invoke('folder:get-all'),
    createFolder: (path: string) => ipcRenderer.invoke('folder:create', { path }),
    deleteFolder: (payload: { id: string; forceCancelActiveScan?: boolean } | string) => ipcRenderer.invoke('folder:delete', payload),
    undoRemoveFolder: (id: string) => ipcRenderer.invoke('folder:undo-delete', id),
    toggleFolderWatcher: (id: string, enabled: boolean) => ipcRenderer.invoke('folder:toggle-watcher', { id, enabled }),
    rescanFolder: (id: string) => ipcRenderer.invoke('folder:rescan', id),

    // Favorites & Playlists integrations
    toggleFavorite: (videoId: string) => ipcRenderer.invoke('media:toggle-favorite', videoId),
    getPlaylists: () => ipcRenderer.invoke('playlist:get-all'),
    getPlaylistById: (id: string) => ipcRenderer.invoke('playlist:get-by-id', id),
    createPlaylist: (payload: { name: string; description?: string }) => ipcRenderer.invoke('playlist:create', payload),
    addVideoToPlaylist: (payload: { playlistId: string; videoId: string }) => ipcRenderer.invoke('playlist:add-video', payload),
    removeVideoFromPlaylist: (payload: { playlistId: string; videoId: string }) => ipcRenderer.invoke('playlist:remove-video', payload),
    renamePlaylist: (payload: { id: string; name: string; description?: string }) => ipcRenderer.invoke('playlist:rename', payload),
    deletePlaylist: (id: string) => ipcRenderer.invoke('playlist:delete', id),
    duplicatePlaylist: (id: string) => ipcRenderer.invoke('playlist:duplicate', id),
    togglePlaylistPin: (id: string) => ipcRenderer.invoke('playlist:toggle-pin', id),
    togglePlaylistFavorite: (id: string) => ipcRenderer.invoke('playlist:toggle-favorite', id),
    updatePlaylistOrder: (payload: { playlistId: string; videoOrders: { videoId: string; order: number }[] }) => ipcRenderer.invoke('playlist:update-order', payload),
    exportPlaylist: (id: string) => ipcRenderer.invoke('playlist:export', id),
    importPlaylist: () => ipcRenderer.invoke('playlist:import'),
    addVideosToPlaylist: (payload: { playlistId: string; videoIds: string[] }) => ipcRenderer.invoke('playlist:add-videos', payload),
    selectFiles: () => ipcRenderer.invoke('media:select-files'),
    importFileRecords: (filePaths: string[]) => ipcRenderer.invoke('media:import-file-records', filePaths),
    verifyFiles: (videoIds: string[]) => ipcRenderer.invoke('media:verify-files', videoIds),

    // Tag integrations
    getTags: () => ipcRenderer.invoke('tag:get-all'),
    createTag: (name: string) => ipcRenderer.invoke('tag:create', name),
    deleteTag: (id: string) => ipcRenderer.invoke('tag:delete', id),
    linkTag: (payload: { videoId: string; tagId: string }) => ipcRenderer.invoke('tag:link', payload),
    unlinkTag: (payload: { videoId: string; tagId: string }) => ipcRenderer.invoke('tag:unlink', payload),
    bulkTag: (payload: { videoIds: string[]; tagNames: string[] }) => ipcRenderer.invoke('tag:bulk', payload),

    backupDatabase: () => ipcRenderer.invoke('db:backup'),
    restoreDatabase: () => ipcRenderer.invoke('db:restore'),
    resetApplication: () => ipcRenderer.invoke('app:reset'),

    // Settings & Onboarding bridges
    getSettings: () => ipcRenderer.invoke('settings:get'),
    updateSettings: (data: Record<string, unknown>) => ipcRenderer.invoke('settings:update', data),
    setStartup: (enabled: boolean) => ipcRenderer.invoke('settings:set-startup', enabled),

    // Background Playback Window & Tray Bridges
    hideToTray: () => ipcRenderer.invoke('app:hide-to-tray'),
    restoreWindow: () => ipcRenderer.invoke('app:restore-window'),
    exitApp: () => ipcRenderer.invoke('app:exit-app'),
    showNotification: (payload: { title: string; body: string; icon?: string }) => ipcRenderer.invoke('app:show-notification', payload),
    onCloseRequested: (callback: () => void) => {
      const listener = () => callback();
      ipcRenderer.on('app:confirm-close', listener);
      return () => ipcRenderer.removeListener('app:confirm-close', listener);
    },
    onTrayCommand: (callback: (cmd: string) => void) => {
      const listener = (_event: any, cmd: string) => callback(cmd);
      ipcRenderer.on('app:tray-command', listener);
      return () => ipcRenderer.removeListener('app:tray-command', listener);
    },

    // Scan Control Bridges
    pauseScan: () => ipcRenderer.invoke('media:scan-pause'),
    resumeScan: () => ipcRenderer.invoke('media:scan-resume'),
    cancelScan: () => ipcRenderer.invoke('media:scan-cancel'),
    getScanStatus: () => ipcRenderer.invoke('media:scan-status'),
    skipCurrentFile: () => ipcRenderer.invoke('media:scan-skip-file'),
    forceRescan: (folderPath?: string) => ipcRenderer.invoke('media:scan-force-rescan', folderPath),
    rebuildMetadata: (folderPath?: string) => ipcRenderer.invoke('media:scan-rebuild-metadata', folderPath),
    retryFailed: () => ipcRenderer.invoke('media:scan-retry-failed'),

    // Phase 6 Intelligence Bridges
    scanDuplicates: () => ipcRenderer.invoke('duplicates:scan'),
    getDuplicates: () => ipcRenderer.invoke('duplicates:get'),
    resolveDuplicateAction: (payload: any) => ipcRenderer.invoke('duplicates:action', payload),
    getAutoCollections: () => ipcRenderer.invoke('collections:get-auto'),
    getCourses: () => ipcRenderer.invoke('course:get-all'),
    checkFolderHealth: () => ipcRenderer.invoke('folder-health:check-all'),
    relocateFolder: (payload: { folderId: string; newFolderPath: string }) => ipcRenderer.invoke('folder-health:relocate', payload),
    scanMissingFiles: () => ipcRenderer.invoke('missing-files:scan'),
    relinkMissingFile: (payload: { videoId: string; newFilePath: string }) => ipcRenderer.invoke('missing-files:relink', payload),
    runHealthDiagnostics: () => ipcRenderer.invoke('health-scanner:diagnose'),
    executeHealthRepair: (payload: { issueIds: string[]; action: string }) => ipcRenderer.invoke('health-scanner:repair', payload),
    getLibraryAnalytics: () => ipcRenderer.invoke('analytics:get-library-dashboard'),
    notifyPlaybackState: (isPlaying: boolean) => ipcRenderer.invoke('playback:notify-state', { isPlaying }),

    onScanProgress: (callback: (progress: any) => void) => {
      const listener = (_event: unknown, data: any) => {
        const normalized = {
          current: data?.metadataProcessed ?? data?.current ?? 0,
          total: data?.totalFiles ?? data?.videosFound ?? data?.total ?? 0,
          file: data?.currentFile ?? data?.file ?? '',
          ...data
        };
        callback(normalized);
      };
      ipcRenderer.on('media:scan-progress', listener);
      return () => {
        ipcRenderer.removeListener('media:scan-progress', listener);
      };
    },

    onScanCompleted: (callback: (info: { folderId?: string; folderPath?: string; count: number }) => void) => {
      const listener = (_event: unknown, data: { folderId?: string; folderPath?: string; count: number }) => callback(data);
      ipcRenderer.on('scan:completed', listener);
      return () => {
        ipcRenderer.removeListener('scan:completed', listener);
      };
    },

    onBatchCommitted: (callback: (info: { count: number }) => void) => {
      const listener = (_event: unknown, data: { count: number }) => callback(data);
      ipcRenderer.on('scan:batch-committed', listener);
      return () => {
        ipcRenderer.removeListener('scan:batch-committed', listener);
      };
    },

    onRemovalProgress: (callback: (payload: any) => void) => {
      const listener = (_event: unknown, data: any) => callback(data);
      ipcRenderer.on('folder:removal-progress', listener);
      return () => {
        ipcRenderer.removeListener('folder:removal-progress', listener);
      };
    },

    // Developer Hub Automatic Documentation API
    getDeveloperHubData: () => ipcRenderer.invoke('devhub:get-data'),
    logDeveloperHubChange: (payload: any) => ipcRenderer.invoke('devhub:log-change', payload),
    rebuildDeveloperHubDocs: () => ipcRenderer.invoke('devhub:rebuild-docs'),

    // Phase 7 Universal Search API
    universalSearch: (query: string) => ipcRenderer.invoke('search:universal-query', query),
    getSearchSuggestions: (prefix: string) => ipcRenderer.invoke('search:get-suggestions', prefix),
    getSearchHistory: () => ipcRenderer.invoke('search:get-history'),
    addSearchHistory: (payload: { query: string; count?: number; latencyMs?: number }) => ipcRenderer.invoke('search:add-history', payload),
    pinSearchQuery: (payload: { id: string; isPinned: boolean }) => ipcRenderer.invoke('search:pin-query', payload),
    deleteSearchHistoryItem: (id: string) => ipcRenderer.invoke('search:delete-history', id),
    clearSearchHistory: () => ipcRenderer.invoke('search:clear-history'),
    exportSearchHistory: () => ipcRenderer.invoke('search:export-history'),
    importSearchHistory: (jsonContent: string) => ipcRenderer.invoke('search:import-history', jsonContent),
    getSearchAnalytics: () => ipcRenderer.invoke('search:get-analytics'),
    rebuildSearchIndex: () => ipcRenderer.invoke('search:rebuild-index'),

    // Phase 8 Professional Player API
    getPlayerBookmarks: (videoId?: string) => ipcRenderer.invoke('player:get-bookmarks', videoId),
    addPlayerBookmark: (record: any) => ipcRenderer.invoke('player:add-bookmark', record),
    deletePlayerBookmark: (id: string) => ipcRenderer.invoke('player:delete-bookmark', id),
    getPlayerNotes: (videoId?: string) => ipcRenderer.invoke('player:get-notes', videoId),
    addPlayerNote: (record: any) => ipcRenderer.invoke('player:add-note', record),
    updatePlayerNote: (payload: { id: string; updates: any }) => ipcRenderer.invoke('player:update-note', payload),
    deletePlayerNote: (id: string) => ipcRenderer.invoke('player:delete-note', id),
    getVideoSettings: (videoId: string) => ipcRenderer.invoke('player:get-video-settings', videoId),
    saveVideoSettings: (payload: { videoId: string; settings: any }) => ipcRenderer.invoke('player:save-video-settings', payload),
    saveVideoScreenshot: (payload: { videoId: string; dataUrl: string }) => ipcRenderer.invoke('player:save-screenshot', payload)
  });

  console.log('[PRELOAD] API EXPOSED SUCCESSFULLY');
} catch (err) {
  console.error('[PRELOAD] ContextBridge failed:', err);
}
