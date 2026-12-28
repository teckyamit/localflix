export interface CleanedMetadata {
  title: string;
  year?: string;
  language?: string;
  resolution?: string;
  extension?: string;
}

export function parseMediaTitle(fileName: string): string {
  return parseFileName(fileName).title;
}

export function cleanMovieTitle(fileName: string): string {
  return parseFileName(fileName).title;
}

export function cleanEducationalTitle(rawTitle: string): string {
  if (!rawTitle) return '';
  let title = parseFileName(rawTitle).title;

  title = title
    .replace(/\b(720p|1080p|2160p|4k|8k|480p|360p)\b/gi, '')
    .replace(/\b(webrip|web-dl|webdl|bluray|brrip|dvdrip|remux|hdrip)\b/gi, '')
    .replace(/\b(hevc|x264|x265|h264|h265|10bit|aac|atmos|ac3|ddp5\.1)\b/gi, '')
    .replace(/\b(hindi|english|tamil|telugu|bilingual|dual|multi)\b/gi, '')
    .replace(/\b(mp4|mkv|avi|mov|flv|webm)\b/gi, '')
    .replace(/[\[\]\(\)\{\}_.\-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const lessonMatch = title.match(/^(?:Lec(?:ture)?|Lesson|Ep(?:isode)?|Part|Module)?\s*0*(\d{1,3})\s*[:\-\.]?\s*(.*)$/i);
  if (lessonMatch && lessonMatch[1]) {
    const num = parseInt(lessonMatch[1], 10);
    const rest = lessonMatch[2] ? lessonMatch[2].trim() : '';
    if (rest) {
      const formattedRest = rest.charAt(0).toUpperCase() + rest.slice(1);
      return `Lesson ${num}: ${formattedRest}`;
    }
    return `Lesson ${num}`;
  }

  return title.charAt(0).toUpperCase() + title.slice(1);
}

export function cleanMediaTitle(rawTitle: string, isStudy: boolean = false): string {
  if (isStudy) {
    return cleanEducationalTitle(rawTitle);
  }
  return cleanMovieTitle(rawTitle);
}

// Known site domains, site names, and release group tokens (lowercase)
const RELEASE_SITE_KEYWORDS = new Set([
  'www', 'movieliv', 'movie4me', 'vegamovies', 'moviesflix', 'filmyzilla',
  'hdhub4u', 'mkvcinemas', 'ssrmovies', 'torrentgalaxy', 'tgx', 'yts',
  'rarbg', 'psa', '1xbet', 'eztv', 'bollyflix', 'cinevood', 'katmoviehd',
  'bolly4u', 'extramovies', 'worldfree4u', 'jalshamoviez', 'katmovie',
  'coolmoviez', 'crazy4moviez', 'filmywap', 'mobilesmovie', '9xmovies',
  'desiremovies', 'cc', 'org', 'lol', 'site', 'vip', 'is', 'co', 'club',
  'icu', 'wtf', 'cool', 'live', 'win', 'nl', 'tube', 'trade', 'gold', 'tv',
  'shop', 'mx', 'pm', 'com', 'net', 'info', 'biz', 'link', 'online'
]);

// Known technical metadata tokens (lowercase)
const TECHNICAL_TAGS = new Set([
  '720p', '1080p', '2160p', '4k', '8k', '480p', '360p',
  'webrip', 'web-dl', 'webdl', 'web', 'dl', 'rip', 'hdrip', 'bluray', 'brrip', 'dvdrip', 'remux',
  'hevc', 'x264', 'x265', 'h264', 'h265', '10bit', 'aac', 'dd5.1', 'dd5', '1', 'atmos', 'ac3', 'ddp5.1', 'ddp5',
  'hindi', 'english', 'tamil', 'telugu', 'spanish', 'french', 'german', 'italian',
  'korean', 'japanese', 'chinese', 'malayalam', 'kannada', 'bilingual', 'dual', 'multi', 'audio',
  'org', 'original', 'proper', 'extended', 'uncut', 'remastered', 'esub', 'msub', 'hardsub', 'hc', 'cam', 'ts', 'tc',
  'mp4', 'mkv', 'avi', 'mov', 'flv'
]);

const LANGUAGES_LIST = [
  'Hindi', 'English', 'Tamil', 'Telugu', 'Spanish', 'French', 'German',
  'Italian', 'Korean', 'Japanese', 'Chinese', 'Malayalam', 'Kannada',
  'Bilingual', 'Dual', 'Multi'
];

export function parseFileName(rawInput: string): CleanedMetadata {
  if (!rawInput) return { title: 'Unknown Title' };

  // STAGE 0: Extract basename if full path supplied
  let fileName = rawInput;
  if (fileName.includes('/') || fileName.includes('\\')) {
    const parts = fileName.split(/[/\\]/);
    fileName = parts[parts.length - 1] || fileName;
  }

  // STAGE 1: Extract Extension & Normalize Filename Delimiters
  const dotIndex = fileName.lastIndexOf('.');
  let extension = '';
  let baseName = fileName;
  if (dotIndex !== -1 && dotIndex > 0) {
    extension = fileName.substring(dotIndex + 1).toUpperCase();
    baseName = fileName.substring(0, dotIndex);
  }

  // Detect Resolution & Language metadata before cleaning
  let resolution: string | undefined;
  const resMatch = baseName.match(/\b(2160p|1080p|720p|480p|360p|4k|8k)\b/i);
  if (resMatch) {
    resolution = resMatch[1].toLowerCase();
  }

  let language: string | undefined;
  for (const lang of LANGUAGES_LIST) {
    if (new RegExp(`\\b${lang}\\b`, 'i').test(baseName)) {
      language = lang;
      break;
    }
  }

  // Replace brackets, underscores, dots, hyphens, and symbols with spaces
  const normalizedStr = baseName
    .replace(/[\[\]\(\)\{\}_.\-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Split into raw tokens
  const rawTokens = normalizedStr.split(' ').filter(Boolean);
  if (rawTokens.length === 0) return { title: 'Unknown Title', extension };

  // STAGE 2: Remove ALL Release Source Prefixes from the START of the filename
  let startIndex = 0;
  while (startIndex < rawTokens.length) {
    const tokenLower = rawTokens[startIndex].toLowerCase();

    // Check if token matches release group keywords or starts with www
    const isWwwPrefix = tokenLower.startsWith('www');
    const isReleaseSite = RELEASE_SITE_KEYWORDS.has(tokenLower);

    if (isWwwPrefix || isReleaseSite) {
      startIndex++;
    } else {
      break;
    }
  }

  // Slice remaining tokens starting from first probable title word
  let titleTokens = rawTokens.slice(startIndex);
  if (titleTokens.length === 0) {
    titleTokens = rawTokens; // Fallback if all tokens matched site names
  }

  // STAGE 3 & 4: Extract Release Year and Remove Technical Metadata
  let year: string | undefined;
  let yearIndex = -1;

  // Find 4-digit release year (19XX or 20XX)
  for (let i = 0; i < titleTokens.length; i++) {
    if (/^(19\d{2}|20\d{2})$/.test(titleTokens[i])) {
      year = titleTokens[i];
      yearIndex = i;
      break;
    }
  }

  // If year is found and not the first word, truncate title tokens before the year
  if (yearIndex > 0) {
    titleTokens = titleTokens.slice(0, yearIndex);
  } else {
    // Drop trailing technical metadata tokens from the end of titleTokens
    while (titleTokens.length > 1) {
      const lastTokenLower = titleTokens[titleTokens.length - 1].toLowerCase();
      if (TECHNICAL_TAGS.has(lastTokenLower) || RELEASE_SITE_KEYWORDS.has(lastTokenLower)) {
        titleTokens.pop();
      } else {
        break;
      }
    }
  }

  // STAGE 5: Clean Spacing & Leetspeak / OCR Normalization
  const cleanedTitleWords = titleTokens.map((word) => {
    let w = word;

    // Normalize Leetspeak / OCR
    w = w.replace(/@/g, 'a');
    w = w.replace(/([a-zA-Z])3([a-zA-Z]|\b)/g, '$1e$2');
    w = w.replace(/(\b[a-zA-Z]*)3([a-zA-Z]+)/g, '$1e$2');
    w = w.replace(/([a-zA-Z])1([a-zA-Z]|\b)/g, '$1i$2');
    w = w.replace(/(\b[a-zA-Z]*)1([a-zA-Z]+)/g, '$1i$2');
    w = w.replace(/([a-zA-Z])0([a-zA-Z]|\b)/g, '$1o$2');
    w = w.replace(/(\b[a-zA-Z]*)0([a-zA-Z]+)/g, '$1o$2');
    w = w.replace(/\$/g, 's');

    // Title Case
    if (!w) return '';
    return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
  });

  // Filter out any leftover site keywords or empty words
  const finalWords = cleanedTitleWords.filter((w) => {
    const lower = w.toLowerCase();
    return !RELEASE_SITE_KEYWORDS.has(lower) && !lower.startsWith('www');
  });

  let title = finalWords.join(' ').trim();

  // STAGE 6: Fallback Security
  if (!title) {
    title = baseName;
  }

  return {
    title,
    year,
    language,
    resolution,
    extension: extension || undefined
  };
}

export function formatDuration(seconds?: number): string {
  if (!seconds || seconds <= 0) return '';
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (hrs > 0) {
    return `${hrs}h ${mins}m`;
  }
  return `${mins}m`;
}

export interface MediaLike {
  id?: string;
  title?: string;
  fileName?: string;
  mediaType?: string;
  type?: string;
  duration?: number;
  size?: number;
  resolution?: string | null;
  rating?: number;
  dateAdded?: string | Date;
  createdAt?: string | Date;
  dateModified?: string | Date;
  updatedAt?: string | Date;
  watchHistory?: {
    lastPosition?: number;
    duration?: number;
    playCount?: number;
    lastWatched?: string | Date;
  } | null;
}

export interface PlaylistEntryLike extends MediaLike {
  video?: MediaLike;
}

export function formatPlaylistSubtitle(videos?: PlaylistEntryLike[], isStudyProfile: boolean = false): string {
  if (!videos || videos.length === 0) return isStudyProfile ? '0 Lessons' : '0 items';
  const count = videos.length;
  if (isStudyProfile) {
    return `${count} ${count === 1 ? 'Lesson' : 'Lessons'}`;
  }
  const items = videos.map((v) => v.video || v);

  const songsCount = items.filter((i) => i.mediaType === 'MUSIC' || i.type === 'MUSIC').length;
  const musicVideosCount = items.filter((i) => i.mediaType === 'MUSIC_VIDEO').length;
  const episodesCount = items.filter((i) => i.mediaType === 'TV_SHOW' || i.type === 'EPISODE').length;
  const moviesCount = items.filter((i) => i.mediaType === 'MOVIE' || (!i.mediaType && i.type === 'MOVIE')).length;

  if (songsCount === count) return `${count} ${count === 1 ? 'Song' : 'Songs'}`;
  if (musicVideosCount === count) return `${count} ${count === 1 ? 'Music Video' : 'Music Videos'}`;
  if (episodesCount === count) return `${count} ${count === 1 ? 'TV Episode' : 'TV Episodes'}`;
  if (moviesCount === count) return `${count} ${count === 1 ? 'Movie' : 'Movies'}`;

  return `${count} ${count === 1 ? 'item' : 'items'}`;
}

export type PlaylistContentType = 'MOVIE' | 'TV_SHOW' | 'MUSIC' | 'COURSE' | 'COLLECTION';

export function getPlaylistContentType(playlistName?: string, videos: PlaylistEntryLike[] = []): PlaylistContentType {
  const name = (playlistName || '').toLowerCase().trim();

  // 1. Analyze video items in playlist if available
  if (videos && videos.length > 0) {
    let movieCount = 0;
    let tvCount = 0;
    let musicCount = 0;
    let courseCount = 0;

    for (const vItem of videos) {
      const v = vItem?.video || vItem;
      const mType = (v?.mediaType || v?.type || '').toUpperCase();

      if (mType === 'MUSIC_VIDEO' || mType === 'MUSIC' || mType === 'AUDIO' || mType === 'SONG') {
        musicCount++;
      } else if (mType === 'TV_SHOW' || mType === 'EPISODE' || mType === 'SERIES' || mType === 'TVSHOWS') {
        tvCount++;
      } else if (mType === 'COURSE' || mType === 'TUTORIAL' || mType === 'LEARNING' || mType === 'LESSON') {
        courseCount++;
      } else if (mType === 'MOVIE' || mType === 'FILM') {
        movieCount++;
      } else {
        const vTitle = (v?.title || v?.fileName || '').toLowerCase();
        if (vTitle.includes('song') || vTitle.includes('music') || vTitle.includes('audio') || vTitle.includes('track') || vTitle.includes('sing') || vTitle.includes('album') || vTitle.includes('haryanvi') || vTitle.includes('punjabi')) {
          musicCount++;
        } else if (vTitle.includes('s01') || vTitle.includes('episode') || vTitle.includes('ep0') || vTitle.includes('season') || vTitle.includes('series')) {
          tvCount++;
        } else if (vTitle.includes('course') || vTitle.includes('lecture') || vTitle.includes('tutorial') || vTitle.includes('lesson')) {
          courseCount++;
        } else {
          movieCount++;
        }
      }
    }

    const total = videos.length;
    if (musicCount === total || (musicCount > 0 && tvCount === 0 && movieCount === 0)) return 'MUSIC';
    if (tvCount === total || (tvCount > 0 && musicCount === 0 && movieCount === 0)) return 'TV_SHOW';
    if (courseCount === total || (courseCount > 0 && musicCount === 0 && movieCount === 0 && tvCount === 0)) return 'COURSE';
    if (movieCount === total || (movieCount > 0 && musicCount === 0 && tvCount === 0)) return 'MOVIE';
    if (musicCount > 0 || tvCount > 0 || movieCount > 0 || courseCount > 0) return 'COLLECTION';
  }

  // 2. Fallback to Playlist Name keyword heuristics if no videos
  if (name.includes('song') || name.includes('music') || name.includes('audio') || name.includes('track') || name.includes('sing') || name.includes('album') || name.includes('mp3') || name.includes('haryanvi') || name.includes('punjabi') || name.includes('gaane') || name.includes('hits')) {
    return 'MUSIC';
  }
  if (name.includes('tv') || name.includes('show') || name.includes('series') || name.includes('season') || name.includes('episode') || name.includes('drama') || name.includes('web series')) {
    return 'TV_SHOW';
  }
  if (name.includes('course') || name.includes('lecture') || name.includes('study') || name.includes('tutorial') || name.includes('lesson') || name.includes('learn') || name.includes('data analyst') || name.includes('python') || name.includes('code') || name.includes('class')) {
    return 'COURSE';
  }
  if (name.includes('movie') || name.includes('film') || name.includes('cinema') || name.includes('bollywood') || name.includes('hollywood')) {
    return 'MOVIE';
  }

  return 'COLLECTION';
}

export interface SubjectTheme {
  name: string;
  gradient: string;
  badgeBg: string;
  textColor: string;
  borderColor: string;
  iconName: 'code' | 'database' | 'cpu' | 'cloud' | 'terminal' | 'book' | 'graduation-cap';
}

export function getSubjectColorTheme(subjectOrTitle?: string): SubjectTheme {
  const s = (subjectOrTitle || '').toLowerCase().trim();

  if (s.includes('python')) {
    return {
      name: 'Python',
      gradient: 'from-amber-500/20 via-blue-600/20 to-zinc-950',
      badgeBg: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
      textColor: 'text-amber-400',
      borderColor: 'border-amber-500/30',
      iconName: 'code'
    };
  }
  if (s.includes('sql') || s.includes('database') || s.includes('postgres') || s.includes('mongo') || s.includes('mysql')) {
    return {
      name: 'Database',
      gradient: 'from-blue-600/20 via-indigo-600/20 to-zinc-950',
      badgeBg: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
      textColor: 'text-blue-400',
      borderColor: 'border-blue-500/30',
      iconName: 'database'
    };
  }
  if (s.includes('react') || s.includes('web') || s.includes('js') || s.includes('javascript') || s.includes('typescript') || s.includes('frontend')) {
    return {
      name: 'Web Dev',
      gradient: 'from-cyan-500/20 via-teal-600/20 to-zinc-950',
      badgeBg: 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20',
      textColor: 'text-cyan-400',
      borderColor: 'border-cyan-500/30',
      iconName: 'code'
    };
  }
  if (s.includes('aws') || s.includes('cloud') || s.includes('devops') || s.includes('docker') || s.includes('kubernetes')) {
    return {
      name: 'Cloud',
      gradient: 'from-orange-500/20 via-amber-600/20 to-zinc-950',
      badgeBg: 'bg-orange-500/10 text-orange-400 border-orange-500/20',
      textColor: 'text-orange-400',
      borderColor: 'border-orange-500/30',
      iconName: 'cloud'
    };
  }
  if (s.includes('java') || s.includes('cpp') || s.includes('c++') || s.includes('c#') || s.includes('rust')) {
    return {
      name: 'Programming',
      gradient: 'from-rose-600/20 via-red-600/20 to-zinc-950',
      badgeBg: 'bg-rose-500/10 text-rose-400 border-rose-500/20',
      textColor: 'text-rose-400',
      borderColor: 'border-rose-500/30',
      iconName: 'terminal'
    };
  }
  if (s.includes('data') || s.includes('ai') || s.includes('ml') || s.includes('machine learning') || s.includes('analytics')) {
    return {
      name: 'Data Science',
      gradient: 'from-purple-600/20 via-pink-600/20 to-zinc-950',
      badgeBg: 'bg-purple-500/10 text-purple-400 border-purple-500/20',
      textColor: 'text-purple-400',
      borderColor: 'border-purple-500/30',
      iconName: 'cpu'
    };
  }

  return {
    name: 'Course',
    gradient: 'from-emerald-600/20 via-teal-600/20 to-zinc-950',
    badgeBg: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
    textColor: 'text-emerald-400',
    borderColor: 'border-emerald-500/30',
    iconName: 'graduation-cap'
  };
}

export function parseCourseLessonInfo(rawTitle: string): { lessonNumber: number | null; displayTitle: string } {
  if (!rawTitle) return { lessonNumber: null, displayTitle: 'Untitled Lesson' };

  let fileName = rawTitle;
  if (fileName.includes('/') || fileName.includes('\\')) {
    const parts = fileName.split(/[/\\]/);
    fileName = parts[parts.length - 1] || fileName;
  }

  // Remove extension if present
  fileName = fileName.replace(/\.(mp4|mkv|avi|mov|webm|flv|mp3|m4a|wav)$/i, '');

  let lessonNumber: number | null = null;
  const prefixMatch = fileName.match(/^(?:lesson|ep|episode|class|lecture|module)?\s*(\d{1,4})\b/i);
  if (prefixMatch) {
    lessonNumber = parseInt(prefixMatch[1], 10);
  }

  let parsed = parseFileName(fileName).title;

  if (lessonNumber !== null) {
    parsed = parsed.replace(new RegExp(`^(?:lesson|ep|episode|class|lecture|module)?\\s*${lessonNumber}\\s*`, 'i'), '').trim();
  }

  if (!parsed) {
    parsed = fileName;
  }

  return {
    lessonNumber,
    displayTitle: parsed
  };
}

export function sortMediaItems<T extends MediaLike>(items: T[], sortOption: string, sortAsc: boolean = true): T[] {
  if (!items || items.length === 0) return [];
  const list = [...items];

  if (sortOption === 'random') {
    return list.sort(() => Math.random() - 0.5);
  }

  list.sort((a, b) => {
    let result = 0;

    switch (sortOption) {
      case 'name':
      case 'title':
        result = (a.title || a.fileName || '').localeCompare(b.title || b.fileName || '');
        break;

      case 'dateAdded':
        result = new Date(a.dateAdded || a.createdAt || 0).getTime() - new Date(b.dateAdded || b.createdAt || 0).getTime();
        break;

      case 'dateModified':
      case 'importDate':
        result = new Date(a.dateModified || a.updatedAt || 0).getTime() - new Date(b.dateModified || b.updatedAt || 0).getTime();
        break;

      case 'duration':
        result = (a.duration || 0) - (b.duration || 0);
        break;

      case 'size':
        result = (a.size || 0) - (b.size || 0);
        break;

      case 'resolution':
        const resVal = (r?: string | null) => {
          if (!r) return 0;
          if (r.includes('2160') || r.toLowerCase().includes('4k')) return 4;
          if (r.includes('1080')) return 3;
          if (r.includes('720')) return 2;
          if (r.includes('480')) return 1;
          return 0;
        };
        result = resVal(a.resolution) - resVal(b.resolution);
        break;

      case 'progress':
        const getPct = (item: MediaLike) => {
          const h = item.watchHistory;
          const pos = h?.lastPosition || 0;
          const dur = item.duration || h?.duration || 0;
          return dur > 0 ? (pos / dur) * 100 : 0;
        };
        result = getPct(a) - getPct(b);
        break;

      case 'playCount':
      case 'watchCount':
        result = (a.watchHistory?.playCount || 0) - (b.watchHistory?.playCount || 0);
        break;

      case 'lastWatched':
        const tA = a.watchHistory?.lastWatched ? new Date(a.watchHistory.lastWatched).getTime() : 0;
        const tB = b.watchHistory?.lastWatched ? new Date(b.watchHistory.lastWatched).getTime() : 0;
        result = tA - tB;
        break;

      case 'rating':
        result = (a.rating || 0) - (b.rating || 0);
        break;

      default:
        result = (a.title || '').localeCompare(b.title || '');
    }

    return sortAsc ? result : -result;
  });

  return list;
}
