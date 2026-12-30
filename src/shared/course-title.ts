import { cleanCourseTitle, lessonInfo } from './lecture-order';

// Titles are metadata, never paths. Split the actual file path only in localTitle().
function normalize(text: string) {
  return text
    .toLowerCase()
    .replace(/#\s*(?=\d)/g, ' ')
    .replace(/(\d)\.(?=\d)/g, '$1·')
    .replace(/[^\p{L}\p{M}\p{N}·+#=^*%<>]+/gu, ' ')
    .trim();
}
export function describeTitle(original: string) {
  const cleaned = cleanCourseTitle(
    original
      .normalize('NFKC')
      .trim()
      .replace(/(?:^|\s)\*{1,2}(?=\p{L})/gu, ' ')
      .replace(/[\\/]/g, '_')
      .replace(/[‐‑‒–—−]/g, '-')
      .replace(/[’‘]/g, "'")
      .replace(/(?:[\s._(-]|\[)(?:av1|hevc|avc|vp9)(?:[)\]])?(?=\.[a-z0-9]{2,4}$|$)/i, '')
  ).replace(/^#\s*(?=\d)/, '');
  const trailing = /^(?:lecture|lesson|tutorials?)\s+[\d.]+$/i.test(cleaned)
    ? null
    : cleaned.match(/\b(?:lecture|lesson|tutorials?(?: for beginners)?)\s+(\d+(?:\.\d+)*)$/i);
  const info = lessonInfo(trailing ? cleaned.slice(0, -trailing[1].length).trim() : cleaned);
  const parts = info.parts.length ? info.parts : trailing ? trailing[1].split('.').map(Number) : [];
  const topic = normalize(info.displayTitle);
  // A downloader may replace '=' or '+' with a separator. Keep the strict form too.
  const loose = topic
    .replace(/(?<!\+)\+(?!\+)|=/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const words = new Set(loose.split(' ').filter(Boolean));
  const number = parts.join('.');
  return {
    original,
    full: normalize(cleaned),
    topic,
    loose,
    words,
    parts,
    number,
    intrinsic:
      parts.length > 1 || /^(?:lecture|lesson|chapter|module|part|unit|section)\b/i.test(cleaned),
    example: topic.match(/\bexample\s*(\d+)/)?.[1] ?? '',
    part: topic.match(/\bpart\s*(\d+)/)?.[1] ?? '',
    variant: [...words]
      .filter((w) =>
        /^(?:simplified|hindi|english|program|example|part|chapter|advanced|revised|हिंदी)$/u.test(
          w
        )
      )
      .sort()
      .join(' '),
    numbers: loose.match(/\d+(?:·\d+)*/g)?.join(',') ?? '',
    operators:
      info.displayTitle
        .match(/(?<=[\w)])\s*-(?=\s*[\d(])|(?<!\+)\+(?!\+)|[=^*%<>]/g)
        ?.join('')
        .replace(/\s/g, '') ?? '',
  };
}
export type Title = ReturnType<typeof describeTitle>;
export function localTitle(path: string) {
  const filename = path.split(/[\\/]/).pop()!;
  const id =
    filename.match(/(?:\[|\()([\w-]{11})(?:\]|\))(?=\.|\s|$)/)?.[1] ??
    filename.match(/(?:^|[\s-])([\w-]{11})\.[^.]+$/)?.[1];
  const yt =
    id &&
    (filename.includes('[' + id + ']') || filename.includes('(' + id + ')') || /[\d_-]/.test(id))
      ? id
      : '';
  return { yt, file: describeTitle(yt ? filename.replace(yt, '') : filename) };
}
