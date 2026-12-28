import type { Kind } from './organization';
import { MediaClassifier } from './services/mediaClassifier';

export type CatalogRow = {
  id: string;
  profileId?: string;
  filePath: string;
  title: string;
  duration?: number;
  mediaType?: string;
  isManualType?: boolean;
  genre?: string | null;
  artist?: string | null;
  album?: string | null;
  watchHistory?: HistoryEntry | HistoryEntry[] | null;
};
type HistoryEntry = {
  playCount?: number;
  lastPosition: number;
  completed: boolean;
  profileId?: string;
};
export type Category =
  'MOVIE' | 'TV_SHOW' | 'MUSIC' | 'MUSIC_VIDEO' | 'COURSE' | 'HOME_VIDEO' | 'OTHER_VIDEO';
export function category(v: CatalogRow, kind: Kind = 'entertainment'): Category {
  // Legacy scanners sometimes classified short lectures as music.
  if (kind === 'study') return 'COURSE';
  if (MediaClassifier.isAudio(v.filePath)) return 'MUSIC';
  const stored = v.mediaType;
  if (
    stored === 'COURSE' ||
    stored === 'HOME_VIDEO' ||
    stored === 'OTHER_VIDEO' ||
    stored === 'MUSIC' ||
    stored === 'MUSIC_VIDEO'
  )
    return stored;
  if (v.isManualType && (stored === 'MOVIE' || stored === 'TV_SHOW')) return stored;
  const inferred = MediaClassifier.classify(v.filePath, {
    title: v.title,
    duration: v.duration,
    genre: v.genre,
    artist: v.artist,
    album: v.album,
  });
  if (inferred === 'MUSIC_VIDEO') return inferred;
  if (stored === 'TV_SHOW' || stored === 'EPISODE' || inferred === 'TV_SHOW') return 'TV_SHOW';
  return stored === 'MOVIE' || !stored ? inferred : 'OTHER_VIDEO';
}
export const isMusic = (v: CatalogRow) => ['MUSIC', 'MUSIC_VIDEO'].includes(category(v));
export const cinematic = (v: CatalogRow) => ['MOVIE', 'TV_SHOW'].includes(category(v));
export function historyOf(v: CatalogRow) {
  const history = v.watchHistory;
  const owned = (h: HistoryEntry) => !h.profileId || !v.profileId || v.profileId === h.profileId;
  return Array.isArray(history)
    ? history.find(owned)
    : history && owned(history)
      ? history
      : undefined;
}
export function dedupeById<T extends { id: string }>(rows: T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const row of rows) {
    if (seen.has(row.id)) continue;
    seen.add(row.id);
    out.push(row);
  }
  return out;
}
export function playable<T extends CatalogRow>(
  rows: T[],
  owner: string,
  missing: ReadonlySet<string>,
  kind: Kind
) {
  return dedupeById(rows).filter(
    (v) => v.profileId === owner && !missing.has(v.id) && (kind === 'study' || cinematic(v))
  );
}
export function mostWatched<T extends CatalogRow>(
  rows: T[],
  owner: string,
  missing: ReadonlySet<string>,
  kind: Kind
) {
  const count = (v: T) => historyOf(v)?.playCount ?? 0;
  return playable(rows, owner, missing, kind)
    .filter((v) => count(v) > 0)
    .sort(
      (a, b) => count(b) - count(a) || a.title.localeCompare(b.title) || a.id.localeCompare(b.id)
    );
}
export function resumable(v: CatalogRow) {
  const h = historyOf(v);
  return !!h && !h.completed && h.lastPosition > 0;
}
export function categoryCounts(rows: CatalogRow[], kind: Kind) {
  const counts: Record<Category, number> = {
    MOVIE: 0,
    TV_SHOW: 0,
    MUSIC_VIDEO: 0,
    MUSIC: 0,
    COURSE: 0,
    HOME_VIDEO: 0,
    OTHER_VIDEO: 0,
  };
  for (const row of rows) counts[category(row, kind)]++;
  return counts;
}
export function recommendations<T extends CatalogRow>(
  rows: T[],
  owner: string,
  missing: ReadonlySet<string>
) {
  const pool = playable(rows, owner, missing, 'entertainment');
  const genres = (v: T) =>
    v.genre
      ?.split(',')
      .map((g) => g.trim().toLowerCase())
      .filter(Boolean) ?? [];
  const watched = new Set(pool.filter(historyOf).flatMap(genres));
  return pool.filter(
    (v) => category(v) === 'MOVIE' && !historyOf(v) && genres(v).some((g) => watched.has(g))
  );
}
export function related(current: CatalogRow, candidate: CatalogRow, kind: Kind) {
  if (current.profileId !== candidate.profileId) return false;
  const c = category(current, kind);
  return (
    c === category(candidate, kind) ||
    (kind === 'entertainment' && isMusic(current) && isMusic(candidate))
  );
}
