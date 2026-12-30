import { byIds, orderLectures } from '../../../shared/lecture-order';
import { revision, smartItems, stateOf } from '../../../shared/course-import';
import type { Playlist, MediaItem } from '../stores/useMediaStore';
export type CourseMode = 'custom' | 'order' | 'imported';
export function isSequence(mode: string): mode is CourseMode {
  return ['custom', 'order', 'imported'].includes(mode);
}
export const courseKey = (profile: string, id: string) =>
  'localflix-sort-option-' + profile + '-playlist-' + id;
export const isSmart = (p: Playlist) => !p.studySource && p.description?.startsWith('[Smart:');
export function courseItems(p: Playlist, library: MediaItem[]) {
  if (!isSmart(p)) return (p.videos ?? []).map((r) => r.video);
  return smartItems(
    p.description!,
    library.map((v) => ({
      id: v.id,
      v,
      createdAt: v.createdAt,
      favorite: !!v.favorites,
      position: v.watchHistory?.lastPosition ?? 0,
      watched: v.watchHistory?.lastWatched,
      completed: !!v.watchHistory?.completed,
    }))
  ).map((row) => row.v);
}
export function courseRevision(p: Playlist, items: MediaItem[]) {
  const ids = items.map((v) => v.id);
  return revision(p.courseState, isSmart(p) ? ids.sort() : ids);
}
export function sequence<T extends { id: string; filePath: string }>(
  p: Playlist,
  items: T[],
  mode: CourseMode
) {
  const state = stateOf(p.courseState);
  if (mode === 'custom') {
    if (isSmart(p)) return state.custom ? byIds(items, state.custom) : orderLectures(items);
    if (!p.studySource || p.studySource.manualOrder) return items;
  }
  const automatic = orderLectures(items);
  if (mode !== 'imported' || !state.source) return automatic;
  return byIds(
    automatic,
    state.source.entries.flatMap((e) => (e.local ? [e.local] : []))
  );
}
export function defaultCourse(p: Playlist): CourseMode {
  return p.studySource?.manualOrder || (!p.studySource && !isSmart(p)) ? 'custom' : 'order';
}
export function effectiveCourse(p: Playlist, library: MediaItem[], profile: string) {
  const saved = localStorage.getItem(courseKey(profile, p.id)) ?? '';
  return sequence(p, courseItems(p, library), isSequence(saved) ? saved : defaultCourse(p));
}
