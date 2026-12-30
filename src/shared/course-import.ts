export const maxFile = 5 * 1024 * 1024,
  maxEntries = 5000;
export type SourceEntry = {
  position: string;
  title: string;
  youtube: string;
  duration: number;
  local?: string;
  manual?: boolean;
  approved?: boolean;
  hold?: boolean;
  duplicate?: boolean;
  contradiction?: boolean;
  skip?: boolean;
  status?: import('./course-match').Status;
  suggestion?: string;
  candidates?: string[];
};
export type Source = { name: string; entries: SourceEntry[]; fileOrder: boolean; warnings: number };
export type CourseState = {
  report?: import('./course-report').Snapshot;
  source?: Source;
  previous?: Pick<CourseState, 'source' | 'report'>;
  custom?: string[];
  revision?: number;
};
export type SequenceRequest = {
  playlistId: string;
  expected: string;
  action: 'custom' | 'source' | 'remove' | 'calculate' | 'restore';
  ids?: string[];
  comparison?: import('./course-report').ImportContext;
  source?: Source;
};
export const stateOf = (s?: string | null): CourseState => (s ? JSON.parse(s) : {});
export const revision = (state: string | null | undefined, ids: string[]) =>
  JSON.stringify([state ?? null, ids]);
export const fields = {
  position: ['position', 'index', 'playlist_index', 'playlist_position', 'order'],
  title: ['title', 'video_title', 'name'],
  youtube: ['video_id', 'videoId', 'id'],
  url: ['url', 'video_url', 'webpage_url'],
  duration: [
    'duration',
    'length',
    'duration_seconds',
    'duration_string',
    'duration_ms',
    'duration_milliseconds',
  ],
  name: ['playlist', 'playlist_title', 'playlist_name'],
};
export type Mapping = Partial<Record<keyof typeof fields, string>>;
export type Table = { headers: string[]; rows: string[][]; name: string };
const value = (v: unknown) =>
  typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '';
function csv(text: string) {
  const table: string[][] = [];
  let row: string[] = [],
    field = '',
    quoted = false,
    closed = false;
  const sep = text.split(/\r?\n/, 1)[0].includes(',') ? ',' : text.includes('\t') ? '\t' : ';';
  for (let i = 0; i <= text.length; i++) {
    const c = text[i] ?? '\n';
    if (quoted) {
      if (c !== '"') field += c;
      else if (text[i + 1] === '"') {
        field += '"';
        i++;
      } else {
        quoted = false;
        closed = true;
      }
    } else if (c === sep || c === '\r' || c === '\n') {
      row.push(field.trim());
      field = '';
      closed = false;
      if (row.length > 128) throw Error('Too many columns.');
      if (c !== sep) {
        if (row.some(Boolean)) table.push(row);
        row = [];
        if (c === '\r' && text[i + 1] === '\n') i++;
      }
    } else if (closed) {
      if (!/\s/.test(c)) throw Error('Unexpected text after a quoted field.');
    } else if (c === '"') {
      if (field.trim()) throw Error('Invalid CSV quote.');
      field = '';
      quoted = true;
    } else field += c;
    if (table.length > maxEntries + 1) throw Error('Too many entries.');
  }
  if (quoted) throw Error('Unclosed CSV quote.');
  const headers = table.shift() ?? [];
  if (
    headers.some((h) => !h) ||
    new Set(headers).size !== headers.length ||
    table.some((r) => r.length !== headers.length)
  )
    throw Error('Check the CSV header and column counts.');
  return { headers, rows: table, name: '' };
}
function json(text: string): Table {
  let data: unknown = JSON.parse(text),
    name = '';
  const obj = (x: unknown): Record<string, unknown> =>
    x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : {};
  for (let depth = 0; depth < 6 && !Array.isArray(data); depth++) {
    const r = obj(data);
    name = name || value(r.playlist_title) || value(r.title) || value(r.name);
    data = r.entries ?? r.items ?? r.videos ?? r.playlist ?? r.data;
  }
  if (!Array.isArray(data) || data.length > maxEntries)
    throw Error('Expected a playlist entries array of up to 5,000 rows.');
  const headers = new Set<string>();
  const records = data.map((x) => {
    const row = new Map<string, string>(),
      r = obj(x),
      snip = obj(r.snippet);
    for (const part of [r, snip, obj(snip.resourceId), obj(r.contentDetails), obj(r.video)]) {
      for (const [key, v] of Object.entries(part)) {
        if (!value(v) || ['__proto__', 'constructor', 'prototype'].includes(key)) continue;
        headers.add(key);
        row.set(key, value(v));
        if (headers.size > 256) throw Error('Too many metadata fields.');
      }
    }
    if (x === null) {
      headers.add('title');
      row.set('title', '[Unavailable video]');
    }
    return row;
  });
  const keys = [...headers];
  return { headers: keys, rows: records.map((row) => keys.map((k) => row.get(k) ?? '')), name };
}
export function parseTable(filename: string, text: string) {
  if (!/\.(csv|json)$/i.test(filename) || text.length > maxFile || text.includes('\0'))
    throw Error('Choose a UTF-8 CSV or JSON file up to 5 MB.');
  text = text.replace(/^\uFEFF/, '').trim();
  const table = /\.json$/i.test(filename) ? json(text) : csv(text);
  if (!table.rows.length || !table.headers.length || table.headers.some((k) => k.length > 128))
    throw Error('No usable playlist records.');
  return table;
}
export function autoFields(headers: string[]) {
  const clean = (v: string) => v.toLowerCase().replace(/[\s_-]+/g, '');
  const map: Mapping = {};
  for (const key of Object.keys(fields) as (keyof Mapping)[]) {
    for (const alias of fields[key]) {
      const match = headers.find((h) => clean(alias) === clean(h));
      if (match) {
        map[key] = match;
        break;
      }
    }
  }
  return map;
}
export function seconds(s: string, milliseconds = false) {
  if (milliseconds) return /^\d+(?:\.\d+)?$/.test(s) && Number(s) < 1e11 ? Number(s) / 1000 : 0;
  const iso = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?$/i.exec(s);
  if (iso) {
    const n = Number(iso[1] || 0) * 3600 + Number(iso[2] || 0) * 60 + Number(iso[3] || 0);
    return n < 1e8 ? n : 0;
  }
  if (!/^(?:\d+:){0,2}\d+(?:\.\d+)?$/.test(s)) return 0;
  const parts = s.split(':').map(Number);
  if (parts.slice(1).some((n) => n >= 60)) return 0;
  const n = parts.reduce((a, b) => 60 * a + b, 0);
  return n < 1e8 ? n : 0;
}
const safeId = (s: string) => (/^[\w-]{6,64}$/.test(s) ? s : '');
export function youtubeId(raw: string) {
  try {
    const url = new URL(raw),
      host = url.hostname.replace(/^(www|m|music)\./, '');
    const [, kind, id] = url.pathname.split('/');
    return safeId(
      host === 'youtu.be'
        ? kind
        : host === 'youtube.com'
          ? kind === 'watch'
            ? (url.searchParams.get('v') ?? '')
            : ['shorts', 'embed', 'live'].includes(kind)
              ? id
              : ''
          : ''
    );
  } catch {
    return '';
  }
}
export function sourceFrom(table: Table, mapping: Mapping): Source {
  const cols = new Map(Object.entries(mapping).map(([k, v]) => [k, table.headers.indexOf(v)]));
  const at = (r: string[], k: keyof Mapping) => r[cols.get(k) ?? -1] ?? '';
  const entries = table.rows.map((row) => {
    const url = at(row, 'url');
    return {
      position: at(row, 'position'),
      title: at(row, 'title'),
      youtube: youtubeId(url) || safeId(at(row, 'youtube')) || safeId(url),
      duration: seconds(
        at(row, 'duration'),
        /duration[_\s-]?(ms|milliseconds)$/i.test(mapping.duration ?? '')
      ),
    };
  });
  if (!entries.some((e) => e.title || e.youtube))
    throw Error('Map a title, video ID or YouTube URL column.');
  const valid = (s: string) => /^\d+$/.test(s) && Number.isSafeInteger(Number(s));
  const pos = (s: string) => (valid(s) ? Number(s) : Infinity);
  const fileOrder = !entries.some((e) => valid(e.position));
  const seen = new Set<number>();
  let warnings = 0;
  for (const e of entries) {
    const p = pos(e.position);
    if ((!valid(e.position) && (!fileOrder || e.position)) || seen.has(p)) warnings++;
    if (Number.isFinite(p)) seen.add(p);
  }
  entries.sort((a, b) => pos(a.position) - pos(b.position));
  const result = { entries, name: table.name || at(table.rows[0], 'name'), fileOrder, warnings };
  validateSource(result);
  return result;
}
// Only this bounded projection of user data crosses the persistence boundary.
export function validateSource(s: Source, allowed?: Set<string>): Source {
  const string = (v: unknown, n: number) => typeof v === 'string' && v.length <= n;
  if (
    !s ||
    !string(s.name, 512) ||
    !Array.isArray(s.entries) ||
    !s.entries.length ||
    s.entries.length > maxEntries ||
    typeof s.fileOrder !== 'boolean' ||
    !Number.isInteger(s.warnings) ||
    s.warnings < 0 ||
    s.warnings > s.entries.length
  )
    throw Error('Invalid playlist metadata.');
  const used = new Set<string>(),
    assignedIds = new Set<string>();
  const occupied = new Set(s.entries.map((e) => e?.local).filter(Boolean));
  const free = (id: string) => allowed?.has(id) && !occupied.has(id);
  const entries = s.entries.map((e): SourceEntry => {
    if (
      !e ||
      !string(e.position, 64) ||
      !string(e.title, 1024) ||
      !string(e.youtube, 64) ||
      (e.youtube && !safeId(e.youtube)) ||
      !Number.isFinite(e.duration) ||
      e.duration < 0 ||
      e.duration > 1e8
    )
      throw Error('Invalid or oversized course entry.');
    if (e.local !== undefined) {
      if (!string(e.local, 256) || !allowed?.has(e.local) || used.has(e.local))
        throw Error('Duplicate or unknown assignment.');
      if (e.youtube && assignedIds.has(e.youtube)) throw Error('Repeated source video.');
      if (e.youtube) assignedIds.add(e.youtube);
      used.add(e.local);
    }
    return {
      position: e.position,
      title: e.title,
      youtube: e.youtube,
      duration: e.duration,
      local: e.local,
      approved: e.manual && e.local && e.approved === true ? true : undefined,
      duplicate: !e.local && e.duplicate === true ? true : undefined,
      hold: !e.local && e.hold === true ? true : undefined,
      contradiction: e.local && e.contradiction === true ? true : undefined,
      status:
        !e.local && (e.status === 'Conflict' || e.status === 'Requires review')
          ? e.status
          : undefined,
      suggestion: !e.local && e.suggestion && free(e.suggestion) ? e.suggestion : undefined,
      candidates:
        !e.local && Array.isArray(e.candidates)
          ? e.candidates.slice(0, 100).filter(free)
          : undefined,
      manual: e.manual === true && e.local ? true : undefined,
      skip: e.skip === true && !e.local ? true : undefined,
    };
  });
  if (!entries.some((e) => e.title || e.youtube)) throw Error('No identifiers.');
  return { name: s.name, fileOrder: s.fileOrder, warnings: s.warnings, entries };
}

export function smartItems<
  T extends {
    id: string;
    createdAt?: Date | string;
    favorite: boolean;
    position: number;
    watched?: Date | string;
    completed: boolean;
  },
>(description: string, items: T[]) {
  const time = (d?: Date | string) => (d ? new Date(d).getTime() : 0);
  switch (description.match(/^\[Smart:([a-zA-Z]+)\]/)?.[1]) {
    case 'Favorites':
      return items.filter((v) => v.favorite);
    case 'Completed':
      return items.filter((v) => v.completed);
    case 'RecentlyAdded':
      return [...items]
        .sort((a, b) => time(b.createdAt) - time(a.createdAt) || a.id.localeCompare(b.id))
        .slice(0, 25);
    case 'RecentlyWatched':
      return items
        .filter((v) => v.position > 0)
        .sort((a, b) => time(b.watched) - time(a.watched) || a.id.localeCompare(b.id))
        .slice(0, 25);
    default:
      return items;
  }
}
