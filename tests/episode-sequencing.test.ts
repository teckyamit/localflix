import { describe, it, expect, beforeEach } from 'vitest';
import {
  formatEpisodeCode,
  formatEpisodeDisplayTitle,
  formatQueueItemSubtitle,
  getNextPlayableItem,
  getPreviousPlayableItem,
  getRecommendationSectionTitle,
  getUpcomingEpisodes,
  getUpNextRecommendations,
  parseTVShowEpisode,
  resolvePlaybackContext,
  resolveSeasonQueue,
  resolveSeriesQueue,
} from '../src/renderer/src/utils/upNextResolver';
import { switchPlayer, usePlayerStore } from '../src/renderer/src/stores/usePlayerStore';
import { useMediaStore, type MediaItem } from '../src/renderer/src/stores/useMediaStore';
import { useProfileStore } from '../src/renderer/src/stores/useProfileStore';

function tvItem(
  id: string,
  fileName: string,
  overrides: Partial<MediaItem> = {}
): MediaItem {
  return {
    id,
    profileId: 'ent',
    filePath: `C:\\Media\\web series\\${fileName}`,
    fileName,
    fileSize: 500_000_000,
    title: fileName.replace(/\.(mp4|mkv|avi)$/i, ''),
    type: 'EPISODE',
    mediaType: 'TV_SHOW',
    duration: 0,
    ...overrides,
  };
}

describe('Up Next & Episode Sequencing Regression Suite', () => {
  const moneyHeistS1 = [
    tvItem('mh-s1e1', '1.Money.Heist.S01E01.1080p.x264.Hindi.mkv', { filePath: 'C:\\Media\\web series\\season 1\\1.Money.Heist.S01E01.1080p.x264.Hindi.mkv' }),
    tvItem('mh-s1e2', '2.Money.Heist.S01E02.1080p.x264.Hindi.mkv', { filePath: 'C:\\Media\\web series\\season 1\\2.Money.Heist.S01E02.1080p.x264.Hindi.mkv' }),
    tvItem('mh-s1e3', '3.Money.Heist.S01E03.720p..WEB-DL.Hindi.5.1-ENG.mkv', { filePath: 'C:\\Media\\web series\\season 1\\3.Money.Heist.S01E03.720p..WEB-DL.Hindi.5.1-ENG.mkv' }),
    tvItem('mh-s1e4', '4.Money.Heist.S01E04.1080p.x264.Hindi.mkv', { filePath: 'C:\\Media\\web series\\season 1\\4.Money.Heist.S01E04.1080p.x264.Hindi.mkv' }),
    tvItem('mh-s1e5', '5.Money.Heist.S01E05.1080p.x264.Hindi.mkv', { filePath: 'C:\\Media\\web series\\season 1\\5.Money.Heist.S01E05.1080p.x264.Hindi.mkv' }),
    tvItem('mh-s1e6', 'Money.Heist.S01E06.720p.WEB-DL.Hindi.mkv', { filePath: 'C:\\Media\\web series\\season 1\\Money.Heist.S01E06.720p.WEB-DL.Hindi.mkv' }),
    tvItem('mh-s1e9', 'Money.Heist.S01E09.720p.WEB-DL.Hindi.mkv', { filePath: 'C:\\Media\\web series\\season 1\\Money.Heist.S01E09.720p.WEB-DL.Hindi.mkv' }),
    tvItem('mh-s1e10', 'Money.Heist.S01E10.720p.WEB-DL.Hindi.mkv', { filePath: 'C:\\Media\\web series\\season 1\\Money.Heist.S01E10.720p.WEB-DL.Hindi.mkv' }),
    tvItem('mh-s1e13', 'Money.Heist.S01E13.720p.WEB-DL.Hindi.mkv', { filePath: 'C:\\Media\\web series\\season 1\\Money.Heist.S01E13.720p.WEB-DL.Hindi.mkv' }),
  ];

  const moneyHeistS2 = [
    tvItem('mh-s2e1', 'Money.Heist.S02E01.720p.WEB-DL.Hindi.mkv', { filePath: 'C:\\Media\\web series\\season 2\\Money.Heist.S02E01.720p.WEB-DL.Hindi.mkv' }),
    tvItem('mh-s2e2', 'Money.Heist.S02E02.720p.WEB-DL.Hindi.mkv', { filePath: 'C:\\Media\\web series\\season 2\\Money.Heist.S02E02.720p.WEB-DL.Hindi.mkv' }),
  ];

  const wednesday = [
    tvItem('wed-8', 'Wednesday.S01E08.720p.x264.mkv'),
    tvItem('wed-7', 'Wednesday.S01E07.720p.x264.mkv'),
    tvItem('wed-6', 'Wednesday.S01E06.720p.x264.mkv'),
    tvItem('wed-5', 'Wednesday.S01E05.720p.x264.mkv'),
  ];

  const mixedLibrary = [...wednesday, ...moneyHeistS2, ...moneyHeistS1].reverse();

  beforeEach(() => {
    useProfileStore.setState({
      activeProfile: { id: 'ent', name: 'Entertainment', avatar: '🎬', isDefault: true, kind: 'entertainment' },
      profiles: [
        { id: 'ent', name: 'Entertainment', avatar: '🎬', isDefault: true, kind: 'entertainment' },
        { id: 'study', name: 'Study', avatar: '📚', isDefault: false, kind: 'study' },
      ],
    });
    useMediaStore.setState({ mediaItems: mixedLibrary });
    usePlayerStore.getState().stopVideo();
  });

  it('TEST 1: Money Heist S01E03 resolves next S01E04 and previous S01E02', () => {
    const s1e3 = moneyHeistS1.find((v) => v.id === 'mh-s1e3')!;
    const ctx = resolvePlaybackContext(s1e3, mixedLibrary, 'entertainment');
    expect(ctx.source).toBe('series');
    expect(ctx.previousItem?.id).toBe('mh-s1e2');
    expect(ctx.nextItem?.id).toBe('mh-s1e4');
    expect(ctx.upcoming[0]?.id).toBe('mh-s1e4');
    expect(ctx.upcoming.some((i) => i.id === s1e3.id)).toBe(false);
    expect(ctx.upcoming.some((i) => i.id === 'mh-s1e2')).toBe(false);
  });

  it('TEST 2: natural numeric episode ordering places S01E10 immediately after S01E09', () => {
    const s1e9 = moneyHeistS1.find((v) => v.id === 'mh-s1e9')!;
    const ctx = resolvePlaybackContext(s1e9, mixedLibrary, 'entertainment');
    expect(ctx.nextItem?.id).toBe('mh-s1e10');
  });

  it('TEST 3: transitions seamlessly from S01E13 to S02E01 of the same series', () => {
    const s1e13 = moneyHeistS1.find((v) => v.id === 'mh-s1e13')!;
    const ctx = resolvePlaybackContext(s1e13, mixedLibrary, 'entertainment');
    expect(ctx.nextItem?.id).toBe('mh-s2e1');
    expect(ctx.upcoming.map((i) => i.id)).toEqual(['mh-s2e1', 'mh-s2e2']);
  });

  it('TEST 4: excludes Wednesday and unrelated series from Money Heist episode queue and recommendations', () => {
    const s1e3 = moneyHeistS1.find((v) => v.id === 'mh-s1e3')!;
    const ctx = resolvePlaybackContext(s1e3, mixedLibrary, 'entertainment');
    expect(ctx.queue.some((i) => i.id.startsWith('wed-'))).toBe(false);
    expect(getUpNextRecommendations(s1e3, mixedLibrary, 'entertainment')).toEqual([]);
    expect(getRecommendationSectionTitle(s1e3, 'entertainment', false, 1)).toBe(
      'SEASON 1 · UPCOMING EPISODES'
    );
  });

  it('TEST 5: strips leading sequence prefix on "3 Money Heist S01E03" while preserving numeric series titles and distinct spinoffs', () => {
    const prefixed = parseTVShowEpisode('3 Money Heist S01E03 720p WEB-DL Hindi.mkv');
    expect(prefixed?.showName).toBe('Money Heist');
    expect(prefixed?.season).toBe(1);
    expect(prefixed?.episode).toBe(3);
    expect(formatEpisodeDisplayTitle(prefixed!)).toBe('Money Heist · S01E03');

    const numericTitles = [
      ['1899.S01E01.mkv', '1899'],
      ['24.S01E01.mkv', '24'],
      ['3 Body Problem S01E01.mkv', '3 Body Problem'],
      ['13 Reasons Why S01E01.mkv', '13 Reasons Why'],
      ['The 100 S01E01.mkv', 'The 100'],
    ] as const;
    for (const [file, expected] of numericTitles) {
      expect(parseTVShowEpisode(file)?.showName).toBe(expected);
    }

    // Sibling consensus protects "3 Body Problem S01E03" from losing its leading "3"
    const threeBody = [
      tvItem('tb-1', '3 Body Problem S01E01.mkv'),
      tvItem('tb-2', '3 Body Problem S01E02.mkv'),
      tvItem('tb-3', '3 Body Problem S01E03.mkv'),
    ];
    const tbSeries = resolveSeriesQueue(threeBody[2], threeBody);
    expect(tbSeries.currentEpisode?.showName).toBe('3 Body Problem');
    expect(tbSeries.queue.map((i) => i.id)).toEqual(['tb-1', 'tb-2', 'tb-3']);

    // Distinct spinoffs must never merge
    const spinoffs = [
      tvItem('mh-1', 'Money Heist S01E01.mkv'),
      tvItem('mhk-1', 'Money Heist Korea S01E01.mkv'),
      tvItem('mhb-1', 'Money Heist Berlin S01E01.mkv'),
    ];
    expect(resolveSeriesQueue(spinoffs[0], spinoffs).queue.map((i) => i.id)).toEqual(['mh-1']);
    expect(resolveSeriesQueue(spinoffs[1], spinoffs).queue.map((i) => i.id)).toEqual(['mhk-1']);
    expect(resolveSeriesQueue(spinoffs[2], spinoffs).queue.map((i) => i.id)).toEqual(['mhb-1']);

    // Handles S05Ep1 and pack override S05e02 (Ep 06-10) even when derived season/episode hints are set
    const s5 = [
      tvItem('mh-s5e2', 'Money Heist S05E02.mp4', { season: 5, episode: 2 }),
      tvItem('mh-s5p', 'Money Heist S05e02 (Ep 06-10) Dual Audio Hindi 720p WEB-DL.mkv', { season: 5, episode: 2 }),
      tvItem('mh-s5e1', 'Money Heist S05Ep1.mp4', { season: 5, episode: 1 }),
    ];
    const s5Resolved = resolveSeriesQueue(s5[2], s5);
    expect(s5Resolved.queue.map((i) => i.id)).toEqual(['mh-s5e1', 'mh-s5e2', 'mh-s5p']);
    expect(formatEpisodeCode(s5Resolved.parsedById.get('mh-s5p')!)).toBe('S05E06–10');

    // Season folder fallback, Season 1 Episode 4, 1x05, Part 1 Episode 06
    expect(parseTVShowEpisode('Episode 04.mkv', undefined, { filePath: 'C:\\Shows\\Dark\\Season 2\\Episode 04.mkv' })).toMatchObject({
      showName: 'Dark',
      season: 2,
      episode: 4,
    });
    expect(parseTVShowEpisode('Money Heist Season 1 Episode 4.mkv')).toMatchObject({ showName: 'Money Heist', season: 1, episode: 4 });
    expect(parseTVShowEpisode('Money Heist 1x05.mp4')).toMatchObject({ showName: 'Money Heist', season: 1, episode: 5 });
    expect(parseTVShowEpisode('Money Heist Part 1 Episode 06.mp4')).toMatchObject({ showName: 'Money Heist', season: 1, episode: 6 });
  });

  it('TEST 6: detects episode gaps (1, 2, 3, 5, 6) cleanly without crashing or looping', () => {
    const gapped = [
      tvItem('g1', 'Show S01E01.mkv'),
      tvItem('g2', 'Show S01E02.mkv'),
      tvItem('g3', 'Show S01E03.mkv'),
      tvItem('g5', 'Show S01E05.mkv'),
      tvItem('g6', 'Show S01E06.mkv'),
    ];
    const ctx = resolvePlaybackContext(gapped[2], gapped, 'entertainment');
    expect(ctx.nextItem?.id).toBe('g5');
    expect(ctx.gapsByItemId['g5']).toEqual([4]);
    expect(resolveSeasonQueue(gapped[0], gapped).length).toBe(5);
  });

  it('TEST 7: final episode of final season has no next episode and never falls back to unrelated series', () => {
    const last = moneyHeistS2[moneyHeistS2.length - 1];
    const ctx = resolvePlaybackContext(last, mixedLibrary, 'entertainment');
    expect(ctx.nextItem).toBeNull();
    expect(ctx.upcoming).toEqual([]);
    expect(getNextPlayableItem(ctx.queue, ctx.currentIndex, 'none')).toBeNull();
  });

  it('TEST 8 & 9: opening an episode from Search or Continue Watching recovers the series queue and resume mode', () => {
    const s1e3 = moneyHeistS1.find((v) => v.id === 'mh-s1e3')!;
    const s1e3WithProgress: MediaItem = {
      ...s1e3,
      watchHistory: { lastPosition: 420, duration: 2900, completed: false },
    };
    usePlayerStore.getState().playVideo(s1e3WithProgress, [], { mode: 'resume' });
    const state = usePlayerStore.getState();
    expect(state.contextSource).toBe('series');
    expect(state.playbackMode).toBe('resume');
    expect(state.currentVideo?.watchHistory?.lastPosition).toBe(420);
    expect(getPreviousPlayableItem(state.videoQueue, state.currentQueueIndex)?.id).toBe('mh-s1e2');
    expect(getNextPlayableItem(state.videoQueue, state.currentQueueIndex)?.id).toBe('mh-s1e4');
  });

  it('TEST 10: explicit mixed manual playlist preserves exact user sequence', () => {
    const movie: MediaItem = {
      id: 'm1',
      profileId: 'ent',
      filePath: 'C:\\Media\\Movie.mp4',
      fileName: 'Movie.mp4',
      fileSize: 1000,
      title: 'Movie',
      type: 'MOVIE',
      mediaType: 'MOVIE',
    };
    const song: MediaItem = {
      id: 's1',
      profileId: 'ent',
      filePath: 'C:\\Media\\Song.mp3',
      fileName: 'Song.mp3',
      fileSize: 100,
      title: 'Song',
      type: 'MUSIC',
      mediaType: 'MUSIC',
    };
    const manual = [movie, moneyHeistS1[2], song];
    usePlayerStore.getState().playVideo(manual[0], manual);
    const state = usePlayerStore.getState();
    expect(state.isManualQueue).toBe(true);
    expect(state.contextSource).toBe('playlist');
    expect(state.videoQueue.map((i) => i.id)).toEqual(['m1', 'mh-s1e3', 's1']);
  });

  it('TEST 11: Entertainment TV episodes never display "Course Video" or repeat episode identifiers', () => {
    const s1e4 = moneyHeistS1.find((v) => v.id === 'mh-s1e4')!;
    const info = parseTVShowEpisode(s1e4.fileName, s1e4.title, s1e4);
    expect(formatQueueItemSubtitle(s1e4, false, info)).toBe('S01E04');
    expect(formatQueueItemSubtitle({ ...s1e4, duration: 3120 }, false, info)).toBe(
      'S01E04 · 52m'
    );
    expect(formatQueueItemSubtitle(s1e4, false, null)).not.toContain('Course Video');
  });

  it('TEST 12: isolates Season 0 specials and deduplicates duplicate quality files keeping current selection', () => {
    const eps = [
      tvItem('s0e1', 'Show S00E01 Special.mkv'),
      tvItem('s1e1-720', 'Show S01E01 720p.mkv'),
      tvItem('s1e1-1080', 'Show S01E01 1080p.mkv'),
      tvItem('s1e2', 'Show S01E02.mkv'),
    ];
    const resolved = resolveSeriesQueue(eps[2], eps);
    expect(resolved.queue.map((i) => i.id)).toEqual(['s1e1-1080', 's1e2']);
    expect(resolveSeriesQueue(eps[0], eps).queue.map((i) => i.id)).toEqual(['s0e1']);
  });

  it('TEST 13: previous and next items are enabled whenever valid neighbors exist', () => {
    const s1e3 = moneyHeistS1.find((v) => v.id === 'mh-s1e3')!;
    const ctx = resolvePlaybackContext(s1e3, mixedLibrary, 'entertainment');
    expect(Boolean(ctx.previousItem)).toBe(true);
    expect(Boolean(ctx.nextItem)).toBe(true);
    expect(getUpcomingEpisodes(ctx.queue, ctx.currentIndex).length).toBeGreaterThan(0);
  });

  it('TEST 14: switching profiles clears the previous playback queue completely', () => {
    usePlayerStore.getState().playVideo(moneyHeistS1[2]);
    expect(usePlayerStore.getState().videoQueue.length).toBeGreaterThan(1);
    switchPlayer('study');
    const after = usePlayerStore.getState();
    expect(after.currentVideo).toBeNull();
    expect(after.videoQueue).toEqual([]);
    expect(after.currentQueueIndex).toBe(-1);
    expect(after.playerMode).toBe('hidden');
  });

  it('TEST 15: rapid switching increments queueRequestToken and stale refreshes cannot overwrite active queue', () => {
    const s1e3 = moneyHeistS1.find((v) => v.id === 'mh-s1e3')!;
    const wed6 = wednesday.find((v) => v.id === 'wed-6')!;
    usePlayerStore.getState().playVideo(s1e3);
    const token1 = usePlayerStore.getState().queueRequestToken;
    usePlayerStore.getState().playVideo(wed6);
    const token2 = usePlayerStore.getState().queueRequestToken;
    expect(token2).toBeGreaterThan(token1);
    // Calling refreshPlaybackQueue with stale library containing only Money Heist cannot hijack Wednesday
    usePlayerStore.getState().refreshPlaybackQueue(moneyHeistS1);
    expect(usePlayerStore.getState().currentVideo?.id).toBe('wed-6');
    expect(usePlayerStore.getState().videoQueue.every((i) => i.id.startsWith('wed-'))).toBe(true);
  });

  it('Study profile resolves natural-sorted lecture queue automatically without TV recommendations', () => {
    const lectures: MediaItem[] = [
      { id: 'l10', profileId: 'study', filePath: 'C:\\Study\\OS\\Lecture 10.mp4', fileName: 'Lecture 10.mp4', fileSize: 1, title: 'Lecture 10', folder: 'OS', type: 'COURSE', mediaType: 'COURSE' },
      { id: 'l2', profileId: 'study', filePath: 'C:\\Study\\OS\\Lecture 2.mp4', fileName: 'Lecture 2.mp4', fileSize: 1, title: 'Lecture 2', folder: 'OS', type: 'COURSE', mediaType: 'COURSE' },
      { id: 'l1', profileId: 'study', filePath: 'C:\\Study\\OS\\Lecture 1.mp4', fileName: 'Lecture 1.mp4', fileSize: 1, title: 'Lecture 1', folder: 'OS', type: 'COURSE', mediaType: 'COURSE' },
    ];
    const ctx = resolvePlaybackContext(lectures[1], lectures, 'study');
    expect(ctx.source).toBe('course');
    expect(ctx.queue.map((i) => i.id)).toEqual(['l1', 'l2', 'l10']);
    expect(ctx.previousItem?.id).toBe('l1');
    expect(ctx.nextItem?.id).toBe('l10');
  });
});
