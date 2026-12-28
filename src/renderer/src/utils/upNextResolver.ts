import { category, related } from '../../../shared/catalog';
import { formatDisplayTitle } from '../../../shared/displayTitle';
import { MediaItem } from '../stores/useMediaStore';
import { formatDuration } from './mediaUtils';

export interface TVShowEpisodeInfo {
  showName: string;
  seriesKey: string;
  season: number;
  episode: number;
  episodeEnd?: number;
  leadingPrefix?: number;
  strippedShowName?: string;
  strippedSeriesKey?: string;
  isSpecial?: boolean;
  fromFolderSeason?: boolean;
}

export interface CollectionInfo {
  collectionName: string;
  sequenceIndex: number;
}

export type PlaybackContextSource =
  | 'playlist'
  | 'series'
  | 'course'
  | 'music'
  | 'collection'
  | 'standalone';

export interface UpNextContextOptions {
  contextSource?: 'playlist' | 'search' | 'favorites' | 'folder' | 'generic';
}

export interface ResolvedPlaybackContext {
  source: PlaybackContextSource;
  isManualQueue: boolean;
  queue: MediaItem[];
  currentIndex: number;
  seriesName?: string;
  currentSeason?: number;
  currentEpisode?: TVShowEpisodeInfo;
  upcoming: MediaItem[];
  nextItem: MediaItem | null;
  previousItem: MediaItem | null;
  gapsByItemId: Record<string, number[]>;
}

const MEDIA_EXT_RE =
  /\.(mp4|mkv|avi|mov|wmv|flv|webm|m4v|mpeg|mpg|ts|m2ts|3gp|vob|mp3|flac|wav|aac|m4a|ogg|opus|wma|aiff|alac)$/i;

const GENERIC_CONTAINER_FOLDERS = new Set([
  'web series',
  'tv shows',
  'tv',
  'series',
  'shows',
  'entertainment',
  'movies',
  'videos',
  'media',
  'downloads',
  'download',
  'library',
  'episodes',
  'all',
]);

const LEADING_SITE_PREFIX_RE =
  /^(?:[\[({]?\s*(?:www\.[a-z0-9-]+(?:\.[a-z]{2,})?|(?:movieliv|movie4me|vegamovies|moviesflix|filmyzilla|hdhub4u|mkvcinemas|ssrmovies|torrentgalaxy|tgx|yts|rarbg|psa|eztv|bollyflix|cinevood|katmoviehd|bolly4u|extramovies|worldfree4u|jalshamoviez|katmovie|coolmoviez|crazy4moviez|filmywap|mobilesmovie|9xmovies|desiremovies)(?:\.[a-z]{2,})?)\s*[\])}]?[\s._-]+)+/i;

const NATURAL_COLLATOR = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/**
 * Performs natural numeric string comparison (e.g. Lesson 1 < Lesson 2 < Lesson 10).
 */
export function naturalCompare(aStr: string, bStr: string): number {
  return NATURAL_COLLATOR.compare(aStr, bStr);
}

/**
 * Extracts lesson sequence number from filename or title (e.g., "Lesson 03" -> 3).
 */
export function parseLessonIndex(titleOrFileName: string): number {
  const match =
    titleOrFileName.match(/\b(?:Lesson|Ep|Episode|Part|Chapter|Lecture|Module|Unit)[\s._-]*(\d+)\b/i) ||
    titleOrFileName.match(/^\s*(\d{1,3})[\s._-]/);
  return match ? parseInt(match[1], 10) : 9999;
}

export function normalizeSeriesKey(name: string): string {
  return name
    .normalize('NFKC')
    .toLowerCase()
    .replace(/['’"`]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function stripExt(input: string): string {
  const base = input.includes('/') || input.includes('\\')
    ? input.split(/[\\/]/).pop() || input
    : input;
  return base.replace(MEDIA_EXT_RE, '');
}

function cleanShowDisplayName(raw: string): string {
  const stripped = raw
    .replace(LEADING_SITE_PREFIX_RE, '')
    .replace(/[._,]+/g, ' ')
    .replace(/[\[\]()]+/g, ' ')
    .replace(/^[\s\-–—:|]+|[\s\-–—:|]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!stripped) return '';
  // Preserve casing for mixed-case/Unicode names; title-case strictly all-lowercase ASCII names
  const words = stripped.split(' ');
  const allLowerAscii = words.every((w) => !/[^\x20-\x7E]/.test(w) && w === w.toLowerCase());
  if (!allLowerAscii) return stripped;
  return words
    .map((w) => (/^[a-z]+$/.test(w) ? w.charAt(0).toUpperCase() + w.slice(1) : w))
    .join(' ');
}

export function extractFolderHints(filePath?: string): { folderSeason?: number; folderSeries?: string } {
  if (!filePath) return {};
  const parts = filePath.split(/[\\/]/).filter(Boolean);
  if (parts.length < 2) return {};
  const dirs = parts.slice(0, -1);
  const parent = dirs[dirs.length - 1] || '';
  const seasonMatch = parent.match(/^(?:season|s)[\s._-]*(\d{1,2})$/i) || parent.match(/^specials?$/i);
  if (seasonMatch) {
    const folderSeason = /^specials?$/i.test(parent) ? 0 : parseInt(seasonMatch[1], 10);
    const grandParent = dirs.length >= 2 ? dirs[dirs.length - 2] : '';
    const cleanedGrand = cleanShowDisplayName(grandParent);
    const folderSeries =
      cleanedGrand &&
      !/^[a-z]:$/i.test(grandParent) &&
      !GENERIC_CONTAINER_FOLDERS.has(normalizeSeriesKey(cleanedGrand))
        ? cleanedGrand
        : undefined;
    return { folderSeason, folderSeries };
  }
  const cleanedParent = cleanShowDisplayName(parent);
  if (
    cleanedParent &&
    !/^[a-z]:$/i.test(parent) &&
    !GENERIC_CONTAINER_FOLDERS.has(normalizeSeriesKey(cleanedParent))
  ) {
    // Support folders such as "Money Heist S01" or "Wednesday.S01E01-8..."
    const inlineSeason = cleanedParent.match(
      /^(.+?)[\s._-]+(?:s(\d{1,2})(?:[\s._-]*ep?\d{1,3}(?:[-–]\d{1,3})?)?|season[\s._-]*(\d{1,2}))(?:\b|$)/i
    );
    if (inlineSeason) {
      const folderSeries = cleanShowDisplayName(inlineSeason[1]);
      const folderSeason = parseInt(inlineSeason[2] || inlineSeason[3], 10);
      if (folderSeries && !GENERIC_CONTAINER_FOLDERS.has(normalizeSeriesKey(folderSeries))) {
        return { folderSeason, folderSeries };
      }
    }
    // Strip trailing season pack markers like "Wednesday.S01E01-8.Wednesdays.Child..."
    const packBase = cleanShowDisplayName(
      parent.split(/[\s._-]+(?:s\d{1,2}[\s._-]*ep?\d{1,3}|season[\s._-]*\d{1,2})/i)[0] || ''
    );
    const folderSeries =
      packBase && !GENERIC_CONTAINER_FOLDERS.has(normalizeSeriesKey(packBase)) ? packBase : undefined;
    return { folderSeries };
  }
  return {};
}

export interface RawParsedEpisode {
  rawShowName: string;
  strippedShowName?: string;
  leadingPrefix?: number;
  season: number;
  episode: number;
  episodeEnd?: number;
  fromFolderSeason: boolean;
  afterMarker?: string;
}

function extractLeadingNumericPrefix(name: string): { prefix?: number; stripped?: string } {
  // Match leading sequence numbers like "1 Money Heist", "03 - Money Heist", "3.Money Heist"
  // while refusing bare numeric titles like "1899", "24", or "1917" (where nothing follows)
  const m = name.match(/^(\d{1,3})\s+(.+)$/);
  if (!m) return {};
  const rest = m[2].trim();
  if (!rest || !/[A-Za-z\p{L}]/u.test(rest)) return {};
  return { prefix: parseInt(m[1], 10), stripped: rest };
}

export function parseEpisodeCore(
  fileName: string,
  title?: string,
  item?: Partial<MediaItem>
): RawParsedEpisode | null {
  const folderHints = extractFolderHints(item?.filePath);

  // Priority 1/2: Explicit verified DB series/season/episode metadata (only short-circuit when seriesId is verified;
  // derived display-only season/episode hints from mapDbVideoToMediaItem must not bypass multi-episode pack parsing)
  if (
    item?.seriesId &&
    item?.season !== undefined &&
    item?.season !== null &&
    item?.episode !== undefined &&
    item?.episode !== null &&
    Number(item.season) >= 0 &&
    Number(item.episode) > 0
  ) {
    const dbSeries = item.seriesId
      ? cleanShowDisplayName(item.seriesId)
      : cleanShowDisplayName(
          stripExt(fileName || title || '').split(/[\s._-]+(?:s\d{1,2}[\s._-]*ep?\d{1,3}|season[\s._-]*\d{1,2}|\d{1,2}x\d{1,3})/i)[0] ||
            folderHints.folderSeries ||
            'TV Show'
        );
    const { prefix, stripped } = item.seriesId ? {} : extractLeadingNumericPrefix(dbSeries);
    return {
      rawShowName: dbSeries || folderHints.folderSeries || 'TV Show',
      strippedShowName: stripped,
      leadingPrefix: prefix,
      season: Number(item.season),
      episode: Number(item.episode),
      fromFolderSeason: false,
    };
  }

  // Prefer fileName when it carries an episode marker; never concatenate title + fileName
  const candidates = [fileName, title].filter((v): v is string => Boolean(v && v.trim()));
  for (const candidate of candidates) {
    const cleanedBase = stripExt(candidate).replace(LEADING_SITE_PREFIX_RE, '');
    const normalized = cleanedBase.replace(/[._,]+/g, ' ').replace(/\s+/g, ' ').trim();

    let match: RegExpMatchArray | null = null;
    let season = 1;
    let episode = 0;
    let episodeEnd: number | undefined;
    let markerIndex = -1;
    let fromFolderSeason = false;

    // Pattern A: S01E01, S1E3, S05Ep1, S01E01-E02, S01E01-02, plus explicit pack override like "S05e02 (Ep 06-10)"
    match = normalized.match(/\bS(\d{1,2})[\s_-]*Ep?(\d{1,3})(?:\s*[-–]\s*(?:Ep?)?(\d{1,3}))?\b/i);
    if (match && match.index !== undefined) {
      season = parseInt(match[1], 10);
      episode = parseInt(match[2], 10);
      if (match[3]) {
        const endVal = parseInt(match[3], 10);
        if (endVal > episode) episodeEnd = endVal;
      }
      markerIndex = match.index;
      // Handle release packs such as "Show S05e02 (Ep 06-10)" where the bracketed range gives the real episode span
      const afterMarker = normalized.slice(match.index + match[0].length);
      const packRange = afterMarker.match(/[\[(]\s*(?:Ep(?:isode)?\.?\s*)(\d{1,3})\s*[-–]\s*(\d{1,3})\s*[\])]/i);
      if (packRange) {
        const pStart = parseInt(packRange[1], 10);
        const pEnd = parseInt(packRange[2], 10);
        if (pStart > 0 && pEnd >= pStart) {
          episode = pStart;
          episodeEnd = pEnd;
        }
      }
    }

    // Pattern B: Season 1 Episode 4 / Season 01 - Ep 02
    if (!match) {
      match = normalized.match(
        /\bSeason[\s_-]*(\d{1,2})[\s_:\-–]+(?:Episode|Ep)[\s_-]*(\d{1,3})(?:\s*[-–]\s*(?:Ep?)?(\d{1,3}))?\b/i
      );
      if (match && match.index !== undefined) {
        season = parseInt(match[1], 10);
        episode = parseInt(match[2], 10);
        if (match[3] && parseInt(match[3], 10) > episode) episodeEnd = parseInt(match[3], 10);
        markerIndex = match.index;
      }
    }

    // Pattern C: Part 1 Episode 06
    if (!match) {
      match = normalized.match(
        /\bPart[\s_-]*(\d{1,2})[\s_:\-–]+(?:Episode|Ep)[\s_-]*(\d{1,3})(?:\s*[-–]\s*(?:Ep?)?(\d{1,3}))?\b/i
      );
      if (match && match.index !== undefined) {
        season = parseInt(match[1], 10);
        episode = parseInt(match[2], 10);
        if (match[3] && parseInt(match[3], 10) > episode) episodeEnd = parseInt(match[3], 10);
        markerIndex = match.index;
      }
    }

    // Pattern D: 1x01 / 1x05
    if (!match) {
      match = normalized.match(/\b(\d{1,2})x(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?\b/i);
      if (match && match.index !== undefined) {
        season = parseInt(match[1], 10);
        episode = parseInt(match[2], 10);
        if (match[3] && parseInt(match[3], 10) > episode) episodeEnd = parseInt(match[3], 10);
        markerIndex = match.index;
      }
    }

    // Pattern E: Episode 01 / Ep 01 (inherits season from recognized parent folder such as "Season 2")
    if (!match) {
      match = normalized.match(/\b(?:Episode|Ep)[\s_-]*(\d{1,3})(?:\s*[-–]\s*(?:Ep?)?(\d{1,3}))?\b/i);
      if (match && match.index !== undefined) {
        // Avoid matching bare "Episode" words inside unrelated movie titles unless we have a folder season or valid prefix
        const prefixText = normalized.slice(0, match.index).trim();
        if (!prefixText && folderHints.folderSeason === undefined) continue;
        season = folderHints.folderSeason ?? 1;
        fromFolderSeason = folderHints.folderSeason !== undefined;
        episode = parseInt(match[1], 10);
        if (match[2] && parseInt(match[2], 10) > episode) episodeEnd = parseInt(match[2], 10);
        markerIndex = match.index;
      }
    }

    // Pattern F: Standalone numeric or E01 filename inside a recognized season folder (e.g. "Season 1/01.mkv", "Money Heist S01/E02.mkv")
    if (!match && folderHints.folderSeason !== undefined && folderHints.folderSeries) {
      match = normalized.match(/^E?(\d{1,3})(?:\s*[-–]\s*E?(\d{1,3}))?$/i);
      if (match && match.index !== undefined) {
        const epNum = parseInt(match[1], 10);
        if (epNum >= 1 && epNum <= 200) {
          season = folderHints.folderSeason;
          episode = epNum;
          fromFolderSeason = true;
          if (match[2]) {
            const endVal = parseInt(match[2], 10);
            if (endVal > episode && endVal <= 200) episodeEnd = endVal;
          }
          markerIndex = 0;
        } else {
          match = null;
        }
      }
    }

    if (!match || episode <= 0) continue;

    const beforeMarker = cleanShowDisplayName(normalized.slice(0, markerIndex));
    const showName = beforeMarker || folderHints.folderSeries || 'TV Show';
    const { prefix, stripped } = extractLeadingNumericPrefix(showName);
    const afterMarker =
      match.index !== undefined ? normalized.slice(match.index + match[0].length).trim() : '';

    return {
      rawShowName: showName,
      strippedShowName: stripped,
      leadingPrefix: prefix,
      season,
      episode,
      episodeEnd,
      fromFolderSeason,
      afterMarker,
    };
  }

  return null;
}

export function finalizeEpisodeInfo(
  raw: RawParsedEpisode,
  siblingStats?: {
    rawEpisodesByKey: Map<string, Set<string>>;
    strippedKeys: Set<string>;
  }
): TVShowEpisodeInfo {
  let finalName = raw.rawShowName;
  if (raw.leadingPrefix !== undefined && raw.strippedShowName) {
    const rawKey = normalizeSeriesKey(raw.rawShowName);
    const strippedKey = normalizeSeriesKey(raw.strippedShowName);
    const epToken = `${raw.season}:${raw.episode}`;
    const rawSiblingEpisodes = siblingStats?.rawEpisodesByKey.get(rawKey);
    const hasDifferentEpisodeWithSameLeadingNumber = Boolean(
      rawSiblingEpisodes && [...rawSiblingEpisodes].some((e) => e !== epToken)
    );
    const hasSiblingMatchingStripped = Boolean(
      siblingStats?.strippedKeys.has(strippedKey) &&
        strippedKey !== rawKey
    );

    // Keep leading numbers when siblings consistently share the same numeric title (e.g. "3 Body Problem S01E01..E03")
    // Strip leading sequence numbers when siblings share the unprefixed name (e.g. "1..5 Money Heist" + "Money Heist S01E06..13")
    // or for standalone files when the prefix matches the episode number (e.g. "3 Money Heist S01E03").
    const shouldStrip =
      !hasDifferentEpisodeWithSameLeadingNumber &&
      (hasSiblingMatchingStripped || raw.leadingPrefix === raw.episode);

    if (shouldStrip) {
      finalName = raw.strippedShowName;
    }
  }

  return {
    showName: finalName,
    seriesKey: normalizeSeriesKey(finalName),
    season: raw.season,
    episode: raw.episode,
    episodeEnd: raw.episodeEnd,
    leadingPrefix: raw.leadingPrefix,
    strippedShowName: raw.strippedShowName,
    strippedSeriesKey: raw.strippedShowName ? normalizeSeriesKey(raw.strippedShowName) : undefined,
    isSpecial: raw.season === 0,
    fromFolderSeason: raw.fromFolderSeason,
  };
}

export function buildSiblingStats(rawEntries: RawParsedEpisode[]) {
  const rawEpisodesByKey = new Map<string, Set<string>>();
  const strippedCounts = new Map<string, Set<string>>();

  for (const r of rawEntries) {
    const rawKey = normalizeSeriesKey(r.rawShowName);
    const epToken = `${r.season}:${r.episode}`;
    if (!rawEpisodesByKey.has(rawKey)) rawEpisodesByKey.set(rawKey, new Set());
    rawEpisodesByKey.get(rawKey)!.add(epToken);

    const baseKey = r.strippedShowName ? normalizeSeriesKey(r.strippedShowName) : rawKey;
    if (!strippedCounts.has(baseKey)) strippedCounts.set(baseKey, new Set());
    strippedCounts.get(baseKey)!.add(epToken);
  }

  const strippedKeys = new Set<string>();
  for (const [key, eps] of strippedCounts.entries()) {
    if (eps.size >= 2) strippedKeys.add(key);
  }

  return { rawEpisodesByKey, strippedKeys };
}

/**
 * Parses TV Show metadata (Show Name, normalized seriesKey, Season, Episode).
 * Handles leading sequence prefixes safely without mangling numeric series titles.
 */
export function parseTVShowEpisode(
  fileName: string,
  title?: string,
  item?: Partial<MediaItem>
): TVShowEpisodeInfo | null {
  const raw = parseEpisodeCore(fileName, title, item);
  if (!raw) return null;
  return finalizeEpisodeInfo(raw);
}

/**
 * Parses Movie Collection / Sequel sequence (e.g. Iron Man 1 -> 2 -> 3)
 */
export function parseMovieCollection(title: string, fileName: string): CollectionInfo | null {
  const cleaned = cleanShowDisplayName(stripExt(title || fileName).split(/\b(?:19\d{2}|20\d{2})\b/)[0] || '');
  if (!cleaned) return null;

  const romanMatch = cleaned.match(/\b(Part|Chapter|Vol|Volume)?\s*(I{1,3}|IV|V|VI|VII|VIII|IX|X)\b/i);
  if (romanMatch) {
    const romanStr = romanMatch[2].toUpperCase();
    const romanMap: Record<string, number> = {
      I: 1,
      II: 2,
      III: 3,
      IV: 4,
      V: 5,
      VI: 6,
      VII: 7,
      VIII: 8,
      IX: 9,
      X: 10,
    };
    return {
      collectionName:
        cleaned.replace(/\b(Part|Chapter|Vol|Volume)?\s*(I{1,3}|IV|V|VI|VII|VIII|IX|X)\b/i, '').trim() ||
        cleaned,
      sequenceIndex: romanMap[romanStr] || 1,
    };
  }

  const numMatch = cleaned.match(/^(.+?)\s+(\d{1,2})$/);
  if (numMatch) {
    const seqNum = parseInt(numMatch[2], 10);
    if (numMatch[1].trim().length >= 3 && seqNum > 0 && seqNum <= 20) {
      return { collectionName: numMatch[1].trim(), sequenceIndex: seqNum };
    }
  }

  return null;
}

export function formatEpisodeCode(info: Pick<TVShowEpisodeInfo, 'season' | 'episode' | 'episodeEnd'>): string {
  const s = String(info.season).padStart(2, '0');
  const e = String(info.episode).padStart(2, '0');
  if (info.episodeEnd && info.episodeEnd > info.episode) {
    return `S${s}E${e}–${String(info.episodeEnd).padStart(2, '0')}`;
  }
  return `S${s}E${e}`;
}

export function formatEpisodeDisplayTitle(
  info: Pick<TVShowEpisodeInfo, 'showName' | 'season' | 'episode' | 'episodeEnd'>
): string {
  return `${info.showName} · ${formatEpisodeCode(info)}`;
}

/**
 * Single-source-of-truth resume percentage calculation clamped safely to [0, 100].
 */
export function calculateResumePercentage(
  position?: number | null,
  duration?: number | null
): number {
  if (!Number.isFinite(position) || !Number.isFinite(duration)) return 0;
  const pos = Number(position);
  const dur = Number(duration);
  if (pos <= 0 || dur <= 0) return 0;
  return Math.min(100, Math.max(0, (pos / dur) * 100));
}

/**
 * Clean single-line card/header display title reusing parseTVShowEpisode for TV shows
 * so leading sequence prefixes ("1 Money Heist S01E01") are removed consistently
 * across Search, Continue Watching, Cards, History, and Player while keeping numeric
 * titles ("1899", "24", "3 Body Problem", "13 Reasons Why", "The 100") intact.
 */
export function getCleanMediaDisplayTitle(
  item: Pick<MediaItem, 'title' | 'fileName' | 'filePath' | 'year' | 'mediaType' | 'type' | 'seriesId' | 'season' | 'episode'>,
  isStudy: boolean = false
): string {
  if (!isStudy) {
    const cat = category(
      {
        id: '',
        filePath: item.filePath || item.fileName || '',
        title: item.title || '',
        mediaType: item.mediaType,
      },
      'entertainment'
    );
    if (cat === 'TV_SHOW') {
      const info = parseTVShowEpisode(item.fileName || '', item.title, item);
      if (info) return formatEpisodeDisplayTitle(info);
    }
  }
  return formatDisplayTitle(item.title, {
    fileName: item.fileName,
    year: item.year,
    kind: isStudy ? 'study' : 'entertainment',
  });
}

/**
 * Profile-appropriate queue metadata label without duplicating the episode code.
 * Never outputs "Course Video" in Entertainment.
 */
export function formatQueueItemSubtitle(
  item: MediaItem,
  isStudy: boolean,
  tvInfo?: TVShowEpisodeInfo | null
): string {
  const dur = item.duration && item.duration > 0 ? formatDuration(item.duration) : '';

  if (isStudy) {
    const idx = parseLessonIndex(item.title || item.fileName);
    const label = idx !== 9999 ? `Lecture ${idx}` : 'Lecture';
    return dur ? `${label} · ${dur}` : label;
  }

  if (tvInfo) {
    const code = formatEpisodeCode(tvInfo);
    return dur ? `${code} · ${dur}` : code;
  }

  const cat = category(item, 'entertainment');
  if (cat === 'MOVIE') return dur ? `Movie · ${dur}` : 'Movie';
  if (cat === 'MUSIC' || cat === 'MUSIC_VIDEO') return dur ? `Music video · ${dur}` : 'Music video';
  if (cat === 'TV_SHOW') return dur ? `Episode · ${dur}` : 'Episode';
  return dur ? `Video · ${dur}` : 'Video';
}

export function computeEpisodeGaps(
  queue: MediaItem[],
  parsedById: Map<string, TVShowEpisodeInfo>
): Record<string, number[]> {
  const gapsByItemId: Record<string, number[]> = {};
  for (let i = 1; i < queue.length; i++) {
    const prev = parsedById.get(queue[i - 1].id);
    const curr = parsedById.get(queue[i].id);
    if (!prev || !curr) continue;
    if (prev.season !== curr.season) continue;
    const prevEnd = prev.episodeEnd ?? prev.episode;
    if (curr.episode > prevEnd + 1) {
      const missing: number[] = [];
      for (let ep = prevEnd + 1; ep < curr.episode; ep++) missing.push(ep);
      gapsByItemId[queue[i].id] = missing;
    }
  }
  return gapsByItemId;
}

/**
 * Resolves the full chronological TV series queue across all seasons of the same series,
 * isolating Season 0 specials, deduplicating duplicate quality files, and never mixing
 * unrelated series.
 */
export function resolveSeriesQueue(
  currentVideo: MediaItem,
  allLibraryItems: MediaItem[] = []
): {
  queue: MediaItem[];
  currentIndex: number;
  currentEpisode: TVShowEpisodeInfo | null;
  parsedById: Map<string, TVShowEpisodeInfo>;
  gapsByItemId: Record<string, number[]>;
} {
  const sourcePool = allLibraryItems.length > 0 ? allLibraryItems : [currentVideo];
  const sameProfileTV: { item: MediaItem; raw: RawParsedEpisode }[] = [];

  for (const item of sourcePool) {
    if (currentVideo.profileId && item.profileId && item.profileId !== currentVideo.profileId) {
      continue;
    }
    if (item.id !== currentVideo.id && !related(currentVideo, item, 'entertainment')) {
      continue;
    }
    const raw = parseEpisodeCore(item.fileName, item.title, item);
    if (raw) sameProfileTV.push({ item, raw });
  }

  // Ensure current video is parsed even if absent from allLibraryItems
  if (!sameProfileTV.some((e) => e.item.id === currentVideo.id)) {
    const curRaw = parseEpisodeCore(currentVideo.fileName, currentVideo.title, currentVideo);
    if (!curRaw) {
      return {
        queue: [currentVideo],
        currentIndex: 0,
        currentEpisode: null,
        parsedById: new Map(),
        gapsByItemId: {},
      };
    }
    sameProfileTV.push({ item: currentVideo, raw: curRaw });
  }

  const siblingStats = buildSiblingStats(sameProfileTV.map((e) => e.raw));
  const resolvedEntries = sameProfileTV.map((entry) => ({
    item: entry.item,
    info: finalizeEpisodeInfo(entry.raw, siblingStats),
  }));

  const currentEntry = resolvedEntries.find((e) => e.item.id === currentVideo.id)!;
  const targetSeriesKey = currentEntry.info.seriesKey;
  const targetIsSpecial = Boolean(currentEntry.info.isSpecial);

  const sameSeries = resolvedEntries.filter((e) => {
    if (e.info.seriesKey !== targetSeriesKey) return false;
    // Isolate Season 0 specials from normal chronological season playback
    return targetIsSpecial ? Boolean(e.info.isSpecial) : !e.info.isSpecial;
  });

  sameSeries.sort((a, b) => {
    if (a.info.season !== b.info.season) return a.info.season - b.info.season;
    if (a.info.episode !== b.info.episode) return a.info.episode - b.info.episode;
    const endA = a.info.episodeEnd ?? a.info.episode;
    const endB = b.info.episodeEnd ?? b.info.episode;
    if (endA !== endB) return endA - endB;
    // Prefer the user's actively selected item first on exact duplicate slots
    if (a.item.id === currentVideo.id) return -1;
    if (b.item.id === currentVideo.id) return 1;
    return naturalCompare(a.item.fileName || a.item.title, b.item.fileName || b.item.title) || a.item.id.localeCompare(b.item.id);
  });

  // Deduplicate duplicate quality copies of the same episode slot (preserving currentVideo)
  const seenSlots = new Set<string>();
  const deduped: { item: MediaItem; info: TVShowEpisodeInfo }[] = [];
  for (const entry of sameSeries) {
    const slotKey = `${entry.info.season}:${entry.info.episode}:${entry.info.episodeEnd ?? entry.info.episode}`;
    if (seenSlots.has(slotKey)) continue;
    seenSlots.add(slotKey);
    deduped.push(entry);
  }

  const parsedById = new Map<string, TVShowEpisodeInfo>();
  for (const entry of deduped) parsedById.set(entry.item.id, entry.info);

  const queue = deduped.map((e) => e.item);
  const currentIndex = queue.findIndex((i) => i.id === currentVideo.id);
  const gapsByItemId = computeEpisodeGaps(queue, parsedById);

  return {
    queue: queue.length > 0 ? queue : [currentVideo],
    currentIndex: currentIndex >= 0 ? currentIndex : 0,
    currentEpisode: currentEntry.info,
    parsedById,
    gapsByItemId,
  };
}

/**
 * Resolves only the episodes belonging to the same season as the currently playing episode.
 */
export function resolveSeasonQueue(
  currentVideo: MediaItem,
  allLibraryItems: MediaItem[] = []
): MediaItem[] {
  const series = resolveSeriesQueue(currentVideo, allLibraryItems);
  if (!series.currentEpisode) return series.queue;
  const season = series.currentEpisode.season;
  return series.queue.filter((item) => series.parsedById.get(item.id)?.season === season);
}

export function getNextPlayableItem(
  queue: MediaItem[],
  currentIndex: number,
  repeat: 'none' | 'one' | 'all' = 'none'
): MediaItem | null {
  if (!queue.length) return null;
  if (currentIndex >= 0 && currentIndex < queue.length - 1) return queue[currentIndex + 1];
  if (repeat === 'all') return queue[0];
  return null;
}

export function getPreviousPlayableItem(
  queue: MediaItem[],
  currentIndex: number
): MediaItem | null {
  if (!queue.length || currentIndex <= 0) return null;
  return queue[currentIndex - 1] ?? null;
}

export function getUpcomingEpisodes(
  queue: MediaItem[],
  currentIndex: number
): MediaItem[] {
  if (!queue.length || currentIndex < 0) return [];
  return queue.slice(currentIndex + 1);
}

/**
 * Centralized single-source-of-truth playback context resolver.
 * Priority:
 * 1. Explicit manual playlist / queue
 * 2. Recognized TV series (chronological across seasons, same series only)
 * 3. Recognized Study course / lecture folder (natural numeric order)
 * 4. Music queue (same folder/category)
 * 5. Movie collection / standalone video
 */
export function resolvePlaybackContext(
  currentVideo: MediaItem,
  allLibraryItems: MediaItem[] = [],
  activeProfile: string = 'entertainment',
  explicitQueue: MediaItem[] = [],
  _options: UpNextContextOptions = {}
): ResolvedPlaybackContext {
  const isStudy = activeProfile === 'study';

  // Priority 1: Explicit user-selected manual playlist or playback queue
  if (explicitQueue.length > 0) {
    const queue = explicitQueue.some((i) => i.id === currentVideo.id)
      ? explicitQueue
      : [currentVideo, ...explicitQueue];
    const currentIndex = queue.findIndex((i) => i.id === currentVideo.id);
    return {
      source: 'playlist',
      isManualQueue: true,
      queue,
      currentIndex: currentIndex >= 0 ? currentIndex : 0,
      upcoming: getUpcomingEpisodes(queue, currentIndex),
      nextItem: getNextPlayableItem(queue, currentIndex),
      previousItem: getPreviousPlayableItem(queue, currentIndex),
      gapsByItemId: {},
    };
  }

  const kind = isStudy ? 'study' : 'entertainment';
  const pool = (allLibraryItems.length > 0 ? allLibraryItems : [currentVideo]).filter((v) =>
    v.id === currentVideo.id || related(currentVideo, v, kind)
  );

  // Priority 3 (Study profile or COURSE mediaType): same folder / subject natural numeric sort
  if (isStudy || (currentVideo.mediaType || currentVideo.type || '').toUpperCase() === 'COURSE') {
    const sameFolderItems = pool.filter(
      (i) => i.folder && currentVideo.folder && i.folder === currentVideo.folder
    );
    const sourcePool =
      sameFolderItems.length > 1
        ? sameFolderItems
        : pool.filter((i) => {
            const m = (i.mediaType || i.type || '').toUpperCase();
            return isStudy || m === 'COURSE' || m === 'TUTORIAL';
          });
    const sorted = [...sourcePool].sort((a, b) => {
      const idxA = parseLessonIndex(a.title || a.fileName);
      const idxB = parseLessonIndex(b.title || b.fileName);
      if (idxA !== idxB && idxA !== 9999 && idxB !== 9999) return idxA - idxB;
      return naturalCompare(a.title || a.fileName, b.title || b.fileName);
    });
    const queue = sorted.length > 0 ? sorted : [currentVideo];
    const currentIndex = Math.max(0, queue.findIndex((i) => i.id === currentVideo.id));
    return {
      source: 'course',
      isManualQueue: false,
      queue,
      currentIndex,
      upcoming: getUpcomingEpisodes(queue, currentIndex),
      nextItem: getNextPlayableItem(queue, currentIndex),
      previousItem: getPreviousPlayableItem(queue, currentIndex),
      gapsByItemId: {},
    };
  }

  // Priority 2: Recognized TV series (Entertainment)
  const curCat = category(currentVideo, 'entertainment');
  const tvProbe = curCat === 'MUSIC' || curCat === 'MUSIC_VIDEO'
    ? null
    : parseEpisodeCore(currentVideo.fileName, currentVideo.title, currentVideo);
  if (tvProbe) {
    const series = resolveSeriesQueue(currentVideo, pool);
    return {
      source: 'series',
      isManualQueue: false,
      queue: series.queue,
      currentIndex: series.currentIndex,
      seriesName: series.currentEpisode?.showName,
      currentSeason: series.currentEpisode?.season,
      currentEpisode: series.currentEpisode ?? undefined,
      upcoming: getUpcomingEpisodes(series.queue, series.currentIndex),
      nextItem: getNextPlayableItem(series.queue, series.currentIndex),
      previousItem: getPreviousPlayableItem(series.queue, series.currentIndex),
      gapsByItemId: series.gapsByItemId,
    };
  }

  // Priority 4: Music queue (same folder sorted naturally)
  if (curCat === 'MUSIC' || curCat === 'MUSIC_VIDEO') {
    const sameFolder = pool.filter(
      (i) => i.folder && currentVideo.folder && i.folder === currentVideo.folder
    );
    const queue = (sameFolder.length > 1 ? sameFolder : [currentVideo]).slice().sort((a, b) =>
      naturalCompare(a.title || a.fileName, b.title || b.fileName)
    );
    const currentIndex = Math.max(0, queue.findIndex((i) => i.id === currentVideo.id));
    return {
      source: 'music',
      isManualQueue: false,
      queue,
      currentIndex,
      upcoming: getUpcomingEpisodes(queue, currentIndex),
      nextItem: getNextPlayableItem(queue, currentIndex),
      previousItem: getPreviousPlayableItem(queue, currentIndex),
      gapsByItemId: {},
    };
  }

  // Priority 5: Movie collection / standalone video
  const movieCollection = parseMovieCollection(currentVideo.title || '', currentVideo.fileName || '');
  if (movieCollection) {
    const collectionMovies: { item: MediaItem; info: CollectionInfo }[] = [];
    for (const item of pool) {
      const parsedCol = parseMovieCollection(item.title || '', item.fileName || '');
      if (
        parsedCol &&
        parsedCol.collectionName.toLowerCase() === movieCollection.collectionName.toLowerCase()
      ) {
        collectionMovies.push({ item, info: parsedCol });
      }
    }
    if (collectionMovies.length > 1) {
      collectionMovies.sort((a, b) => a.info.sequenceIndex - b.info.sequenceIndex);
      const queue = collectionMovies.map((s) => s.item);
      const currentIndex = Math.max(0, queue.findIndex((i) => i.id === currentVideo.id));
      return {
        source: 'collection',
        isManualQueue: false,
        queue,
        currentIndex,
        upcoming: getUpcomingEpisodes(queue, currentIndex),
        nextItem: getNextPlayableItem(queue, currentIndex),
        previousItem: getPreviousPlayableItem(queue, currentIndex),
        gapsByItemId: {},
      };
    }
  }

  return {
    source: 'standalone',
    isManualQueue: false,
    queue: [currentVideo],
    currentIndex: 0,
    upcoming: [],
    nextItem: null,
    previousItem: null,
    gapsByItemId: {},
  };
}

/**
 * Generates the ACTIVE PLAYBACK QUEUE (backwards-compatible wrapper over resolvePlaybackContext).
 */
export function buildIntelligentUpNextQueue(
  currentVideo: MediaItem,
  contextQueue: MediaItem[] = [],
  allLibraryItems: MediaItem[] = [],
  activeProfile: string = 'entertainment',
  options: UpNextContextOptions = {}
): MediaItem[] {
  if (!currentVideo) return [];
  return resolvePlaybackContext(currentVideo, allLibraryItems, activeProfile, contextQueue, options).queue;
}

/**
 * Returns section header title for Up Next panel.
 */
export function getRecommendationSectionTitle(
  currentVideo: MediaItem | null,
  activeProfile: string = 'entertainment',
  isLastLessonInCourse: boolean = false,
  currentSeason?: number
): string {
  if (!currentVideo) return 'NEXT LESSON';

  if (activeProfile === 'study') {
    if (isLastLessonInCourse) {
      return '🎉 COURSE COMPLETED - RECOMMENDED COURSES';
    }
    return 'RECOMMENDED COURSES & SUBJECTS';
  }

  const cMediaType = (currentVideo.mediaType || currentVideo.type || '').toUpperCase();
  const tvInfo = parseTVShowEpisode(currentVideo.fileName, currentVideo.title, currentVideo);

  if (cMediaType === 'COURSE' || cMediaType === 'TUTORIAL') {
    return isLastLessonInCourse ? '🎉 COURSE COMPLETED - RECOMMENDED COURSES' : 'RELATED LESSONS';
  }
  if (tvInfo || cMediaType === 'TV_SHOW' || cMediaType === 'EPISODE') {
    return currentSeason && currentSeason > 0
      ? `SEASON ${currentSeason} · UPCOMING EPISODES`
      : 'UPCOMING EPISODES';
  }
  if (cMediaType === 'MUSIC_VIDEO' || cMediaType === 'MUSIC') {
    return 'RECOMMENDED MUSIC';
  }

  return 'RECOMMENDED MOVIES';
}

/**
 * Returns recommendations for non-TV media (Movies, Music, Study).
 * TV episodes NEVER fall back to unrelated series recommendations.
 */
export function getUpNextRecommendations(
  currentVideo: MediaItem,
  allLibraryItems: MediaItem[] = [],
  activeProfile: string = 'entertainment'
): MediaItem[] {
  if (!currentVideo || allLibraryItems.length === 0) return [];

  const isStudy = activeProfile === 'study';
  const kind = isStudy ? 'study' : 'entertainment';

  // Never suggest unrelated TV series while watching a TV episode
  if (!isStudy) {
    const cat = category(currentVideo, 'entertainment');
    if (cat === 'TV_SHOW' || parseEpisodeCore(currentVideo.fileName, currentVideo.title, currentVideo)) {
      return [];
    }
  }

  const filtered = allLibraryItems.filter((v) => related(currentVideo, v, kind));
  if (isStudy) {
    return filtered
      .filter((i) => i.id !== currentVideo.id && (!currentVideo.folder || i.folder !== currentVideo.folder))
      .sort((a, b) => {
        const tagMatchA =
          a.tags && currentVideo.tags && a.tags.some((t) => currentVideo.tags?.some((ct) => ct.tag.name === t.tag.name))
            ? 1
            : 0;
        const tagMatchB =
          b.tags && currentVideo.tags && b.tags.some((t) => currentVideo.tags?.some((ct) => ct.tag.name === t.tag.name))
            ? 1
            : 0;
        if (tagMatchA !== tagMatchB) return tagMatchB - tagMatchA;
        return naturalCompare(a.title || a.fileName, b.title || b.fileName);
      })
      .slice(0, 6);
  }

  return filtered.filter((i) => i.id !== currentVideo.id).slice(0, 6);
}
