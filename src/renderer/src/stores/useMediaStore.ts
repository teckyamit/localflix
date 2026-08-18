import { create } from 'zustand';

export interface MediaItem {
  id: string;
  filePath: string;
  fileName: string;
  fileSize: number;
  title: string;
  mediaType: 'MOVIE' | 'TV_SHOW' | 'MUSIC' | 'MUSIC_VIDEO' | 'HOME_VIDEO' | 'OTHER_VIDEO';
  isManualType?: boolean;
  type: 'MOVIE' | 'EPISODE' | 'ANIME' | 'MUSIC_VIDEO' | 'DOCUMENTARY' | 'STANDUP' | 'MUSIC';
  artist?: string | null;
  album?: string | null;
  genre?: string | null;
  year?: number | null;
  description?: string | null;
  duration?: number;
  width?: number;
  height?: number;
  codec?: string | null;
  resolution?: string | null;
  folder?: string;
  posterPath?: string;
  backdropPath?: string;
  season?: number;
  episode?: number;
  seriesId?: string;
  createdAt?: string;
  updatedAt?: string;
  favorites?: { createdAt: string } | null;
  watchHistory?: {
    lastPosition: number;
    completed: boolean;
    lastWatched: string;
    playCount?: number;
    duration?: number;
  } | null;
  tags?: { tag: { id: string; name: string } }[];
}

export interface Playlist {
  id: string;
  name: string;
  description?: string;
  coverImage?: string;
  isPinned: boolean;
  isFavorite: boolean;
  videos?: { video: MediaItem; order: number }[];
  createdAt?: string;
  updatedAt?: string;
}

interface DbWatchHistory {
  lastPosition: number;
  completed: boolean;
  lastWatched: string;
  playCount?: number;
  duration?: number;
}

interface DbVideo {
  id: string;
  title: string;
  filePath: string;
  folder: string;
  mediaType: string;
  artist: string | null;
  album: string | null;
  genre: string | null;
  year: number | null;
  duration: number;
  size: number;
  thumbnail: string | null;
  resolution: string | null;
  codec: string | null;
  createdAt: string;
  updatedAt: string;
  favorites: { createdAt: string } | null;
  watchHistory: DbWatchHistory | null;
  tags?: { tag: { id: string; name: string } }[];
}

export interface Folder {
  id: string;
  path: string;
  name: string;
  dateAdded: string;
  lastScan?: string | null;
  status: string; // IDLE, SCANNING, COMPLETED, ERROR
  totalFiles: number;
  totalSize: number;
  thumbnailCount: number;
  watcherEnabled: boolean;
  createdAt: string;
  updatedAt: string;
}

interface ElectronApi {
  ping: () => Promise<string>;
  selectFolder: () => Promise<string | null>;
  validateFolder: (path: string) => Promise<{ valid: boolean; error?: string }>;
  scanFolder: (path: string) => Promise<{ success: boolean; count: number; error?: string }>;
  getLibrary: () => Promise<DbVideo[]>;
  getProgress: (mediaItemId: string) => Promise<{ lastPosition: number; completed: boolean } | null>;
  saveProgress: (mediaItemId: string, currentTime: number, duration: number) => Promise<unknown>;
  getThumbnail?: (videoId: string, filePath: string) => Promise<string | null>;
  openFileLocation?: (filePath: string) => Promise<boolean>;
  toggleFavorite: (videoId: string) => Promise<boolean>;
  updateMediaType?: (payload: { id: string; mediaType: string }) => Promise<unknown>;

  // Profile APIs
  getProfiles?: () => Promise<unknown[]>;
  getActiveProfile?: () => Promise<unknown>;
  createProfile?: (payload: { name: string; avatar?: string; isDefault?: boolean; folderIds?: string[] }) => Promise<unknown>;
  updateProfile?: (payload: { id: string; name?: string; avatar?: string; isDefault?: boolean; folderIds?: string[] }) => Promise<unknown>;
  deleteProfile?: (id: string) => Promise<unknown>;
  setActiveProfile?: (id: string) => Promise<unknown>;
  setDefaultProfile?: (id: string) => Promise<unknown>;
  getPlaylists: () => Promise<Playlist[]>;
  getPlaylistById: (id: string) => Promise<Playlist | null>;
  createPlaylist: (payload: { name: string; description?: string }) => Promise<unknown>;
  addVideoToPlaylist: (payload: { playlistId: string; videoId: string }) => Promise<unknown>;
  addVideosToPlaylist: (payload: { playlistId: string; videoIds: string[] }) => Promise<{ success: boolean }>;
  selectFiles: () => Promise<string[] | null>;
  importFileRecords: (filePaths: string[]) => Promise<any[]>;
  verifyFiles?: (videoIds: string[]) => Promise<Record<string, boolean>>;
  removeVideoFromPlaylist: (payload: { playlistId: string; videoId: string }) => Promise<unknown>;
  renamePlaylist: (payload: { id: string; name: string; description?: string }) => Promise<unknown>;
  deletePlaylist: (id: string) => Promise<unknown>;
  duplicatePlaylist: (id: string) => Promise<unknown>;
  togglePlaylistPin: (id: string) => Promise<unknown>;
  togglePlaylistFavorite: (id: string) => Promise<unknown>;
  updatePlaylistOrder: (payload: { playlistId: string; videoOrders: { videoId: string; order: number }[] }) => Promise<unknown>;
  exportPlaylist: (id: string) => Promise<{ success: boolean; error?: string; canceled?: boolean }>;
  importPlaylist: () => Promise<{ success: boolean; playlistId?: string; error?: string; canceled?: boolean }>;
  
  getFolders: () => Promise<Folder[]>;
  createFolder: (path: string) => Promise<Folder>;
  deleteFolder: (payload: { id: string; forceCancelActiveScan?: boolean } | string) => Promise<{ success: boolean; requiresScanPrompt?: boolean; error?: string }>;
  toggleFolderWatcher: (id: string, enabled: boolean) => Promise<{ success: boolean }>;
  rescanFolder: (id: string) => Promise<{ success: boolean }>;

  getTags: () => Promise<{ id: string; name: string; videos?: unknown[] }[]>;
  createTag: (name: string) => Promise<unknown>;
  deleteTag: (id: string) => Promise<unknown>;

  // Phase 6 Intelligence APIs
  scanDuplicates?: () => Promise<any[]>;
  getDuplicates?: () => Promise<any[]>;
  resolveDuplicateAction?: (payload: any) => Promise<{ success: boolean; message?: string }>;
  getAutoCollections?: () => Promise<any[]>;
  getCourses?: () => Promise<any[]>;
  checkFolderHealth?: () => Promise<any[]>;
  relocateFolder?: (payload: { folderId: string; newFolderPath: string }) => Promise<{ success: boolean; message: string }>;
  scanMissingFiles?: () => Promise<any[]>;
  relinkMissingFile?: (payload: { videoId: string; newFilePath: string }) => Promise<{ success: boolean; message: string }>;
  runHealthDiagnostics?: () => Promise<any>;
  executeHealthRepair?: (payload: { issueIds: string[]; action: string }) => Promise<{ success: boolean; repairedCount: number }>;
  getLibraryAnalytics?: () => Promise<any>;
  notifyPlaybackState?: (isPlaying: boolean) => Promise<unknown>;
  getDeveloperHubData?: () => Promise<any>;
  logDeveloperHubChange?: (payload: any) => Promise<any>;
  rebuildDeveloperHubDocs?: () => Promise<any>;

  // Phase 7 Universal Search
  universalSearch?: (query: string) => Promise<any>;
  getSearchSuggestions?: (prefix: string) => Promise<string[]>;
  getSearchHistory?: () => Promise<any[]>;
  addSearchHistory?: (payload: { query: string; count?: number; latencyMs?: number }) => Promise<any>;
  pinSearchQuery?: (payload: { id: string; isPinned: boolean }) => Promise<boolean>;
  deleteSearchHistoryItem?: (id: string) => Promise<boolean>;
  clearSearchHistory?: (id?: string) => Promise<boolean>;
  exportSearchHistory?: () => Promise<string>;
  importSearchHistory?: (jsonContent: string) => Promise<boolean>;
  getSearchAnalytics?: () => Promise<any>;
  rebuildSearchIndex?: () => Promise<{ indexedCount: number; buildTimeMs: number }>;

  // Phase 8 Professional Player
  getPlayerBookmarks?: (videoId?: string) => Promise<any[]>;
  addPlayerBookmark?: (record: any) => Promise<any>;
  deletePlayerBookmark?: (id: string) => Promise<boolean>;
  getPlayerNotes?: (videoId?: string) => Promise<any[]>;
  addPlayerNote?: (record: any) => Promise<any>;
  updatePlayerNote?: (payload: { id: string; updates: any }) => Promise<any>;
  deletePlayerNote?: (id: string) => Promise<boolean>;
  getVideoSettings?: (videoId: string) => Promise<any>;
  saveVideoSettings?: (payload: { videoId: string; settings: any }) => Promise<any>;
  saveVideoScreenshot?: (payload: { videoId: string; dataUrl: string }) => Promise<string | null>;

  linkTag: (payload: { videoId: string; tagId: string }) => Promise<unknown>;
  unlinkTag: (payload: { videoId: string; tagId: string }) => Promise<unknown>;
  bulkTag: (payload: { videoIds: string[]; tagNames: string[] }) => Promise<unknown>;
  
  backupDatabase: () => Promise<{ success: boolean; canceled?: boolean; error?: string }>;
  restoreDatabase: () => Promise<{ success: boolean; canceled?: boolean; error?: string }>;
  resetApplication: () => Promise<{ success: boolean; error?: string }>;

  getSettings: () => Promise<{
    id: string;
    theme: string;
    language: string;
    playbackSpeed: number;
    volume: number;
    shuffle: boolean;
    repeat: boolean;
    onboardingCompleted: boolean;
    onboardingStep: number;
    onboardingSkipped: boolean;
    dontShowQuickStart?: boolean;
    tooltipsEnabled: boolean;
    autoScan: boolean;
    startupScan: boolean;
    continueWatchingEnabled: boolean;
    accentColor: string;
    thumbnailSize: string;
    gridSize: string;
    developerMode?: boolean;
    autoPlayNext?: boolean;
    hardwareAcceleration?: boolean;
    [key: string]: any;
  }>;
  updateSettings: (data: Partial<{
    theme: string;
    language: string;
    playbackSpeed: number;
    volume: number;
    shuffle: boolean;
    repeat: boolean;
    onboardingCompleted: boolean;
    onboardingStep: number;
    onboardingSkipped: boolean;
    dontShowQuickStart?: boolean;
    tooltipsEnabled: boolean;
    autoScan: boolean;
    startupScan: boolean;
    continueWatchingEnabled: boolean;
    accentColor: string;
    thumbnailSize: string;
    gridSize: string;
    developerMode?: boolean;
    autoPlayNext?: boolean;
    hardwareAcceleration?: boolean;
    [key: string]: any;
  }>) => Promise<unknown>;
  setStartup?: (enabled: boolean) => Promise<{ success: boolean; error?: string }>;

  pauseScan?: () => Promise<{ success: boolean }>;
  resumeScan?: () => Promise<{ success: boolean }>;
  cancelScan?: () => Promise<{ success: boolean }>;
  getScanStatus?: () => Promise<any>;
  skipCurrentFile?: () => Promise<{ success: boolean }>;
  forceRescan?: (folderPath?: string) => Promise<{ success: boolean }>;
  rebuildMetadata?: (folderPath?: string) => Promise<{ success: boolean }>;
  rebuildThumbnails?: (folderPath?: string) => Promise<{ success: boolean }>;
  retryFailed?: () => Promise<{ success: boolean }>;
  undoRemoveFolder?: (id: string) => Promise<{ success: boolean; error?: string }>;
  onScanProgress: (callback: (progress: any) => void) => () => void;
  onScanCompleted: (callback: (info: { folderId?: string; folderPath?: string; count: number }) => void) => () => void;
  onBatchCommitted?: (callback: (info: { count: number }) => void) => () => void;
  onRemovalProgress?: (callback: (payload: any) => void) => () => void;
}

declare global {
  interface Window {
    api: ElectronApi;
  }
}

export type PipelineUIState =
  | 'IDLE'
  | 'QUEUED'
  | 'PREPARING'
  | 'DISCOVERING'
  | 'SCANNING'
  | 'EXTRACTING_METADATA'
  | 'GENERATING_THUMBNAILS'
  | 'UPDATING_DATABASE'
  | 'FINALIZING'
  | 'WATCHING_FOLDER'
  | 'COMPLETED'
  | 'PAUSED'
  | 'CANCELLED'
  | 'FAILED'
  | 'RETRYING';

export interface DetailedScanProgress {
  sessionId?: string;
  status?: PipelineUIState;
  current: number;
  total: number;
  file?: string;
  foldersScanned?: number;
  videosFound?: number;
  metadataProcessed?: number;
  thumbnailsGenerated?: number;
  dbWritesCount?: number;
  startTime?: number;
  elapsedMs?: number;
  estimatedRemainingMs?: number;
  itemsPerMinute?: number;
  workerStatus?: {
    metadataActive: number;
    metadataMax: number;
    thumbnailActive: number;
    thumbnailMax: number;
  };
  stallInfo?: {
    filePath: string;
    elapsedMs: number;
    isStalled30s: boolean;
    isExceeded2m: boolean;
  } | null;
  failedCount?: number;
  error?: string;
  finalSummary?: any | null;
  isPerformanceMode?: boolean;
  eventLoopLagMs?: number;
}

interface MediaState {
  libraryFolders: Folder[];
  mediaItems: MediaItem[];
  playlists: Playlist[];
  tags: { id: string; name: string; videos?: unknown[] }[];
  selectedMediaItem: MediaItem | null;
  selectedPlaylistId: string | null;
  isScanning: boolean;
  scanProgress: DetailedScanProgress;
  isDashboardOpen: boolean;
  removalProgressInfo: any | null;
  setRemovalProgressInfo: (info: any | null) => void;
  setIsDashboardOpen: (open: boolean) => void;
  setSelectedPlaylistId: (id: string | null) => void;
  fetchLibrary: () => Promise<void>;
  fetchFolders: () => Promise<void>;
  fetchPlaylists: () => Promise<void>;
  fetchTags: () => Promise<void>;
  addFolder: (path: string) => Promise<void>;
  removeFolder: (id: string) => Promise<{ success: boolean; requiresScanPrompt?: boolean; error?: string }>;
  removeFolderSafely: (id: string, forceCancelActiveScan?: boolean) => Promise<{ success: boolean; requiresScanPrompt?: boolean; error?: string }>;
  undoRemoveFolder: (id: string) => Promise<{ success: boolean }>;
  toggleFolderWatcher: (id: string, enabled: boolean) => Promise<void>;
  rescanFolder: (id: string) => Promise<{ success: boolean; count?: number; error?: string }>;
  setSelectedMediaItem: (item: MediaItem | null) => void;
  triggerScan: (path: string) => Promise<{ success: boolean; count?: number; error?: string }>;
  pauseScan: () => Promise<void>;
  resumeScan: () => Promise<void>;
  cancelScan: () => Promise<void>;
  skipCurrentFile: () => Promise<void>;
  forceRescan: (folderPath?: string) => Promise<void>;
  rebuildMetadata: (folderPath?: string) => Promise<void>;
  rebuildThumbnails: (folderPath?: string) => Promise<void>;
  retryFailed: () => Promise<void>;
  toggleFavorite: (videoId: string) => Promise<void>;
  createPlaylist: (name: string, description?: string) => Promise<void>;
  addVideoToPlaylist: (playlistId: string, videoId: string) => Promise<void>;
  addVideosToPlaylist: (playlistId: string, videoIds: string[]) => Promise<void>;
  removeVideoFromPlaylist: (playlistId: string, videoId: string) => Promise<void>;
  renamePlaylist: (id: string, name: string, description?: string) => Promise<void>;
  deletePlaylist: (id: string) => Promise<void>;
  duplicatePlaylist: (id: string) => Promise<void>;
  togglePlaylistPin: (id: string) => Promise<void>;
  togglePlaylistFavorite: (id: string) => Promise<void>;
  updatePlaylistOrder: (playlistId: string, videoOrders: { videoId: string; order: number }[]) => Promise<void>;
  exportPlaylist: (id: string) => Promise<void>;
  importPlaylist: () => Promise<string | null>;
  
  createTag: (name: string) => Promise<void>;
  deleteTag: (id: string) => Promise<void>;
  linkTag: (videoId: string, tagId: string) => Promise<void>;
  unlinkTag: (videoId: string, tagId: string) => Promise<void>;
  bulkTag: (videoIds: string[], tagNames: string[]) => Promise<void>;
  updateMediaType: (videoId: string, mediaType: 'MOVIE' | 'TV_SHOW' | 'MUSIC' | 'MUSIC_VIDEO' | 'OTHER_VIDEO') => Promise<void>;
}

export function mapDbVideoToMediaItem(dbItem: any): MediaItem {
  let watchHist = null;
  const historyArray = dbItem.watchHistory;
  const firstHistory = Array.isArray(historyArray) && historyArray.length > 0
    ? historyArray[0]
    : (historyArray && !Array.isArray(historyArray) ? historyArray as any : null);

  if (firstHistory) {
    const pos = firstHistory.lastPosition || 0;
    const dur = firstHistory.duration || dbItem.duration || 0;
    const pct = dur > 0 ? (pos / dur) * 100 : 0;
    const rem = dur > 0 ? (dur - pos) : 999999;
    const isComp = dur > 0 && (pct >= 95 || rem <= 60);

    watchHist = {
      lastPosition: pos,
      duration: dur,
      completed: isComp,
      lastWatched: firstHistory.lastWatched
        ? new Date(firstHistory.lastWatched).toISOString()
        : new Date().toISOString(),
      playCount: firstHistory.playCount || 1,
    };
  }

  const favoriteArray = dbItem.favorites;
  const isFavorite = Array.isArray(favoriteArray) && favoriteArray.length > 0;
  const favObj = isFavorite 
    ? { createdAt: new Date(favoriteArray[0].createdAt).toISOString() } 
    : (favoriteArray && !Array.isArray(favoriteArray) ? favoriteArray as any : null);

  // Trust the backend mediaType as single source of truth
  const mediaTypeVal = dbItem.mediaType || 'MOVIE';

  // Map backend mediaType to legacy display type for backward compatibility
  let itemType: 'MOVIE' | 'EPISODE' | 'ANIME' | 'MUSIC_VIDEO' | 'DOCUMENTARY' | 'STANDUP' | 'MUSIC' = 'MOVIE';
  if (mediaTypeVal === 'MUSIC') {
    itemType = 'MUSIC';
  } else if (mediaTypeVal === 'TV_SHOW') {
    itemType = 'EPISODE';
  } else if (mediaTypeVal === 'MUSIC_VIDEO') {
    itemType = 'MUSIC_VIDEO';
  }

  // Extract season/episode numbers from filename (display only, does NOT change mediaType)
  let season: number | undefined = undefined;
  let episode: number | undefined = undefined;
  const nameToTest = dbItem.title || dbItem.filePath || '';

  if (mediaTypeVal === 'TV_SHOW' || itemType === 'EPISODE') {
    const tvShowMatch = nameToTest.match(/\bS(\d{1,2})E(\d{1,2})\b/i);
    if (tvShowMatch) {
      season = parseInt(tvShowMatch[1], 10);
      episode = parseInt(tvShowMatch[2], 10);
    } else {
      const seasonOnlyMatch = nameToTest.match(/\bSeason\s*(\d{1,2})\b/i);
      const episodeOnlyMatch = nameToTest.match(/\bEp(?:isode)?\s*(\d{1,2})\b/i);
      if (seasonOnlyMatch) season = parseInt(seasonOnlyMatch[1], 10);
      if (episodeOnlyMatch) episode = parseInt(episodeOnlyMatch[1], 10);
    }
  }

  return {
    ...dbItem,
    fileName: dbItem.filePath.split('\\').pop() || dbItem.filePath.split('/').pop() || '',
    fileSize: dbItem.size,
    mediaType: mediaTypeVal,
    type: itemType,
    artist: dbItem.artist || null,
    album: dbItem.album || null,
    genre: dbItem.genre || null,
    year: dbItem.year || null,
    season,
    episode,
    posterPath: dbItem.thumbnail || undefined,
    resolution: dbItem.resolution,
    createdAt: dbItem.createdAt ? new Date(dbItem.createdAt).toISOString() : undefined,
    updatedAt: dbItem.updatedAt ? new Date(dbItem.updatedAt).toISOString() : undefined,
    favorites: favObj,
    watchHistory: watchHist,
    tags: dbItem.tags || []
  };
}

const isApiAvailable = () => typeof window !== 'undefined' && typeof window.api !== 'undefined';

export const useMediaStore = create<MediaState>((set, get) => ({
  libraryFolders: [],
  mediaItems: [],
  playlists: [],
  tags: [],
  selectedMediaItem: null,
  selectedPlaylistId: typeof localStorage !== 'undefined' ? localStorage.getItem('selected-playlist-id') : null,
  isScanning: false,
  scanProgress: { current: 0, total: 0 },
  setSelectedPlaylistId: (id: string | null) => {
    if (typeof localStorage !== 'undefined') {
      if (id) {
        localStorage.setItem('selected-playlist-id', id);
      } else {
        localStorage.removeItem('selected-playlist-id');
      }
    }
    set({ selectedPlaylistId: id });
  },
  
  fetchLibrary: async () => {
    console.log('[MediaStore] fetchLibrary — requesting library from main process...');
    if (isApiAvailable()) {
      try {
        const rawItems = await window.api.getLibrary();
        console.log(`[MediaStore] fetchLibrary — received ${rawItems.length} raw record(s) from DB`);
        const mappedItems: MediaItem[] = rawItems.map(mapDbVideoToMediaItem);
        set({ mediaItems: mappedItems });
        console.log(`[MediaStore] fetchLibrary ✓ — UI updated with ${mappedItems.length} item(s)`);
      } catch (err) {
        console.error('[MediaStore] fetchLibrary FAILED:', err);
        set({ mediaItems: [] });
      }
    } else {
      console.warn('[MediaStore] fetchLibrary — window.api not available (browser env). Setting empty library.');
      set({ mediaItems: [] });
    }
    // Also fetch folder statistics
    await get().fetchFolders();
  },

  fetchFolders: async () => {
    console.log('[MediaStore] fetchFolders — syncing folder list from DB...');
    if (isApiAvailable()) {
      try {
        const list = await window.api.getFolders();
        set({ libraryFolders: list });
        console.log(`[MediaStore] fetchFolders ✓ — ${list.length} folder(s) loaded`);
      } catch (err) {
        console.error('[MediaStore] fetchFolders FAILED:', err);
      }
    } else {
      console.warn('[MediaStore] fetchFolders — window.api not available');
    }
  },

  fetchPlaylists: async () => {
    if (isApiAvailable()) {
      try {
        const list = await window.api.getPlaylists();
        const mappedPlaylists = list.map((p) => {
          if (p.videos) {
            return {
              ...p,
              videos: p.videos
                .filter((pv) => Boolean(pv.video))
                .map((pv) => ({
                  ...pv,
                  video: mapDbVideoToMediaItem(pv.video!)
                }))
            };
          }
          return p;
        });
        set({ playlists: mappedPlaylists });
      } catch {
        set({ playlists: [] });
      }
    } else {
      set({ playlists: [] });
    }
  },

  fetchTags: async () => {
    if (isApiAvailable()) {
      try {
        const list = await window.api.getTags();
        set({ tags: list });
      } catch (err) {
        console.error('Failed to fetch tags:', err);
      }
    }
  },

  addFolder: async (path: string) => {
    if (!path || !path.trim()) return;
    const cleanPath = path.trim();
    console.log(`[MediaStore] addFolder — registering folder: ${cleanPath}`);
    if (isApiAvailable()) {
      try {
        const folder = await window.api.createFolder(cleanPath);
        console.log(`[MediaStore] addFolder — folder record created/found (id=${folder.id})`);
        set((state) => {
          if (state.libraryFolders.some((f) => f.path === cleanPath)) return state;
          return { libraryFolders: [...state.libraryFolders, folder] };
        });
        // Automatically start scanning the new folder
        console.log(`[MediaStore] addFolder — triggering initial scan for: ${cleanPath}`);
        await get().triggerScan(cleanPath);
      } catch (err) {
        console.error('[MediaStore] addFolder FAILED:', err);
      }
    } else {
      const mockFolder: Folder = {
        id: Math.random().toString(),
        path: cleanPath,
        name: cleanPath.split('\\').pop() || cleanPath.split('/').pop() || '',
        dateAdded: new Date().toISOString(),
        status: 'IDLE',
        totalFiles: 0,
        totalSize: 0,
        thumbnailCount: 0,
        watcherEnabled: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      set((state) => ({ libraryFolders: [...state.libraryFolders, mockFolder] }));
    }
  },

  removalProgressInfo: null,
  setRemovalProgressInfo: (info: any | null) => set({ removalProgressInfo: info }),

  removeFolder: async (id: string) => {
    return get().removeFolderSafely(id, false);
  },

  removeFolderSafely: async (id: string, forceCancelActiveScan = false) => {
    console.log(`[MediaStore] removeFolderSafely — folderId=${id}, forceCancel=${forceCancelActiveScan}`);
    if (isApiAvailable()) {
      const removeListener = window.api.onRemovalProgress ? window.api.onRemovalProgress((payload) => {
        set({ removalProgressInfo: payload });
      }) : undefined;

      try {
        const res = await window.api.deleteFolder({ id, forceCancelActiveScan });
        if (res && res.requiresScanPrompt) {
          set({
            removalProgressInfo: {
              folderId: id,
              folderPath: '',
              stage: 'PROMPT_ACTIVE_SCAN',
              stepMessage: 'Active scan running',
              progressPercent: 0,
            }
          });
          return res;
        }

        if (res && res.success) {
          set((state) => ({
            libraryFolders: state.libraryFolders.filter((f) => f.id !== id),
            removalProgressInfo: null
          }));
          await get().fetchLibrary();
          await get().fetchFolders();
        } else if (res && res.error) {
          set({
            removalProgressInfo: {
              folderId: id,
              folderPath: '',
              stage: 'FAILED',
              stepMessage: res.error,
              progressPercent: 0,
              error: res.error
            }
          });
        }
        return res || { success: true };
      } catch (err) {
        console.error('[MediaStore] removeFolderSafely FAILED:', err);
        return { success: false, error: (err as Error).message };
      } finally {
        if (removeListener) removeListener();
      }
    } else {
      set((state) => ({
        libraryFolders: state.libraryFolders.filter((f) => f.id !== id)
      }));
      return { success: true };
    }
  },

  undoRemoveFolder: async (id: string) => {
    console.log(`[MediaStore] undoRemoveFolder — id=${id}`);
    if (isApiAvailable() && window.api.undoRemoveFolder) {
      try {
        const res = await window.api.undoRemoveFolder(id);
        if (res && res.success) {
          await get().fetchFolders();
          await get().fetchLibrary();
        }
        return res;
      } catch (err) {
        console.error('[MediaStore] undoRemoveFolder FAILED:', err);
        return { success: false, error: (err as Error).message };
      }
    }
    return { success: false, error: 'API not available' };
  },

  toggleFolderWatcher: async (id: string, enabled: boolean) => {
    if (isApiAvailable()) {
      try {
        await window.api.toggleFolderWatcher(id, enabled);
        await get().fetchFolders();
      } catch (err) {
        console.error('Failed to toggle folder watcher:', err);
      }
    }
  },

  rescanFolder: async (id: string) => {
    console.log(`[MediaStore] rescanFolder — requesting rescan for folder id=${id}`);
    if (isApiAvailable()) {
      try {
        // The main process now AWAITS the full scan before returning,
        // so we can reload the UI immediately with no polling delay.
        const res = await window.api.rescanFolder(id);
        if (!res.success) {
          const errMsg = (res as { success: boolean; error?: string }).error || 'Rescan failed';
          console.error(`[MediaStore] rescanFolder FAILED (id=${id}): ${errMsg}`);
          return { success: false, error: errMsg };
        }
        console.log(`[MediaStore] rescanFolder ✓ — scan committed (count=${(res as { success: boolean; count?: number }).count ?? 'n/a'}). Reloading UI...`);
        // fetchLibrary internally calls fetchFolders — only one call needed
        await get().fetchLibrary();
        const folder = get().libraryFolders.find((f) => f.id === id);
        console.log(`[MediaStore] rescanFolder — UI reload complete. Library items: ${get().mediaItems.length}`);
        return { success: true, count: folder?.totalFiles ?? 0 };
      } catch (err) {
        console.error('[MediaStore] rescanFolder FAILED (exception):', err);
        return { success: false, error: (err as Error).message };
      }
    }
    console.warn('[MediaStore] rescanFolder — window.api not available');
    return { success: false, error: 'API not available' };
  },

  setSelectedMediaItem: (item) => set({ selectedMediaItem: item }),

  isDashboardOpen: false,
  setIsDashboardOpen: (open: boolean) => set({ isDashboardOpen: open }),

  pauseScan: async () => {
    if (isApiAvailable() && window.api.pauseScan) {
      await window.api.pauseScan();
      set((state) => ({
        scanProgress: { ...state.scanProgress, status: 'PAUSED' },
      }));
    }
  },

  resumeScan: async () => {
    if (isApiAvailable() && window.api.resumeScan) {
      await window.api.resumeScan();
      set((state) => ({
        scanProgress: { ...state.scanProgress, status: 'SCANNING' },
      }));
    }
  },

  cancelScan: async () => {
    if (isApiAvailable() && window.api.cancelScan) {
      await window.api.cancelScan();
      set({ isScanning: false, scanProgress: { status: 'CANCELLED', current: 0, total: 0 } });
    }
  },

  skipCurrentFile: async () => {
    if (isApiAvailable() && window.api.skipCurrentFile) {
      await window.api.skipCurrentFile();
    }
  },

  forceRescan: async (folderPath?: string) => {
    if (isApiAvailable() && window.api.forceRescan) {
      await window.api.forceRescan(folderPath);
    }
  },

  rebuildMetadata: async (folderPath?: string) => {
    if (isApiAvailable() && window.api.rebuildMetadata) {
      await window.api.rebuildMetadata(folderPath);
    }
  },

  rebuildThumbnails: async (folderPath?: string) => {
    if (isApiAvailable() && window.api.rebuildThumbnails) {
      await window.api.rebuildThumbnails(folderPath);
    }
  },

  retryFailed: async () => {
    if (isApiAvailable() && window.api.retryFailed) {
      await window.api.retryFailed();
    }
  },

  triggerScan: async (path: string) => {
    console.log(`[MediaStore] triggerScan — starting scan for: ${path}`);
    if (isApiAvailable()) {
      set({
        isScanning: true,
        scanProgress: {
          status: 'SCANNING',
          current: 0,
          total: 100,
          foldersScanned: 0,
          videosFound: 0,
          metadataProcessed: 0,
          thumbnailsGenerated: 0,
          file: 'Initializing scan...'
        }
      });
      
      const removeProgressListener = window.api.onScanProgress((prog) => {
        set({
          isScanning: prog.status === 'SCANNING' || prog.status === 'PAUSED',
          scanProgress: prog
        });
      });

      const removeBatchListener = window.api.onBatchCommitted ? window.api.onBatchCommitted(() => {
        // Progressively reload library when a batch flushes
        get().fetchLibrary();
      }) : undefined;

      try {
        const res = await window.api.scanFolder(path);
        if (res && res.error) {
          console.error(`[MediaStore] triggerScan — main process returned error: ${res.error}`);
          throw new Error(res.error);
        }
        console.log(`[MediaStore] triggerScan ✓ — scan returned count=${res?.count ?? 'n/a'}`);
        return res || { success: true, count: 0 };
      } catch (err) {
        console.error('[MediaStore] triggerScan FAILED:', err);
        return { success: false, error: (err as Error).message };
      } finally {
        removeProgressListener();
        if (removeBatchListener) removeBatchListener();
        set({ isScanning: false });
        console.log('[MediaStore] triggerScan — reloading library from DB...');
        await get().fetchLibrary();
        await get().fetchFolders();
        console.log(`[MediaStore] triggerScan — UI reload complete. Items: ${get().mediaItems.length}`);
      }
    } else {
      set({ isScanning: true, scanProgress: { current: 0, total: 5, file: 'Starting folder watcher...' } });
      for (let i = 1; i <= 5; i++) {
        await new Promise((r) => setTimeout(r, 200));
        set({ scanProgress: { current: i, total: 5, file: `Scanning local_movie_0${i}.mp4` } });
      }
      set({ isScanning: false });
      return { success: true, count: 5 };
    }
  },

  toggleFavorite: async (videoId: string) => {
    if (isApiAvailable()) {
      try {
        const isFav = await window.api.toggleFavorite(videoId);
        set((state) => ({
          mediaItems: state.mediaItems.map((item) => {
            if (item.id === videoId) {
              return {
                ...item,
                favorites: isFav ? { createdAt: new Date().toISOString() } : null
              };
            }
            return item;
          })
        }));
      } catch (err) {
        console.error('Failed to toggle favorite status:', err);
      }
    } else {
      set((state) => ({
        mediaItems: state.mediaItems.map((item) => {
          if (item.id === videoId) {
            return {
              ...item,
              favorites: item.favorites ? null : { createdAt: new Date().toISOString() }
            };
          }
          return item;
        })
      }));
    }
  },

  createPlaylist: async (name: string, description?: string) => {
    if (isApiAvailable()) {
      try {
        const newPlaylist = await window.api.createPlaylist({ name, description }) as Playlist | null;
        await get().fetchPlaylists();
        if (newPlaylist) {
          get().setSelectedPlaylistId(newPlaylist.id);
        }
      } catch (err) {
        console.error('Failed to create playlist:', err);
      }
    } else {
      const newPlaylist: Playlist = {
        id: Math.random().toString(),
        name,
        description,
        coverImage: 'https://images.unsplash.com/photo-1536440136628-849c177e76a1?w=500',
        isPinned: false,
        isFavorite: false
      };
      set((state) => ({
        playlists: [...state.playlists, newPlaylist]
      }));
      get().setSelectedPlaylistId(newPlaylist.id);
    }
  },

  addVideoToPlaylist: async (playlistId: string, videoId: string) => {
    if (isApiAvailable()) {
      try {
        await window.api.addVideoToPlaylist({ playlistId, videoId });
        await get().fetchPlaylists();
      } catch (err) {
        console.error('Failed to append video to playlist:', err);
      }
    }
  },

  addVideosToPlaylist: async (playlistId: string, videoIds: string[]) => {
    if (isApiAvailable()) {
      try {
        await window.api.addVideosToPlaylist({ playlistId, videoIds });
        await get().fetchPlaylists();
      } catch (err) {
        console.error('Failed to append videos to playlist:', err);
      }
    }
  },

  removeVideoFromPlaylist: async (playlistId: string, videoId: string) => {
    if (isApiAvailable()) {
      try {
        await window.api.removeVideoFromPlaylist({ playlistId, videoId });
        await get().fetchPlaylists();
      } catch (err) {
        console.error('Failed to remove video from playlist:', err);
      }
    }
  },

  renamePlaylist: async (id: string, name: string, description?: string) => {
    if (isApiAvailable()) {
      try {
        await window.api.renamePlaylist({ id, name, description });
        await get().fetchPlaylists();
      } catch (err) {
        console.error('Failed to rename playlist:', err);
      }
    }
  },

  deletePlaylist: async (id: string) => {
    if (isApiAvailable()) {
      try {
        await window.api.deletePlaylist(id);
        await get().fetchPlaylists();
      } catch (err) {
        console.error('Failed to delete playlist:', err);
      }
    }
  },

  duplicatePlaylist: async (id: string) => {
    if (isApiAvailable()) {
      try {
        await window.api.duplicatePlaylist(id);
        await get().fetchPlaylists();
      } catch (err) {
        console.error('Failed to duplicate playlist:', err);
      }
    }
  },

  togglePlaylistPin: async (id: string) => {
    if (isApiAvailable()) {
      try {
        await window.api.togglePlaylistPin(id);
        await get().fetchPlaylists();
      } catch (err) {
        console.error('Failed to toggle playlist pin:', err);
      }
    }
  },

  togglePlaylistFavorite: async (id: string) => {
    if (isApiAvailable()) {
      try {
        await window.api.togglePlaylistFavorite(id);
        await get().fetchPlaylists();
      } catch (err) {
        console.error('Failed to toggle playlist favorite:', err);
      }
    }
  },

  updatePlaylistOrder: async (playlistId: string, videoOrders: { videoId: string; order: number }[]) => {
    if (isApiAvailable()) {
      try {
        await window.api.updatePlaylistOrder({ playlistId, videoOrders });
        await get().fetchPlaylists();
      } catch (err) {
        console.error('Failed to update playlist order:', err);
      }
    }
  },

  exportPlaylist: async (id: string) => {
    if (isApiAvailable()) {
      try {
        await window.api.exportPlaylist(id);
      } catch (err) {
        console.error('Failed to export playlist:', err);
      }
    }
  },

  importPlaylist: async () => {
    if (isApiAvailable()) {
      try {
        const res = await window.api.importPlaylist();
        if (res.success && res.playlistId) {
          await get().fetchPlaylists();
          return res.playlistId;
        }
      } catch (err) {
        console.error('Failed to import playlist:', err);
      }
    }
    return null;
  },

  createTag: async (name) => {
    if (isApiAvailable()) {
      try {
        await window.api.createTag(name);
        await get().fetchTags();
      } catch (err) {
        console.error('Failed to create tag:', err);
      }
    }
  },

  deleteTag: async (id) => {
    if (isApiAvailable()) {
      try {
        await window.api.deleteTag(id);
        await get().fetchTags();
        await get().fetchLibrary();
      } catch (err) {
        console.error('Failed to delete tag:', err);
      }
    }
  },

  linkTag: async (videoId, tagId) => {
    if (isApiAvailable()) {
      try {
        await window.api.linkTag({ videoId, tagId });
        await get().fetchLibrary();
        await get().fetchTags();
      } catch (err) {
        console.error('Failed to link tag:', err);
      }
    }
  },

  unlinkTag: async (videoId, tagId) => {
    if (isApiAvailable()) {
      try {
        await window.api.unlinkTag({ videoId, tagId });
        await get().fetchLibrary();
        await get().fetchTags();
      } catch (err) {
        console.error('Failed to unlink tag:', err);
      }
    }
  },

  bulkTag: async (videoIds, tagNames) => {
    if (isApiAvailable()) {
      try {
        await window.api.bulkTag({ videoIds, tagNames });
        await get().fetchLibrary();
        await get().fetchTags();
      } catch (err) {
        console.error('Failed to bulk tag videos:', err);
      }
    }
  },

  updateMediaType: async (videoId, mediaType) => {
    if (isApiAvailable() && window.api.updateMediaType) {
      try {
        await window.api.updateMediaType({ id: videoId, mediaType });
        await get().fetchLibrary();
      } catch (err) {
        console.error('Failed to update mediaType:', err);
      }
    } else {
      set((state) => ({
        mediaItems: state.mediaItems.map((item) => item.id === videoId ? { ...item, mediaType } : item)
      }));
    }
  }
}));
