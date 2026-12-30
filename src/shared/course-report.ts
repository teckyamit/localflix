import type { Source, SourceEntry } from './course-import';
import { validEntry, watchUrl, type Review, type LocalLesson } from './course-match';
import { orderLectures } from './lecture-order';

export type ImportContext = { format: 'CSV' | 'JSON'; before: string[]; unavailable: string[] };
type Local = { id: string; title: string; duration: number; rank: number; unavailable?: boolean };
type Link = Pick<
  SourceEntry,
  | 'local'
  | 'manual'
  | 'approved'
  | 'duplicate'
  | 'contradiction'
  | 'hold'
  | 'skip'
  | 'status'
  | 'suggestion'
  | 'candidates'
>;
export type Snapshot = {
  when: string;
  format: ImportContext['format'];
  name: string;
  offline: Local[];
  links: Link[];
};

export function offlineOrder(
  media: LocalLesson[],
  before: string[],
  unavailable: string[]
): Local[] {
  const byId = new Map(media.map((v) => [v.id, v]));
  if (
    !Array.isArray(before) ||
    before.length !== media.length ||
    new Set(before).size !== byId.size ||
    !Array.isArray(unavailable) ||
    unavailable.some((id) => !byId.has(id))
  )
    throw Error('Course membership changed. Reopen the comparison.');
  const absent = new Set(unavailable);
  const ranks = new Map(orderLectures(media).map((v, i) => [v.id, i]));
  return before.map((id) => {
    const v = byId.get(id);
    if (!v) throw Error('Course membership changed. Reopen the comparison.');
    return {
      id,
      title: v.filePath.split(/[\\/]/).pop() || v.title,
      duration: v.duration || 0,
      rank: ranks.get(id)!,
      unavailable: absent.has(id) || undefined,
    };
  });
}
export function snapshot(
  name: string,
  media: LocalLesson[],
  source: Source,
  context: ImportContext
): Snapshot {
  if (context.format !== 'CSV' && context.format !== 'JSON')
    throw Error('Unsupported report format.');
  const offline = offlineOrder(media, context.before, context.unavailable);
  return {
    name,
    offline,
    format: context.format,
    when: new Date().toISOString(),
    links: source.entries.map(
      ({
        local,
        manual,
        approved,
        duplicate,
        contradiction,
        hold,
        skip,
        status,
        suggestion,
        candidates,
      }) => ({
        approved,
        duplicate,
        contradiction,
        hold,
        local,
        manual,
        skip,
        status,
        suggestion,
        candidates,
      })
    ),
  };
}
export function savedRows(source: Source, history?: Snapshot): Review[] {
  return source.entries.map((e, i) => {
    const { position, title, youtube, duration } = e;
    const link = history ? history.links[i] : e;
    const status = !validEntry(e)
      ? 'Invalid'
      : link?.local
        ? link.manual
          ? 'Manual'
          : 'Confident match'
        : link?.skip
          ? 'Skipped'
          : link?.status === 'Requires review' || link?.status === 'Conflict'
            ? link.status
            : 'Unmatched';
    return { position, title, youtube, duration, ...link, status };
  });
}
export const categories = [
  'Reordered Videos',
  'Already Correct',
  'Missing Videos',
  'Extra Offline Videos',
  'Requires Review',
  'Invalid Entries',
  'Unavailable',
  'Pending Local',
  'Duplicate Sources',
] as const;
export type Category = (typeof categories)[number];
export type Detail = {
  category: Category;
  index: number;
  sourcePosition: string;
  sourceTitle: string;
  youtubeId: string;
  url: string;
  sourceSeconds: number;
  candidate: string;
  localId: string;
  localTitle: string;
  localSeconds: number;
  previous: number | null;
  next: number | null;
  movement: number | null;
  status: string;
};
const percentage = (n: number, total: number) =>
  total ? Math.round((10000 * n) / total) / 100 : 0;
export function compareCourse(rows: Review[], offline: Local[]) {
  const local = new Map(offline.map((v) => [v.id, v]));
  const previous = new Map(offline.filter((v) => !v.unavailable).map((v, i) => [v.id, i + 1]));
  const used = new Set<string>(),
    candidates = new Set<string>();
  let correct = 0,
    moved = 0,
    missing = 0,
    invalid = 0,
    unresolved = 0,
    conflicts = 0,
    extra = 0,
    pending = 0,
    unavailable = 0,
    manual = 0,
    approved = 0,
    duplicates = 0;
  function detail(
    category: Category,
    index: number,
    status: string,
    v?: Local,
    next: number | null = null,
    r?: Review
  ): Detail {
    const old = v ? (previous.get(v.id) ?? null) : null;
    return {
      category,
      index,
      sourcePosition: r ? r.position || String(index + 1) : '',
      sourceTitle: r?.title ?? '',
      youtubeId: r?.youtube ?? '',
      url: watchUrl(r?.youtube ?? ''),
      sourceSeconds: r?.duration ?? 0,
      candidate: r?.suggestion
        ? (local.get(r.suggestion)?.title ?? '')
        : (r?.candidates ?? [])
            .slice(0, 3)
            .map((id) => local.get(id)?.title)
            .filter(Boolean)
            .join(' / '),
      localId: v?.id ?? '',
      localTitle: v?.title ?? '',
      localSeconds: v?.duration ?? 0,
      previous: old,
      next,
      movement: old && next ? next - old : null,
      status,
    };
  }
  const details = rows.map((r, i) => {
    const v = r.local ? local.get(r.local) : undefined;
    if (!validEntry(r)) {
      invalid++;
      return detail('Invalid Entries', i, 'Invalid', undefined, null, r);
    }
    if (r.duplicate) {
      duplicates++;
      return detail('Duplicate Sources', i, 'Repeated ID', undefined, null, r);
    }
    if (v && !used.has(v.id)) {
      used.add(v.id);
      if (r.manual) manual++;
      if (r.approved) approved++;
      if (r.contradiction) conflicts++;
      if (v.unavailable) {
        unavailable++;
        return detail('Unavailable', i, 'File unavailable', v, null, r);
      }
      const next = correct + moved + 1;
      const same = previous.get(v.id) === next;
      if (same) correct++;
      else moved++;
      return detail(
        same ? 'Already Correct' : 'Reordered Videos',
        i,
        r.contradiction ? 'ID conflict' : r.approved ? 'Approved' : r.status,
        v,
        next,
        r
      );
    }
    if (v || r.status === 'Conflict' || r.status === 'Requires review' || r.status === 'Skipped') {
      unresolved++;
      if (v || r.status === 'Conflict') conflicts++;
      if (r.suggestion) candidates.add(r.suggestion);
      r.candidates?.forEach((id) => candidates.add(id));
      return detail('Requires Review', i, v ? 'Conflict' : r.status, undefined, null, r);
    }
    missing++;
    return detail('Missing Videos', i, 'Unmatched', undefined, null, r);
  });
  const matched = correct + moved;
  let tail = matched;
  for (const v of offline.filter((v) => !used.has(v.id)).sort((a, b) => a.rank - b.rank)) {
    const candidate = candidates.has(v.id);
    if (candidate) pending++;
    else extra++;
    details.push(
      detail(
        candidate ? 'Pending Local' : 'Extra Offline Videos',
        -1,
        v.unavailable ? 'File unavailable' : candidate ? 'Candidate' : 'Extra',
        v,
        v.unavailable ? null : ++tail
      )
    );
  }
  const summary = {
    accepted: used.size,
    automatic: used.size - manual,
    approved,
    duplicates,
    unassigned: rows.length - used.size,
    changed: details.filter((d) => !!d.movement).length,
    unchanged: details.filter((d) => d.movement === 0).length,
    source: rows.length,
    offline: offline.length,
    matched,
    correct,
    moved,
    missing,
    extra,
    unresolved,
    conflicts,
    invalid,
    pending,
    unavailable,
    manual,
    sourceCoverage: percentage(matched, rows.length - invalid),
    offlineCoverage: percentage(matched, offline.length),
  };
  return { summary, details };
}
export type Comparison = ReturnType<typeof compareCourse>;
export type ReportMeta = {
  sourceName: string;
  offlineName: string;
  format: string;
  view: string;
  importedAt: string;
};
export type ExportKind = 'json' | 'csv' | 'missing' | 'reordered';
function cell(x: unknown) {
  let value = String(x ?? '');
  if (typeof x === 'string' && /^(?:[\t\r\n]|[\s\p{Cf}\p{Cc}]*[=+\-@＝＋－＠])/u.test(value))
    value = "'" + value;
  return '"' + value.replaceAll('"', '""') + '"';
}
export function exportComparison(kind: ExportKind, meta: ReportMeta, comparison: Comparison) {
  const { summary, details } = comparison;
  if (kind === 'json') return JSON.stringify({ ...meta, summary, details }, null, 2);
  const rows = details.filter(
    (d) =>
      kind === 'csv' ||
      (kind === 'missing' ? d.category === 'Missing Videos' : d.category === 'Reordered Videos')
  );
  const fields: (keyof Detail)[] = [
    'category',
    'sourcePosition',
    'sourceTitle',
    'youtubeId',
    'url',
    'sourceSeconds',
    'localId',
    'localTitle',
    'localSeconds',
    'previous',
    'next',
    'movement',
    'status',
    'candidate',
  ];
  const info = kind === 'csv' ? { ...meta, ...summary } : meta;
  const line = (values: unknown[]) => values.map(cell).join(',');
  return (
    '\uFEFF' +
    [
      line([...fields, ...Object.keys(info)]),
      ...rows.map((d) => line([...fields.map((k) => d[k]), ...Object.values(info)])),
    ].join('\r\n') +
    '\r\n'
  );
}
