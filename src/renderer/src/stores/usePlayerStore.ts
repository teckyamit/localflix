import type { BookmarkRecord, NewBookmark, NoteRecord, NewNote, NoteUpdate } from '../../../shared/media-contracts';
import { create } from 'zustand';
import { available, MediaItem, useMediaStore } from './useMediaStore';
import { useProfileStore } from './useProfileStore';
import {
  getNextPlayableItem,
  getPreviousPlayableItem,
  resolvePlaybackContext,
  type PlaybackContextSource,
} from '../utils/upNextResolver';

interface PlayerState {
  studyPlaylistId?:string;
  currentVideo: MediaItem | null;
  videoQueue: MediaItem[];
  currentQueueIndex: number;
  contextSource: PlaybackContextSource;
  isManualQueue: boolean;
  queueRequestToken: number;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  playbackSpeed: number;
  shuffle: boolean;
  repeat: 'none' | 'one' | 'all';
  autoPlayNext: boolean;
  playbackMode: 'resume' | 'beginning';
  playerMode: 'hidden' | 'normal' | 'mini' | 'fullscreen';
  
  // Phase 8 Professional Player Extensions
  abLoop: { pointA: number | null; pointB: number | null; active: boolean };
  bookmarks: BookmarkRecord[];
  notes: NoteRecord[];
  videoFilters: { brightness: number; contrast: number; saturation: number; gamma: number; hue: number };
  focusMode: boolean;
  cinemaMode: boolean;

  // Phase 8 Audio Mode & Mini Player PiP Extensions
  audioMode: boolean;
  visualizerType: 'wave' | 'spectrum' | 'pulse' | 'glow' | 'static' | 'none';
  miniPlayerAlwaysOnTop: boolean;
  miniPlayerSize: 'small' | 'medium' | 'large' | 'custom';

  playVideo: (video: MediaItem, queue?: MediaItem[], options?: { mode: 'resume' | 'beginning';studyPlaylistId?:string }) => void;
  refreshPlaybackQueue: (libraryItems?: MediaItem[]) => void;
  stopVideo: () => void;
  setIsPlaying: (playing: boolean) => void;
  setProgress: (currentTime: number, duration: number) => void;
  setVolume: (volume: number) => void;
  setMuted: (muted: boolean) => void;
  setPlaybackSpeed: (speed: number) => void;
  setShuffle: (shuffle: boolean) => void;
  setRepeat: (repeat: 'none' | 'one' | 'all') => void;
  setAutoPlayNext: (autoPlayNext: boolean) => void;
  playNext: (outgoing?: { position?: number; duration?: number; allowZero?: boolean }) => void;
  playPrevious: (outgoing?: { position?: number; duration?: number; allowZero?: boolean }) => void;
  commitProgress: (
    videoId: string,
    position: number,
    duration: number,
    options?: { allowZero?: boolean; profileId?: string }
  ) => Promise<void>;
  saveCurrentProgress: (override?: {
    videoId?: string;
    position?: number;
    duration?: number;
    allowZero?: boolean;
  }) => Promise<void>;
  syncQueueProgress: (videoId: string, history: MediaItem['watchHistory']) => void;
  setPlayerMode: (mode: 'hidden' | 'normal' | 'mini' | 'fullscreen') => void;

  // Phase 8 Actions
  setABPointA: (time?: number) => void;
  setABPointB: (time?: number) => void;
  clearABLoop: () => void;
  fetchPlayerBookmarks: (videoId?: string) => Promise<void>;
  addBookmark: (bookmark: Partial<Omit<NewBookmark, 'videoId'>>) => Promise<void>;
  deleteBookmark: (id: string) => Promise<void>;
  fetchPlayerNotes: (videoId?: string) => Promise<void>;
  addNote: (note: Partial<Omit<NewNote, 'videoId'>>) => Promise<void>;
  updateNote: (id: string, updates: NoteUpdate) => Promise<void>;
  deleteNote: (id: string) => Promise<void>;
  setVideoFilters: (filters: Partial<{ brightness: number; contrast: number; saturation: number; gamma: number; hue: number }>) => void;
  toggleFocusMode: (enabled?: boolean) => void;
  toggleCinemaMode: (enabled?: boolean) => void;
  toggleAudioMode: (enabled?: boolean) => void;
  setVisualizerType: (type: 'wave' | 'spectrum' | 'pulse' | 'glow' | 'static' | 'none') => void;
  toggleMiniPlayerAlwaysOnTop: (enabled?: boolean) => void;
  setMiniPlayerSize: (size: 'small' | 'medium' | 'large' | 'custom') => void;
}

const isBrowser = typeof localStorage !== 'undefined';
const savedVolume = isBrowser ? parseFloat(localStorage.getItem('player_volume') || '0.8') : 0.8;
const savedSpeed = isBrowser ? parseFloat(localStorage.getItem('player_speed') || '1.0') : 1.0;
const savedMuted = isBrowser ? localStorage.getItem('player_muted') === 'true' : false;
const savedShuffle = isBrowser ? localStorage.getItem('player_shuffle') === 'true' : false;
const savedRepeat = isBrowser ? (localStorage.getItem('player_repeat') as 'none' | 'one' | 'all') || 'none' : 'none';
const savedAutoPlayNext = isBrowser ? localStorage.getItem('player_auto_play_next') !== 'false' : true;
const savedAudioMode = isBrowser ? localStorage.getItem('player_audio_mode') === 'true' : false;
function preference<T extends string>(key: string, options: readonly T[], fallback: T): T {
  const value = isBrowser ? localStorage.getItem(key) : null;
  return options.find(option => option === value) ?? fallback;
}
const savedVisualizer = preference('player_visualizer', ['wave','spectrum','pulse','glow','static','none'] as const, 'spectrum');
const savedAlwaysOnTop = isBrowser ? localStorage.getItem('player_mini_always_on_top') === 'true' : false;
const savedMiniSize = preference('player_mini_size', ['small','medium','large','custom'] as const, 'medium');

let scope=''
let progressSeq = 0;
const latestProgressSeqByVideo = new Map<string, number>();
const progressChainByVideo = new Map<string, Promise<void>>();
export function resetProgressTracking() {
  progressSeq = 0;
  latestProgressSeqByVideo.clear();
  progressChainByVideo.clear();
}
export function switchPlayer(id:string){
 scope=id+':'
 resetProgressTracking()
 const read=(key:string)=>isBrowser?(localStorage.getItem(scope+'player_'+key)??localStorage.getItem('player_'+key)):null
 usePlayerStore.setState((state)=>({
  currentVideo:null,
  studyPlaylistId:undefined,
  videoQueue:[],
  currentQueueIndex:-1,
  contextSource:'standalone',
  isManualQueue:false,
  queueRequestToken:state.queueRequestToken+1,
  isPlaying:false,
  currentTime:0,
  duration:0,
  playerMode:'hidden',
  bookmarks:[],
  notes:[],
  playbackSpeed:Number(read('speed')||1),
  autoPlayNext:read('auto_play_next')!=='false',
  volume:Number(read('volume')||.8),
  muted:read('muted')==='true',
  shuffle:read('shuffle')==='true',
  repeat:read('repeat')==='all'?'all':read('repeat')==='one'?'one':'none',
  audioMode:false,
  focusMode:false,
  cinemaMode:false,
 }))
}
export const usePlayerStore = create<PlayerState>((set, get) => ({
  currentVideo: null,
  videoQueue: [],
  currentQueueIndex: -1,
  contextSource: 'standalone',
  isManualQueue: false,
  queueRequestToken: 0,
  isPlaying: false,
  currentTime: 0,
  duration: 0,
  volume: savedVolume,
  muted: savedMuted,
  playbackSpeed: savedSpeed,
  shuffle: savedShuffle,
  repeat: savedRepeat,
  autoPlayNext: savedAutoPlayNext,
  playbackMode: 'resume',
  playerMode: 'hidden',
  abLoop: { pointA: null, pointB: null, active: false },
  bookmarks: [],
  notes: [],
  videoFilters: { brightness: 100, contrast: 100, saturation: 100, gamma: 100, hue: 0 },
  focusMode: false,
  cinemaMode: false,
  audioMode: savedAudioMode,
  visualizerType: savedVisualizer,
  miniPlayerAlwaysOnTop: savedAlwaysOnTop,
  miniPlayerSize: savedMiniSize,

  playVideo: (video, queue = [], options = { mode: 'resume' }) => {
    const allMedia = useMediaStore.getState().mediaItems;
    const activeProfile = useProfileStore.getState().activeProfile;
    const activeProfileId = activeProfile?.id || 'entertainment';
    const activeProfileKind = activeProfile?.kind || 'entertainment';

    if(video.profileId&&video.profileId!==activeProfileId)return;
    if(!available(video)){window.location.hash='/library';return;}
    if(get().currentVideo&&get().currentVideo?.id!==video.id)void get().saveCurrentProgress();

    const nextToken = get().queueRequestToken + 1;
    const resolved = resolvePlaybackContext(
      video,
      allMedia.filter(available),
      activeProfileKind,
      queue
    );

    let finalQueue = resolved.queue.filter(
      (v) => (v.id === video.id || available(v)) && (!v.profileId || v.profileId === activeProfileId)
    );
    if (!finalQueue.some((v) => v.id === video.id)) finalQueue.unshift(video);

    if (get().shuffle && finalQueue.length > 1) {
      const otherItems = finalQueue.filter((item) => item.id !== video.id);
      for (let i = otherItems.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [otherItems[i], otherItems[j]] = [otherItems[j], otherItems[i]];
      }
      finalQueue = [video, ...otherItems];
    }

    const queueIndex = finalQueue.findIndex((item) => item.id === video.id);

    // If beginning mode is chosen, save target progress to 0 in database immediately
    if (options?.mode === 'beginning') {
      if (typeof window !== 'undefined' && window.api?.saveProgress) {
        void window.api.saveProgress(video.id, 0, video.duration || 0)
          .then(() => useMediaStore.getState().fetchLibrary())
          .catch(error => console.warn('Could not reset playback progress', error));
      }
    }

    set({
      currentVideo: video,
      bookmarks: [],
      notes: [],
      studyPlaylistId:activeProfileKind==='study'?options.studyPlaylistId:undefined,
      videoQueue: finalQueue,
      currentQueueIndex: queueIndex !== -1 ? queueIndex : 0,
      contextSource: resolved.source,
      isManualQueue: resolved.isManualQueue,
      queueRequestToken: nextToken,
      isPlaying: true,
      currentTime: 0,
      playbackMode: options?.mode || 'resume',
      playerMode: 'normal'
    });
  },

  refreshPlaybackQueue: (libraryItems) => {
    const state = get();
    const { currentVideo, isManualQueue, queueRequestToken, shuffle } = state;
    if (!currentVideo || isManualQueue || shuffle) return;
    const activeProfile = useProfileStore.getState().activeProfile;
    const activeProfileId = activeProfile?.id || 'entertainment';
    const activeProfileKind = activeProfile?.kind || 'entertainment';
    const sourceItems = (libraryItems ?? useMediaStore.getState().mediaItems).filter(
      (v) => (v.id === currentVideo.id || available(v)) && (!v.profileId || v.profileId === activeProfileId)
    );
    const resolved = resolvePlaybackContext(currentVideo, sourceItems, activeProfileKind);
    // Reject stale update if playback switched while resolving
    if (get().queueRequestToken !== queueRequestToken || get().currentVideo?.id !== currentVideo.id) {
      return;
    }
    const prevIds = state.videoQueue.map((v) => v.id).join('|');
    const nextIds = resolved.queue.map((v) => v.id).join('|');
    if (prevIds === nextIds && state.currentQueueIndex === resolved.currentIndex && state.contextSource === resolved.source) {
      return;
    }
    set({
      videoQueue: resolved.queue,
      currentQueueIndex: resolved.currentIndex,
      contextSource: resolved.source,
    });
  },

  stopVideo: () => {
    get().saveCurrentProgress();
    set((state) => ({
      currentVideo: null,
      bookmarks: [],
      notes: [],
      videoQueue: [],
      currentQueueIndex: -1,
      contextSource: 'standalone',
      isManualQueue: false,
      queueRequestToken: state.queueRequestToken + 1,
      isPlaying: false,
      currentTime: 0,
      duration: 0,
      playerMode: 'hidden'
    }));
  },

  setIsPlaying: (playing) => set({ isPlaying: playing }),
  
  setProgress: (currentTime, duration) => set({ currentTime, duration }),

  setVolume: (volume) => {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(scope+'player_volume', volume.toString());
    }
    set({ volume });
  },

  setMuted: (muted) => {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(scope+'player_muted', muted.toString());
    }
    set({ muted });
  },

  setPlaybackSpeed: (playbackSpeed) => {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(scope+'player_speed', playbackSpeed.toString());
    }
    set({ playbackSpeed });
  },

  setShuffle: (shuffle) => {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(scope+'player_shuffle', shuffle.toString());
    }
    set({ shuffle });
  },

  setRepeat: (repeat) => {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(scope+'player_repeat', repeat);
    }
    set({ repeat });
  },

  setAutoPlayNext: (autoPlayNext) => {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(scope+'player_auto_play_next', autoPlayNext.toString());
    }
    set({ autoPlayNext });
    if(typeof window!=='undefined')void window.api?.updateSettings?.({autoPlayNext});
  },

  syncQueueProgress: (videoId, history) => {
    set((state) => {
      const patchItem = (item: MediaItem): MediaItem => {
        if (item.id !== videoId) return item;
        const healedDur =
          (!item.duration || item.duration <= 0) && history?.duration && history.duration > 0
            ? history.duration
            : item.duration;
        return { ...item, duration: healedDur, watchHistory: history };
      };
      const nextCurrent =
        state.currentVideo?.id === videoId ? patchItem(state.currentVideo) : state.currentVideo;
      const nextQueue = state.videoQueue.some((i) => i.id === videoId)
        ? state.videoQueue.map(patchItem)
        : state.videoQueue;
      return { currentVideo: nextCurrent, videoQueue: nextQueue };
    });
  },

  commitProgress: (videoId, position, duration, options = {}) => {
    if (!videoId || !Number.isFinite(position)) return Promise.resolve();
    const activeProfileId = useProfileStore.getState().activeProfile?.id;
    if (options.profileId && activeProfileId && options.profileId !== activeProfileId) {
      return Promise.resolve();
    }
    const existingItem =
      useMediaStore.getState().mediaItems.find((m) => m.id === videoId) ||
      get().videoQueue.find((m) => m.id === videoId) ||
      (get().currentVideo?.id === videoId ? get().currentVideo : undefined);
    if (existingItem?.profileId && activeProfileId && existingItem.profileId !== activeProfileId) {
      return Promise.resolve();
    }
    const validDuration =
      Number.isFinite(duration) && duration > 0
        ? duration
        : existingItem?.watchHistory?.duration || existingItem?.duration || 0;
    const clampedPos =
      validDuration > 0
        ? Math.min(validDuration, Math.max(0, position))
        : Math.max(0, position);
    // Reject spurious 0 values emitted during video source swaps unless explicitly resetting to beginning
    if (clampedPos <= 0 && !options.allowZero) return Promise.resolve();

    const seq = ++progressSeq;
    latestProgressSeqByVideo.set(videoId, seq);

    const prevHistory = existingItem?.watchHistory;
    const optimisticHistory: NonNullable<MediaItem['watchHistory']> = {
      lastPosition: clampedPos,
      duration: validDuration,
      playCount: prevHistory?.playCount ?? (clampedPos > 0 ? 1 : 0),
      completed: Boolean(prevHistory?.completed),
      lastWatched: new Date().toISOString(),
    };

    // Immediate canonical + queue sync so Up Next, Home, Search, and Cards update without full library reload
    useMediaStore.getState().updateHistory(videoId, optimisticHistory);
    get().syncQueueProgress(videoId, optimisticHistory);

    if (typeof window === 'undefined' || !window.api?.saveProgress) {
      return Promise.resolve();
    }

    const previousWrite = progressChainByVideo.get(videoId) ?? Promise.resolve();
    const expectedProfile = activeProfileId;
    const nextWrite = previousWrite
      .catch(() => {})
      .then(async () => {
        // Skip superseded queued writes so out-of-order IPC calls never overwrite newer valid progress
        if (latestProgressSeqByVideo.get(videoId) !== seq) return;
        const currentActiveProfile = useProfileStore.getState().activeProfile?.id;
        if (expectedProfile && currentActiveProfile && expectedProfile !== currentActiveProfile) {
          return;
        }
        try {
          const response = await window.api.saveProgress(videoId, clampedPos, validDuration);
          if (latestProgressSeqByVideo.get(videoId) !== seq) return;
          if (response?.progress) {
            useMediaStore.getState().updateHistory(videoId, response.progress);
            get().syncQueueProgress(videoId, response.progress);
          }
        } catch (e) {
          console.error('[PLAYER_STORE] Failed saving progress:', e);
        }
      });

    progressChainByVideo.set(videoId, nextWrite);
    return nextWrite;
  },

  saveCurrentProgress: async (override) => {
    const { currentVideo, currentTime, duration } = get();
    const targetId = override?.videoId || currentVideo?.id;
    if (!targetId) return;
    if (override?.position !== undefined) {
      await get().commitProgress(
        targetId,
        override.position,
        override.duration ?? duration ?? currentVideo?.duration ?? 0,
        { allowZero: override.allowZero, profileId: currentVideo?.profileId }
      );
      return;
    }
    if (!currentVideo) return;
    const video = typeof document !== 'undefined'
      ? document.querySelector<HTMLVideoElement>('video[data-localflix-player]')
      : null;
    const active = video?.src.includes(encodeURIComponent(currentVideo.id)) ? video : null;
    const compatOffset = active ? Number(active.dataset.compatOffset || 0) || 0 : 0;
    const compatDuration = active ? Number(active.dataset.compatDuration || 0) || 0 : 0;
    const elTime = active ? compatOffset + active.currentTime : 0;
    // Prefer active element time when > 0, otherwise fall back to tracked currentTime to avoid saving 0 during src replacement
    const cTime = elTime > 0 ? elTime : currentTime;
    const dur =
      (compatDuration > 0 ? compatDuration : active?.duration) ||
      duration ||
      currentVideo.duration ||
      0;
    await get().commitProgress(currentVideo.id, cTime, dur, {
      allowZero: override?.allowZero,
      profileId: currentVideo.profileId,
    });
  },

  playNext: (outgoing) => {
    const { videoQueue, currentQueueIndex, repeat, saveCurrentProgress } = get();
    void saveCurrentProgress(outgoing);
    const nextVideo = getNextPlayableItem(videoQueue, currentQueueIndex, repeat);
    if (!nextVideo) return;
    const nextIndex = currentQueueIndex < videoQueue.length - 1 ? currentQueueIndex + 1 : 0;
    const canonicalNext =
      useMediaStore.getState().mediaItems.find((m) => m.id === nextVideo.id) || nextVideo;
    set((state) => ({
      currentVideo: canonicalNext,
      bookmarks: [],
      notes: [],
      currentQueueIndex: nextIndex >= 0 ? nextIndex : 0,
      queueRequestToken: state.queueRequestToken + 1,
      isPlaying: true,
      currentTime: 0,
      playbackMode: 'resume'
    }));
  },

  playPrevious: (outgoing) => {
    const { videoQueue, currentQueueIndex, saveCurrentProgress } = get();
    void saveCurrentProgress(outgoing);
    const prevVideo = getPreviousPlayableItem(videoQueue, currentQueueIndex);
    if (!prevVideo) return;
    const prevIndex = currentQueueIndex > 0 ? currentQueueIndex - 1 : 0;
    const canonicalPrev =
      useMediaStore.getState().mediaItems.find((m) => m.id === prevVideo.id) || prevVideo;
    set((state) => ({
      currentVideo: canonicalPrev,
      bookmarks: [],
      notes: [],
      currentQueueIndex: prevIndex >= 0 ? prevIndex : 0,
      queueRequestToken: state.queueRequestToken + 1,
      isPlaying: true,
      currentTime: 0,
      playbackMode: 'resume'
    }));
  },

  setPlayerMode: (playerMode) => set({ playerMode }),

  // Phase 8 Implementation
  setABPointA: (time) => {
    const t = time ?? get().currentTime;
    set((state) => ({
      abLoop: {
        ...state.abLoop,
        pointA: t,
        active: state.abLoop.pointB !== null && t < state.abLoop.pointB
      }
    }));
  },

  setABPointB: (time) => {
    const t = time ?? get().currentTime;
    const { pointA } = get().abLoop;
    set({
      abLoop: {
        pointA,
        pointB: t,
        active: pointA !== null && pointA < t
      }
    });
  },

  clearABLoop: () => {
    set({ abLoop: { pointA: null, pointB: null, active: false } });
  },

  fetchPlayerBookmarks: async (videoId) => {
    const targetId = videoId || get().currentVideo?.id;
    if (window.api?.getPlayerBookmarks) {
      const res = await window.api.getPlayerBookmarks(targetId);
      if (targetId === get().currentVideo?.id && Array.isArray(res)) set({ bookmarks: res });
    }
  },

  addBookmark: async (record) => {
    const targetVideo = get().currentVideo;
    if (!targetVideo) return;
    const fullRecord = {
      videoId: targetVideo.id,
      timestamp: get().currentTime,
      title: record.title || `Bookmark at ${Math.round(get().currentTime)}s`,
      description: record.description || '',
      category: record.category || 'General',
      color: record.color || 'emerald',
      ...record
    };

    if (window.api?.addPlayerBookmark) {
      const created = await window.api.addPlayerBookmark(fullRecord);
      if (created && targetVideo.id === get().currentVideo?.id) {
        set((state) => ({ bookmarks: [...state.bookmarks, created] }));
      }
    }
  },

  deleteBookmark: async (id) => {
    if (window.api?.deletePlayerBookmark) {
      const ok = await window.api.deletePlayerBookmark(id);
      if (ok) {
        set((state) => ({ bookmarks: state.bookmarks.filter((b) => b.id !== id) }));
      }
    }
  },

  fetchPlayerNotes: async (videoId) => {
    const targetId = videoId || get().currentVideo?.id;
    if (window.api?.getPlayerNotes) {
      const res = await window.api.getPlayerNotes(targetId);
      if (targetId === get().currentVideo?.id && Array.isArray(res)) set({ notes: res });
    }
  },

  addNote: async (note) => {
    const targetVideo = get().currentVideo;
    if (!targetVideo) return;
    const fullRecord = {
      videoId: targetVideo.id,
      lessonTitle: targetVideo.title,
      timestamp: get().currentTime,
      content: note.content || '',
      tags: note.tags || [],
      ...note
    };

    if (window.api?.addPlayerNote) {
      const created = await window.api.addPlayerNote(fullRecord);
      if (created && targetVideo.id === get().currentVideo?.id) {
        set((state) => ({ notes: [...state.notes, created] }));
      }
    }
  },

  updateNote: async (id, updates) => {
    if (window.api?.updatePlayerNote) {
      const updated = await window.api.updatePlayerNote({ id, updates });
      if (updated) {
        set((state) => ({ notes: state.notes.map((n) => (n.id === id ? updated : n)) }));
      }
    }
  },

  deleteNote: async (id) => {
    if (window.api?.deletePlayerNote) {
      const ok = await window.api.deletePlayerNote(id);
      if (ok) {
        set((state) => ({ notes: state.notes.filter((n) => n.id !== id) }));
      }
    }
  },

  setVideoFilters: (filters) => {
    set((state) => {
      const next = { ...state.videoFilters, ...filters };
      if (state.currentVideo && window.api?.saveVideoSettings) {
        window.api.saveVideoSettings({ videoId: state.currentVideo.id, settings: next });
      }
      return { videoFilters: next };
    });
  },

  toggleFocusMode: (enabled) => {
    set((state) => ({ focusMode: enabled ?? !state.focusMode }));
  },

  toggleCinemaMode: (enabled) => {
    set((state) => ({ cinemaMode: enabled ?? !state.cinemaMode }));
  },

  toggleAudioMode: (enabled) => {
    set((state) => {
      const next = enabled ?? !state.audioMode;
      if (isBrowser) localStorage.setItem(scope+'player_audio_mode', String(next));
      return { audioMode: next };
    });
  },

  setVisualizerType: (type) => {
    set({ visualizerType: type });
    if (isBrowser) localStorage.setItem(scope+'player_visualizer', type);
  },

  toggleMiniPlayerAlwaysOnTop: (enabled) => {
    set((state) => {
      const next = enabled ?? !state.miniPlayerAlwaysOnTop;
      if (isBrowser) localStorage.setItem(scope+'player_mini_always_on_top', String(next));
      return { miniPlayerAlwaysOnTop: next };
    });
  },

  setMiniPlayerSize: (size) => {
    set({ miniPlayerSize: size });
    if (isBrowser) localStorage.setItem(scope+'player_mini_size', size);
  }
}));
