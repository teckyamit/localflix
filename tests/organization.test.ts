import { describe, it, expect } from 'vitest';
import {
  parseLecture,
  lectureOrder,
  combine,
  covered,
  organize,
  defaults,
  episode,
} from '../src/shared/organization';

const root = { id: 'folder', path: 'G:\\Study', name: 'Study' };
function videos(paths: string[]) {
  return paths.map((name, i) => ({
    id: String(i),
    folderId: root.id,
    title: name,
    filePath: root.path + '\\' + name + '.mp4',
    duration: 100,
    watchHistory: { completed: i === 0, lastPosition: 25 },
  }));
}
describe('offline course organization', () => {
  it.each(['Lecture', 'Lec-', 'Lec_', 'L', 'Class', 'Part', 'Day', 'Lesson', 'पाठ', 'व्याख्यान'])(
    'sorts %s numerically',
    (label) => {
      const rows = ['10', '01', '02']
        .map((n) => parseLecture(label + n + ' संचार.mp4'))
        .sort(lectureOrder);
      expect(rows.map((r) => r.seq)).toEqual([[1], [2], [10]]);
    }
  );
  it.each([
    'IPv4',
    'IPv6',
    'GATE 2027',
    'Python 3.12',
    'H.265',
    '1080p',
    '720p',
    '4K',
    '12:34',
    '2024 release',
    'H.264',
  ])('retains %s', (name) => {
    expect(parseLecture(name).seq).toEqual([]);
  });
  it.each([
    '[01] Intro',
    '#01 Intro',
    '(01) Intro',
    '०१ परिचय',
    'Module 01 Lesson 01',
    'Unit 2 Lecture 1',
  ])('recognizes %s', (name) => expect(parseLecture(name).seq).toEqual([1]));
  it('uses integer tuples, units and part numbers', () => {
    const names = ['10.1', '1.10', '2.1', '1.2', '1.1', '2.10'];
    expect(
      names
        .map(parseLecture)
        .sort(lectureOrder)
        .map((x) => x.seq)
    ).toEqual([
      [1, 1],
      [1, 2],
      [1, 10],
      [2, 1],
      [2, 10],
      [10, 1],
    ]);
    expect(
      lectureOrder(parseLecture('Unit 1 Lecture 2'), parseLecture('Unit 1 Lecture 10'))
    ).toBeLessThan(0);
    expect(
      lectureOrder(parseLecture('Lecture 3 Part 1'), parseLecture('Lecture 3 Part 2'))
    ).toBeLessThan(0);
  });
  it('derives playlists from stable IDs without changing files or manual order', () => {
    const items = videos([
      'Networks/Unit 2/Lecture 10',
      'Networks/Unit 1/Lecture 1',
      'Networks/Unit 2/Lecture 2',
    ]);
    const original = JSON.stringify(items);
    const [c] = organize([...items, ...items], [root]);
    expect(c.name).toBe('Networks');
    expect(c.lessons.map((l) => l.video.id)).toEqual(['1', '2', '0']);
    expect(c.done).toBe(1);
    expect(c.remaining).toBe(150);
    const rules = defaults();
    rules.order[c.id] = ['0', '2', '1'];
    rules.names[c.id] = 'New name';
    rules.hidden = ['2'];
    const [changed] = organize(items, [root], JSON.parse(JSON.stringify(rules)));
    expect(changed.name).toBe('New name');
    expect(changed.lessons.map((l) => l.video.id)).toEqual(['0', '1']);
    expect(JSON.stringify(items)).toBe(original);
  });
  it('separates repeated prefixes and supports a single folder override', () => {
    const items = videos(['CN Lecture 1', 'TOC Lecture 2', 'CN Lecture 2', 'TOC Lecture 1']);
    expect(organize(items, [root]).map((c) => c.name)).toEqual(['CN', 'TOC']);
    expect(organize(items, [root], { ...defaults(), modes: { folder: 'single' } })).toHaveLength(1);
  });
  it('counts overlapping intervals once and skips unwatched gaps', () => {
    expect(
      combine([
        [8, 15],
        [2, 12],
        [50, 50],
        [18, 22],
      ])
    ).toEqual([
      [2, 15],
      [18, 22],
    ]);
    expect(
      covered([
        [0, 10],
        [0, 10],
        [99, 100],
      ])
    ).toBe(11);
  });
  it.each([
    'Series S02E01',
    'Series 2x01',
    'Series Season 02 Episode 1',
    'Series/Season 02/Episode 01',
  ])('groups %s', (name) => {
    expect(episode(name + '.mp4')).toEqual({ name: 'Series', season: 2, number: 1 });
  });
});
