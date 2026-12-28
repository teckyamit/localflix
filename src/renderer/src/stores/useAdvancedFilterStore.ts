import {category,isMusic} from '../../../shared/catalog';
import { create } from 'zustand';
import { MediaItem } from './useMediaStore';

export interface AdvancedFilterState {
  searchQuery: string;
  mediaType: string;
  watchStatus: 'ALL' | 'UNWATCHED' | 'IN_PROGRESS' | 'COMPLETED';
  minDurationMins: number;
  maxDurationMins: number;
  resolution: string;
  selectedTagIds: string[];
  minProgressPct: number;
  maxProgressPct: number;
  minRating: number;
  courseOnly: boolean;

  setSearchQuery: (query: string) => void;
  setMediaType: (type: string) => void;
  setWatchStatus: (status: 'ALL' | 'UNWATCHED' | 'IN_PROGRESS' | 'COMPLETED') => void;
  setMinDurationMins: (mins: number) => void;
  setMaxDurationMins: (mins: number) => void;
  setResolution: (res: string) => void;
  setSelectedTagIds: (tagIds: string[]) => void;
  toggleTagId: (tagId: string) => void;
  setMinProgressPct: (pct: number) => void;
  setMaxProgressPct: (pct: number) => void;
  setMinRating: (rating: number) => void;
  setCourseOnly: (enabled: boolean) => void;
  resetFilters: () => void;
  isFiltered: () => boolean;
  filterVideos: (videos: MediaItem[]) => MediaItem[];
}

export const useAdvancedFilterStore = create<AdvancedFilterState>((set, get) => ({
  searchQuery: '',
  mediaType: 'ALL',
  watchStatus: 'ALL',
  minDurationMins: 0,
  maxDurationMins: 0,
  resolution: 'ALL',
  selectedTagIds: [],
  minProgressPct: 0,
  maxProgressPct: 100,
  minRating: 0,
  courseOnly: false,

  setSearchQuery: (searchQuery) => set({ searchQuery }),
  setMediaType: (mediaType) => set({ mediaType }),
  setWatchStatus: (watchStatus) => set({ watchStatus }),
  setMinDurationMins: (minDurationMins) => set({ minDurationMins }),
  setMaxDurationMins: (maxDurationMins) => set({ maxDurationMins }),
  setResolution: (resolution) => set({ resolution }),
  setSelectedTagIds: (selectedTagIds) => set({ selectedTagIds }),
  toggleTagId: (tagId) =>
    set((state) => ({
      selectedTagIds: state.selectedTagIds.includes(tagId)
        ? state.selectedTagIds.filter((id) => id !== tagId)
        : [...state.selectedTagIds, tagId]
    })),
  setMinProgressPct: (minProgressPct) => set({ minProgressPct }),
  setMaxProgressPct: (maxProgressPct) => set({ maxProgressPct }),
  setMinRating: (minRating) => set({ minRating }),
  setCourseOnly: (courseOnly) => set({ courseOnly }),

  resetFilters: () =>
    set({
      searchQuery: '',
      mediaType: 'ALL',
      watchStatus: 'ALL',
      minDurationMins: 0,
      maxDurationMins: 0,
      resolution: 'ALL',
      selectedTagIds: [],
      minProgressPct: 0,
      maxProgressPct: 100,
      minRating: 0,
      courseOnly: false
    }),

  isFiltered: () => {
    const s = get();
    return (
      s.searchQuery.trim() !== '' ||
      s.mediaType !== 'ALL' ||
      s.watchStatus !== 'ALL' ||
      s.minDurationMins > 0 ||
      s.maxDurationMins > 0 ||
      s.resolution !== 'ALL' ||
      s.selectedTagIds.length > 0 ||
      s.minProgressPct > 0 ||
      s.maxProgressPct < 100 ||
      s.minRating > 0 ||
      s.courseOnly
    );
  },

  filterVideos: (videos: MediaItem[]) => {
    const state = get();
    return videos.filter((video) => {
      // Search query
      if (state.searchQuery.trim()) {
        const q = state.searchQuery.toLowerCase();
        const matchesTitle = (video.title || '').toLowerCase().includes(q);
        const matchesFile = (video.fileName || video.filePath || '').toLowerCase().includes(q);
        const matchesArtist = (video.artist || '').toLowerCase().includes(q);
        if (!matchesTitle && !matchesFile && !matchesArtist) return false;
      }

      // Media type
      if (state.mediaType !== 'ALL') {
        if (state.mediaType==='MUSIC_VIDEO'?!isMusic(video):category(video)!==state.mediaType) return false;
      }

      // Watch status
      const history = video.watchHistory;
      if (state.watchStatus === 'UNWATCHED') {
        if (history && (history.completed || history.lastPosition > 0)) return false;
      } else if (state.watchStatus === 'IN_PROGRESS') {
        if (!history || history.completed || history.lastPosition <= 0) return false;
      } else if (state.watchStatus === 'COMPLETED') {
        if (!history || !history.completed) return false;
      }

      // Duration limits
      const durationSecs = video.duration || 0;
      if (state.minDurationMins > 0 && durationSecs < state.minDurationMins * 60) return false;
      if (state.maxDurationMins > 0 && durationSecs > state.maxDurationMins * 60) return false;

      // Resolution
      if (state.resolution !== 'ALL') {
        if (!video.resolution || !video.resolution.toLowerCase().includes(state.resolution.toLowerCase())) return false;
      }

      // Tags
      if (state.selectedTagIds.length > 0) {
        const videoTagIds = video.tags?.map((t) => t.tag.id) || [];
        const hasAllTags = state.selectedTagIds.every((id) => videoTagIds.includes(id));
        if (!hasAllTags) return false;
      }

      // Progress %
      const pos = history?.lastPosition || 0;
      const dur = video.duration || history?.duration || 0;
      const pct = dur > 0 ? (pos / dur) * 100 : 0;
      if (pct < state.minProgressPct || pct > state.maxProgressPct) return false;

      // Course only
      if (state.courseOnly) {
        const isCourse =
          video.mediaType === 'COURSE' ||
          (video.folder && video.folder.toLowerCase().includes('course')) ||
          (video.filePath && video.filePath.toLowerCase().includes('course'));
        if (!isCourse) return false;
      }

      return true;
    });
  }
}));
