import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Copy, ExternalLink } from 'lucide-react';
import {
  categories,
  exportComparison,
  type ExportKind,
  type Comparison,
  type Detail,
  type ReportMeta,
} from '../../../shared/course-report';
import { canApprove, selectionKey, entryKeys } from '../../../shared/course-approval';
import type { Review } from '../../../shared/course-match';
import type { MediaItem } from '../stores/useMediaStore';
function formatDuration(seconds: number) {
  const total = Math.round(seconds);
  return Math.floor(total / 60) + 'm ' + String(total % 60).padStart(2, '0') + 's';
}

export const btn =
  'bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 px-3 py-2 rounded-xl font-semibold disabled:opacity-40';
const pageSize = 25;
type Props = {
  comparison: Comparison;
  meta: ReportMeta;
  playlistId: string;
  videos: MediaItem[];
  rows: Review[];
  assign?: (changes: Map<number, string>, approve?: boolean) => void;
  feedback: (t: string, error?: boolean) => void;
};

export function ExportReport({
  comparison,
  meta,
  playlistId,
  feedback,
}: Pick<Props, 'comparison' | 'meta' | 'playlistId' | 'feedback'>) {
  const [kind, setKind] = useState<ExportKind>('csv'),
    [pending, setPending] = useState(false);
  return (
    <div className="flex gap-2 items-center">
      <select
        className={btn}
        aria-label="Report format"
        value={kind}
        onChange={(e) => setKind(e.target.value as ExportKind)}
      >
        <option value="csv">Full CSV</option>
        <option value="json">Full JSON</option>
        <option value="missing">Missing CSV</option>
        <option value="reordered">Reordered CSV</option>
      </select>
      <button
        disabled={pending}
        className={btn}
        onClick={async () => {
          setPending(true);
          try {
            const ok = await window.api.exportCourseReport(
              playlistId,
              kind === 'json' ? 'json' : 'csv',
              exportComparison(kind, meta, comparison)
            );
            feedback(ok ? 'Report saved.' : 'Export canceled.');
          } catch {
            feedback(
              'Could not export the report. Check the extension and write permissions.',
              true
            );
          } finally {
            setPending(false);
          }
        }}
      >
        Export Report
      </button>
    </div>
  );
}

export default function CourseComparison({
  comparison,
  meta,
  playlistId,
  videos,
  rows,
  assign,
  feedback,
}: Props) {
  const { summary: s, details } = comparison;
  const [tab, setTab] = useState<string>('Overview'),
    [page, setPage] = useState(0),
    [edit, setEdit] = useState(-1);
  const used = useMemo(() => new Set(rows.map((r) => r.local).filter(Boolean)), [rows]);
  const names = useMemo(() => new Map(videos.map((v) => [v.id, v.title])), [videos]);
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const d of details) m.set(d.category, (m.get(d.category) ?? 0) + 1);
    m.set('Accepted', s.accepted);
    m.set('Conflicts', s.conflicts);
    return m;
  }, [details, s]);
  const visible = useMemo(
    () =>
      details.filter((d) =>
        tab === 'Overview'
          ? d.index >= 0
          : tab === 'Accepted'
            ? d.index >= 0 && !!d.localId
            : tab === 'Conflicts'
              ? d.status === 'Conflict' || d.status === 'ID conflict'
              : d.category === tab
      ),
    [details, tab]
  );
  const pages = Math.ceil(visible.length / pageSize),
    current = Math.max(0, Math.min(page, pages - 1));
  useEffect(() => {
    setPage(0);
    setEdit(-1);
  }, [tab]);
  const missing = tab === 'Missing Videos',
    extras = tab === 'Extra Offline Videos' || tab === 'Pending Local';
  const keys = useMemo(() => entryKeys(rows), [rows]);
  const [selection, setSelection] = useState<Set<string>>(new Set());
  const eligible = useMemo(
    () =>
      new Map(
        rows.flatMap((r, i) => {
          const key = selectionKey(r, keys[i]);
          return key ? [[key, i] as const] : [];
        })
      ),
    [rows, keys]
  );
  const selected = [...selection].filter((k) => eligible.has(k));
  useEffect(() => {
    setSelection((old) =>
      [...old].every((k) => eligible.has(k))
        ? old
        : new Set([...old].filter((k) => eligible.has(k)))
    );
  }, [eligible]);
  const pageRows = visible.slice(current * pageSize, (current + 1) * pageSize);
  const pageKeys = pageRows
    .flatMap(({ index: i }) => (i < 0 ? [] : [selectionKey(rows[i], keys[i])]))
    .filter(Boolean);
  const pageCount = pageKeys.filter((k) => selection.has(k)).length;
  const selectPage = (checked: boolean) => {
    const next = new Set(selected);
    for (const k of pageKeys)
      if (checked) next.add(k);
      else next.delete(k);
    setSelection(next);
  };
  function acceptSelected() {
    if (
      !assign ||
      !selected.length ||
      !confirm(
        'Accept ' +
          selected.length +
          ' eligible suggested matches? Ambiguous and conflicting suggestions will remain unresolved.'
      )
    )
      return;
    const changes = new Map<number, string>();
    for (const k of selected) {
      const i = eligible.get(k)!;
      changes.set(i, rows[i].suggestion!);
    }
    assign(changes, true);
    setSelection(new Set());
  }
  const metrics = [
    ['Matched', s.matched],
    ['Already correct', s.correct],
    ['Reordered', s.moved],
    ['Missing', s.missing],
    ['Extra offline', s.extra],
    ['Require review', s.unresolved],
  ] as const;
  const link = async (d: Detail, open: boolean) => {
    try {
      if (open) await window.api.openCourseVideo(playlistId, d.youtubeId);
      else {
        await navigator.clipboard.writeText(d.url);
        feedback('Link copied.');
      }
    } catch {
      feedback(
        open
          ? 'Could not open the browser. Use Copy Link.'
          : 'Could not copy the link. Select the URL to copy it.',
        true
      );
    }
  };
  function localCell(d: Detail) {
    const r = rows[d.index];
    if (!assign || !r || r.duplicate || r.status === 'Invalid')
      return <span>{d.localTitle || (d.candidate ? 'Possible match · ' + d.candidate : '—')}</span>;
    return edit === d.index ? (
      <select
        autoFocus
        className={btn + ' w-full'}
        aria-label={'Match row ' + (d.index + 1)}
        value={r.skip ? ':skip' : r.local || ':choose'}
        onBlur={() => setEdit(-1)}
        onChange={(e) => {
          const value = e.target.value;
          if (
            !r.local ||
            confirm('Release the current assignment and apply this change in the preview?')
          )
            assign(new Map([[d.index, value]]));
          setEdit(-1);
        }}
      >
        <option disabled value=":choose">
          Select lesson…
        </option>
        <option value="">Mark unmatched</option>
        <option value=":skip">Skip until re-match</option>
        {videos.map((v) => (
          <option key={v.id} value={v.id} disabled={used.has(v.id) && v.id !== r.local}>
            {v.filePath.split(/[\\/]/).slice(-2).join(' / ')}
          </option>
        ))}
      </select>
    ) : (
      <button
        type="button"
        className="text-left text-emerald-400 hover:underline break-words w-full"
        onClick={() => setEdit(d.index)}
      >
        {d.localTitle ||
          (r.suggestion && names.has(r.suggestion)
            ? 'Review ' + names.get(r.suggestion)
            : 'Select lesson…')}
      </button>
    );
  }
  return (
    <>
      <div className="rounded-xl bg-zinc-900 p-4 space-y-3">
        <div className="flex justify-between gap-4">
          <div className="min-w-0">
            <p className="text-zinc-400">
              YouTube · {meta.format} · {s.source} entries
            </p>
            <strong className="break-words">{meta.sourceName}</strong>
          </div>
          <div className="text-right min-w-0">
            <p className="text-zinc-400">Offline · {s.offline} lessons</p>
            <strong className="break-words">{meta.offlineName}</strong>
          </div>
        </div>
        <div className="grid grid-cols-6 gap-2 border-y border-zinc-800 py-3">
          {metrics.map(([label, value], i) => (
            <div key={label}>
              <div
                className={
                  'text-xl font-bold tabular-nums ' +
                  (i === 0 ? 'text-emerald-400' : i === 3 ? 'text-amber-400' : '')
                }
              >
                {value}
              </div>
              <div className="text-zinc-300">{label}</div>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-6">
          {(
            [
              ['Source coverage', s.sourceCoverage, s.source - s.invalid],
              ['Offline coverage', s.offlineCoverage, s.offline],
            ] as const
          ).map(([label, value, total]) => (
            <div key={label}>
              <div className="flex justify-between gap-1 mb-1">
                <span>
                  {label} · {s.matched}/{total}
                </span>
                <strong>{total ? value + '%' : '—'}</strong>
              </div>
              <div className="bg-zinc-800 h-1.5 rounded-full">
                <div
                  className="h-full rounded-full bg-emerald-500"
                  style={{ width: value + '%' }}
                />
              </div>
            </div>
          ))}
        </div>
        <p className="text-zinc-400">
          {s.accepted} accepted · {s.automatic} automatic · {s.manual} manual ({s.approved} approved
          by checkbox) · {s.unassigned} unresolved · {s.conflicts} conflicts · {s.duplicates}{' '}
          repeated IDs · {s.invalid} invalid · {s.pending} pending local · {s.unavailable}{' '}
          unavailable matches · {s.changed} changed / {s.unchanged} unchanged local positions
        </p>
      </div>
      <p className="text-zinc-400">
        Positions count playable lessons only. Missing means no local match was found. Unlisted
        videos follow in Learning Order.
      </p>
      <div role="group" aria-label="Comparison filters" className="flex flex-wrap gap-1.5">
        {[
          'Overview',
          ...(assign ? ['Accepted', 'Conflicts'] : []),
          ...categories.filter((_, i) => i < 5 || counts.has(categories[i])),
        ].map((label) => (
          <button
            key={label}
            type="button"
            aria-pressed={tab === label}
            onClick={() => setTab(label)}
            className={
              'rounded-lg px-2.5 py-2 font-semibold ' +
              (label === tab
                ? 'text-emerald-300 bg-emerald-500/10'
                : 'bg-zinc-900 text-zinc-300 hover:bg-zinc-800')
            }
          >
            {assign && label === 'Overview'
              ? 'All'
              : assign && label === 'Missing Videos'
                ? 'Unmatched'
                : label}
            {label !== 'Overview' ? ' (' + (counts.get(label) ?? 0) + ')' : ''}
          </button>
        ))}
      </div>
      {assign && (
        <div
          role="group"
          aria-label="Suggestion approval"
          className="flex flex-wrap items-center gap-2"
        >
          <button className={btn} disabled={!pageKeys.length} onClick={() => selectPage(true)}>
            Select page
          </button>
          <button
            className={btn}
            disabled={!eligible.size}
            onClick={() => setSelection(new Set(eligible.keys()))}
          >
            Select all pages ({eligible.size})
          </button>
          <button
            className={btn}
            disabled={!selected.length}
            onClick={() => setSelection(new Set())}
          >
            Clear selection
          </button>
          <button
            className={btn + ' text-emerald-400'}
            disabled={!selected.length}
            onClick={acceptSelected}
          >
            Accept selected
          </button>
          <span aria-live="polite">{selected.length} selected</span>
        </div>
      )}
      <div className="flex items-center gap-2 text-zinc-400">
        <span className="mr-auto">
          {visible.length} {visible.length === 1 ? 'row' : 'rows'}
          {assign ? ' · Check a suggestion to approve it or select a local lesson to edit.' : ''}
        </span>
        {pages > 1 && (
          <>
            <button className={btn} disabled={!current} onClick={() => setPage(current - 1)}>
              Previous
            </button>
            {current + 1} / {pages}
            <button
              className={btn}
              disabled={current >= pages - 1}
              onClick={() => setPage(current + 1)}
            >
              Next
            </button>
          </>
        )}
      </div>
      <table className="w-full table-fixed text-left" aria-label={tab}>
        <thead className="text-zinc-400">
          <tr>
            {assign && !extras && (
              <th className="w-8">
                <input
                  type="checkbox"
                  aria-label="Select eligible suggestions on page"
                  className="accent-emerald-500"
                  ref={(el) => {
                    if (el) el.indeterminate = pageCount > 0 && pageCount < pageKeys.length;
                  }}
                  checked={!!pageCount && pageCount === pageKeys.length}
                  disabled={!pageKeys.length}
                  onChange={(e) => selectPage(e.target.checked)}
                />
              </th>
            )}
            {!extras && <th className="w-[9%]">YouTube</th>}
            <th>{extras ? 'Offline video' : 'Source title'}</th>
            {missing ? (
              <>
                <th className="w-[11%]">Duration</th>
                <th>Video ID and link</th>
              </>
            ) : (
              <>
                {!extras && <th>Local lesson</th>}
                <th className="w-[9%]">Previous</th>
                <th className="w-[6%]">New</th>
                <th className="w-[8%]">Move</th>
                <th className="w-[14%]">Status</th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {pageRows.map((d) => (
            <tr
              key={d.index < 0 ? d.localId : keys[d.index]}
              data-category={d.category}
              className="border-t border-zinc-800 break-words"
            >
              {assign && !extras && (
                <td>
                  <input
                    type="checkbox"
                    aria-label={'Approve row ' + (d.index + 1)}
                    className="accent-emerald-500"
                    title={rows[d.index].reason || d.status}
                    checked={
                      !!rows[d.index].local ||
                      selection.has(selectionKey(rows[d.index], keys[d.index]))
                    }
                    disabled={!rows[d.index].staged && !canApprove(rows[d.index])}
                    onChange={() => {
                      const r = rows[d.index],
                        key = selectionKey(r, keys[d.index]);
                      if (selection.has(key)) {
                        setSelection(new Set(selected.filter((k) => k !== key)));
                        return;
                      }
                      assign(new Map([[d.index, r.staged ? ':undo' : r.suggestion!]]), !r.staged);
                    }}
                  />
                </td>
              )}
              {!extras && <td className="tabular-nums">{d.sourcePosition}</td>}
              <td className="py-3 pr-3">
                {extras ? (
                  <>
                    {d.localTitle}
                    <div className="text-zinc-400">
                      {d.localSeconds ? formatDuration(d.localSeconds) : '—'} · {d.localId}
                    </div>
                  </>
                ) : (
                  d.sourceTitle || d.youtubeId || 'No usable identifiers'
                )}
              </td>
              {missing ? (
                <>
                  <td>{d.sourceSeconds ? formatDuration(d.sourceSeconds) : '—'}</td>
                  <td className="py-2">
                    {d.youtubeId || 'No video ID'}
                    {d.url && (
                      <>
                        <div className="text-zinc-400 select-text break-all">{d.url}</div>
                        <div className="flex gap-3 mt-1 text-emerald-400">
                          <button
                            className="flex gap-1 items-center"
                            onClick={() => void link(d, false)}
                          >
                            <Copy size={13} />
                            Copy Link
                          </button>
                          <button
                            className="flex gap-1 items-center"
                            onClick={() => void link(d, true)}
                          >
                            <ExternalLink size={13} />
                            Open in Browser
                          </button>
                        </div>
                      </>
                    )}
                    {assign && <div className="mt-1">{localCell(d)}</div>}
                  </td>
                </>
              ) : (
                <>
                  {!extras && <td className="pr-3">{localCell(d)}</td>}
                  <td>{d.previous ?? '—'}</td>
                  <td>{d.next ?? '—'}</td>
                  <td>
                    {d.movement ? (
                      <span className="flex items-center gap-1">
                        {d.movement < 0 ? <ArrowUp size={13} /> : <ArrowDown size={13} />}
                        {Math.abs(d.movement)}
                      </span>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td
                    title={rows[d.index]?.reason}
                    className={d.localId ? 'text-zinc-300' : 'text-amber-400'}
                  >
                    {d.status}
                    {assign && !d.localId && rows[d.index]?.reason && (
                      <div className="text-zinc-400">{rows[d.index].reason}</div>
                    )}
                  </td>
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {!visible.length && (
        <p className="py-6 text-center text-zinc-400">No entries in this view.</p>
      )}
    </>
  );
}
