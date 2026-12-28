const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
const technical =
  /(?:^|[\s._()[\]-])(?:\d{3,4}p|[hx][ ._-]?26[45]|aac|web[ ._-]?dl)(?=$|[\s._()[\]-])/gi;
const label =
  /(?:^|\s)(?:unit|chapter|chap|module|section|part|lecture|lec|class|day|lesson|l|अध्याय|पाठ|व्याख्यान)\s*([0-9]+(?:\.[0-9]+)*)/g;

function key(part: string) {
  const text = part
    .normalize('NFC')
    .toLowerCase()
    .replace(/[०-९]/g, (n) => String(n.charCodeAt(0) - 2406))
    .replace(technical, ' ')
    .replace(/[()[\]_-]|(?<!\d)\.|\.(?!\d)/g, ' ')
    .trim();
  const numbered = [...text.matchAll(label)].flatMap((m) => m[1].split('.').map(Number));
  const prefix = /^(\d+(?:\.\d+)*)(?:\s|$)/.exec(text)?.[1];
  const sequence = numbered.length
    ? numbered
    : prefix && !/^(?:19\d\d|20\d\d|8086|802\.11)(?:\.|$)/.test(prefix)
      ? prefix.split('.').map(Number)
      : [];
  return { sequence, text };
}
function compare(a: ReturnType<typeof key>, b: ReturnType<typeof key>) {
  if (!a.sequence.length !== !b.sequence.length) return a.sequence.length ? -1 : 1;
  for (let i = 0; i < Math.min(a.sequence.length, b.sequence.length); i++) {
    if (a.sequence[i] !== b.sequence[i]) return a.sequence[i] - b.sequence[i];
  }
  return a.sequence.length - b.sequence.length || collator.compare(a.text, b.text);
}
export function orderLectures<T extends { id: string; filePath: string }>(rows: T[]) {
  return rows
    .map((row) => ({
      row,
      parts: row.filePath
        .replace(/\.[a-z0-9]+$/i, '')
        .split(/[\\/]/)
        .map(key),
    }))
    .sort((a, b) => {
      for (let i = 0; i < Math.min(a.parts.length, b.parts.length); i++) {
        const d = compare(a.parts[i], b.parts[i]);
        if (d) return d;
      }
      return (
        a.parts.length - b.parts.length ||
        (a.row.filePath < b.row.filePath
          ? -1
          : a.row.filePath > b.row.filePath
            ? 1
            : a.row.id.localeCompare(b.row.id))
      );
    })
    .map((x) => x.row);
}
