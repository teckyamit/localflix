import { useState, useEffect, useRef, useMemo } from 'react';
import type { MediaItem } from '../stores/useMediaStore';
import {
  fields,
  maxFile,
  type Mapping,
  type Source,
  type Table,
} from '../../../shared/course-import';
import { stage } from '../../../shared/course-approval';
import type { Plan, Review } from '../../../shared/course-match';

import { available } from '../stores/useMediaStore';
import {
  compareCourse,
  offlineOrder,
  savedRows,
  type ImportContext,
  type Snapshot,
} from '../../../shared/course-report';
import CourseComparison, { btn, ExportReport } from './CourseComparison';
export type ImportMode = 'file' | 'review' | 'retry' | 'report';
type Props = {
  reviewMatches: () => void;
  videos: MediaItem[];
  before: string[];
  playlistId: string;
  name: string;
  mode: ImportMode;
  existing?: Source;
  report?: Snapshot;
  close: () => void;
  save: (s: Source, context?: ImportContext) => Promise<boolean>;
};
export default function CourseImport({
  videos,
  before,
  playlistId,
  name,
  mode,
  existing,
  report,
  close,
  save,
  reviewMatches,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null),
    section = useRef<HTMLElement>(null);
  const worker = useRef<Worker | null>(null);
  const [context] = useState(() => ({
    before,
    unavailable: videos.filter((v) => !available(v)).map((v) => v.id),
  }));
  const [offline] = useState(() => offlineOrder(videos, context.before, context.unavailable));
  const [progress, setProgress] = useState(''),
    [saving, setSaving] = useState(false),
    [error, setError] = useState(''),
    [message, setMessage] = useState('');
  const [table, setTable] = useState<Table>(),
    [mapping, setMapping] = useState<Mapping>({}),
    [mappingOpen, setMappingOpen] = useState(false);
  const [source, setSource] = useState<Source | undefined>(
    mode === 'report' ? existing : undefined
  );
  const [format, setFormat] = useState<ImportContext['format'] | undefined>(
    mode === 'file' ? undefined : report?.format
  );
  const [rows, setRows] = useState<Review[]>(() =>
    mode === 'report' && existing ? savedRows(existing) : []
  );
  const [completed, setCompleted] = useState(''),
    [historical, setHistorical] = useState(mode === 'report' && !!report);
  const history = historical ? report : undefined;
  const readOnly = mode === 'report' || !!completed;
  const busy = !!progress || saving;
  const shown = useMemo(
    () => (history && source ? savedRows(source, history) : rows),
    [history, source, rows]
  );
  const comparison = useMemo(
    () => compareCourse(shown, history?.offline ?? offline),
    [shown, history, offline]
  );
  const meta = {
    format: format ?? 'Legacy',
    offlineName: history?.name ?? name,
    sourceName: source?.name || 'Untitled playlist',
    view: history
      ? 'Original import'
      : completed
        ? 'Completed comparison'
        : readOnly
          ? 'Current comparison'
          : 'Preview',
    importedAt: history?.when || completed || report?.when || '',
  };
  const summary = comparison.summary;
  function feedback(t: string, failed = false) {
    setError(failed ? t : '');
    setMessage(failed ? '' : t);
  }
  const job = useMemo(
    () => videos.map(({ id, filePath, title, duration }) => ({ id, filePath, title, duration })),
    [videos]
  );
  const plan = useRef<Plan>();
  const allowed = useMemo(() => new Set(job.map((v) => v.id)), [job]);
  function calculate(file?: File, retry = false) {
    feedback('');
    setMappingOpen(false);
    if (file) {
      setTable(undefined);
      setRows([]);
      setSource(undefined);
      setFormat(/\.csv$/i.test(file.name) ? 'CSV' : 'JSON');
      if (file.size > maxFile) {
        feedback('Choose a file up to 5 MiB.', true);
        return;
      }
    }
    const previous = retry && source ? { ...source, entries: rows } : existing;
    setProgress(file ? 'Reading playlist metadata…' : 'Comparing local videos…');
    try {
      if (!worker.current) throw Error();
      worker.current.postMessage({
        file,
        table: file || retry ? undefined : table,
        mapping,
        existing: previous,
        videos: job,
        retry,
      });
    } catch {
      setProgress('');
      feedback('Could not start the offline comparison. Reopen this dialog.', true);
    }
  }
  useEffect(() => {
    const d = dialog.current!;
    d.showModal();
    if (mode === 'report') return () => d.close();
    let w: Worker;
    try {
      w = new Worker(new URL('../utils/course.worker.ts', import.meta.url), { type: 'module' });
    } catch {
      setError('Could not start the comparison worker. Reopen the preview.');
      return () => d.close();
    }
    worker.current = w;
    w.onmessage = ({ data }) => {
      if (data.progress) {
        setProgress(data.progress);
        return;
      }
      setProgress('');
      if (data.table) {
        setTable(data.table);
        setMapping(data.mapping ?? {});
      }
      setMappingOpen(!!data.table && !data.source);
      setError(
        data.error ?? (!data.source ? 'Choose the matching columns, then preview the matches.' : '')
      );
      plan.current = data.plan;
      setRows(data.review ?? []);
      setSource(data.source);
      section.current?.scrollTo(0, 0);
    };
    w.onerror = w.onmessageerror = () => {
      setProgress('');
      setError(
        'Could not process this file. Check that it is valid UTF-8 CSV or JSON and reopen the comparison.'
      );
    };
    if (mode !== 'file') {
      setProgress('Comparing local videos…');
      w.postMessage({ existing, videos: job, retry: mode === 'retry' });
    }
    return () => {
      worker.current = null;
      w.terminate();
      d.close();
    };
  }, [existing, mode, job]);
  function assign(changes: Map<number, string>, approve = false) {
    try {
      if (!plan.current) return;
      setRows(stage(rows, plan.current, allowed, changes, approve));
      feedback('');
    } catch (err) {
      feedback(err instanceof Error ? err.message : 'Review your selections.', true);
    }
  }
  async function apply() {
    if (!source || busy) return;
    if (summary.unassigned || summary.conflicts) {
      const remaining = summary.offline - summary.accepted;
      const conflicts = rows.filter((r) => r.contradiction).length;
      if (
        !confirm(
          summary.accepted +
            ' accepted · ' +
            summary.unassigned +
            ' unresolved source entries · ' +
            remaining +
            ' unassigned local videos.' +
            (remaining ? ' Unassigned videos will follow in Learning Order.' : '') +
            (conflicts ? ' Keep ' + conflicts + ' assignments that conflict with video IDs?' : '') +
            '\nApply confirmed matches only? Choose Cancel to continue reviewing.'
        )
      )
        return;
    }
    if (
      mode === 'file' &&
      existing &&
      !confirm(
        'Replace the saved imported sequence and its report? Custom Order will be preserved.'
      )
    )
      return;
    setSaving(true);
    feedback('');
    setProgress('Applying verified order…');
    try {
      await new Promise((resolve) => setTimeout(resolve, 30));
      setProgress('Saving results…');
      const ok = await save(
        { ...source, entries: rows },
        mode === 'file' && format ? { ...context, format } : undefined
      );
      if (!ok) throw Error('Could not confirm the save. Reopen the playlist to check for changes.');
      setCompleted(new Date().toISOString());
      section.current?.scrollTo(0, 0);
    } catch (err) {
      feedback(err instanceof Error ? err.message : 'Could not save this comparison.', true);
    } finally {
      setSaving(false);
      setProgress('');
    }
  }
  return (
    <dialog
      aria-label="Course sequence"
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        if (!saving) close();
      }}
      className="m-auto w-[94vw] max-w-5xl bg-zinc-950 text-zinc-100 border border-zinc-800 rounded-2xl backdrop:bg-black/75 p-0 text-xs"
    >
      <div className="flex flex-col max-h-[90vh]">
        <header className="px-5 py-4 border-b border-zinc-800 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold">
            {completed
              ? 'Course Sequence Import Completed'
              : mode === 'report'
                ? 'Course Sequence Report'
                : mode === 'file'
                  ? 'Import Course Sequence'
                  : 'Review Imported Sequence'}
          </h2>
          {mode === 'file' && !readOnly && (
            <input
              aria-label="CSV or JSON file"
              disabled={busy}
              type="file"
              accept=".csv,.json"
              className="max-w-[55%] file:mr-2 file:bg-zinc-800 file:border-0 file:p-2 file:rounded-lg file:text-white"
              onClick={(e) => {
                e.currentTarget.value = '';
              }}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) calculate(file);
              }}
            />
          )}
          {mode === 'report' && report && (
            <div className="flex gap-1">
              {[true, false].map((original) => (
                <button
                  key={String(original)}
                  className={btn + (historical === original ? ' text-emerald-400' : '')}
                  aria-pressed={historical === original}
                  onClick={() => {
                    setHistorical(original);
                    feedback('');
                    section.current?.scrollTo(0, 0);
                  }}
                >
                  {original ? 'Original import' : 'Current comparison'}
                </button>
              ))}
            </div>
          )}
        </header>
        {progress && (
          <div role="status" className="px-5 py-3 text-emerald-400">
            {progress}
          </div>
        )}
        {error && (
          <div role="alert" className="px-5 py-3 bg-rose-950/40 text-rose-300">
            {error}
          </div>
        )}
        {message && (
          <div role="status" className="px-5 py-2 text-emerald-400">
            {message}
          </div>
        )}
        <section ref={section} className="px-5 py-4 space-y-3 overflow-auto">
          {!table && !source && !busy && (
            <p>
              Choose a UTF-8 CSV or JSON playlist with titles or video IDs. Up to 5 MiB and 5,000
              entries. Files are compared locally.
            </p>
          )}
          {!readOnly && !busy && (
            <>
              {table && (
                <>
                  <button className="text-emerald-400" onClick={() => setMappingOpen(!mappingOpen)}>
                    Map fields {mappingOpen ? '▴' : '▾'}
                  </button>
                  {mappingOpen && (
                    <div className="grid grid-cols-2 gap-2">
                      {(Object.keys(fields) as (keyof Mapping)[]).map((k) => (
                        <label key={k} className="flex justify-between gap-1 items-center">
                          {k === 'youtube' ? 'Video ID' : k === 'name' ? 'Playlist name' : k}
                          <select
                            className={btn + ' max-w-[65%]'}
                            value={mapping[k] || ''}
                            onChange={(e) => setMapping({ ...mapping, [k]: e.target.value })}
                          >
                            <option value="">Ignore</option>
                            {table.headers.map((h) => (
                              <option key={h}>{h}</option>
                            ))}
                          </select>
                        </label>
                      ))}
                      <button className={btn} disabled={busy} onClick={() => calculate()}>
                        Preview matches
                      </button>
                    </div>
                  )}
                </>
              )}
            </>
          )}
          {source && !busy && (
            <>
              {summary.invalid === summary.source && (
                <p role="alert" className="text-amber-400">
                  No valid source entries. Choose another file or check the column mapping.
                </p>
              )}
              {completed && (
                <p className="text-emerald-400 font-semibold" role="status">
                  Imported course sequence saved. {summary.correct} already correct ·{' '}
                  {summary.moved} reordered · {summary.missing} missing · {summary.unassigned}{' '}
                  unresolved.
                </p>
              )}
              {mode === 'report' && (
                <p className="text-zinc-300">
                  {history
                    ? 'Original import · ' + new Date(history.when).toLocaleString()
                    : 'Current comparison · Saved matches against today’s active order.'}
                  {!report && ' This older import has no historical snapshot.'}
                </p>
              )}
              {!readOnly && (
                <p className="text-zinc-400">
                  {source.fileOrder ? 'Using file order.' : 'Using source positions.'}{' '}
                  {source.warnings > 0 && (
                    <span className="text-amber-400">
                      {source.warnings} missing, invalid or repeated positions. Correct the file or
                      explicitly map position to Ignore to use file order.
                    </span>
                  )}{' '}
                  {mode === 'review' &&
                    'Automatic matches have been checked again. Manual choices are retained. '}
                  Applying saves the matched sequence and keeps unresolved entries for later.
                </p>
              )}
              <CourseComparison
                key={meta.view}
                {...{ comparison, meta, playlistId, videos, feedback }}
                rows={shown}
                assign={readOnly ? undefined : assign}
              />
            </>
          )}
        </section>
        <footer className="p-4 flex flex-wrap gap-2 items-center border-t border-zinc-800">
          {readOnly && (
            <button className={btn} onClick={reviewMatches}>
              Review matches
            </button>
          )}
          {readOnly && <ExportReport {...{ comparison, meta, playlistId, feedback }} />}
          {!readOnly && source && !busy && (
            <button className={btn} onClick={() => calculate(undefined, true)}>
              Re-match unresolved
            </button>
          )}
          <button className={btn + ' ml-auto'} disabled={saving} onClick={close}>
            {readOnly ? 'Close' : 'Cancel'}
          </button>
          {!readOnly && (
            <button
              className="rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-4 py-2 disabled:opacity-40"
              disabled={
                !source ||
                busy ||
                !!source.warnings ||
                mappingOpen ||
                summary.invalid === summary.source
              }
              onClick={() => void apply()}
            >
              Apply Imported Course Order
            </button>
          )}
        </footer>
      </div>
    </dialog>
  );
}
