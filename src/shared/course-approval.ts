import type { Review, Plan } from './course-match';
import { resolveCourse } from './course-match';

// Include the occurrence for otherwise identical rows. Sorting, pagination and filtering
// take place on the details view, never on this source array.
export function entryKeys(rows: Review[]) {
  const counts = new Map<string, number>();
  return rows.map((r) => {
    const key = JSON.stringify([r.position, r.youtube, r.title]);
    const n = (counts.get(key) ?? 0) + 1;
    counts.set(key, n);
    return key + ':' + n;
  });
}
export function canApprove(row: Review) {
  return !!row.suggestion && row.status === 'Requires review' && !row.local;
}
export function selectionKey(row: Review, key: string) {
  return canApprove(row) && row.eligible ? key + ':' + row.suggestion : '';
}
export function stage(
  rows: Review[],
  plan: Plan,
  allowed: Set<string>,
  changes: Map<number, string>,
  approve = false
) {
  const owners = new Map(rows.map((r, i) => [r.local, i]));
  const next = rows.slice();
  for (const [i, value] of changes) {
    const r = rows[i];
    if (!r || r.duplicate || r.status === 'Invalid')
      throw Error('This source entry is unavailable.');
    const undo = value === ':undo';
    if (undo && !r.staged) throw Error('Only new approvals can be undone.');
    const local = undo || value === ':skip' ? '' : value;
    if (approve && (!canApprove(r) || local !== r.suggestion || (changes.size > 1 && !r.eligible)))
      throw Error('The suggestion changed. Review this row again.');
    if (local) {
      if (!allowed.has(local) || (owners.has(local) && owners.get(local) !== i))
        throw Error('Release its current assignment first.');
      owners.set(local, i);
    }
    next[i] = {
      ...r,
      local: local || undefined,
      manual: !!local,
      approved: approve,
      staged: approve,
      hold: value === '',
      skip: value === ':skip',
    };
  }
  return resolveCourse(next, plan, allowed, false, true);
}
