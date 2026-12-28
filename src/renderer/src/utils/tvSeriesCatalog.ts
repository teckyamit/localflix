import type { MediaItem } from '../stores/useMediaStore';
import {
  buildSiblingStats,
  calculateResumePercentage,
  finalizeEpisodeInfo,
  formatEpisodeCode,
  naturalCompare,
  parseEpisodeCore,
  type TVShowEpisodeInfo,
} from './upNextResolver';

export type TvViewMode = 'series' | 'episodes';
export type TvSortOption = 'name' | 'recent' | 'watched' | 'size';
export type SeriesResumeAction = 'start' | 'resume' | 'next' | 'rewatch';

export interface TVEpisode {
  /** Stable logical slot identifier scoped to series, season, and episode span. */
  id: string;
  /** Default playable video ID. */
  videoId: string;
  /** Default playable media item. */
  video: MediaItem;
  /** All files matching this logical episode slot (length > 1 when duplicates exist). */
  versions: MediaItem[];
  seasonNumber: number;
  episodeNumber: number;
  episodeEnd?: number;
  code: string;
  title: string;
  duration: number;
  resolution?: string;
  resumePosition: number;
  progress: number;
  completed: boolean;
  available: boolean;
  lastWatchedAt?: string;
  createdAt?: string;
  fileSize: number;
  gapBefore?: number[];
}

export interface TVSeason {
  seasonNumber: number;
  displayName: string;
  isSpecial: boolean;
  episodeCount: number;
  watchedEpisodeCount: number;
  progress: number;
  episodes: TVEpisode[];
}

export interface TVSeries {
  /** Stable virtual series identity derived from profileId + normalized seriesKey. */
  id: string;
  profileId: string;
  seriesKey: string;
  title: string;
  normalizedTitle: string;
  /** Regular season count (or total season count when only Specials exist). */
  seasonCount: number;
  regularSeasonCount: number;
  episodeCount: number;
  watchedEpisodeCount: number;
  progress: number;
  isCompleted: boolean;
  seasons: TVSeason[];
  allEpisodes: TVEpisode[];
  thumbnailItem: MediaItem;
  resumeEpisode?: TVEpisode;
  resumeAction: SeriesResumeAction;
  lastWatchedAt?: string;
  latestCreatedAt?: string;
  totalFileSize: number;
  genres: string[];
  resolutions: string[];
  searchText: string;
}

export interface TVSeriesCatalogStats {
  totalRecords: number;
  totalSeries: number;
  totalSeasons: number;
  totalLogicalEpisodes: number;
  multiVersionGroups: number;
  unclassifiedCount: number;
  unavailableCount: number;
}

export interface TVSeriesCatalogResult {
  series: TVSeries[];
  unclassified: MediaItem[];
  stats: TVSeriesCatalogStats;
}

const TECHNICAL_CUTOFF_RE =
  /(?:^|[\s._\-\[\]()])(?:(?:480p|720p|1080p|2160p|4k|8k)(?:x264|x265|hevc|avc|\b)|uhd|hdr10\+?|hdr|sdr|dv|dolby|web[\s._-]?dl|webrip|bluray|blu[\s._-]?ray|bdrip|brrip|hdrip|dvdrip|remux|amzn|nf|dsnp|hmax|atvp|hevc|avc|h[\s._-]?264|h[\s._-]?265|x264|x265|10bit|8bit|aac|ac3|eac3|e-ac3|dts|ddp?\d(?:\.\d)?|dd\d(?:\.\d)?|atmos|dual[\s._-]?audio|multi[\s._-]?audio|hindi|english|eng|hin|tamil|telugu|malayalam|kannada|spanish|french|german|korean|japanese|chinese|esubs?|msubs?|hardsub|sub|subs|org|proper|repack|complete|extended|uncut|unrated|hdhub4u|vegamovies|moviesflix|mkvcinemas|filmyzilla|yts|rarbg|psa|tgx|torrentgalaxy|eztv|bollyflix|cinevood|katmoviehd|1xbet)\b/i;

const RESOLUTION_TOKEN_RE = /(?:^|[\s._\-\[\]()])(2160p|1080p|720p|480p|360p|4k|8k)(?=x264|x265|hevc|[^a-z0-9]|$)/i;

const COMPAT_CONTAINERS = new Set(['mp4', 'mkv', 'webm', 'm4v']);

const RESOLUTION_RANK: Record<string, number> = {
  '8k': 6,
  '4k': 5,
  '2160p': 5,
  '1080p': 4,
  '720p': 3,
  '480p': 2,
  '360p': 1,
};

function getExt(item: MediaItem): string {
  const name = item.fileName || item.filePath || '';
  const idx = name.lastIndexOf('.');
  return idx >= 0 ? name.slice(idx + 1).toLowerCase() : '';
}

function getTimestamp(iso?: string | null): number {
  if (!iso) return 0;
  const ms = new Date(iso).getTime();
  return Number.isFinite(ms) ? ms : 0;
}

export function resolveEpisodeResolution(item: MediaItem): string | undefined {
  if (item.resolution && item.resolution.trim()) {
    return item.resolution.trim().toUpperCase();
  }
  const source = item.fileName || item.filePath || '';
  const match = source.match(RESOLUTION_TOKEN_RE);
  return match ? match[1].toUpperCase() : undefined;
}

function getResolutionRank(res?: string): number {
  if (!res) return 0;
  return RESOLUTION_RANK[res.toLowerCase()] ?? 0;
}

/**
 * Extracts a conservative human-readable episode title from text following the episode marker.
 * Falls back to "Episode N" (or "Episodes N–M" for packs) so technical release tags never leak.
 */
export function extractEpisodeTitle(
  info: Pick<TVShowEpisodeInfo, 'episode' | 'episodeEnd'>,
  afterMarker?: string
): string {
  const fallback =
    info.episodeEnd && info.episodeEnd > info.episode
      ? `Episodes ${info.episode}–${info.episodeEnd}`
      : `Episode ${info.episode}`;

  if (!afterMarker) return fallback;

  // Drop bracketed pack ranges like "(Ep 06-10)" or "[1080p]" before scanning for a title
  let candidate = afterMarker
    .replace(/[\[(][^\])]*(?:ep(?:isode)?\.?\s*\d|480p|720p|1080p|2160p|4k|x264|x265|hevc|hindi|english|esub|msub)[^\])]*[\])]/gi, ' ')
    .replace(/^[\s\-–—:|._,]+/, '')
    .trim();

  if (!candidate) return fallback;

  const cutoff = candidate.search(TECHNICAL_CUTOFF_RE);
  if (cutoff === 0) return fallback;
  if (cutoff > 0) candidate = candidate.slice(0, cutoff);

  candidate = candidate
    .replace(/[\[\]()]+/g, ' ')
    .replace(/^[\s\-–—:|._,]+|[\s\-–—:|._,]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Reject noise-only leftovers (single characters, pure digits, "Part 1", "Ep 06 10", etc.)
  if (
    candidate.length < 2 ||
    !/[\p{L}]/u.test(candidate) ||
    /^(?:ep(?:isode)?|part|vol|volume|s\d+|e\d+)[\s\d\-–]*$/i.test(candidate)
  ) {
    return fallback;
  }

  return candidate;
}

/**
 * Selects the default playable file among duplicate quality versions of one logical episode.
 * Priority:
 * 1. Available & previously watched/resumed version (most recently watched first)
 * 2. Available version over unavailable
 * 3. Native-friendly container hint (.mp4/.mkv/.webm/.m4v)
 * 4. Higher resolution
 * 5. Deterministic filename + ID tie-breaker
 */
function selectDefaultVersion(versions: MediaItem[], missingIds: ReadonlySet<string>): MediaItem {
  if (versions.length === 1) return versions[0];
  return [...versions].sort((a, b) => {
    const aAvail = !missingIds.has(a.id);
    const bAvail = !missingIds.has(b.id);
    if (aAvail !== bAvail) return aAvail ? -1 : 1;

    const aWatched = Boolean(
      a.watchHistory && (a.watchHistory.completed || a.watchHistory.lastPosition > 0)
    );
    const bWatched = Boolean(
      b.watchHistory && (b.watchHistory.completed || b.watchHistory.lastPosition > 0)
    );
    if (aWatched !== bWatched) return aWatched ? -1 : 1;
    if (aWatched && bWatched) {
      const timeDiff =
        getTimestamp(b.watchHistory?.lastWatched) - getTimestamp(a.watchHistory?.lastWatched);
      if (timeDiff !== 0) return timeDiff;
    }

    const aCompat = COMPAT_CONTAINERS.has(getExt(a));
    const bCompat = COMPAT_CONTAINERS.has(getExt(b));
    if (aCompat !== bCompat) return aCompat ? -1 : 1;

    const resDiff =
      getResolutionRank(resolveEpisodeResolution(b)) -
      getResolutionRank(resolveEpisodeResolution(a));
    if (resDiff !== 0) return resDiff;

    return naturalCompare(a.fileName || a.title, b.fileName || b.title) || a.id.localeCompare(b.id);
  })[0];
}

function chooseThumbnailItem(episodes: TVEpisode[]): MediaItem {
  const hasCached = (ep: TVEpisode) => Boolean(ep.video.thumbnail || ep.video.posterPath);
  const s1e1 = episodes.find(
    (ep) => ep.seasonNumber === 1 && ep.episodeNumber === 1 && ep.available
  );
  if (s1e1 && hasCached(s1e1)) return s1e1.video;

  const firstCachedRegular = episodes.find(
    (ep) => ep.seasonNumber > 0 && ep.available && hasCached(ep)
  );
  if (firstCachedRegular) return firstCachedRegular.video;

  const firstCachedAny = episodes.find((ep) => ep.available && hasCached(ep));
  if (firstCachedAny) return firstCachedAny.video;

  if (s1e1) return s1e1.video;

  const firstRegularAvail = episodes.find((ep) => ep.seasonNumber > 0 && ep.available);
  if (firstRegularAvail) return firstRegularAvail.video;

  return episodes.find((ep) => ep.available)?.video ?? episodes[0].video;
}

function resolveContinueTarget(seasons: TVSeason[]): {
  resumeEpisode?: TVEpisode;
  resumeAction: SeriesResumeAction;
  isCompleted: boolean;
} {
  const regularEpisodes = seasons
    .filter((s) => !s.isSpecial)
    .flatMap((s) => s.episodes);
  const pool = regularEpisodes.length > 0 ? regularEpisodes : seasons.flatMap((s) => s.episodes);
  if (pool.length === 0) return { resumeAction: 'start', isCompleted: false };

  // 1. Most recently intentionally watched resumable available episode
  const resumable = pool
    .filter((ep) => ep.available && !ep.completed && ep.resumePosition > 0)
    .sort((a, b) => getTimestamp(b.lastWatchedAt) - getTimestamp(a.lastWatchedAt));
  if (resumable.length > 0) {
    return { resumeEpisode: resumable[0], resumeAction: 'resume', isCompleted: false };
  }

  // 2. Check completion state
  const allCompleted = pool.every((ep) => ep.completed);
  if (allCompleted) {
    const firstAvail = pool.find((ep) => ep.available) ?? pool[0];
    return { resumeEpisode: firstAvail, resumeAction: 'rewatch', isCompleted: true };
  }

  // 3. If user completed at least one episode, advance to next unwatched available episode
  const completedIndices = pool
    .map((ep, idx) => (ep.completed ? idx : -1))
    .filter((idx) => idx >= 0);
  if (completedIndices.length > 0) {
    const lastCompletedIdx = completedIndices[completedIndices.length - 1];
    const after = pool.slice(lastCompletedIdx + 1).find((ep) => ep.available && !ep.completed);
    if (after) return { resumeEpisode: after, resumeAction: 'next', isCompleted: false };
    const earlier = pool.find((ep) => ep.available && !ep.completed);
    if (earlier) return { resumeEpisode: earlier, resumeAction: 'next', isCompleted: false };
  }

  // 4. Default: start with first available episode
  const firstAvail = pool.find((ep) => ep.available) ?? pool[0];
  return { resumeEpisode: firstAvail, resumeAction: 'start', isCompleted: false };
}

/**
 * Pure deterministic O(N log N) virtual TV series grouper reusing upNextResolver's exact parser
 * and sibling-consensus rules. Zero database queries, zero FFprobe/FFmpeg calls, zero mutations.
 */
export function buildTvSeriesCatalog(
  tvItems: MediaItem[],
  profileId: string,
  missingIds: ReadonlySet<string> = new Set()
): TVSeriesCatalogResult {
  const parsedRows: {
    item: MediaItem;
    raw: NonNullable<ReturnType<typeof parseEpisodeCore>>;
  }[] = [];
  const unclassified: MediaItem[] = [];
  let unavailableCount = 0;

  for (const item of tvItems) {
    if (profileId && item.profileId && item.profileId !== profileId) continue;
    if (missingIds.has(item.id)) unavailableCount += 1;
    const raw = parseEpisodeCore(item.fileName, item.title, item);
    if (!raw) {
      unclassified.push(item);
      continue;
    }
    parsedRows.push({ item, raw });
  }

  const siblingStats = buildSiblingStats(parsedRows.map((row) => row.raw));
  const seriesBuckets = new Map<
    string,
    {
      displayNames: Map<string, number>;
      slots: Map<
        string,
        {
          info: TVShowEpisodeInfo;
          afterMarker?: string;
          versions: MediaItem[];
        }
      >;
    }
  >();

  for (const row of parsedRows) {
    const info = finalizeEpisodeInfo(row.raw, siblingStats);
    const key = info.seriesKey;
    if (!key) {
      unclassified.push(row.item);
      continue;
    }
    let bucket = seriesBuckets.get(key);
    if (!bucket) {
      bucket = { displayNames: new Map(), slots: new Map() };
      seriesBuckets.set(key, bucket);
    }
    bucket.displayNames.set(info.showName, (bucket.displayNames.get(info.showName) ?? 0) + 1);

    const slotKey = `${info.season}:${info.episode}:${info.episodeEnd ?? info.episode}`;
    let slot = bucket.slots.get(slotKey);
    if (!slot) {
      slot = { info, afterMarker: row.raw.afterMarker, versions: [] };
      bucket.slots.set(slotKey, slot);
    }
    slot.versions.push(row.item);
  }

  const seriesList: TVSeries[] = [];
  let totalSeasons = 0;
  let totalLogicalEpisodes = 0;
  let multiVersionGroups = 0;

  for (const [seriesKey, bucket] of seriesBuckets.entries()) {
    // Choose the most frequently occurring display casing deterministically
    const canonicalTitle = [...bucket.displayNames.entries()].sort(
      (a, b) => b[1] - a[1] || a[0].localeCompare(b[0])
    )[0][0];

    const seriesId = `series:${profileId || 'default'}:${encodeURIComponent(seriesKey)}`;
    const seasonMap = new Map<number, TVEpisode[]>();
    const genresSet = new Set<string>();
    const resolutionsSet = new Set<string>();
    const searchParts: string[] = [canonicalTitle.toLowerCase()];
    let totalFileSize = 0;
    let latestCreatedMs = 0;
    let latestCreatedAt: string | undefined;
    let lastWatchedMs = 0;
    let lastWatchedAt: string | undefined;

    for (const slot of bucket.slots.values()) {
      if (slot.versions.length > 1) multiVersionGroups += 1;
      const defaultVideo = selectDefaultVersion(slot.versions, missingIds);
      const code = formatEpisodeCode(slot.info);
      const title = extractEpisodeTitle(slot.info, slot.afterMarker);
      const resolution = resolveEpisodeResolution(defaultVideo);
      const duration = Math.max(
        defaultVideo.watchHistory?.duration || 0,
        defaultVideo.duration || 0
      );
      const completed = slot.versions.some((v) => Boolean(v.watchHistory?.completed));
      const available = slot.versions.some((v) => !missingIds.has(v.id));
      const resumePosition = defaultVideo.watchHistory?.lastPosition || 0;
      const progress = completed
        ? 100
        : calculateResumePercentage(resumePosition, duration);

      let epLastWatchedAt: string | undefined;
      let epLastWatchedMs = 0;
      let epCreatedAt: string | undefined;
      let epCreatedMs = 0;

      for (const v of slot.versions) {
        totalFileSize += v.fileSize || 0;
        if (v.genre) {
          v.genre.split(',').forEach((g) => {
            const trimmed = g.trim();
            if (trimmed) genresSet.add(trimmed);
          });
        }
        const vRes = resolveEpisodeResolution(v);
        if (vRes) resolutionsSet.add(vRes);

        const cMs = getTimestamp(v.createdAt);
        if (cMs > epCreatedMs) {
          epCreatedMs = cMs;
          epCreatedAt = v.createdAt;
        }
        if (cMs > latestCreatedMs) {
          latestCreatedMs = cMs;
          latestCreatedAt = v.createdAt;
        }

        const wMs = getTimestamp(v.watchHistory?.lastWatched);
        if (wMs > epLastWatchedMs) {
          epLastWatchedMs = wMs;
          epLastWatchedAt = v.watchHistory?.lastWatched;
        }
        if (wMs > lastWatchedMs) {
          lastWatchedMs = wMs;
          lastWatchedAt = v.watchHistory?.lastWatched;
        }

        if (v.fileName) searchParts.push(v.fileName.toLowerCase());
        if (v.title) searchParts.push(v.title.toLowerCase());
      }

      searchParts.push(code.toLowerCase(), `season ${slot.info.season}`, `s${String(slot.info.season).padStart(2, '0')}`, title.toLowerCase());

      const ep: TVEpisode = {
        id: `${seriesId}:s${slot.info.season}:e${slot.info.episode}${slot.info.episodeEnd ? `-${slot.info.episodeEnd}` : ''}`,
        videoId: defaultVideo.id,
        video: defaultVideo,
        versions: slot.versions,
        seasonNumber: slot.info.season,
        episodeNumber: slot.info.episode,
        episodeEnd: slot.info.episodeEnd,
        code,
        title,
        duration,
        resolution,
        resumePosition,
        progress,
        completed,
        available,
        lastWatchedAt: epLastWatchedAt,
        createdAt: epCreatedAt,
        fileSize: defaultVideo.fileSize || 0,
      };

      const arr = seasonMap.get(slot.info.season) ?? [];
      arr.push(ep);
      seasonMap.set(slot.info.season, arr);
    }

    // Sort regular seasons numerically ascending, then Season 0 (Specials) last
    const orderedSeasonNums = [...seasonMap.keys()].sort((a, b) => {
      if (a === 0 && b !== 0) return 1;
      if (b === 0 && a !== 0) return -1;
      return a - b;
    });

    const seasons: TVSeason[] = orderedSeasonNums.map((sNum) => {
      const eps = (seasonMap.get(sNum) ?? []).sort((a, b) => {
        if (a.episodeNumber !== b.episodeNumber) return a.episodeNumber - b.episodeNumber;
        const endA = a.episodeEnd ?? a.episodeNumber;
        const endB = b.episodeEnd ?? b.episodeNumber;
        if (endA !== endB) return endA - endB;
        return a.videoId.localeCompare(b.videoId);
      });

      // Annotate non-contiguous gaps within the season (potential gaps, not fake records)
      for (let i = 1; i < eps.length; i++) {
        const prevEnd = eps[i - 1].episodeEnd ?? eps[i - 1].episodeNumber;
        if (eps[i].episodeNumber > prevEnd + 1) {
          const missing: number[] = [];
          for (let g = prevEnd + 1; g < eps[i].episodeNumber; g++) missing.push(g);
          eps[i].gapBefore = missing;
        }
      }

      const watchedCount = eps.filter((ep) => ep.completed).length;
      const pct = eps.length > 0 ? Math.min(100, Math.max(0, (watchedCount / eps.length) * 100)) : 0;
      return {
        seasonNumber: sNum,
        displayName: sNum === 0 ? 'Specials' : `Season ${sNum}`,
        isSpecial: sNum === 0,
        episodeCount: eps.length,
        watchedEpisodeCount: watchedCount,
        progress: pct,
        episodes: eps,
      };
    });

    const allEpisodes = seasons.flatMap((s) => s.episodes);
    const regularSeasonCount = seasons.filter((s) => !s.isSpecial).length;
    const episodeCount = allEpisodes.length;
    const watchedEpisodeCount = allEpisodes.filter((ep) => ep.completed).length;
    const progress =
      episodeCount > 0 ? Math.min(100, Math.max(0, (watchedEpisodeCount / episodeCount) * 100)) : 0;
    const { resumeEpisode, resumeAction, isCompleted } = resolveContinueTarget(seasons);
    const thumbnailItem = chooseThumbnailItem(allEpisodes);

    totalSeasons += seasons.length;
    totalLogicalEpisodes += episodeCount;

    seriesList.push({
      id: seriesId,
      profileId,
      seriesKey,
      title: canonicalTitle,
      normalizedTitle: seriesKey,
      seasonCount: regularSeasonCount > 0 ? regularSeasonCount : seasons.length,
      regularSeasonCount,
      episodeCount,
      watchedEpisodeCount,
      progress,
      isCompleted,
      seasons,
      allEpisodes,
      thumbnailItem,
      resumeEpisode,
      resumeAction,
      lastWatchedAt,
      latestCreatedAt,
      totalFileSize,
      genres: [...genresSet].sort(),
      resolutions: [...resolutionsSet].sort((a, b) => getResolutionRank(b) - getResolutionRank(a)),
      searchText: searchParts.join(' '),
    });
  }

  seriesList.sort((a, b) => naturalCompare(a.title, b.title));
  unclassified.sort((a, b) => naturalCompare(a.title || a.fileName, b.title || b.fileName));

  return {
    series: seriesList,
    unclassified,
    stats: {
      totalRecords: parsedRows.length + unclassified.length,
      totalSeries: seriesList.length,
      totalSeasons,
      totalLogicalEpisodes,
      multiVersionGroups,
      unclassifiedCount: unclassified.length,
      unavailableCount,
    },
  };
}

export function getDefaultSeasonNumber(series: TVSeries, rememberedSeason?: number): number {
  if (
    rememberedSeason !== undefined &&
    series.seasons.some((s) => s.seasonNumber === rememberedSeason)
  ) {
    return rememberedSeason;
  }
  if (series.resumeEpisode) {
    return series.resumeEpisode.seasonNumber;
  }
  const firstRegular = series.seasons.find((s) => !s.isSpecial);
  if (firstRegular) return firstRegular.seasonNumber;
  return series.seasons[0]?.seasonNumber ?? 1;
}

export function findBestEpisodeMatchForQuery(
  series: TVSeries,
  rawQuery: string
): TVEpisode | undefined {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return undefined;
  // Exact episode code match (e.g. "s02e04")
  const codeMatch = q.match(/s0*(\d{1,2})\s*e0*(\d{1,3})/i);
  if (codeMatch) {
    const s = parseInt(codeMatch[1], 10);
    const e = parseInt(codeMatch[2], 10);
    return series.allEpisodes.find(
      (ep) =>
        ep.seasonNumber === s &&
        e >= ep.episodeNumber &&
        e <= (ep.episodeEnd ?? ep.episodeNumber)
    );
  }
  // Season-only match (e.g. "season 2" or "s02")
  const seasonMatch = q.match(/\b(?:season|s)\s*0*(\d{1,2})\b/i);
  if (seasonMatch) {
    const s = parseInt(seasonMatch[1], 10);
    return series.seasons.find((sn) => sn.seasonNumber === s)?.episodes[0];
  }
  return series.allEpisodes.find(
    (ep) =>
      ep.title.toLowerCase().includes(q) ||
      ep.versions.some((v) => v.fileName.toLowerCase().includes(q))
  );
}

function tokenizeSeriesSearchQuery(rawQuery: string): string[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return [];
  const tokens: string[] = [];
  // Keep "season N" phrases intact so "season 2" never matches "season 1" + "episode 2"
  const remainder = q.replace(/\bseason\s+0*(\d{1,2})\b/g, (_m, n) => {
    tokens.push(`season ${parseInt(n, 10)}`);
    return ' ';
  });
  for (const part of remainder.split(/\s+/)) {
    if (part) tokens.push(part);
  }
  return tokens;
}

export function filterAndSortTvSeries(
  seriesList: TVSeries[],
  options: {
    searchQuery: string;
    selectedGenre: string;
    selectedResolution: string;
    sortBy: TvSortOption;
  }
): TVSeries[] {
  const q = options.searchQuery.trim().toLowerCase();
  const tokens = tokenizeSeriesSearchQuery(q);
  let result = seriesList.filter((s) => {
    if (tokens.length > 0 && !s.searchText.includes(q) && !tokens.every((t) => s.searchText.includes(t))) {
      return false;
    }
    if (
      options.selectedGenre !== 'All' &&
      !s.genres.some((g) => g.toLowerCase() === options.selectedGenre.toLowerCase())
    ) {
      return false;
    }
    if (
      options.selectedResolution !== 'All' &&
      !s.resolutions.some((r) => r.toUpperCase() === options.selectedResolution.toUpperCase())
    ) {
      return false;
    }
    return true;
  });

  result = [...result];
  if (options.sortBy === 'name') {
    result.sort((a, b) => naturalCompare(a.title, b.title));
  } else if (options.sortBy === 'recent') {
    result.sort(
      (a, b) =>
        getTimestamp(b.latestCreatedAt) - getTimestamp(a.latestCreatedAt) ||
        naturalCompare(a.title, b.title)
    );
  } else if (options.sortBy === 'watched') {
    result.sort(
      (a, b) =>
        getTimestamp(b.lastWatchedAt) - getTimestamp(a.lastWatchedAt) ||
        naturalCompare(a.title, b.title)
    );
  } else if (options.sortBy === 'size') {
    result.sort((a, b) => b.totalFileSize - a.totalFileSize || naturalCompare(a.title, b.title));
  }
  return result;
}

export function formatSeriesMetaLabel(series: Pick<TVSeries, 'seasonCount' | 'episodeCount'>): string {
  const sLabel = series.seasonCount === 1 ? '1 Season' : `${series.seasonCount} Seasons`;
  const eLabel = series.episodeCount === 1 ? '1 Episode' : `${series.episodeCount} Episodes`;
  return `${sLabel} • ${eLabel}`;
}

export function formatSeriesResumeLabel(series: Pick<TVSeries, 'resumeAction' | 'resumeEpisode' | 'isCompleted'>): string {
  if (series.isCompleted) return 'Series Completed';
  if (!series.resumeEpisode) return 'Start Watching';
  if (series.resumeAction === 'resume') return `Continue ${series.resumeEpisode.code}`;
  if (series.resumeAction === 'next') return `Up Next ${series.resumeEpisode.code}`;
  return 'Start Watching';
}

// ---------------------------------------------------------------------------
// Lightweight profile-scoped TV Shows view preference & navigation session state
// ---------------------------------------------------------------------------

interface TvSessionState {
  searchQuery: string;
  selectedGenre: string;
  selectedResolution: string;
  gridScrollTop: number;
  selectedSeasonBySeriesId: Record<string, number>;
  detailScrollBySeriesId: Record<string, number>;
  highlightVideoIdBySeriesId: Record<string, string | undefined>;
}

const sessionStateByProfile = new Map<string, TvSessionState>();

function createEmptySession(): TvSessionState {
  return {
    searchQuery: '',
    selectedGenre: 'All',
    selectedResolution: 'All',
    gridScrollTop: 0,
    selectedSeasonBySeriesId: {},
    detailScrollBySeriesId: {},
    highlightVideoIdBySeriesId: {},
  };
}

export function getTvSessionState(profileId?: string): TvSessionState {
  const key = profileId || 'entertainment';
  let st = sessionStateByProfile.get(key);
  if (!st) {
    st = createEmptySession();
    sessionStateByProfile.set(key, st);
  }
  return st;
}

export function updateTvSessionState(
  profileId: string | undefined,
  patch: Partial<TvSessionState>
): void {
  const current = getTvSessionState(profileId);
  Object.assign(current, patch);
}

export function getTvViewMode(profileId?: string): TvViewMode {
  if (typeof localStorage === 'undefined') return 'series';
  const saved = localStorage.getItem(`localflix-tv-view-mode-${profileId || 'entertainment'}`);
  return saved === 'episodes' ? 'episodes' : 'series';
}

export function setTvViewMode(profileId: string | undefined, mode: TvViewMode): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(`localflix-tv-view-mode-${profileId || 'entertainment'}`, mode);
  } catch {
    // Ignore storage quota errors
  }
}
