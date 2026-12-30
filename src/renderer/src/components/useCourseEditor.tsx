import { useState, useMemo, useEffect, useRef } from 'react';
import type { ImportContext, Snapshot } from '../../../shared/course-report';
import { learningOrder, moveLesson } from '../../../shared/lecture-order';
import { stateOf, type SequenceRequest, type Source } from '../../../shared/course-import';
import { courseItems, courseRevision, sequence, type CourseMode } from '../utils/courseOrder';
import { type MediaItem, type Playlist, useMediaStore } from '../stores/useMediaStore';
import { useToastStore } from '../stores/useToastStore';
import CourseImport, { type ImportMode } from './CourseImport';

const btn =
  'px-3 py-2 text-xs bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 rounded-xl font-bold';
type Draft = { expected: string; ids: string[] };
type Menu = { label: string; onClick: () => void };
export function useCourseEditor(
  p: Playlist | null,
  library: MediaItem[],
  sort: string,
  choose: (s: CourseMode) => void,
  filtered: boolean
) {
  const toast = useToastStore((s) => s.addToast);
  const { source, report, previous } = useMemo(() => stateOf(p?.courseState), [p?.courseState]);
  const items = useMemo(() => (p ? courseItems(p, library) : []), [p, library]);
  const expected = useMemo(() => (p ? courseRevision(p, items) : ''), [p, items]);
  const [draft, setDraft] = useState<Draft>(),
    [position, setPosition] = useState<{ id: string; max: number }>(),
    [review, setReview] = useState<{
      mode: ImportMode;
      expected: string;
      items: MediaItem[];
      source?: Source;
      report?: Snapshot;
    }>();
  const [saving, setSaving] = useState(false);
  const id = p?.id;
  const current = useRef(id);
  current.current = id;
  useEffect(() => {
    setDraft(undefined);
    setPosition(undefined);
    setReview(undefined);
  }, [id]);
  const custom = useMemo(
    () => (p ? sequence(p, items, 'custom').map((v) => v.id) : []),
    [p, items]
  );
  const stale = !!draft && draft.expected !== expected;
  const canDrag = !!p && !filtered && !stale && !saving && sort === 'custom';
  async function save(
    action: SequenceRequest['action'],
    snapshot = expected,
    ids?: string[],
    imported?: Source,
    comparison?: ImportContext
  ) {
    if (!id || saving) return false;
    setSaving(true);
    try {
      if (expected !== snapshot) throw Error('Changed');
      const committed = await window.api.courseSequence({
        playlistId: id,
        action,
        expected: snapshot,
        ids,
        source: imported,
        comparison,
      });
      if (id !== current.current) return false;
      const mode =
        action === 'custom'
          ? 'custom'
          : action === 'source' || action === 'restore'
            ? 'imported'
            : 'order';
      if (action !== 'remove' || sort === 'imported') choose(mode);
      setDraft(undefined);
      await useMediaStore.getState().fetchPlaylists();
      if (
        action === 'source' &&
        stateOf(useMediaStore.getState().playlists.find((v) => v.id === id)?.courseState)
          .revision !== stateOf(committed).revision
      )
        throw Error(
          'The comparison was committed but the playlist could not be refreshed. Reopen it to check your results.'
        );
      if (action === 'calculate') {
        const result = learningOrder(items);
        toast(
          'Learning order updated. ' +
            result.numbered +
            ' numbered lessons detected. ' +
            result.review +
            (result.review === 1 ? ' needs review.' : ' need review.') +
            (result.possibleGaps ? ' Possible gaps: ' + result.possibleGaps + '.' : ''),
          'success'
        );
      } else
        toast(
          action === 'custom'
            ? 'Custom order saved.'
            : action === 'remove'
              ? 'Imported sequence removed.'
              : 'Imported course order saved.',
          'success'
        );
      return true;
    } catch (error) {
      if (action === 'source') {
        const message = error instanceof Error ? error.message : '';
        if (message.includes('committed')) throw error;
        throw Error(
          /changed|Changed/.test(message)
            ? 'The course changed. Close this comparison and try again.'
            : /disk|SQLITE_FULL/i.test(message)
              ? 'Could not save. Check available disk space.'
              : 'Could not save this sequence. Check for duplicate assignments and reopen the playlist to retry.'
        );
      }
      toast(
        'Could not save. The course may have changed. Reopen the editor and try again.',
        'error'
      );
      await useMediaStore.getState().fetchPlaylists();
      return false;
    } finally {
      setSaving(false);
    }
  }
  function start() {
    if (filtered || stale) {
      toast(
        stale
          ? 'Course changed. Cancel the draft and edit again.'
          : 'Clear search and filters before editing the full order.',
        'info'
      );
      return false;
    }
    choose('custom');
    if (!draft) setDraft({ ids: custom, expected });
    return true;
  }
  function move(video: string, to: number) {
    if (!start()) return;
    setDraft({ expected, ids: moveLesson(draft?.ids ?? custom, video, to) });
  }
  const rowMenu = (video: string): Menu[] => {
    if (!p) return [];
    const ids = draft?.ids ?? custom,
      index = ids.indexOf(video);
    if (sort !== 'custom')
      return [
        { label: 'Edit Custom Order', onClick: start },
        { label: 'Pin Video to Top', onClick: () => move(video, 1) },
      ];
    return [
      ...(index > 0
        ? [
            { label: 'Move Up', onClick: () => move(video, index) },
            { label: 'Move to Top', onClick: () => move(video, 1) },
          ]
        : []),
      ...(index < ids.length - 1
        ? [
            { label: 'Move Down', onClick: () => move(video, index + 2) },
            { label: 'Move to Bottom', onClick: () => move(video, ids.length) },
          ]
        : []),
      {
        label: 'Move to Position…',
        onClick: () => {
          if (start()) setPosition({ id: video, max: ids.length });
        },
      },
    ];
  };
  const open = (mode: ImportMode) => setReview({ mode, expected, items, source, report });
  const menu: Menu[] = !p
    ? []
    : draft
      ? [{ label: 'Cancel order edits', onClick: () => setDraft(undefined) }]
      : [
          { label: 'Recalculate Learning Order', onClick: () => void save('calculate') },
          { label: 'Edit Custom Order', onClick: start },
          {
            label: 'Reset Custom Order to Learning Order',
            onClick: () => {
              if (confirm('Replace your custom order with Learning Order?'))
                void save(
                  'custom',
                  expected,
                  sequence(p, items, 'order').map((v) => v.id)
                );
            },
          },
          {
            label: source ? 'Replace Imported Sequence' : 'Import Course Sequence',
            onClick: () => open('file'),
          },
          ...(source
            ? [
                { label: 'View Import Results', onClick: () => open('report') },
                { label: 'Review Imported Sequence', onClick: () => open('review') },
                ...(previous?.source
                  ? [
                      {
                        label: 'Restore Previous Imported Order',
                        onClick: () => {
                          if (
                            confirm(
                              'Restore the previous course sequence and its report? This replaces the current import.'
                            )
                          )
                            void save('restore');
                        },
                      },
                    ]
                  : []),
                { label: 'Re-match Unmatched Videos', onClick: () => open('retry') },
                {
                  label: 'Copy Imported Order to Custom Order',
                  onClick: () => {
                    if (confirm('Replace your custom order with the imported sequence?'))
                      void save(
                        'custom',
                        expected,
                        sequence(p, items, 'imported').map((v) => v.id)
                      );
                  },
                },
                {
                  label: 'Remove Imported Sequence',
                  onClick: () => {
                    if (
                      confirm(
                        'Remove imported positions, matches and report? Local videos and Custom Order stay intact.'
                      )
                    )
                      void save('remove');
                  },
                },
              ]
            : []),
        ];
  const controls = draft && (
    <div
      className="flex gap-2 flex-wrap items-center text-xs text-zinc-300 py-2"
      role="group"
      aria-label="Editing custom order"
    >
      <span>
        {stale
          ? 'Course changed. Cancel and edit again.'
          : filtered
            ? 'Clear search and filters to reorder.'
            : 'Drag lessons or use their menu. Playback follows saved order.'}
      </span>
      <button
        disabled={!canDrag}
        className={btn + ' text-emerald-400 disabled:opacity-50'}
        onClick={() => void save('custom', draft.expected, draft.ids)}
      >
        Save Order
      </button>
      <button className={btn} disabled={saving} onClick={() => setDraft(undefined)}>
        Cancel
      </button>
    </div>
  );
  const dialog = (order: { id: string }[]) =>
    review && p ? (
      <CourseImport
        key={review.mode}
        {...review}
        reviewMatches={() => open('review')}
        videos={review.items}
        playlistId={p.id}
        name={p.name}
        before={order.map((v) => v.id)}
        existing={review.source}
        close={() => setReview(undefined)}
        save={(s, context) => save('source', review.expected, undefined, s, context)}
      />
    ) : position ? (
      <dialog
        aria-label="Move to position"
        ref={(d) => {
          if (d && !d.open) d.showModal();
        }}
        onCancel={() => setPosition(undefined)}
        className="m-auto p-6 rounded-2xl bg-zinc-950 text-white border border-zinc-800 backdrop:bg-black/75"
      >
        <form
          className="space-y-4 text-sm"
          onSubmit={(e) => {
            e.preventDefault();
            move(position.id, Number(new FormData(e.currentTarget).get('position')));
            setPosition(undefined);
          }}
        >
          <label>
            Move to position (1–{position.max})
            <input
              autoFocus
              required
              type="number"
              name="position"
              min={1}
              max={position.max}
              step={1}
              className={btn + ' block w-full mt-2'}
            />
          </label>
          <button className={btn}>Move</button>{' '}
          <button className={btn} type="button" onClick={() => setPosition(undefined)}>
            Cancel
          </button>
        </form>
      </dialog>
    ) : null;
  return {
    expected,
    menu,
    rowMenu,
    controls,
    dialog,
    move,
    start,
    canDrag,
    draft,
    source,
    items,
    stale,
  };
}
