import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MediaItem, Playlist } from '../src/renderer/src/stores/useMediaStore';
import {
  QUICK_PLAYLISTS_MAX_HEIGHT_RATIO,
  QUICK_PLAYLISTS_SEARCH_THRESHOLD,
  QUICK_PLAYLISTS_WIDTH,
  computeQuickPlaylistsPosition,
  estimateQuickPlaylistsHeight,
  filterPlaylistsByQuery,
  hasRenderablePlaylistArtwork,
  orderSidebarPlaylists,
  shouldShowQuickPlaylistSearch,
} from '../src/renderer/src/components/common/QuickPlaylistsPanel';
import { formatPlaylistSubtitle } from '../src/renderer/src/utils/mediaUtils';
import {
  SIDEBAR_STORAGE_KEY,
  readSidebarCollapsed,
  useSidebarStore,
} from '../src/renderer/src/stores/useSidebarStore';
import { switchAppearance } from '../src/renderer/src/stores/useAppearanceStore';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, String(v));
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
    clear: () => {
      map.clear();
    },
  };
}

function makeVideo(overrides: Partial<MediaItem> = {}): MediaItem {
  return {
    id: overrides.id ?? 'v-1',
    filePath: overrides.filePath ?? 'C:/Media/sample.mp4',
    fileName: overrides.fileName ?? 'sample.mp4',
    fileSize: overrides.fileSize ?? 1024,
    title: overrides.title ?? 'Sample',
    mediaType: overrides.mediaType ?? 'MOVIE',
    type: overrides.type ?? 'MOVIE',
    ...overrides,
  };
}

function makePlaylist(overrides: Partial<Playlist> = {}): Playlist {
  return {
    id: overrides.id ?? 'p-1',
    name: overrides.name ?? 'Playlist',
    isPinned: overrides.isPinned ?? false,
    isFavorite: overrides.isFavorite ?? false,
    videos: overrides.videos ?? [],
    studySource: overrides.studySource ?? null,
    ...overrides,
  };
}

describe('Quick Playlists helpers and viewport layout', () => {
  const storage = createMemoryStorage();

  beforeEach(() => {
    storage.clear();
    vi.stubGlobal('localStorage', storage);
    useSidebarStore.setState({ isSidebarCollapsed: true });
  });

  it('orders playlists identically to the expanded sidebar and survives invalid JSON', () => {
    const items = [
      makePlaylist({ id: 'c', name: 'Charlie', isPinned: false }),
      makePlaylist({ id: 'a', name: 'Alpha', isPinned: false }),
      makePlaylist({ id: 'b', name: 'Beta', isPinned: true }),
    ];

    expect(orderSidebarPlaylists(items, null).map((p) => p.id)).toEqual(['b', 'a', 'c']);
    expect(orderSidebarPlaylists(items, JSON.stringify(['c', 'a', 'b'])).map((p) => p.id)).toEqual([
      'c',
      'a',
      'b',
    ]);
    expect(orderSidebarPlaylists(items, '{broken-json').map((p) => p.id)).toEqual(['b', 'a', 'c']);
    expect(orderSidebarPlaylists(items, JSON.stringify(['c'])).map((p) => p.id)).toEqual([
      'c',
      'a',
      'b',
    ]);
  });

  it('shows quick search only when playlist count exceeds threshold', () => {
    expect(QUICK_PLAYLISTS_SEARCH_THRESHOLD).toBe(5);
    expect(shouldShowQuickPlaylistSearch(0)).toBe(false);
    expect(shouldShowQuickPlaylistSearch(5)).toBe(false);
    expect(shouldShowQuickPlaylistSearch(6)).toBe(true);
    expect(shouldShowQuickPlaylistSearch(20)).toBe(true);
  });

  it('filters playlist names case-insensitively with Unicode support without mutating input', () => {
    const items = [
      makePlaylist({ id: '1', name: 'DBMS Core' }),
      makePlaylist({ id: '2', name: 'Python Basics' }),
      makePlaylist({ id: '3', name: 'अध्याय संग्रह' }),
      makePlaylist({ id: '4', name: 'Café Study Mix' }),
    ];

    expect(filterPlaylistsByQuery(items, '')).toBe(items);
    expect(filterPlaylistsByQuery(items, '   ')).toBe(items);
    expect(filterPlaylistsByQuery(items, 'dbms').map((p) => p.id)).toEqual(['1']);
    expect(filterPlaylistsByQuery(items, 'PYTHON').map((p) => p.id)).toEqual(['2']);
    expect(filterPlaylistsByQuery(items, 'अध्याय').map((p) => p.id)).toEqual(['3']);
    expect(filterPlaylistsByQuery(items, 'café'.normalize('NFD')).map((p) => p.id)).toEqual(['4']);
    expect(filterPlaylistsByQuery(items, 'nonexistent')).toEqual([]);
  });

  it('positions floating panel beside collapsed rail and shifts upward near bottom edge', () => {
    const viewports = [
      [1280, 720],
      [1366, 768],
      [1536, 864],
      [1600, 900],
      [1920, 1080],
    ];

    for (const [vw, vh] of viewports) {
      const pos = computeQuickPlaylistsPosition(
        { top: 380, bottom: 424, right: 72, height: 44 },
        vw,
        vh,
        estimateQuickPlaylistsHeight(3, false)
      );
      expect(pos.left).toBe(80);
      expect(pos.width).toBe(QUICK_PLAYLISTS_WIDTH);
      expect(pos.left + pos.width).toBeLessThanOrEqual(vw - 8);
      expect(pos.top).toBeGreaterThanOrEqual(8);
      expect(pos.top + Math.min(estimateQuickPlaylistsHeight(3, false), pos.maxHeight)).toBeLessThanOrEqual(vh - 8);
      expect(pos.maxHeight).toBeLessThanOrEqual(Math.round(vh * QUICK_PLAYLISTS_MAX_HEIGHT_RATIO) + 1);
    }

    // Trigger near bottom flips upward to prevent clipping
    const bottomPos = computeQuickPlaylistsPosition(
      { top: 640, bottom: 684, right: 72, height: 44 },
      1280,
      720,
      estimateQuickPlaylistsHeight(6, true)
    );
    expect(bottomPos.top).toBeLessThan(400);
    expect(bottomPos.top).toBeGreaterThanOrEqual(80);
    expect(bottomPos.top + Math.min(estimateQuickPlaylistsHeight(6, true), bottomPos.maxHeight)).toBeLessThanOrEqual(712);

    // Narrow and short window adapts width/height cleanly
    const tinyPos = computeQuickPlaylistsPosition(
      { top: 300, bottom: 344, right: 72, height: 44 },
      320,
      400,
      estimateQuickPlaylistsHeight(25, true)
    );
    expect(tinyPos.left + tinyPos.width).toBeLessThanOrEqual(312);
    expect(tinyPos.top).toBeGreaterThanOrEqual(8);
    expect(tinyPos.maxHeight).toBeLessThanOrEqual(384);
  });

  it('detects playlist artwork, updates subtitles dynamically, and preserves Study sync metadata', () => {
    const empty = makePlaylist({ id: 'empty', name: 'Empty List', videos: [] });
    expect(hasRenderablePlaylistArtwork(empty)).toBe(false);
    expect(formatPlaylistSubtitle(empty.videos, false)).toBe('0 items');
    expect(formatPlaylistSubtitle(empty.videos, true)).toBe('0 Lessons');

    const withThumb = makePlaylist({
      id: 'movies',
      name: 'Feature Collection',
      videos: [
        { order: 0, video: makeVideo({ id: 'm1', mediaType: 'MOVIE', thumbnail: 'local-thumb://a.jpg' }) },
        { order: 1, video: makeVideo({ id: 'm2', mediaType: 'MOVIE' }) },
      ],
    });
    expect(hasRenderablePlaylistArtwork(withThumb)).toBe(true);
    expect(formatPlaylistSubtitle(withThumb.videos, false)).toBe('2 Movies');

    const studyLinked = makePlaylist({
      id: 'course-1',
      name: 'Algorithms',
      studySource: { folderId: 'f-1', manualOrder: false, autoSync: true },
      videos: [
        { order: 0, video: makeVideo({ id: 'l1', mediaType: 'COURSE' }) },
        { order: 1, video: makeVideo({ id: 'l2', mediaType: 'COURSE' }) },
        { order: 2, video: makeVideo({ id: 'l3', mediaType: 'COURSE' }) },
      ],
    });
    expect(formatPlaylistSubtitle(studyLinked.videos, true)).toBe('3 Lessons');
    expect(studyLinked.studySource?.autoSync).toBe(true);

    // Custom localStorage cover counts as renderable artwork
    storage.setItem('playlist-cover-custom-1', 'data:image/png;base64,abc');
    expect(hasRenderablePlaylistArtwork(makePlaylist({ id: 'custom-1' }))).toBe(true);
  });

  it('preserves collapsed global sidebar state across profile switches', () => {
    useSidebarStore.getState().setSidebarCollapsed(true);
    expect(storage.getItem(SIDEBAR_STORAGE_KEY)).toBe('true');

    switchAppearance('entertainment-id');
    expect(readSidebarCollapsed()).toBe(true);
    expect(useSidebarStore.getState().isSidebarCollapsed).toBe(true);

    switchAppearance('study-id');
    expect(readSidebarCollapsed()).toBe(true);
    expect(useSidebarStore.getState().isSidebarCollapsed).toBe(true);
  });
});