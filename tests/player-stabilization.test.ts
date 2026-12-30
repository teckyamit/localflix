import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import {
  calculateResumePercentage,
  formatQueueItemSubtitle,
  getCleanMediaDisplayTitle,
  parseTVShowEpisode,
  resolvePlaybackContext,
} from '../src/renderer/src/utils/upNextResolver';
import {
  resetProgressTracking,
  switchPlayer,
  usePlayerStore,
} from '../src/renderer/src/stores/usePlayerStore';
import { useMediaStore, type MediaItem } from '../src/renderer/src/stores/useMediaStore';
import { useProfileStore } from '../src/renderer/src/stores/useProfileStore';
import { buildArtworkCacheKey, resetArtworkCache } from '../src/renderer/src/utils/artworkCache';

function ep(id: string, fileName: string, overrides: Partial<MediaItem> = {}): MediaItem {
  return {
    id,
    profileId: 'ent',
    filePath: `C:\\Media\\web series\\season 1\\${fileName}`,
    fileName,
    fileSize: 500_000_000,
    title: fileName.replace(/\.(mp4|mkv)$/i, ''),
    type: 'EPISODE',
    mediaType: 'TV_SHOW',
    duration: 2904, // 48m 24s
    ...overrides,
  };
}

describe('Player Stabilization Regression Suite (Progress, Metadata, Titles & Queue)', () => {
  const e1 = ep('e1', '1.Money.Heist.S01E01.1080p.mkv', {
    watchHistory: { lastPosition: 435.6, duration: 2904, completed: false, lastWatched: new Date().toISOString() },
  });
  const e2 = ep('e2', '2.Money.Heist.S01E02.1080p.mkv');
  const e3 = ep('e3', '3.Money.Heist.S01E03.720p.mkv');
  const allEps = [e1, e2, e3];

  const savedWindow = globalThis.window;

  beforeEach(() => {
    resetProgressTracking();
    resetArtworkCache();
    useProfileStore.setState({
      activeProfile: { id: 'ent', name: 'Entertainment', avatar: '🎬', isDefault: true, kind: 'entertainment' },
      profiles: [
        { id: 'ent', name: 'Entertainment', avatar: '🎬', isDefault: true, kind: 'entertainment' },
        { id: 'study', name: 'Study', avatar: '📚', isDefault: false, kind: 'study' },
      ],
    });
    useMediaStore.setState({ mediaItems: allEps.map((i) => ({ ...i })) });
    usePlayerStore.getState().stopVideo();
  });

  afterEach(() => {
    globalThis.window = savedWindow;
    vi.restoreAllMocks();
  });

  it('TEST 1 & 2: seeking from 15% to 28:15 (58.37%) and immediately clicking Next preserves S01E01 progress in queue & canonical store', async () => {
    const saves: Array<{ id: string; t: number; d: number }> = [];
    (globalThis as unknown as { window: { api: { saveProgress: (id: string, t: number, d: number) => Promise<{ success: boolean; progress: MediaItem['watchHistory'] }> } } }).window = {
      api: {
        saveProgress: async (id, t, d) => {
          saves.push({ id, t, d });
          return {
            success: true,
            progress: { lastPosition: t, duration: d, completed: false, lastWatched: new Date().toISOString() },
          };
        },
      },
    };

    usePlayerStore.getState().playVideo(e1);
    usePlayerStore.getState().playNext({ position: 1695, duration: 2904 });
    await Promise.resolve();
    await Promise.resolve();

    expect(usePlayerStore.getState().currentVideo?.id).toBe('e2');
    const queueE1 = usePlayerStore.getState().videoQueue.find((v) => v.id === 'e1');
    const storeE1 = useMediaStore.getState().mediaItems.find((v) => v.id === 'e1');
    expect(Math.round(calculateResumePercentage(queueE1?.watchHistory?.lastPosition, 2904))).toBe(58);
    expect(storeE1?.watchHistory?.lastPosition).toBe(1695);
    expect(saves[0]).toEqual({ id: 'e1', t: 1695, d: 2904 });

    // Returning to E1 sees the updated resume timestamp
    usePlayerStore.getState().playPrevious();
    expect(usePlayerStore.getState().currentVideo?.watchHistory?.lastPosition).toBe(1695);
  });

  it('TEST 3 & 4: paused seek and backward seek (75% -> 30%) persist the latest intended position', async () => {
    usePlayerStore.getState().playVideo(e1);
    await usePlayerStore.getState().commitProgress('e1', 2178, 2904); // 75%
    expect(Math.round(calculateResumePercentage(useMediaStore.getState().mediaItems[0].watchHistory?.lastPosition, 2904))).toBe(75);
    await usePlayerStore.getState().commitProgress('e1', 871.2, 2904); // 30%
    expect(Math.round(calculateResumePercentage(useMediaStore.getState().mediaItems[0].watchHistory?.lastPosition, 2904))).toBe(30);
    expect(useMediaStore.getState().mediaItems[0].watchHistory?.lastPosition).toBeCloseTo(871.2, 3);
  });

  it('TEST 5 & 12: rejects spurious zero position during source swap unless allowZero is explicit', async () => {
    usePlayerStore.getState().playVideo(e1);
    await usePlayerStore.getState().commitProgress('e1', 1695, 2904);
    await usePlayerStore.getState().commitProgress('e1', 0, 2904); // simulated source swap reset
    expect(useMediaStore.getState().mediaItems[0].watchHistory?.lastPosition).toBe(1695);
    await usePlayerStore.getState().commitProgress('e1', 0, 2904, { allowZero: true });
    expect(useMediaStore.getState().mediaItems[0].watchHistory?.lastPosition).toBe(0);
  });

  it('restores a saved item by default and serializes an explicit replay after pending saves', async () => {
    const saves: number[] = [];
    vi.stubGlobal('window', { api: { saveProgress: async (_id: string, position: number) => {
      saves.push(position);
      return { success: true };
    } } });
    try {
      const player = usePlayerStore.getState();
      player.playVideo(e1);
      const pending = player.commitProgress('e1', 1742, 2904);
      player.playVideo(e1, [], { mode: 'resume' });
      expect(useMediaStore.getState().mediaItems[0].watchHistory?.lastPosition).toBe(1742);
      player.playVideo(e1, [], { mode: 'beginning' });
      await pending;
      await vi.waitFor(() => expect(saves.at(-1)).toBe(0));
      expect(useMediaStore.getState().mediaItems[0].watchHistory?.lastPosition).toBe(0);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('TEST 6: rapid transitions across 3 episodes retain each episode independent progress', async () => {
    usePlayerStore.getState().playVideo(e1);
    usePlayerStore.getState().playNext({ position: 1742.4, duration: 2904 }); // E1 -> 60%
    usePlayerStore.getState().playNext({ position: 1016.4, duration: 2904 }); // E2 -> 35%
    await usePlayerStore.getState().commitProgress('e3', 2090.88, 2904); // E3 -> 72%

    const byId = new Map(useMediaStore.getState().mediaItems.map((i) => [i.id, i]));
    expect(Math.round(calculateResumePercentage(byId.get('e1')?.watchHistory?.lastPosition, 2904))).toBe(60);
    expect(Math.round(calculateResumePercentage(byId.get('e2')?.watchHistory?.lastPosition, 2904))).toBe(35);
    expect(Math.round(calculateResumePercentage(byId.get('e3')?.watchHistory?.lastPosition, 2904))).toBe(72);
  });

  it('TEST 7: rejects cross-profile progress writes and isolates artwork cache keys by profileId', async () => {
    useProfileStore.setState({
      activeProfile: { id: 'study', name: 'Study', avatar: '📚', isDefault: false, kind: 'study' },
    });
    await usePlayerStore.getState().commitProgress('e1', 999, 2904, { profileId: 'ent' });
    expect(useMediaStore.getState().mediaItems.find((v) => v.id === 'e1')?.watchHistory?.lastPosition).toBe(435.6);
    expect(buildArtworkCacheKey('ent', 'e1', 'episode')).not.toBe(
      buildArtworkCacheKey('study', 'e1', 'episode')
    );
  });

  it('TEST 8: manual seek near end updates resume position without marking incomplete media as completed', async () => {
    usePlayerStore.getState().playVideo(e2);
    await usePlayerStore.getState().commitProgress('e2', 2800, 2904);
    const hist = useMediaStore.getState().mediaItems.find((v) => v.id === 'e2')?.watchHistory;
    expect(hist?.lastPosition).toBe(2800);
    expect(hist?.completed).toBe(false);
  });

  it('TEST 9 & 10: preserves fractional precision and computes consistent clamped percentages', () => {
    expect(calculateResumePercentage(1695.3456, 2904)).toBeCloseTo(58.3797, 3);
    expect(calculateResumePercentage(5000, 2904)).toBe(100);
    expect(calculateResumePercentage(-5, 2904)).toBe(0);
    expect(calculateResumePercentage(100, 0)).toBe(0);
    expect(calculateResumePercentage(Number.NaN, 100)).toBe(0);
    expect(calculateResumePercentage(100, Number.POSITIVE_INFINITY)).toBe(0);
  });

  it('TEST 11: stale pending write cannot overwrite a newer valid seek position', async () => {
    const sent: number[] = [];
    (globalThis as unknown as { window: { api: { saveProgress: (id: string, t: number, d: number) => Promise<{ success: boolean; progress: MediaItem['watchHistory'] }> } } }).window = {
      api: {
        saveProgress: (_id, t, d) => {
          sent.push(t);
          return Promise.resolve({
            success: true,
            progress: { lastPosition: t, duration: d, completed: false, lastWatched: new Date().toISOString() },
          });
        },
      },
    };

    const p1 = usePlayerStore.getState().commitProgress('e1', 500, 2904);
    const p2 = usePlayerStore.getState().commitProgress('e1', 1695, 2904);
    await Promise.all([p1, p2]);
    // Because p2 supersedes p1 synchronously in the serialized chain, stale 500 is skipped before IPC
    expect(sent).toEqual([1695]);
    expect(useMediaStore.getState().mediaItems.find((v) => v.id === 'e1')?.watchHistory?.lastPosition).toBe(1695);
  });

  it('TEST 20–24: cleans leading prefixes, preserves numeric titles, recovers duration, and removes duplicate episode identifiers', () => {
    expect(getCleanMediaDisplayTitle(e3, false)).toBe('Money Heist · S01E03');
    const numeric = ep('n1', '3.Body.Problem.S01E01.mkv');
    expect(getCleanMediaDisplayTitle(numeric, false)).toBe('3 Body Problem · S01E01');

    const parsed = parseTVShowEpisode(e1.fileName, e1.title, e1);
    expect(formatQueueItemSubtitle(e1, false, parsed)).toBe('S01E01 · 48m');
    expect(formatQueueItemSubtitle({ ...e1, duration: 0 }, false, parsed)).toBe('S01E01');

    // Duration recovery updates canonical zero-duration items without clobbering valid durations
    useMediaStore.setState({ mediaItems: [{ ...e2, duration: 0 }] });
    useMediaStore.getState().updateDuration('e2', 2910);
    expect(useMediaStore.getState().mediaItems[0].duration).toBe(2910);
    useMediaStore.getState().updateDuration('e2', 120);
    expect(useMediaStore.getState().mediaItems[0].duration).toBe(2910);
  });

  it('TEST 25: preserves existing episode sequencing and profile switch reset', () => {
    const ctx = resolvePlaybackContext(e2, allEps, 'entertainment');
    expect(ctx.previousItem?.id).toBe('e1');
    expect(ctx.nextItem?.id).toBe('e3');
    switchPlayer('study');
    expect(usePlayerStore.getState().videoQueue).toEqual([]);
  });
});
