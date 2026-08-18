import { create } from 'zustand';
import { MediaItem, useMediaStore } from './useMediaStore';
import { useProfileStore } from './useProfileStore';
import { buildIntelligentUpNextQueue } from '../utils/upNextResolver';

interface PlayerState {
  currentVideo: MediaItem | null;
  videoQueue: MediaItem[];
  currentQueueIndex: number;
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
  bookmarks: any[];
  notes: any[];
  videoFilters: { brightness: number; contrast: number; saturation: number; gamma: number; hue: number };
  focusMode: boolean;
  cinemaMode: boolean;

  // Phase 8 Audio Mode & Mini Player PiP Extensions
  audioMode: boolean;
  visualizerType: 'wave' | 'spectrum' | 'pulse' | 'glow' | 'static' | 'none';
  miniPlayerAlwaysOnTop: boolean;
  miniPlayerSize: 'small' | 'medium' | 'large' | 'custom';

  playVideo: (video: MediaItem, queue?: MediaItem[], options?: { mode: 'resume' | 'beginning' }) => void;
  stopVideo: () => void;
  setIsPlaying: (playing: boolean) => void;
  setProgress: (currentTime: number, duration: number) => void;
  setVolume: (volume: number) => void;
  setMuted: (muted: boolean) => void;
  setPlaybackSpeed: (speed: number) => void;
  setShuffle: (shuffle: boolean) => void;
  setRepeat: (repeat: 'none' | 'one' | 'all') => void;
  setAutoPlayNext: (autoPlayNext: boolean) => void;
  playNext: () => void;
  playPrevious: () => void;
  saveCurrentProgress: () => Promise<void>;
  setPlayerMode: (mode: 'hidden' | 'normal' | 'mini' | 'fullscreen') => void;

  // Phase 8 Actions
  setABPointA: (time?: number) => void;
  setABPointB: (time?: number) => void;
  clearABLoop: () => void;
  fetchPlayerBookmarks: (videoId?: string) => Promise<void>;
  addBookmark: (bookmark: any) => Promise<void>;
  deleteBookmark: (id: string) => Promise<void>;
  fetchPlayerNotes: (videoId?: string) => Promise<void>;
  addNote: (note: any) => Promise<void>;
  updateNote: (id: string, updates: any) => Promise<void>;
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
const savedVisualizer = isBrowser ? (localStorage.getItem('player_visualizer') as any) || 'spectrum' : 'spectrum';
const savedAlwaysOnTop = isBrowser ? localStorage.getItem('player_mini_always_on_top') === 'true' : false;
const savedMiniSize = isBrowser ? (localStorage.getItem('player_mini_size') as any) || 'medium' : 'medium';

export const usePlayerStore = create<PlayerState>((set, get) => ({
  currentVideo: null,
  videoQueue: [],
  currentQueueIndex: -1,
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
    const activeProfileId = useProfileStore.getState().activeProfile?.id || 'entertainment';

    let finalQueue = buildIntelligentUpNextQueue(video, queue, allMedia, activeProfileId);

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
      if (window.api?.saveProgress) {
        window.api.saveProgress(video.id, 0, video.duration || 0).then(() => {
          try {
            useMediaStore.getState().fetchLibrary();
          } catch (e) {
            console.error('Failed to refresh media library after beginning mode progress save:', e);
          }
        });
      }
    }

    set({
      currentVideo: video,
      videoQueue: finalQueue,
      currentQueueIndex: queueIndex !== -1 ? queueIndex : 0,
      isPlaying: true,
      currentTime: 0,
      playbackMode: options?.mode || 'resume',
      playerMode: 'normal'
    });
  },

  stopVideo: () => {
    get().saveCurrentProgress();
    set({
      currentVideo: null,
      videoQueue: [],
      currentQueueIndex: -1,
      isPlaying: false,
      currentTime: 0,
      duration: 0,
      playerMode: 'hidden'
    });
  },

  setIsPlaying: (playing) => set({ isPlaying: playing }),
  
  setProgress: (currentTime, duration) => set({ currentTime, duration }),

  setVolume: (volume) => {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('player_volume', volume.toString());
    }
    set({ volume });
  },

  setMuted: (muted) => {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('player_muted', muted.toString());
    }
    set({ muted });
  },

  setPlaybackSpeed: (playbackSpeed) => {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('player_speed', playbackSpeed.toString());
    }
    set({ playbackSpeed });
  },

  setShuffle: (shuffle) => {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('player_shuffle', shuffle.toString());
    }
    set({ shuffle });
  },

  setRepeat: (repeat) => {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('player_repeat', repeat);
    }
    set({ repeat });
  },

  setAutoPlayNext: (autoPlayNext) => {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('player_auto_play_next', autoPlayNext.toString());
    }
    set({ autoPlayNext });
  },

  saveCurrentProgress: async () => {
    const { currentVideo, currentTime, duration } = get();
    if (currentVideo && typeof window !== 'undefined' && window.api?.saveProgress) {
      try {
        const cTime = Math.floor(currentTime);
        const dur = Math.floor(duration || currentVideo.duration || 0);
        if (cTime > 0 && dur > 0) {
          await window.api.saveProgress(currentVideo.id, cTime, dur);
          useMediaStore.getState().fetchLibrary();
        }
      } catch (e) {
        console.error('[PLAYER_STORE] Failed saving progress:', e);
      }
    }
  },

  playNext: () => {
    const { videoQueue, currentQueueIndex, repeat, saveCurrentProgress } = get();
    saveCurrentProgress();

    if (currentQueueIndex < videoQueue.length - 1) {
      const nextIndex = currentQueueIndex + 1;
      const nextVideo = videoQueue[nextIndex];
      set({
        currentVideo: nextVideo,
        currentQueueIndex: nextIndex,
        isPlaying: true,
        currentTime: 0,
        playbackMode: 'resume'
      });
    } else if (repeat === 'all' && videoQueue.length > 0) {
      const nextVideo = videoQueue[0];
      set({
        currentVideo: nextVideo,
        currentQueueIndex: 0,
        isPlaying: true,
        currentTime: 0,
        playbackMode: 'resume'
      });
    }
  },

  playPrevious: () => {
    const { videoQueue, currentQueueIndex, saveCurrentProgress } = get();
    saveCurrentProgress();

    if (currentQueueIndex > 0) {
      const prevIndex = currentQueueIndex - 1;
      const prevVideo = videoQueue[prevIndex];
      set({
        currentVideo: prevVideo,
        currentQueueIndex: prevIndex,
        isPlaying: true,
        currentTime: 0,
        playbackMode: 'resume'
      });
    }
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
      if (res && Array.isArray(res)) set({ bookmarks: res });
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
      if (created) {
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
      if (res && Array.isArray(res)) set({ notes: res });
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
      if (created) {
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
      if (isBrowser) localStorage.setItem('player_audio_mode', String(next));
      return { audioMode: next };
    });
  },

  setVisualizerType: (type) => {
    set({ visualizerType: type });
    if (isBrowser) localStorage.setItem('player_visualizer', type);
  },

  toggleMiniPlayerAlwaysOnTop: (enabled) => {
    set((state) => {
      const next = enabled ?? !state.miniPlayerAlwaysOnTop;
      if (isBrowser) localStorage.setItem('player_mini_always_on_top', String(next));
      return { miniPlayerAlwaysOnTop: next };
    });
  },

  setMiniPlayerSize: (size) => {
    set({ miniPlayerSize: size });
    if (isBrowser) localStorage.setItem('player_mini_size', size);
  }
}));
