const MEDIA_EXT_RE =
  /\.(mp4|mkv|avi|mov|wmv|flv|webm|m4v|mpeg|mpg|ts|m2ts|3gp|vob|mp3|flac|wav|aac|m4a|ogg|opus|wma|aiff|alac)$/i;

const LEADING_SITE_RE =
  /^(?:[\[({]?\s*(?:www\.[a-z0-9-]+(?:\.[a-z]{2,})?|(?:movieliv|movie4me|vegamovies|moviesflix|filmyzilla|hdhub4u|mkvcinemas|ssrmovies|torrentgalaxy|tgx|yts|rarbg|psa|eztv|bollyflix|cinevood|katmoviehd|bolly4u|extramovies|worldfree4u|jalshamoviez|katmovie|coolmoviez|crazy4moviez|filmywap|mobilesmovie|9xmovies|desiremovies)(?:\.[a-z]{2,})?)\s*[\])}]?[\s._-]+)+/i;

const TECH_NOISE_RE =
  /^(?:2160p|1080p|720p|540p|480p|360p|240p|4k|8k|uhd|fhd|hdrip|web-?dl|webrip|web|dl|blu-?ray|brrip|bdrip|dvdrip|dvdscr|hdtv|hdts|hdtc|camrip|predvd|pre-dvd|remux|tc|ts|x264|x265|h\.?264|h\.?265|hevc|av1|xvid|divx|10bit|8bit|hdr10\+?|hdr|sdr|dv|aac|ac3|eac3|ddp?5\.?1|ddp?2\.?0|ddp|atmos|truehd|dts|flac|mp3|opus|5\.1|7\.1|2\.0|e-?subs?|m-?subs?|hardsubs?|subs?|hc|proper|repack|internal|extended|uncut|remastered|uncensored|jio|org|original|amzn|nf|dsnp|hs|zee5|sonyliv|voot|mxplayer|jiocinema|yify|yts|rarbg|tgx|psa|eztv|mkvcinemas|vegamovies|hdhub4u|filmyzilla|bollyflix|movie4me|movieliv|katmoviehd|ssrmovies|cinevood|extramovies|9xmovies|worldfree4u|jalshamoviez|desiremovies|bolly4u|coolmoviez|filmywap|hq|hd|sd|cam|rips?)$/i;

const LANG_OR_AUDIO_RE =
  /^(?:hindi|english|tamil|telugu|malayalam|kannada|punjabi|haryanvi|bengali|marathi|gujarati|bhojpuri|urdu|korean|japanese|chinese|spanish|french|german|italian|russian|bilingual|dual|multi|audio|dub|dubbed)$/i;

const YEAR_TOKEN_RE = /^(?:\(?\[?)(19\d{2}|20\d{2})(?:\]?\)?)$/;
const EPISODE_RE = /\b(s\d{1,3}[ ._-]*e\d{1,4}|\d{1,2}x\d{1,3})\b/i;

export interface DisplayTitleOptions {
  fileName?: string | null;
  year?: number | string | null;
  kind?: 'study' | 'entertainment';
}

export interface FormattedDisplayTitle {
  title: string;
  year?: string;
  raw: string;
}

function stripDirAndExt(input: string): string {
  const base = input.includes('/') || input.includes('\\')
    ? input.split(/[\\/]/).pop() || input
    : input;
  return base.replace(MEDIA_EXT_RE, '');
}

function normalizeSeparators(input: string): string {
  // Preserve short dotted numeric tuples (1.2, 1.10, 3.12), codec names (H.264, DDP5.1), and initialisms (U.S.)
  // while splitting dot-separated release tokens like "1917.2019.1080p" or "S01E01.720p".
  let s = input.replace(/_/g, ' ');
  s = s.replace(/\./g, (match, offset: number, str: string) => {
    const before = str.slice(0, offset);
    const after = str.slice(offset + 1);
    // Keep dots inside acronyms like U.S. or A.I.
    const prev = str[offset - 1] || '';
    const next = str[offset + 1] || '';
    if (
      /[A-Za-z]/.test(prev) &&
      /[A-Za-z]/.test(next) &&
      (offset < 2 || /[\s.]/.test(str[offset - 2])) &&
      (offset + 2 >= str.length || /[\s.]/.test(str[offset + 2]))
    ) {
      return match;
    }
    // Keep dots inside H.264 / H.265 / DD5.1 / DDP5.1 / 5.1 / 7.1 / 2.0
    if (/(?:^|[\s._-])[hH]$/.test(before) && /^26[45](?:$|[\s._-])/.test(after)) {
      return match;
    }
    if (/(?:^|[\s._-])(?:DDP?|EAC|AC)?[257]$/.test(before) && /^[01](?:$|[\s._-])/.test(after)) {
      return match;
    }
    // Keep short dotted numeric tuples (e.g. "1.2", "1.10", "3.12") — never years (4 digits), resolutions (720p), or episode codes (S01E01.720p)
    const leftNum = before.match(/(?:^|[^\w])(\d{1,2})$/);
    const rightNum = after.match(/^(\d{1,2})(?=$|[\s._\-)\]])/);
    if (leftNum && rightNum) {
      return match;
    }
    return ' ';
  });
  return s
    .replace(/\|/g, ' ')
    .replace(/\s*\(\s*\)\s*|\s*\[\s*\]\s*|\s*\{\s*\}\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripBracketNoise(input: string): string {
  return input.replace(/[\[(]([^\]()]+)[\])]/g, (full, inner: string) => {
    const clean = inner.trim();
    if (YEAR_TOKEN_RE.test(clean)) return ` (${clean}) `;
    const parts = clean.split(/[\s._-]+/).filter(Boolean);
    if (!parts.length) return ' ';
    if (parts.every((p) => TECH_NOISE_RE.test(p) || LANG_OR_AUDIO_RE.test(p) || /^www\./i.test(p) || /^(?:1080|720|2160|480)p$/i.test(p))) {
      return ' ';
    }
    return full;
  });
}

function normalizeTokenCase(word: string): string {
  // Never alter non-ASCII / Unicode / Devanagari scripts
  if (/[^\x20-\x7E]/.test(word)) return word;
  // Preserve tokens that already contain uppercase letters (e.g., S01E01, iPhone, KGF, IPv4, M3GAN)
  if (/[A-Z]/.test(word)) return word;
  if (/^[a-z]+$/.test(word)) {
    return word.charAt(0).toUpperCase() + word.slice(1);
  }
  return word;
}

function cleanTrailingPunctuation(s: string): string {
  return s.replace(/^[\s._\-–—:|]+|[\s._\-–—:|]+$/g, '').replace(/\s+/g, ' ').trim();
}

function formatStudyTitle(raw: string): FormattedDisplayTitle {
  const base = stripDirAndExt(raw);
  const normalized = normalizeSeparators(stripBracketNoise(base));
  const tokens = normalized.split(' ').filter(Boolean);
  // Drop only trailing recognized encoding/resolution tags; never truncate years like GATE 2027
  while (tokens.length > 1 && TECH_NOISE_RE.test(tokens[tokens.length - 1].replace(/^[\-–—]+|[\-–—]+$/g, ''))) {
    tokens.pop();
  }
  const title = cleanTrailingPunctuation(tokens.join(' ')) || cleanTrailingPunctuation(base);
  return { title, raw };
}

function isNoiseToken(token: string): boolean {
  const clean = token.replace(/^[\[\](){}\-–—]+|[\[\](){}\-–—]+$/g, '');
  if (!clean) return false;
  if (TECH_NOISE_RE.test(clean)) return true;
  // Match compound release-group tokens like "x264-YIFY", "HEVC-PSA", "WEBRip-NTG"
  const parts = clean.split('-');
  return parts.length > 1 && TECH_NOISE_RE.test(parts[0]);
}

function hasReleaseNoise(tokens: string[]): boolean {
  return tokens.some(isNoiseToken);
}

export function isNoisyTitle(input: string): boolean {
  if (!input) return false;
  if (MEDIA_EXT_RE.test(input)) return true;
  if (input.includes('_')) return true;
  if (LEADING_SITE_RE.test(input)) return true;
  if (/[A-Za-z]{2,}\.[A-Za-z]{2,}/.test(input)) return true;
  const tokens = normalizeSeparators(stripDirAndExt(input)).split(' ').filter(Boolean);
  return hasReleaseNoise(tokens);
}

/**
 * Single source of truth for displaying media titles cleanly without mutating
 * original filePath/fileName or inventing metadata.
 */
export function parseDisplayTitle(
  rawTitle?: string | null,
  options: DisplayTitleOptions = {}
): FormattedDisplayTitle {
  const source = (rawTitle && rawTitle.trim()) || (options.fileName && options.fileName.trim()) || '';
  if (!source) return { title: 'Untitled', raw: '' };

  if (options.kind === 'study') {
    return formatStudyTitle(source);
  }

  // Prefer trusted clean metadata title when it carries no filename/release noise
  if (rawTitle && rawTitle.trim() && !isNoisyTitle(rawTitle.trim())) {
    const clean = cleanTrailingPunctuation(rawTitle.trim());
    const yearMatch = clean.match(/\(\s*(19\d{2}|20\d{2})\s*\)/);
    return {
      title: clean,
      year: yearMatch?.[1],
      raw: source,
    };
  }

  let working = stripDirAndExt(source);
  const withoutSite = working.replace(LEADING_SITE_RE, '');
  if (cleanTrailingPunctuation(withoutSite)) {
    working = withoutSite;
  }
  working = normalizeSeparators(stripBracketNoise(working));
  const rawTokens = working.split(' ').filter(Boolean);
  if (!rawTokens.length) {
    return { title: cleanTrailingPunctuation(stripDirAndExt(source)) || 'Untitled', raw: source };
  }

  // Handle TV episode naming conservatively: keep show + episode code, drop trailing release noise
  const epIndex = rawTokens.findIndex((t) => EPISODE_RE.test(t));
  if (epIndex >= 0) {
    let end = rawTokens.length;
    for (let i = epIndex + 1; i < rawTokens.length; i++) {
      const clean = rawTokens[i].replace(/^[\[\](){}\-–—]+|[\[\](){}\-–—]+$/g, '');
      const nextClean = (rawTokens[i + 1] || '').replace(/^[\[\](){}\-–—]+|[\[\](){}\-–—]+$/g, '');
      if (isNoiseToken(clean) || (LANG_OR_AUDIO_RE.test(clean) && (!nextClean || isNoiseToken(nextClean) || LANG_OR_AUDIO_RE.test(nextClean)))) {
        end = i;
        break;
      }
    }
    const kept = rawTokens.slice(0, end).map((t, idx) => {
      if (idx === epIndex) return t.toUpperCase().replace(/\s+/g, '');
      return t;
    });
    const hasMixedCase = kept.some((w) => /[A-Z]/.test(w));
    const finalTokens = hasMixedCase ? kept : kept.map(normalizeTokenCase);
    const title = cleanTrailingPunctuation(finalTokens.join(' ')) || cleanTrailingPunctuation(working);
    return { title, raw: source };
  }

  // Entertainment / movie conservative parse
  const currentYear = new Date().getFullYear() + 1;
  let year: string | undefined;
  let cutIndex = rawTokens.length;

  // Find release year only after at least one title word (preserves "1917", "2012", "2046")
  for (let i = 1; i < rawTokens.length; i++) {
    const token = rawTokens[i];
    const ym = token.match(YEAR_TOKEN_RE);
    if (!ym) continue;
    const yr = Number(ym[1]);
    if (yr < 1900 || yr > currentYear) continue;
    const wrapped = token.startsWith('(') || token.startsWith('[');
    const after = rawTokens.slice(i + 1);
    const followedByNoiseOrLang =
      after.length === 0 ||
      hasReleaseNoise(after) ||
      after.every((a) => LANG_OR_AUDIO_RE.test(a.replace(/^[\[\](){}\-–—]+|[\[\](){}\-–—]+$/g, '')));
    // Avoid mistaking "Blade Runner 2049" (future year without parens, followed by another real year) for the release year
    const anotherYearAhead = after.some((a) => {
      const m = a.match(YEAR_TOKEN_RE);
      return Boolean(m && Number(m[1]) <= currentYear);
    });
    if (anotherYearAhead) continue;
    if (wrapped || followedByNoiseOrLang) {
      year = ym[1];
      cutIndex = i;
      break;
    }
  }

  // If no year cutoff found, stop at the first release noise token (keeping at least 1 title token)
  if (cutIndex === rawTokens.length) {
    for (let i = 1; i < rawTokens.length; i++) {
      if (isNoiseToken(rawTokens[i])) {
        // Step back over immediately preceding language/audio tokens (e.g. "Title Hindi 720p")
        // while keeping titles like "Hindi Medium 720p" intact
        let back = i;
        while (back > 1) {
          const prevClean = rawTokens[back - 1].replace(/^[\[\](){}\-–—]+|[\[\](){}\-–—]+$/g, '');
          if (LANG_OR_AUDIO_RE.test(prevClean)) {
            back--;
            continue;
          }
          break;
        }
        cutIndex = back;
        break;
      }
    }
  }

  let titleTokens = rawTokens.slice(0, cutIndex).filter((t) => t !== '-' && t !== '–' && t !== '—');
  // Strip dangling trailing hyphenated release tags if preceded by a year cutoff already handled,
  // or drop trailing empty bracket remnants
  while (titleTokens.length > 1 && TECH_NOISE_RE.test(titleTokens[titleTokens.length - 1])) {
    titleTokens.pop();
  }
  if (!titleTokens.length) {
    titleTokens = [rawTokens[0]];
  }

  const allLowerAscii = titleTokens.every((w) => !/[^\x20-\x7E]/.test(w) && w === w.toLowerCase());
  const normalizedTitle = cleanTrailingPunctuation(
    (allLowerAscii ? titleTokens.map(normalizeTokenCase) : titleTokens).join(' ')
  );
  const baseTitle = normalizedTitle || cleanTrailingPunctuation(stripDirAndExt(source)) || 'Untitled';
  const display = year && !baseTitle.includes(`(${year})`) ? `${baseTitle} (${year})` : baseTitle;
  return { title: display, year, raw: source };
}

export function formatDisplayTitle(
  rawTitle?: string | null,
  options: DisplayTitleOptions = {}
): string {
  return parseDisplayTitle(rawTitle, options).title;
}
