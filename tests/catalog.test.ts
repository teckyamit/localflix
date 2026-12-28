import { describe, it, expect, vi } from 'vitest';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { MediaItem } from '../src/renderer/src/stores/useMediaStore';
import {
  category,
  categoryCounts,
  dedupeById,
  isMusic,
  mostWatched,
  playable,
  recommendations,
  resumable,
} from '../src/shared/catalog';
import { MediaClassifier } from '../src/shared/services/mediaClassifier';
import {
  buildIntelligentUpNextQueue,
  getUpNextRecommendations,
} from '../src/renderer/src/utils/upNextResolver';
import { AsyncStreamScanner } from '../src/main/services/pipeline/async-stream-scanner';
import { catalogChanged, catalogRevision } from '../src/main/catalogRevision';

function item(
  title: string,
  plays: number,
  mediaType: MediaItem['mediaType'] = 'MOVIE'
): MediaItem {
  return {
    id: title,
    profileId: 'film',
    title,
    fileName: title + '.mp4',
    fileSize: 100,
    filePath: 'E:/Movies/' + title + '.mp4',
    mediaType,
    type: 'MOVIE',
    genre: 'Drama',
    watchHistory: plays
      ? { playCount: plays, lastPosition: 13, completed: false, lastWatched: '2026-10-01' }
      : null,
  };
}
const a = item('Movie A', 5),
  b = item('Movie B', 3),
  episode = item('TV Episode A', 7, 'TV_SHOW');
const songs = [
  item('Punjabi Song A', 150, 'MUSIC_VIDEO'),
  item('Punjabi Song B', 100),
  item('Haryanvi Song A', 80, 'MUSIC_VIDEO'),
];
const six = [...songs, a, b, episode];
const rank = (rows: MediaItem[], missing: string[] = []) =>
  mostWatched(rows, 'film', new Set(missing), 'entertainment');
describe('global media eligibility', () => {
  it('ranks only TV Episode A, Movie A and Movie B', () =>
    expect(rank(six)).toEqual([episode, a, b]));
  it('filters categories before limits and page offsets', () =>
    expect(rank(six).slice(1, 3)).toEqual([a, b]));
  it('keeps a music-only library out of empty cinema fallback', () =>
    expect(playable(songs, 'film', new Set(), 'entertainment')).toEqual([]));
  it('excludes songs from movies even under Movies', () =>
    expect(getUpNextRecommendations(a, six)).toEqual([b]));
  it('excludes songs and movies from television suggestions', () =>
    expect(getUpNextRecommendations(episode, six)).toEqual([]));
  it('prevents music history from creating movie recommendations', () =>
    expect(recommendations([...songs, item('Drama', 0)], 'film', new Set())).toEqual([]));
  it('invalidates the derived list after a manual category change', () => {
    const unseen = item('Drama', 0);
    expect(recommendations([unseen, a], 'film', new Set())).toEqual([unseen]);
    unseen.mediaType = 'MUSIC_VIDEO';
    expect(recommendations([unseen, a], 'film', new Set())).toEqual([]);
    const rev = catalogRevision();
    catalogChanged();
    expect(catalogRevision()).toBeGreaterThan(rev);
  });
  it('does not let unavailable or foreign entries consume ranking slots', () =>
    expect(rank([...six, { ...a, id: 'foreign', profileId: 'other' }], [episode.id])).toEqual([
      a,
      b,
    ]));
  it('counts registrations by category', () =>
    expect(categoryCounts(six, 'entertainment')).toMatchObject({
      MOVIE: 2,
      TV_SHOW: 1,
      MUSIC_VIDEO: 3,
    }));
  it('isolates legacy short lectures from entertainment statistics', () =>
    expect(categoryCounts(six, 'study').COURSE).toBe(6));
  it('preserves explicit mixed playlists in order', () =>
    expect(buildIntelligentUpNextQueue(a, [a, ...songs, b], six)).toEqual([a, ...songs, b]));
  it('limits inferred episode autoplay even when a song has an episode token', () => {
    const one = item('Story S01E01', 2, 'TV_SHOW'),
      two = item('Story S01E02', 1, 'TV_SHOW'),
      music = item('Story S01E03', 9, 'MUSIC_VIDEO');
    expect(buildIntelligentUpNextQueue(one, [], [music, two, one])).toEqual([one, two]);
  });
  it('keeps episode names and audio out of the movie category', () => {
    expect(category(item('Story S01E02', 0))).toBe('TV_SHOW');
    expect(category({ ...a, filePath: 'film.mp3' })).toBe('MUSIC');
  });
  it('respects manual classification', () =>
    expect(category({ ...songs[1], isManualType: true })).toBe('MOVIE'));
  it('does not classify short films or partial words as songs', () =>
    expect(MediaClassifier.classify('E:/Movies/Lost Highway.mp4', { duration: 80 })).toBe('MOVIE'));
  it('uses stored completion rather than seek percentage', () =>
    expect(resumable({ ...a, watchHistory: { completed: false, lastPosition: 99 } })).toBe(true));
  it('rejects mismatched history ownership', () =>
    expect(
      mostWatched(
        [
          {
            ...a,
            watchHistory: [
              { profileId: 'other', lastPosition: 3, playCount: 50, completed: false },
            ],
          },
        ],
        'film',
        new Set(),
        'entertainment'
      )
    ).toEqual([]));
  it('ranks music separately at 150, 100, 80 while cinematic limit 3 returns 7, 5, 3', () => {
    expect(rank(six).slice(0, 3)).toEqual([episode, a, b]);
    const musicRank = six
      .filter((v) => v.profileId === 'film' && isMusic(v))
      .sort((x, y) => (y.watchHistory?.playCount ?? 0) - (x.watchHistory?.playCount ?? 0));
    expect(musicRank.map((v) => v.watchHistory?.playCount)).toEqual([150, 100, 80]);
  });
  it('passes duration to classifier so artist metadata separates short music clips from films', () => {
    expect(
      category({
        ...item('Untitled Performance', 0),
        artist: 'Artist Name',
        duration: 210,
      })
    ).toBe('MUSIC_VIDEO');
    expect(
      category({
        ...item('Feature Documentary', 0),
        artist: 'Director Name',
        duration: 5400,
      })
    ).toBe('MOVIE');
  });
  it('deduplicates joined IDs before ranking and row display', () => {
    expect(dedupeById([a, b, a, episode, b])).toEqual([a, b, episode]);
    expect(rank([a, a, episode, b, b])).toEqual([episode, a, b]);
  });
});
describe('scan discovery', () => {
  it.each(['EACCES', 'ENOENT'])('surfaces inaccessible roots (%s) to the caller', async (code) => {
    const read = vi
      .spyOn(fs.promises, 'readdir')
      .mockRejectedValueOnce(Object.assign(new Error(code), { code }));
    try {
      await expect(
        new AsyncStreamScanner().streamScan('inaccessible').next()
      ).rejects.toMatchObject({ code });
    } finally {
      read.mockRestore();
    }
  });
  it('stops discovery when interrupted', async () => {
    const scanner = new AsyncStreamScanner();
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'LocalFlix-scan-'));
    for (const n of ['a', 'b']) fs.writeFileSync(path.join(root, n + '.mp4'), 'fixture');
    const stream = scanner.streamScan(root);
    expect((await stream.next()).done).toBe(false);
    scanner.cancel();
    expect((await stream.next()).done).toBe(true);
    expect(fs.readdirSync(root)).toHaveLength(2);
  });
});
const req = createRequire(import.meta.url);
const { candidate, compare, inspect, hash } = req('../scripts/reconciliation.cjs');
const { DatabaseSync } = req('node:sqlite') as typeof import('node:sqlite');
function copies() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'LocalFlix-reconcile-'));
  const old = path.join(root, 'old.db'),
    recent = path.join(root, 'latest.db'),
    out = path.join(root, 'candidate.db');
  const db = new DatabaseSync(old);
  db.exec(`CREATE TABLE Video(id TEXT PRIMARY KEY); CREATE TABLE History(id TEXT PRIMARY KEY,video TEXT REFERENCES Video(id) ON DELETE CASCADE,position REAL);
 CREATE TABLE Links(list TEXT,video TEXT REFERENCES Video(id) ON DELETE CASCADE,PRIMARY KEY(list,video));
 INSERT INTO Video VALUES ('a'),('b'); INSERT INTO Links VALUES ('q','a'),('q','b'); INSERT INTO History VALUES('1','a',7),('2','b',12)`);
  db.close();
  fs.copyFileSync(old, recent);
  const later = new DatabaseSync(recent);
  later.exec("DELETE FROM Video WHERE id='a'; UPDATE History SET position=99.1");
  later.close();
  return { old, recent, out };
}
describe('isolated reconciliation', () => {
  it('enumerates a cascade, including composite associations, without restoring it', () => {
    const { old, recent, out } = copies(),
      delta = compare(inspect(old), candidate(recent, out));
    expect(delta.Video.removed).toEqual([{ id: 'a' }]);
    expect(delta.Links.removed).toEqual([{ list: 'q', video: 'a' }]);
    expect(delta.History.removed).toHaveLength(1);
  });
  it('keeps newer playback and never overwrites an existing destination', () => {
    const { old, recent, out } = copies(),
      before = hash(recent);
    const copy = candidate(recent, out);
    expect([...copy.History.values()][0].position).toBe(99.1);
    expect(() => candidate(old, out)).toThrow();
    expect(hash(recent)).toBe(before);
    expect(hash(out)).toBe(before);
  });
  it('refuses a potentially live SQLite sidecar', () => {
    const { recent, out } = copies();
    fs.writeFileSync(recent + '-wal', 'test');
    expect(() => candidate(recent, out)).toThrow();
    expect(fs.existsSync(out)).toBe(false);
  });
});
