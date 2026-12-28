export type Kind = 'study' | 'entertainment';
export type Mode = 'auto' | 'single' | 'subfolders' | 'chapters' | 'prefix' | 'hierarchy';
export type Rules = {
  modes: Record<string, Mode>;
  names: Record<string, string>;
  hidden: string[];
  order: Record<string, string[]>;
  covers: Record<string, string>;
};
export const defaults = (): Rules => ({ modes: {}, names: {}, hidden: [], order: {}, covers: {} });
const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
export const natural = (a: string, b: string) => collator.compare(a, b);
const digits = (s: string) => s.replace(/[०-९]/g, (c) => String(c.charCodeAt(0) - 2406));
const tidy = (s: string) =>
  s
    .replace(/^[\s._:()[\]#–—-]+|[\s._:()[\]#–—-]+$/g, '')
    .replace(/_+/g, ' ')
    .trim();
const chapter = /(?:^|[\s._-])(unit|chapter|module|section|week|अध्याय|इकाई)[\s._-]*(\d{1,3})\b/i;
export function parseLecture(input: string) {
  const stem = input.replace(/\.(mp4|mkv|avi|webm|mov|m4v|flv|wmv|ts)$/i, '');
  const s = digits(stem).replace(/_/g, ' ');
  const unit = s.match(chapter);
  const part = s.match(/(?:^|[\s.-])(?:part|pt|भाग)[\s.-]*(\d{1,3})\b/i);
  const explicit = s.match(
    /(?:^|[\s.[(#-])(?:lecture|lec|class|day|lesson|l|पाठ|व्याख्यान|दिन|कक्षा)[\s.#:_-]*(\d{1,3}(?:\.\d{1,3})*)(?![\dpPkK:]|\.\d)/i
  );
  const leading = s.match(/^\s*[[#(]?\s*(\d{1,3}(?:\.\d{1,3})*)(?=$|[\s.)\]_-])(?!\.\d)/);
  const found = explicit || leading || unit || part;
  const seq = (explicit?.[1] || leading?.[1] || unit?.[2] || part?.[1] || '')
    .split('.')
    .filter(Boolean)
    .map(Number);
  const prefix = explicit ? tidy(s.slice(0, explicit.index).replace(chapter, '')) : '';
  const suffix = found ? tidy(stem.slice((found.index || 0) + found[0].length)) : '';
  return {
    seq,
    unit: Number(unit?.[2] || 0),
    part: Number(part?.[1] || 0),
    prefix,
    title: suffix || tidy(stem),
    label: unit ? unit[1] + ' ' + unit[2] : '',
  };
}
function compareSeq(a: number[], b: number[]) {
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i] - b[i];
  return a.length - b.length;
}
export function lectureOrder(
  a: ReturnType<typeof parseLecture>,
  b: ReturnType<typeof parseLecture>
) {
  return a.unit - b.unit || compareSeq(a.seq, b.seq) || a.part - b.part;
}
export function episode(input: string) {
  const parts = input.split(/[\\/]/),
    file = parts
      .pop()!
      .replace(/\.[a-z0-9]{2,4}$/i, '')
      .replace(/[._]/g, ' ');
  const m = file.match(
    /\b(?:s(?:eason)?\s*(\d{1,3})\s*[- ]*e(?:p(?:isode)?)?\s*(\d+)|(\d{1,2})x(\d{1,3}))\b/i
  );
  const parent = parts.at(-1) || '';
  const season = parent.match(/^season\s*(\d+)$/i);
  const ep = file.match(/(?:^|\s)(?:episode|ep|e)\s*(\d+)\b/i);
  if (!m && !season && !ep) return null;
  return {
    name:
      tidy(file.slice(0, (m || ep)?.index ?? 0)) || (season ? parts.at(-2) : parent) || 'Series',
    season: Number(m?.[1] || m?.[3] || season?.[1] || 1),
    number: Number(m?.[2] || m?.[4] || ep?.[1] || file.match(/\d+/)?.[0] || 1),
  };
}
type Video = {
  id: string;
  filePath: string;
  folderId?: string | null;
  title: string;
  duration?: number;
  watchHistory?: { completed: boolean; lastPosition: number } | null;
};
type Folder = { id: string; path: string; name: string };
export type Lecture<T> = {
  video: T;
  title: string;
  chapter: string;
  chapterId: string;
  parsed: ReturnType<typeof parseLecture>;
};
export type Course<T> = {
  id: string;
  name: string;
  lessons: Lecture<T>[];
  done: number;
  duration: number;
  remaining: number;
  source: string;
};
const normalize = (s: string) => s.replace(/\\/g, '/').replace(/\/+$/, '');
export function organize<T extends Video>(
  items: T[],
  folders: Folder[],
  rules: Rules = defaults()
) {
  const courses = new Map<string, Course<T>>(),
    seen = new Set<string>(),
    roots = new Map(folders.map((f) => [f.id, f]));
  const prefixes = new Map<string, number>();
  const raw = items.flatMap((video) => {
    if (seen.has(video.id) || rules.hidden.includes(video.id)) return [];
    seen.add(video.id);
    const path = normalize(video.filePath),
      pieces = path.split('/'),
      file = pieces.pop()!;
    const root =
      roots.get(video.folderId || '') ||
      folders.find((f) => path.toLowerCase().startsWith(normalize(f.path).toLowerCase() + '/'));
    const source = root?.id || pieces.join('/'),
      mode = rules.modes[source] || 'auto';
    const dirs = root ? pieces.slice(normalize(root.path).split('/').length) : [];
    const parsed = parseLecture(file),
      key = JSON.stringify([source, parsed.prefix.toLowerCase()]);
    prefixes.set(key, (prefixes.get(key) || 0) + 1);
    return [
      {
        video,
        source,
        rootName: root?.name || pieces.at(-1) || 'Lectures',
        dirs,
        parsed,
        key,
        mode,
      },
    ];
  });
  for (const { video, source, rootName, dirs, parsed, key, mode } of raw) {
    const cut = dirs.findIndex((d) => chapter.test(digits(d)) || /^\d+[ ._-]/.test(d));
    const depth =
      mode === 'single' || mode === 'chapters' || mode === 'prefix'
        ? 0
        : mode === 'subfolders'
          ? 1
          : mode === 'hierarchy'
            ? dirs.length
            : cut < 0
              ? dirs.length
              : cut;
    const group = dirs.slice(0, depth);
    const prefix =
      mode === 'prefix' || (mode === 'auto' && !dirs.length && (prefixes.get(key) || 0) > 1)
        ? parsed.prefix
        : '';
    const name = prefix || group.join(' · ') || rootName;
    const id = JSON.stringify([source, group, prefix.toLowerCase()]);
    const section = mode === 'single' ? '' : dirs.slice(depth).join(' · ') || parsed.label;
    const chapterId = JSON.stringify([id, section]);
    if (!courses.has(id))
      courses.set(id, {
        id,
        name: rules.names[id] || name,
        lessons: [],
        duration: 0,
        remaining: 0,
        done: 0,
        source,
      });
    const c = courses.get(id)!;
    c.lessons.push({
      video,
      title: rules.names[video.id] || parsed.title || video.title,
      chapter: rules.names[chapterId] || section || 'Lectures',
      chapterId,
      parsed,
    });
    c.duration += video.duration || 0;
    if (video.watchHistory?.completed) c.done++;
    else
      c.remaining += Math.max(0, (video.duration || 0) - (video.watchHistory?.lastPosition || 0));
  }
  for (const c of courses.values()) {
    const order = new Map((rules.order[c.id] || []).map((v, i) => [v, i]));
    c.lessons.sort(
      (a, b) =>
        (order.get(a.video.id) ?? Infinity) - (order.get(b.video.id) ?? Infinity) ||
        natural(a.chapterId, b.chapterId) ||
        lectureOrder(a.parsed, b.parsed) ||
        natural(a.video.filePath, b.video.filePath) ||
        a.video.id.localeCompare(b.video.id)
    );
  }
  return [...courses.values()].sort((a, b) => natural(a.name, b.name) || natural(a.id, b.id));
}
export type Interval = [number, number];
export function combine(values: Interval[]): Interval[] {
  const result: Interval[] = [];
  for (const [start, end] of [...values].sort((a, b) => a[0] - b[0])) {
    if (!Number.isFinite(start + end) || start < 0 || end <= start) continue;
    const last = result.at(-1);
    if (last && start <= last[1]) last[1] = Math.max(last[1], end);
    else result.push([start, end]);
  }
  return result;
}
export const covered = (ranges: Interval[]) =>
  combine(ranges).reduce((sum, [a, b]) => sum + b - a, 0);
