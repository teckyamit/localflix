import { it, expect, describe } from 'vitest';
import { describeTitle } from '../src/shared/course-title';
import {
  matchCourse,
  planCourse,
  repairSource,
  resolveCourse,
  durationClose,
} from '../src/shared/course-match';
import {
  autoFields,
  parseTable,
  sourceFrom,
  validateSource,
  type Source,
} from '../src/shared/course-import';
import { compareCourse, offlineOrder, savedRows } from '../src/shared/course-report';
import { entryKeys, selectionKey, stage, canApprove } from '../src/shared/course-approval';
const src = (...titles: string[]): Source => ({
  name: 'Course',
  fileOrder: false,
  warnings: 0,
  entries: titles.map((title, i) => ({
    position: String(i + 1),
    title,
    youtube: '',
    duration: 584,
  })),
});
const media = (...names: string[]) =>
  names.map((title, i) => ({
    id: String(i),
    title,
    filePath: 'folder' + i + '/' + title + '.mp4',
    duration: 583,
  }));
const parsed = (data: unknown) => {
  const t = parseTable('x.json', JSON.stringify(data));
  return sourceFrom(t, autoFields(t.headers));
};
describe('downloader transformations', () => {
  it.each([
    ['#1 Hello | World', '_1 Hello _ World(720P_HD)'],
    ['#2 Python: Install?', '_2 Python_ Install_(1080P_HD)'],
    ['#13 A | B', '_13 A _ B(480P)'],
    ['0/1 Knapsack', '0_1 Knapsack [1080p]'],
    ['   L’été  — “Déjà”', "L'été - Déjà [720p]"],
    ['पाठ ०१ नमस्ते', 'पाठ 01 नमस्ते'],
    ['A\\B: C', 'A_B_ C [HEVC]'],
    ['Lecture 01.05.010.2 Trees', '1.5.10.2 Trees'],
    ['2.1.4 Recurrence T(n)=2 T(n-1)+1 #4', '2.1.4 Recurrence T(n)_2 T(n-1) 1 _4'],
  ])('%s matches %s', (title, file) =>
    expect(matchCourse(src(title), media(file))[0].local).toBe('0')
  );
  it.each([
    '1',
    '1.1',
    '1.5.1',
    '1.5.2',
    '1.5.10',
    '1.10.1',
    '2.1.4',
    '2.7.3',
    '4.1.1',
    '01.02.003.4',
  ])('splits %s', (n) => {
    for (const prefix of ['', 'Chapter ', 'Lecture ', 'Module ', 'Lesson '])
      expect(describeTitle(prefix + n + ' Topic').parts).toEqual(n.split('.').map(Number));
  });
  it.each([
    ['1.8.2 Asymptotic Notations #2', '1.8.1 Asymptotic Notations _1'],
    ['1.10.2 Comparison of Functions #2', '1.10.1 Comparison of Functions _1'],
    ['2.1.4 Recurrence Relation #4', '2.1.2 Recurrence Relation _2'],
    ['1.5.1 Very long identical topic title', '1.5.2 Very long identical topic title'],
    ['Series Example 2', 'Series Example 3'],
    ['Properties of Asymptotic Notations', 'Asymptotic Notations Simplified'],
    ['Merge Sort Algorithm Hindi', '2.7.2 Merge Sort Algorithm'],
    ['Program for Types', 'Types'],
    ['Part 2 Very long identical title', 'Part 3 Very long identical title'],
    ['3.2 T(n) + 1', '3.2 T(n) - 1'],
    ['Python 3.12', 'Python 3.11'],
    ['2026 Release', '2025 Release'],
  ])('vetoes %s vs %s', (a, b) => {
    const r = matchCourse(src(a), media(b))[0];
    expect(r.local ?? r.suggestion).toBeUndefined();
  });
  it('uses duration only for corroboration', () => {
    expect([0, 1, 2, 3, 5, 10, 50].map((n) => durationClose(584, 584 - n))).toEqual([
      true,
      true,
      true,
      true,
      true,
      false,
      false,
    ]);
    expect(durationClose(584, 0)).toBe(false);
    expect(matchCourse(src('Lesson 5'), [{ ...media('Lesson 5')[0], duration: 0 }])[0].local).toBe(
      '0'
    );
  });
});
describe('ranking and ownership', () => {
  it('ranks independent of display name, source and file order', () => {
    const s = src('2.1.4 Recurrence Relation #4', '2.1.2 Recurrence Relation #2');
    const v = media('2.1.2 Recurrence Relation _2', '2.1.4 Recurrence Relation _4');
    v[1].title = 'Renamed';
    expect(matchCourse(s, v.reverse()).map((r) => r.local)).toEqual(['1', '0']);
    s.entries.reverse();
    expect(matchCourse(s, v).map((r) => r.local)).toEqual(['0', '1']);
  });
  it('protects ID and manual assignments and flags contradictions', () => {
    const s = src('Trees', 'Other');
    s.entries[1].youtube = 'ABC_1234567';
    const v = media('Trees [ABC_1234567]', 'Backup');
    expect(matchCourse(s, v).map((r) => r.local)).toEqual([undefined, '0']);
    Object.assign(s.entries[1], { manual: true, local: '1' });
    expect(matchCourse(s, v)[1]).toMatchObject({ local: '1', manual: true, contradiction: true });
  });
  it('can repair an automatic assignment without clobbering a manual one', () => {
    const s = src('Trees', 'Graph', 'Later');
    s.entries[0].local = '1';
    Object.assign(s.entries[2], { local: '2', manual: true });
    const v = media('Trees', 'Graph', 'Different');
    expect(matchCourse(repairSource(s, s), v).map((r) => r.local)).toEqual(['0', '1', '2']);
    expect(matchCourse(s, v)[0].local).toBe('1');
  });
  it('recognizes independent offsets without filling a promotion', () => {
    const names = [
      'IDLE Previous Command Clear Screen',
      'Working With Python Lists',
      'Run Python In Terminal',
      'Swap Two Variables In Python',
    ];
    const s = src(...names.map((n, i) => '#' + (13 + i) + ' ' + n), 'Premium Java courses');
    const v = media(...names.map((n, i) => '_' + (i === 3 ? 13 : 14 + i) + ' ' + n));
    v[1].duration = 0;
    expect(matchCourse(s, v).map((r) => r.local)).toEqual(['0', '1', '2', '3', undefined]);
  });
  it('uses a runner up only when unique after reservation', () => {
    const s = src('Intro', 'Intro');
    s.entries[0].youtube = 'ABC_1234567';
    const v = media('Intro [ABC_1234567]', 'Intro');
    expect(matchCourse(s, v).map((r) => r.local)).toEqual(['0', '1']);
    s.entries[1].youtube = s.entries[0].youtube;
    const rows = matchCourse(s, v);
    expect(rows[1].duplicate).toBe(true);
    expect(compareCourse(rows, offlineOrder(v, ['0', '1'], [])).summary).toMatchObject({
      duplicates: 1,
      missing: 0,
      conflicts: 0,
      accepted: 1,
    });
  });
});
describe('approval state', () => {
  it('keeps selections bound to the displayed suggestion, differentiates staged from saved', () => {
    const s = src(
      'Design graphs for beginners',
      'Quick maths for beginners',
      '[Private video]',
      'Unknown'
    );
    const v = media('Design graphs for new beginners', 'Quick maths for new beginners');
    const plan = planCourse(s, v),
      allowed = new Set(['0', '1']);
    const rows = resolveCourse(s.entries, plan, allowed),
      keys = entryKeys(rows);
    expect(rows.map(canApprove)).toEqual([true, true, false, false]);
    expect(selectionKey(rows[0], keys[0])).toBeTruthy();
    const one = stage(rows, plan, allowed, new Map([[0, '0']]), true);
    expect(one[0]).toMatchObject({ local: '0', manual: true, approved: true, staged: true });
    expect(selectionKey(one[0], keys[0])).toBe('');
    const released = stage(one, plan, allowed, new Map([[0, ':undo']]));
    expect(released[0].suggestion).toBe('0');
    const both = stage(
      released,
      plan,
      allowed,
      new Map([
        [0, '0'],
        [1, '1'],
      ]),
      true
    );
    expect(compareCourse(both, offlineOrder(v, ['1', '0'], [])).summary).toMatchObject({
      automatic: 0,
      manual: 2,
      approved: 2,
      matched: 2,
      changed: 2,
      invalid: 1,
    });
    const saved = savedRows(validateSource({ ...s, entries: both }, allowed));
    expect(() => stage(saved, plan, allowed, new Map([[0, ':undo']]))).toThrow();
    expect(() => stage(saved, plan, allowed, new Map([[0, '1']]))).toThrow();
    expect(() => stage(rows, plan, allowed, new Map([[2, '1']]))).toThrow();
  });
  it('updates a competing candidate immediately on manual change or release', () => {
    const s = src('Different', 'Design graphs for beginners'),
      v = media('Design graphs for new beginners');
    const plan = planCourse(s, v),
      allowed = new Set(['0']),
      rows = resolveCourse(s.entries, plan, allowed);
    const assigned = stage(rows, plan, allowed, new Map([[0, '0']]));
    expect(assigned[1].suggestion).toBeUndefined();
    expect(stage(assigned, plan, allowed, new Map([[0, '']]))[1].suggestion).toBe('0');
  });
  it('excludes ties and competing suggestions', () => {
    const s = src('Sorting', 'Sorting', 'ABC'),
      v = media('Sorting', 'ABC [720p]', 'ABC [1080p]');
    expect(matchCourse(s, v).every((r) => r.status === 'Conflict' && !canApprove(r))).toBe(true);
  });
});
describe('metadata boundaries', () => {
  it.each(['items', 'entries', 'videos', 'array'])('parses %s positions', (key) => {
    const rows = [
      { position: '7', title: 'Z', duration: 'PT1H2M3S' },
      { position: 0, title: 'A', duration: '09:44' },
    ];
    expect(
      parsed(key === 'array' ? rows : { [key]: rows }).entries.map((e) => [e.position, e.duration])
    ).toEqual([
      ['0', 584],
      ['7', 3723],
    ]);
  });
  it('reports ambiguous order and recognizes explicit milliseconds', () => {
    expect(
      parsed([{ position: 1, title: 'A' }, { position: '01', title: 'B' }, { title: 'C' }]).warnings
    ).toBe(2);
    expect(parsed([{ duration_ms: '584000', title: 'D' }]).entries[0].duration).toBe(584);
    for (const bad of [[], {}, ['x'], { items: [] }, [{ title: 'A'.repeat(1025) }]])
      expect(() => parsed(bad)).toThrow();
  });
});
