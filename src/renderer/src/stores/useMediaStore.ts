import type { BookmarkRecord, NewBookmark, NoteRecord, NewNote, NoteUpdate, VideoSettingsRecord, VideoSettingsUpdate, DetailedScanProgress, RemovalProgressPayload, CourseSummary, SearchHistoryItem, SearchAnalyticsData } from '../../../shared/media-contracts';
import { create } from 'zustand';

export interface MediaItem {
  folderId?:string;
  profileId?:string;
  id: string;
  filePath: string;
  fileName: string;
  fileSize: number;
  title: string;
  mediaType: 'MOVIE' | 'TV_SHOW' | 'MUSIC' | 'MUSIC_VIDEO' | 'COURSE' | 'HOME_VIDEO' | 'OTHER_VIDEO';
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
  thumbnail?: string | null;
  bitrate?: number | string | null;
  sampleRate?: string | number;
  streamUrl?: string;
  src?: string;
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

export interface LibraryTag { id: string; name: string; videos?: { videoId: string }[] }

export interface Playlist {
  courseState?:string|null;
  studySource?:{folderId:string;manualOrder:boolean;autoSync:boolean}|null;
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
  mediaType: MediaItem['mediaType'];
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
  favorites: { createdAt: string } | { createdAt: string }[] | null;
  watchHistory: DbWatchHistory | DbWatchHistory[] | null;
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
  onWorkspaceChanged:(callback:(id:string)=>void)=>()=>void;
  localArt:(id:string,role:string)=>Promise<string|null>;
  availability:()=>Promise<string[]>;
  documents:(id:string,name?:string)=>Promise<string[]>;
  studyDays:()=>Promise<Record<string,number>>;
  recordStart:(id:string,duration:number)=>Promise<MediaItem['watchHistory']>;
  recordTime:(id:string,ranges:[number,number][],seconds:number)=>Promise<void>;
  markLecture:(id:string,action:string)=>Promise<void>;
  editBookmark:(id:string,title:string,description:string)=>Promise<boolean>;
  onCloseRequested?: (callback: () => void) => () => void;
  onTrayCommand?: (callback: (command: string) => void) => () => void;
  hideToTray?: () => Promise<boolean>;
  exitApp?: () => Promise<void>;
  showNotification?: (payload: {title: string; body: string; icon?: string}) => Promise<boolean>;
  streamUrl: (
    id: string,
    options?: {
      compat?: boolean;
      start?: number;
      forceTranscode?: boolean;
      audioIndex?: number;
      allowHevc?: boolean;
    }
  ) => string;
  probePlayback?: (
    id: string,
    optionsOrForceTranscode?: boolean | { forceTranscode?: boolean; audioIndex?: number; allowHevc?: boolean }
  ) => Promise<{
    container: string;
    videoCodec: string | null;
    videoProfile?: string;
    videoPixFmt?: string;
    videoStartTime?: number;
    audioCodec: string | null;
    audioStreams?: Array<{
      streamIndex: number;
      audioIndex: number;
      codec: string;
      profile?: string;
      codecTag?: string;
      language: string;
      title?: string;
      channels: number;
      channelLayout?: string;
      sampleRate: number;
      sampleFormat?: string;
      bitRate?: number;
      isDefault: boolean;
      isForced: boolean;
      startTime: number;
      duration: number;
      nativeSupported: boolean;
      label: string;
    }>;
    duration: number;
    hasVideo: boolean;
    hasAudio: boolean;
    mode: 'direct' | 'remux' | 'transcode';
    remuxVideo: boolean;
    remuxAudio: boolean;
    audioTranscodeOnly?: boolean;
    noAudio?: boolean;
    selectedAudioIndex?: number;
    selectedAudio?: { audioIndex: number; codec: string; language: string; label: string; nativeSupported: boolean } | null;
    reason: string;
  } | null>;
  stopCompatStream?: () => Promise<{ success: boolean }>;
  ping: () => Promise<string>;
  selectFolder: () => Promise<string | null>;
  validateFolder: (path: string) => Promise<{ valid: boolean; error?: string }>;
  scanFolder: (path: string) => Promise<{ success: boolean; count: number; error?: string }>;
  getLibrary: () => Promise<DbVideo[]>;
  getProgress: (mediaItemId: string) => Promise<{ lastPosition: number; completed: boolean } | null>;
  saveProgress: (mediaItemId: string, currentTime: number, duration: number) => Promise<{success:boolean;progress?:MediaItem['watchHistory']}>;
  getThumbnail?: (videoId: string, filePath: string, role?: string, priority?: string) => Promise<string | null>;
  getThumbnailMetrics?: () => Promise<{ cacheHits: number; regenerated: number; embeddedArt: number; failures: number; retries: number; skippedUnavailable: number; skippedNegativeCache: number }>;
  openFileLocation?: (filePath: string) => Promise<boolean>;
  toggleFavorite: (videoId: string) => Promise<boolean>;
  updateMediaType?: (payload: { id: string; mediaType: string }) => Promise<unknown>;

  // Profile APIs
  getProfiles?: () => Promise<unknown[]>;
  getActiveProfile?: () => Promise<unknown>;
  createProfile?: (payload: { kind?:'study'|'entertainment'; name: string; avatar?: string; isDefault?: boolean; folderIds?: string[] }) => Promise<unknown>;
  updateProfile?: (payload: { id: string; name?: string; avatar?: string; isDefault?: boolean; folderIds?: string[] }) => Promise<unknown>;
  deleteProfile?: (id: string) => Promise<unknown>;
  setActiveProfile?: (id: string) => Promise<unknown>;
  setDefaultProfile?: (id: string) => Promise<unknown>;
  createFolderPlaylist:(id:string)=>Promise<boolean>;
  setPlaylistSource:(id:string,action:'enable'|'disable'|'reset')=>Promise<boolean>;
  onStudyPlaylistChanged:(callback:(id:string)=>void)=>()=>void;
  getPlaylists: () => Promise<Playlist[]>;
  getPlaylistById: (id: string) => Promise<Playlist | null>;
  createPlaylist: (payload: { name: string; description?: string }) => Promise<unknown>;
  addVideoToPlaylist: (payload: { playlistId: string; videoId: string }) => Promise<unknown>;
  addVideosToPlaylist: (payload: { playlistId: string; videoIds: string[] }) => Promise<{ success: boolean }>;
  selectFiles: () => Promise<string[] | null>;
  importFileRecords: (filePaths: string[]) => Promise<{ id: string }[]>;
  verifyFiles?: (videoIds: string[]) => Promise<Record<string, boolean>>;
  removeVideoFromPlaylist: (payload: { playlistId: string; videoId: string }) => Promise<unknown>;
  renamePlaylist: (payload: { id: string; name: string; description?: string }) => Promise<unknown>;
  deletePlaylist: (id: string) => Promise<unknown>;
  duplicatePlaylist: (id: string) => Promise<unknown>;
  togglePlaylistPin: (id: string) => Promise<unknown>;
  togglePlaylistFavorite: (id: string) => Promise<unknown>;
  exportCourseReport:(playlistId:string,format:'csv'|'json',text:string)=>Promise<boolean>;
  openCourseVideo:(playlistId:string,youtube:string)=>Promise<void>;
  courseSequence:(payload:import('../../../shared/course-import').SequenceRequest)=>Promise<string|null>;
  updatePlaylistOrder: (payload: { playlistId: string; videoOrders: { videoId: string; order: number }[] }) => Promise<unknown>;
  exportPlaylist: (id: string) => Promise<{ success: boolean; error?: string; canceled?: boolean }>;
  importPlaylist: () => Promise<{ success: boolean; playlistId?: string; error?: string; canceled?: boolean }>;
  
  getFolders: () => Promise<Folder[]>;
  createFolder: (path: string) => Promise<Folder>;
  deleteFolder: (payload: { id: string; forceCancelActiveScan?: boolean } | string) => Promise<{ success: boolean; requiresScanPrompt?: boolean; error?: string }>;
  toggleFolderWatcher: (id: string, enabled: boolean) => Promise<{ success: boolean }>;
  rescanFolder: (id: string) => Promise<{ success: boolean;count?:number;error?:string }>;

  getTags: () => Promise<LibraryTag[]>;
  createTag: (name: string) => Promise<unknown>;
  deleteTag: (id: string) => Promise<unknown>;

  // Phase 6 Intelligence APIs
  scanDuplicates?: () => Promise<unknown[]>;
  getDuplicates?: () => Promise<unknown[]>;
  resolveDuplicateAction?: (payload: Record<string, unknown>) => Promise<{ success: boolean; message?: string }>;
  getAutoCollections?: () => Promise<unknown[]>;
  getCourses?: () => Promise<CourseSummary[]>;
  checkFolderHealth?: () => Promise<unknown[]>;
  relocateFolder?: (payload: { folderId: string; newFolderPath: string }) => Promise<{ success: boolean; message: string }>;
  scanMissingFiles?: () => Promise<unknown[]>;
  relinkMissingFile?: (payload: { videoId: string; newFilePath: string }) => Promise<{ success: boolean; message: string }>;
  runHealthDiagnostics?: () => Promise<{ overallHealthScore: number; totalIssuesCount: number; scannedAt: string | number; issues: { id: string; severity: string; title: string; description: string; autoFixable?: boolean }[] }>;
  executeHealthRepair?: (payload: { issueIds: string[]; action: string }) => Promise<{ success: boolean; repairedCount: number }>;
  getLibraryAnalytics?: () => Promise<Record<string, unknown>>;
  notifyPlaybackState?: (isPlaying: boolean) => Promise<unknown>;
  getDeveloperHubData?: () => Promise<Record<string, unknown>>;
  logDeveloperHubChange?: (payload: Record<string, unknown>) => Promise<unknown>;
  rebuildDeveloperHubDocs?: () => Promise<unknown>;

  // Phase 7 Universal Search
  universalSearch?: (query: string) => Promise<{ query: string; executionTimeMs: number; totalResults?: number; didYouMean?: string; categories?: Record<string, unknown[]> }>;
  getSearchSuggestions?: (prefix: string) => Promise<string[]>;
  getSearchHistory?: () => Promise<SearchHistoryItem[]>;
  addSearchHistory?: (payload: { query: string; count?: number; latencyMs?: number }) => Promise<SearchHistoryItem | null>;
  pinSearchQuery?: (payload: { id: string; isPinned: boolean }) => Promise<boolean>;
  deleteSearchHistoryItem?: (id: string) => Promise<boolean>;
  clearSearchHistory?: (id?: string) => Promise<boolean>;
  exportSearchHistory?: () => Promise<string>;
  importSearchHistory?: (jsonContent: string) => Promise<boolean>;
  getSearchAnalytics?: () => Promise<SearchAnalyticsData>;
  rebuildSearchIndex?: () => Promise<{ indexedCount: number; buildTimeMs: number }>;

  // Phase 8 Professional Player
  getPlayerBookmarks?: (videoId?: string) => Promise<BookmarkRecord[]>;
  addPlayerBookmark?: (record: NewBookmark) => Promise<BookmarkRecord>;
  deletePlayerBookmark?: (id: string) => Promise<boolean>;
  getPlayerNotes?: (videoId?: string) => Promise<NoteRecord[]>;
  addPlayerNote?: (record: NewNote) => Promise<NoteRecord>;
  updatePlayerNote?: (payload: { id: string; updates: NoteUpdate }) => Promise<NoteRecord | null>;
  deletePlayerNote?: (id: string) => Promise<boolean>;
  getVideoSettings?: (videoId: string) => Promise<VideoSettingsRecord | null>;
  saveVideoSettings?: (payload: VideoSettingsUpdate) => Promise<VideoSettingsRecord>;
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
    [key: string]: unknown;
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
    [key: string]: unknown;
  }>) => Promise<unknown>;
  setStartup?: (enabled: boolean) => Promise<{ success: boolean; error?: string }>;

  pauseScan?: () => Promise<{ success: boolean }>;
  resumeScan?: () => Promise<{ success: boolean }>;
  cancelScan?: () => Promise<{ success: boolean }>;
  getScanStatus?: () => Promise<DetailedScanProgress>;
  skipCurrentFile?: () => Promise<{ success: boolean }>;
  forceRescan?: (folderPath?: string) => Promise<{ success: boolean }>;
  rebuildMetadata?: (folderPath?: string) => Promise<{ success: boolean }>;
  rebuildThumbnails?: (folderPath?: string) => Promise<{ success: boolean }>;
  retryFailed?: () => Promise<{ success: boolean }>;
  undoRemoveFolder?: (id: string) => Promise<{ success: boolean; error?: string }>;
  onScanProgress: (callback: (progress: DetailedScanProgress) => void) => () => void;
  onScanCompleted: (callback: (info: { folderId?: string; profileId?: string; sessionId?: string; folderPath?: string; count: number }) => void) => () => void;
  onBatchCommitted?: (callback: (info: { count: number }) => void) => () => void;
  onRemovalProgress?: (callback: (payload: RemovalProgressPayload) => void) => () => void;
}

declare global {
  interface Window {
    api: ElectronApi;
  }
}

export type { DetailedScanProgress, PipelineUIState } from '../../../shared/media-contracts';

interface MediaState {
  updateHistory:(id:string,history:MediaItem['watchHistory'])=>void;
  updateDuration:(id:string,duration:number)=>void;
  libraryFolders: Folder[];
  mediaItems: MediaItem[];
  playlists: Playlist[];
  tags: LibraryTag[];
  selectedMediaItem: MediaItem | null;
  selectedPlaylistId: string | null;
  isScanning: boolean;
  scanProgress: DetailedScanProgress;
  isDashboardOpen: boolean;
  removalProgressInfo: RemovalProgressPayload | null;
  setRemovalProgressInfo: (info: RemovalProgressPayload | null) => void;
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

export function mapDbVideoToMediaItem(dbItem: DbVideo | MediaItem): MediaItem {
  // Playlist entries from the renderer are normalized already.
  if ('fileSize' in dbItem) return dbItem;
  let watchHist = null;
  const historyArray = dbItem.watchHistory;
  const firstHistory = Array.isArray(historyArray) && historyArray.length > 0
    ? historyArray[0]
    : (historyArray && !Array.isArray(historyArray) ? historyArray : null);

  if (firstHistory) {
    const pos = firstHistory.lastPosition || 0;
    const dur=firstHistory.duration||dbItem.duration||0;
    const isComp = Boolean(firstHistory.completed);

    watchHist = {
      lastPosition: pos,
      duration: dur,
      completed: isComp,
      lastWatched: firstHistory.lastWatched
        ? new Date(firstHistory.lastWatched).toISOString()
        : new Date().toISOString(),
      playCount: firstHistory.playCount ?? 1,
    };
  }

  const favoriteArray = dbItem.favorites;
  const isFavorite = Array.isArray(favoriteArray) && favoriteArray.length > 0;
  const favObj = isFavorite 
    ? { createdAt: new Date(favoriteArray[0].createdAt).toISOString() } 
    : (favoriteArray && !Array.isArray(favoriteArray) ? favoriteArray : null);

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
    fileName: dbItem.filePath.split(/[\\/]/).pop() || '',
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

export interface DbVideoLike {
  thumbnail?: string | null;
}
const artworkListeners = new Set<() => void>();
export function onLibraryInvalidated(listener: () => void) {
  artworkListeners.add(listener);
  return () => { artworkListeners.delete(listener); };
}
export function invalidateLibrary(){libraryRequest++;epoch++;unavailable.clear();artworkListeners.forEach((fn) => fn());}
let epoch=0;
let playlistRequest=0;
let unavailable=new Set<string>()
export function updateAvailability(ids:string[]){unavailable=new Set(ids)}
export const available=(v:MediaItem)=>!unavailable.has(v.id)
let libraryRequest=0;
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
  
  updateHistory:(id,history)=>set(state=>({
    mediaItems:state.mediaItems.map(item=>{
      if(item.id!==id)return item;
      const healedDuration=(!item.duration||item.duration<=0)&&history?.duration&&history.duration>0
        ? history.duration
        : item.duration;
      return {...item,duration:healedDuration,watchHistory:history};
    })
  })),
  updateDuration:(id,duration)=>set(state=>{
    if(!Number.isFinite(duration)||duration<=0)return state;
    return {
      mediaItems:state.mediaItems.map(item=>
        item.id===id&&(!item.duration||item.duration<=0)?{...item,duration}:item
      )
    };
  }),
  fetchLibrary: async () => {
    const request=++libraryRequest;
    if (isApiAvailable()) {
      try {
        const rawItems = await window.api.getLibrary();
        if(request!==libraryRequest)return;
        const mappedItems: MediaItem[] = rawItems.map(mapDbVideoToMediaItem);
        set({ mediaItems: mappedItems });
      } catch (err) {
        if(request!==libraryRequest)return;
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
    if (isApiAvailable()) {
      try {
        const generation=epoch; const list = await window.api.getFolders(); if(generation!==epoch)return;
        set({ libraryFolders: list });
      } catch (err) {
        console.error('[MediaStore] fetchFolders FAILED:', err);
      }
    } else {
      console.warn('[MediaStore] fetchFolders — window.api not available');
    }
  },

  fetchPlaylists: async () => {
    if (isApiAvailable()) {
      const generation=epoch,request=++playlistRequest;
      try {
        const list=await window.api.getPlaylists(); if(generation!==epoch||request!==playlistRequest)return;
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
        if(generation===epoch&&request===playlistRequest)console.warn("Playlist refresh failed");
      }
    } else {
      set({ playlists: [] });
    }
  },

  fetchTags: async () => {
    if (isApiAvailable()) {
      try {
        const generation=epoch; const list = await window.api.getTags(); if(generation!==epoch)return;
        set({ tags: list });
      } catch (err) {
        console.error('Failed to fetch tags:', err);
      }
    }
  },

  addFolder: async (path: string) => {
    if (!path || !path.trim()) return;
    const cleanPath = path.trim();
    if (isApiAvailable()) {
      try {
        const generation=epoch;
        const folder = await window.api.createFolder(cleanPath);
        if(generation!==epoch)return;
        set((state) => {
          if (state.libraryFolders.some((f) => f.path === cleanPath)) return state;
          return { libraryFolders: [...state.libraryFolders, folder] };
        });
        void get().fetchPlaylists();
        // Automatically start scanning the new folder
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
  setRemovalProgressInfo: (info: RemovalProgressPayload | null) => set({ removalProgressInfo: info }),

  removeFolder: async (id: string) => {
    return get().removeFolderSafely(id, false);
  },

  removeFolderSafely: async (id: string, forceCancelActiveScan = false) => {
    if (isApiAvailable()) {
      const folder=get().libraryFolders.find(f=>f.id===id);
      if(!forceCancelActiveScan && localStorage.getItem('localflix_confirm_delete')!=='false' &&
        !window.confirm('Remove '+(folder?.path||'this folder')+' from this library? Its registrations, playlist links, favorites and viewing history will be removed. Files stay on disk.'+(get().playlists.some(p=>p.studySource?.folderId===id)?' The linked playlist stays as a manual playlist with its other lessons.':'')))return {success:false};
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
          await get().fetchPlaylists();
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
    if (isApiAvailable() && window.api.undoRemoveFolder) {
      try {
        const res = await window.api.undoRemoveFolder(id);
        if (res && res.success) {
          await get().fetchPlaylists();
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
        return { success: true, count: res.count };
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
    }
  },

  resumeScan: async () => {
    if (isApiAvailable() && window.api.resumeScan) {
      await window.api.resumeScan();
    }
  },

  cancelScan: async () => {
    if (isApiAvailable() && window.api.cancelScan) {
      await window.api.cancelScan();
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
    if (isApiAvailable()) {
      try {
        const res = await window.api.scanFolder(path);
        if (res && res.error) {
          console.error(`[MediaStore] triggerScan — main process returned error: ${res.error}`);
          throw new Error(res.error);
        }
        return res || { success: true, count: 0 };
      } catch (err) {
        console.error('[MediaStore] triggerScan FAILED:', err);
        return { success: false, error: (err as Error).message };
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
