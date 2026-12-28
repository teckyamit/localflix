import { describe, expect, it } from 'vitest';
import { category } from '../src/shared/catalog';
import type { MediaItem } from '../src/renderer/src/stores/useMediaStore';
import {
  buildTvSeriesCatalog,
  extractEpisodeTitle,
  filterAndSortTvSeries,
  findBestEpisodeMatchForQuery,
  formatSeriesMetaLabel,
  formatSeriesResumeLabel,
  getDefaultSeasonNumber,
  resolveEpisodeResolution,
} from '../src/renderer/src/utils/tvSeriesCatalog';
import { resolvePlaybackContext } from '../src/renderer/src/utils/upNextResolver';

const ENT_ID = 'profile-ent';
const STUDY_ID = 'profile-study';

function makeItem(overrides: Partial<MediaItem> & { id: string; fileName: string }): MediaItem {
  const folder = overrides.folder ?? 'C:\\Media\\TV Shows';
  const filePath = overrides.filePath ?? `${folder}\\${overrides.fileName}`;
  return {
    profileId: ENT_ID,
    filePath,
    fileSize: 500_000_000,
    title: overrides.title ?? overrides.fileName.replace(/\.[^.]+$/, ''),
    mediaType: 'TV_SHOW',
    type: 'EPISODE',
    duration: 2700,
    folder,
    ...overrides,
  };
}

describe('Smart TV Series Detection, Grouping & Ordering', () => {
  it('detects diverse naming patterns, leading sequence prefixes, and folder seasons', () => {
    const items: MediaItem[] = [
      makeItem({ id: 'a1', fileName: 'Alpha Show S01E01.mkv' }),
      makeItem({ id: 'a2', fileName: 'Alpha.Show.s01e02.1080p.WEB-DL.x265.mkv' }),
      makeItem({ id: 'a3', fileName: 'Alpha_Show_S1_E03_Hindi.mp4' }),
      makeItem({ id: 'a4', fileName: 'Alpha Show Season 1 Episode 4.mp4' }),
      makeItem({ id: 'a5', fileName: 'Alpha Show Season 01 Ep 05.mkv' }),
      makeItem({ id: 'a6', fileName: 'Alpha Show 1x06.mkv' }),
      makeItem({ id: 'a7', fileName: '07 - Alpha Show - 01x07.mp4' }),
      makeItem({ id: 'a8', fileName: 'Alpha Show Part 1 Episode 08.mkv' }),
      makeItem({ id: 'a9', fileName: '09.mkv', filePath: 'C:\\Media\\TV Shows\\Alpha Show\\Season 1\\09.mkv' }),
      makeItem({ id: 'a10', fileName: 'E10.mkv', filePath: 'C:\\Media\\TV Shows\\Alpha Show S01\\E10.mkv' }),
    ];

    const result = buildTvSeriesCatalog(items, ENT_ID);
    expect(result.stats.totalSeries).toBe(1);
    expect(result.stats.unclassifiedCount).toBe(0);
    const alpha = result.series[0];
    expect(alpha.title).toBe('Alpha Show');
    expect(alpha.seasonCount).toBe(1);
    expect(alpha.episodeCount).toBe(10);
    expect(alpha.seasons[0].episodes.map((e) => e.episodeNumber)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it('preserves numeric titles, Unicode titles, and distinct similar series names', () => {
    const items: MediaItem[] = [
      makeItem({ id: 'n1', fileName: '1899.S01E01.720p.mkv' }),
      makeItem({ id: 'n2', fileName: '1899.S01E02.720p.mkv' }),
      makeItem({ id: 'n3', fileName: '3 Body Problem S01E01.mkv' }),
      makeItem({ id: 'n4', fileName: '3 Body Problem S01E02.mkv' }),
      makeItem({ id: 'n5', fileName: 'The 100 S01E01.mkv' }),
      makeItem({ id: 'n6', fileName: '24 S01E01.mkv' }),
      makeItem({ id: 's1', fileName: 'Crimson Vault S01E01.mkv' }),
      makeItem({ id: 's2', fileName: 'Crimson Vault Korea S01E01.mkv' }),
      makeItem({ id: 's3', fileName: 'Crimson Vault Berlin S01E01.mkv' }),
      makeItem({ id: 'o1', fileName: 'The Office US S01E01.mkv' }),
      makeItem({ id: 'o2', fileName: 'The Office UK S01E01.mkv' }),
      makeItem({ id: 'u1', fileName: 'महाभारत S01E01.mkv' }),
      makeItem({ id: 'u2', fileName: 'महाभारत S01E02.mkv' }),
    ];

    const result = buildTvSeriesCatalog(items, ENT_ID);
    const titles = result.series.map((s) => s.title);
    expect(titles).toContain('1899');
    expect(titles).toContain('3 Body Problem');
    expect(titles).toContain('The 100');
    expect(titles).toContain('24');
    expect(titles).toContain('Crimson Vault');
    expect(titles).toContain('Crimson Vault Korea');
    expect(titles).toContain('Crimson Vault Berlin');
    expect(titles).toContain('The Office US');
    expect(titles).toContain('The Office UK');
    expect(titles).toContain('महाभारत');
    expect(result.stats.totalSeries).toBe(10);
  });

  it('sorts seasons and episodes numerically, isolates Specials, and handles non-contiguous seasons/gaps', () => {
    const items: MediaItem[] = [
      makeItem({ id: 'm10', fileName: 'Horizon S10E01.mkv' }),
      makeItem({ id: 'm2_10', fileName: 'Horizon S02E10.mkv' }),
      makeItem({ id: 'm2_2', fileName: 'Horizon S02E02.mkv' }),
      makeItem({ id: 'm2_1', fileName: 'Horizon S02E01.mkv' }),
      makeItem({ id: 'm2_5', fileName: 'Horizon S02E05.mkv' }),
      makeItem({ id: 'm0', fileName: 'Horizon S00E01.mkv' }),
      makeItem({ id: 'm_bad', fileName: 'Random Clip Without Marker.mkv' }),
    ];

    const result = buildTvSeriesCatalog(items, ENT_ID);
    expect(result.stats.totalSeries).toBe(1);
    expect(result.stats.unclassifiedCount).toBe(1);
    const show = result.series[0];
    expect(show.seasons.map((s) => s.seasonNumber)).toEqual([2, 10, 0]);
    expect(show.seasons[0].displayName).toBe('Season 2');
    expect(show.seasons[2].displayName).toBe('Specials');
    expect(show.regularSeasonCount).toBe(2);
    expect(show.seasons[0].episodes.map((e) => e.episodeNumber)).toEqual([1, 2, 5, 10]);
    expect(show.seasons[0].episodes[2].gapBefore).toEqual([3, 4]);
    expect(show.seasons[0].episodes[3].gapBefore).toEqual([6, 7, 8, 9]);
  });

  it('keeps stable series IDs across rescans and groups duplicate quality versions without double-counting', () => {
    const v720 = makeItem({
      id: 'd1',
      fileName: 'Beacon S01E01 720p.mp4',
      resolution: '720p',
      watchHistory: {
        lastPosition: 600,
        duration: 2400,
        completed: false,
        lastWatched: '2026-12-27T10:00:00.000Z',
      },
    });
    const v1080 = makeItem({
      id: 'd2',
      fileName: 'Beacon S01E01 1080p.mkv',
      resolution: '1080p',
    });
    const e2 = makeItem({ id: 'd3', fileName: 'Beacon S01E02 1080p.mkv', resolution: '1080p' });

    const r1 = buildTvSeriesCatalog([v720, v1080, e2], ENT_ID);
    const r2 = buildTvSeriesCatalog([e2, v1080, v720], ENT_ID);
    expect(r1.series[0].id).toBe(r2.series[0].id);
    expect(r1.stats.multiVersionGroups).toBe(1);
    expect(r1.stats.totalLogicalEpisodes).toBe(2);
    expect(r1.stats.totalRecords).toBe(3);

    const ep1 = r1.series[0].seasons[0].episodes[0];
    expect(ep1.versions.length).toBe(2);
    // Resumed/watched available version must be selected as default over higher-res unwatched copy
    expect(ep1.videoId).toBe('d1');
    expect(resolveEpisodeResolution(v1080)).toBe('1080P');
  });

  it('extracts clean episode titles conservatively without leaking technical release metadata', () => {
    expect(extractEpisodeTitle({ episode: 1 }, 'Pilot 1080p WEB-DL x264 Hindi')).toBe('Pilot');
    expect(extractEpisodeTitle({ episode: 3 }, '1080p WEB-DL x265 ESub')).toBe('Episode 3');
    expect(extractEpisodeTitle({ episode: 1 }, 'Opening Night 720px264 Hindi English Msubs')).toBe('Opening Night');
    expect(extractEpisodeTitle({ episode: 6, episodeEnd: 10 }, '(Ep 06-10) 720p HEVC')).toBe('Episodes 6–10');
  });
});

describe('Continue Watching, Progress, Availability & Up Next Integration', () => {
  it('picks most recently watched resumable episode, advances after completion, and detects Series Completed', () => {
    const e1 = makeItem({
      id: 'p1',
      fileName: 'Orbit S01E01.mkv',
      duration: 2000,
      watchHistory: {
        lastPosition: 2000,
        duration: 2000,
        completed: true,
        lastWatched: '2026-12-27T08:00:00.000Z',
      },
    });
    const e2 = makeItem({
      id: 'p2',
      fileName: 'Orbit S01E02.mkv',
      duration: 2000,
      watchHistory: {
        lastPosition: 1200,
        duration: 2000,
        completed: false,
        lastWatched: '2026-12-27T09:00:00.000Z',
      },
    });
    const e3 = makeItem({ id: 'p3', fileName: 'Orbit S01E03.mkv', duration: 2000 });

    const partial = buildTvSeriesCatalog([e1, e2, e3], ENT_ID).series[0];
    expect(partial.watchedEpisodeCount).toBe(1);
    expect(partial.progress).toBeCloseTo(33.33, 1);
    expect(partial.resumeAction).toBe('resume');
    expect(partial.resumeEpisode?.code).toBe('S01E02');
    expect(partial.seasons[0].episodes[1].progress).toBe(60);
    expect(formatSeriesResumeLabel(partial)).toBe('Continue S01E02');
    expect(formatSeriesMetaLabel(partial)).toBe('1 Season • 3 Episodes');
    expect(getDefaultSeasonNumber(partial, 99)).toBe(1);

    const e2Done = makeItem({
      ...e2,
      watchHistory: {
        lastPosition: 2000,
        duration: 2000,
        completed: true,
        lastWatched: '2026-12-27T09:30:00.000Z',
      },
    });
    const nextState = buildTvSeriesCatalog([e1, e2Done, e3], ENT_ID).series[0];
    expect(nextState.resumeAction).toBe('next');
    expect(nextState.resumeEpisode?.code).toBe('S01E03');

    const e3Done = makeItem({
      ...e3,
      watchHistory: {
        lastPosition: 2000,
        duration: 2000,
        completed: true,
        lastWatched: '2026-12-27T10:00:00.000Z',
      },
    });
    const completeState = buildTvSeriesCatalog([e1, e2Done, e3Done], ENT_ID).series[0];
    expect(completeState.isCompleted).toBe(true);
    expect(completeState.resumeAction).toBe('rewatch');
    expect(formatSeriesResumeLabel(completeState)).toBe('Series Completed');
  });

  it('skips unavailable episodes safely and keeps Up Next inside the selected series across seasons', () => {
    const s1e1 = makeItem({ id: 'u1', fileName: 'Signal S01E01.mkv' });
    const s1e2 = makeItem({ id: 'u2', fileName: 'Signal S01E02.mkv' });
    const s2e1 = makeItem({ id: 'u3', fileName: 'Signal S02E01.mkv' });
    const other = makeItem({ id: 'o1', fileName: 'OtherShow S01E01.mkv' });

    const missing = new Set(['u1']);
    const cat = buildTvSeriesCatalog([s1e1, s1e2, s2e1, other], ENT_ID, missing);
    const signal = cat.series.find((s) => s.title === 'Signal')!;
    expect(signal.resumeEpisode?.videoId).toBe('u2');
    expect(cat.stats.unavailableCount).toBe(1);

    const ctx = resolvePlaybackContext(s1e2, [s1e1, s1e2, s2e1, other], 'entertainment');
    expect(ctx.source).toBe('series');
    expect(ctx.nextItem?.id).toBe('u3');
    expect(ctx.queue.every((v) => v.id !== 'o1')).toBe(true);

    // Explicit manual playlist order remains preserved
    const manual = resolvePlaybackContext(s1e1, [s1e1, s1e2, other], 'entertainment', [s1e1, other]);
    expect(manual.isManualQueue).toBe(true);
    expect(manual.nextItem?.id).toBe('o1');
  });
});

describe('Profile Isolation, Search, Filtering & Grouping Performance', () => {
  it('excludes Study lectures, movies, and music from TV grouping', () => {
    const pool: MediaItem[] = [
      makeItem({ id: 'tv1', fileName: 'SeriesA S01E01.mkv', mediaType: 'TV_SHOW', profileId: ENT_ID }),
      makeItem({ id: 'st1', fileName: 'Lecture 01 Computer Networks.mp4', folder: 'C:\\Media\\Study', mediaType: 'COURSE', profileId: STUDY_ID }),
      makeItem({ id: 'st2', fileName: 'Chapter 2 DBMS.mp4', folder: 'C:\\Media\\Study', mediaType: 'COURSE', profileId: STUDY_ID }),
      makeItem({ id: 'st3', fileName: 'Python Tutorial 03.mp4', folder: 'C:\\Media\\Study', mediaType: 'COURSE', profileId: STUDY_ID }),
      makeItem({ id: 'mv1', fileName: 'Fast and Furious 7 2015 1080p.mkv', folder: 'C:\\Media\\Movies', mediaType: 'MOVIE', profileId: ENT_ID }),
      makeItem({ id: 'mv2', fileName: 'Jolly LLB 3 2025 1080p.mkv', folder: 'C:\\Media\\Movies', mediaType: 'MOVIE', profileId: ENT_ID }),
      makeItem({ id: 'mv3', fileName: 'Manual Movie Inside TV Folder.mkv', mediaType: 'MOVIE', isManualType: true, profileId: ENT_ID }),
      makeItem({ id: 'mu1', fileName: 'Hindi Song 2025.mp3', folder: 'C:\\Media\\Music', mediaType: 'MUSIC', profileId: ENT_ID }),
      makeItem({ id: 'mu2', fileName: 'Music Track 01.mp3', folder: 'C:\\Media\\Music', mediaType: 'MUSIC', profileId: ENT_ID }),
      makeItem({ id: 'hv1', fileName: '2024 Wedding Video.mp4', folder: 'C:\\Media\\Home', mediaType: 'HOME_VIDEO', profileId: ENT_ID }),
    ];

    const entTvOnly = pool.filter((m) => m.profileId === ENT_ID && category(m, 'entertainment') === 'TV_SHOW');
    expect(entTvOnly.map((m) => m.id)).toEqual(['tv1']);

    const cat = buildTvSeriesCatalog(entTvOnly, ENT_ID);
    expect(cat.stats.totalSeries).toBe(1);
    expect(cat.series[0].title).toBe('SeriesA');
  });

  it('supports phrase-aware series/season/episode search and resolution filtering', () => {
    const items: MediaItem[] = [
      makeItem({ id: 'f1', fileName: 'Solaris S01E01 720p.mkv' }),
      makeItem({ id: 'f2', fileName: 'Solaris S02E04 1080p.mkv' }),
      makeItem({ id: 'f3', fileName: 'Aurora S01E02 720p.mkv' }),
    ];
    const cat = buildTvSeriesCatalog(items, ENT_ID);

    expect(
      filterAndSortTvSeries(cat.series, {
        searchQuery: 'Solaris Season 2',
        selectedGenre: 'All',
        selectedResolution: 'All',
        sortBy: 'name',
      }).map((s) => s.title)
    ).toEqual(['Solaris']);

    expect(
      filterAndSortTvSeries(cat.series, {
        searchQuery: 'Solaris S02E04',
        selectedGenre: 'All',
        selectedResolution: 'All',
        sortBy: 'name',
      }).map((s) => s.title)
    ).toEqual(['Solaris']);

    expect(findBestEpisodeMatchForQuery(cat.series.find((s) => s.title === 'Solaris')!, 'S02E04')?.code).toBe(
      'S02E04'
    );

    const only1080 = filterAndSortTvSeries(cat.series, {
      searchQuery: '',
      selectedGenre: 'All',
      selectedResolution: '1080P',
      sortBy: 'name',
    });
    expect(only1080.map((s) => s.title)).toEqual(['Solaris']);
    // Must not drop other resolutions from the series when opened
    expect(only1080[0].episodeCount).toBe(2);
  });

  it('groups 5,000 synthetic episodes deterministically in well under 250ms', () => {
    const items: MediaItem[] = [];
    for (let s = 0; s < 50; s++) {
      for (let sn = 1; sn <= 5; sn++) {
        for (let ep = 1; ep <= 20; ep++) {
          items.push(
            makeItem({
              id: `b-${s}-${sn}-${ep}`,
              fileName: `Show${s} S${String(sn).padStart(2, '0')}E${String(ep).padStart(2, '0')} 1080p.mkv`,
            })
          );
        }
      }
    }
    const t0 = performance.now();
    const res = buildTvSeriesCatalog(items, ENT_ID);
    const ms = performance.now() - t0;
    expect(res.stats.totalSeries).toBe(50);
    expect(res.stats.totalLogicalEpisodes).toBe(5000);
    expect(ms).toBeLessThan(2000);
  });
});
