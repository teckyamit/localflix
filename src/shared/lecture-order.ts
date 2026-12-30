const natural = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
const prefix =
  /^(?:unit|chapter|chap|module|section|part|lecture|lec|class|day|lesson|video|week|ep(?:isode)?|l|अध्याय|पाठ|व्याख्यान)[\s._#:[(-]*(\d{1,7}(?:\.\d{1,7})*)(?![\p{L}\d])/iu;
const number = /^(?:\[|\()?(\d{1,7}(?:\.\d{1,7})*)(?![\p{L}\d])/u;
const separators = /^[\s.)\]:_–—-]+/u;
export function cleanCourseTitle(input: string) {
  return input
    .normalize('NFKC')
    .replace(/\.(?:mp4|mkv|avi|webm|mov|flv|wmv|m4v|mpg|mpeg|ts|mp3|m4a|wav)$/i, '')
    .replace(
      /(?:^|[\s._([\-])(?:\d{3,4}p|[48]k|[hx][ ._-]?26[45]|web[ ._-]?dl)(?:[ _-]*hd)?[)\]]?(?=$|[\s._)\]-])/gi,
      ' '
    )
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
export function lessonInfo(input: string) {
  const file = /^0[\\/]1\s/.test(input) ? input : input.split(/[\\/]/).pop() || input;
  const title = cleanCourseTitle(file);
  let rest = title.replace(/[०-९]/g, (n) => String(n.charCodeAt(0) - 2406));
  const parts: number[] = [];
  const ambiguous =
    /^(?:\d+\s*[-/]\s*\d+|\d+:\d+|\d+(?:\.\d+)?\s*(?:[kmgt]i?b|fps|bits?|bit|hz|minutes?|mins?|seconds?|hours?|way)\b|0\s+1\b|(?:19\d\d|20\d\d|808[056]|802\.11|6502|8051)(?=\s*(?:$|[-.]|\s)))/i.test(
      rest
    );
  // A leading date or processor name may precede an explicit lecture marker.
  if (ambiguous)
    rest = rest.replace(/^.+?[\s-]+(?=(?:lecture|lesson|module|lec|chapter|week)\b)/i, '');
  let marker = prefix.exec(rest);
  if (!marker && !ambiguous) marker = number.exec(rest);
  while (marker) {
    parts.push(...marker[1].split('.').map(Number));
    rest = rest.slice(marker[0].length).replace(separators, '');
    marker = prefix.exec(rest);
  }
  return {
    parts,
    lessonNumber: parts.length ? parts.join('.') : null,
    displayTitle: (parts.length ? rest : '') || title || file,
    ambiguous: !parts.length && ambiguous,
  };
}
function compare(a: number[], b: number[]) {
  if (!a.length !== !b.length) return a.length ? -1 : 1;
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i] - b[i];
  return a.length - b.length;
}
type Item = { id: string; filePath: string };
export function learningOrder<T extends Item>(rows: readonly T[]) {
  const split = rows.map((row) =>
    row.filePath
      .replace(/^[A-Za-z]:[\\/]/, '')
      .split(/[\\/]+/)
      .filter(Boolean)
  );
  let base = 0;
  while (
    split.length &&
    split.every(
      (p) => p.length > base + 1 && p[base].toLowerCase() === split[0][base].toLowerCase()
    )
  )
    base++;
  const review = new Set<string>(),
    seen = new Map<string, string>(),
    gaps = new Map<string, Set<number>>();
  let numbered = 0;
  const keyed = rows.map((row, i) => {
    const path = split[i].slice(base),
      file = path.pop() || row.filePath;
    const info = lessonInfo(file),
      dirs = path.map((name) => ({ name, key: lessonInfo(name).parts }));
    const folder = dirs.flatMap((d) => d.key);
    let key = info.parts;
    if (folder.length && key.length > folder.length) {
      if (folder.every((n, j) => key[j] === n)) key = key.slice(folder.length);
      else review.add(row.id);
    }
    if (!info.lessonNumber) review.add(row.id);
    else {
      numbered++;
      const folderKey = JSON.stringify(path.map((d) => d.toLowerCase()));
      const group = folderKey + ':' + key.slice(0, -1).join('.');
      const n = key[key.length - 1],
        token = group + ':' + n;
      const other = seen.get(token);
      if (other) {
        review.add(row.id);
        review.add(other);
      }
      seen.set(token, row.id);
      // A child such as 1.5.1 also accounts for section 1.5 even without an intro video.
      let parent = folderKey + ':';
      for (const segment of key) {
        if (!gaps.has(parent)) gaps.set(parent, new Set());
        gaps.get(parent)!.add(segment);
        parent += (parent.endsWith(':') ? '' : '.') + segment;
      }
    }
    return { row, dirs, key, file: cleanCourseTitle(file) };
  });
  // Only flag a single hole inside an otherwise consecutive run. Never synthesize rows.
  let possibleGaps = 0;
  for (const set of gaps.values())
    if (set.size >= 4)
      for (const n of set)
        if (set.has(n - 1) && !set.has(n + 1) && set.has(n + 2) && set.has(n + 3)) possibleGaps++;
  keyed.sort((a, b) => {
    for (let i = 0; i < Math.min(a.dirs.length, b.dirs.length); i++) {
      const x = a.dirs[i],
        y = b.dirs[i];
      const diff = compare(x.key, y.key) || natural.compare(x.name, y.name);
      if (diff) return diff;
    }
    return (
      a.dirs.length - b.dirs.length ||
      compare(a.key, b.key) ||
      natural.compare(a.file, b.file) ||
      a.row.id.localeCompare(b.row.id, 'en')
    );
  });
  return { items: keyed.map((v) => v.row), numbered, review: review.size, possibleGaps };
}
export function orderLectures<T extends Item>(items: readonly T[]) {
  return learningOrder(items).items;
}
export function byIds<T extends { id: string }>(items: readonly T[], ids: readonly string[]) {
  const remaining = new Map(items.map((v) => [v.id, v])),
    result: T[] = [];
  for (const id of ids) {
    const v = remaining.get(id);
    if (v) {
      result.push(v);
      remaining.delete(id);
    }
  }
  return result.concat([...remaining.values()]);
}
export function moveLesson(ids: readonly string[], id: string, position: number) {
  const index = ids.indexOf(id);
  if (index < 0 || !Number.isInteger(position) || position < 1 || position > ids.length)
    throw Error('Enter a position from 1 to ' + ids.length + '.');
  const result = ids.slice();
  result.splice(index, 1);
  result.splice(position - 1, 0, id);
  return result;
}
