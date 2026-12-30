import { it, expect, describe } from 'vitest';
import {
  orderLectures,
  lessonInfo,
  learningOrder,
  moveLesson,
  byIds,
} from '../src/shared/lecture-order';
import {
  seconds,
  autoFields,
  parseTable,
  sourceFrom,
  validateSource,
  youtubeId,
} from '../src/shared/course-import';
import { matchCourse } from '../src/shared/course-match';
const items = (names: string[]) =>
  names.map((id) => ({ id, filePath: 'C:/A/' + id + '.mp4', title: id, duration: 600 }));
const imported = (csv: string) => {
  const t = parseTable('test.csv', csv);
  return sourceFrom(t, autoFields(t.headers));
};
describe('course sequence', () => {
  it('preserves a real lesson number preceding a technical term', () => {
    expect(lessonInfo('3.1 Knapsack Problem').lessonNumber).toBe('3.1');
    expect(lessonInfo('01 Knapsack').lessonNumber).toBe('1');
    expect(lessonInfo('0_1 Knapsack').lessonNumber).toBeNull();
  });
  it('orders the DAA recovery fixture including an unnumbered extra', () => {
    const names = [
      '1 Introduction',
      '2 Time Complexity',
      '9.1 KMP Algorithm',
      '9.2 Rabin-Karp Algorithm',
      '10.1 AVL Trees',
      '10.2 B Trees',
      'New Matrix Chain Multiplication 720p HD',
    ];
    expect(orderLectures(items([...names].reverse())).map((x) => x.id)).toEqual(names);
  });
  it('restarts numbering inside mixed module names', () => {
    const names = [
      '01 Intro/01 Start',
      '01 Intro/02 End',
      'Module 2/01 Start',
      'Module 2/02 End',
      '03 Dynamic/01 Knapsack',
      '03 Dynamic/02 Matrix Chain',
      'Bonus/01 Start',
      'Bonus/02 End',
    ];
    expect(orderLectures(items([...names].reverse())).map((x) => x.id)).toEqual(names);
  });
  it.each([
    '01 Introduction',
    '02 - Time Complexity',
    '003_Sorting',
    'Lecture 01',
    'Lecture_02',
    'Lec-03',
    'L04',
    'Lesson 05',
    'Video 06',
    'Chapter 01',
    'Module 02',
    'Unit 03',
    'Week 04',
    'Part 05',
    '[01] Introduction',
    'Lesson\u200307',
  ])('accepts %s', (name) =>
    expect(lessonInfo(name).lessonNumber).toBe(String(Number(name.match(/\d+/)?.[0])))
  );
  it.each([
    'Python 3.12 Introduction',
    'IPv4 and IPv6',
    '8085 Microprocessor',
    'Windows 11',
    'TCP 3-Way Handshake',
    'OSI 7 Layers',
    '2-3 Trees',
    '0/1 Knapsack',
    'HTTP 2',
    'Matrix Chain Multiplication 1080p',
    '720p',
    '4K HD',
    'H265',
    '60fps',
    '2025-04-22',
    '60 MB',
    '08:30',
    '802.11 Wireless',
  ])('leaves %s unnumbered', (s) => expect(lessonInfo(s).lessonNumber).toBeNull());
  it('counts subsection-only groups when checking for gaps', () => {
    expect(
      learningOrder(items(['1', '2', '3.1', '4', '5', '1.1', '1.2', '1.3.1', '1.4', '1.5']))
        .possibleGaps
    ).toBe(0);
  });
  it('preserves hierarchical labels', () => {
    expect(lessonInfo('10.2 B Trees (1080P_HD).mp4')).toMatchObject({
      displayTitle: 'B Trees',
      lessonNumber: '10.2',
    });
    expect(
      ['Chapter 4 Lesson 2', 'Module 2 Video 03', 'Week 03 Lecture 04'].map(
        (s) => lessonInfo(s).lessonNumber
      )
    ).toEqual(['4.2', '2.3', '3.4']);
    const names = [
      '1',
      '1.1',
      '1.2',
      '1.10',
      '2',
      '2.1',
      '2.1.3',
      '9.1',
      '9.2',
      '10',
      '10.1',
      '10.2',
      '11',
      'Bonus',
    ];
    expect(orderLectures(items([...names].reverse())).map((x) => x.id)).toEqual(names);
  });
  it('keeps nested folders, duplicate numbers and local gaps distinct', () => {
    const paths = [
      '01/1/A',
      '01/2/1 Intro',
      '01/2/2 Topic',
      '01/2/2 Topic B',
      '01/2/4 Topic',
      '01/2/5 Topic',
      '01/2/Bonus',
      '02/1 Intro',
      '10/1 Intro',
    ];
    const result = learningOrder(items([...paths].reverse()));
    expect(result.items.map((v) => v.id)).toEqual(paths);
    expect(result.possibleGaps).toBe(1);
    expect(result.review).toBe(4);
  });
  it('moves by id with one-based bounds', () => {
    const ids = Array.from({ length: 77 }, (_, i) => String(i + 1));
    const moved = moveLesson(ids, '15', 3);
    expect(moved[2]).toBe('15');
    expect(ids[2]).toBe('3');
    for (const invalid of [0, 78, 1.1, NaN]) expect(() => moveLesson(ids, '1', invalid)).toThrow();
    expect(byIds(items(['A', 'B', 'C']), ['B', 'absent', 'B']).map((v) => v.id)).toEqual([
      'B',
      'A',
      'C',
    ]);
  });
});
describe('offline metadata', () => {
  it('maps UTF-8 BOM, escaped quotes, embedded lines and invalid positions', () => {
    const s = imported(
      '\uFEFFplaylist_position,video_title,duration\n2,"C, ""D""",01:01\n0,शुरू,00:01:02\n2,"x\ny",80\n-1,b,0\n,c,0'
    );
    expect(s.entries.map((e) => e.title)).toEqual(['शुरू', 'C, "D"', 'x\ny', 'b', 'c']);
    expect(s.warnings).toBe(3);
    expect(s.entries[0].duration).toBe(62);
    expect(seconds('10:66')).toBe(0);
  });
  it('maps nested source records and structured IDs without opening URLs', () => {
    const t = parseTable(
      'list.json',
      JSON.stringify({
        playlist: {
          title: 'Study',
          items: [
            { snippet: { position: 0, title: 'Intro', resourceId: { videoId: 'ABC_1234-xx' } } },
            null,
          ],
        },
      })
    );
    const s = sourceFrom(t, autoFields(t.headers));
    expect(s.name).toBe('Study');
    expect(s.entries[0].youtube).toBe('ABC_1234-xx');
    expect(s.entries).toHaveLength(2);
    expect(youtubeId('https://youtu.be/ABC_1234-xx?t=1')).toBe('ABC_1234-xx');
    expect(youtubeId('file:///C:/video')).toBe('');
  });
  it('supports manual mapping and stable file order', () => {
    const t = parseTable('x.json', '[{"topic":"Z","__proto__":{"x":1}},{"topic":"A"}]');
    const s = sourceFrom(t, { title: 'topic' });
    expect(s.fileOrder).toBe(true);
    expect(s.entries.map((e) => e.title)).toEqual(['Z', 'A']);
  });
  it('rejects malformed and unbounded input', () => {
    for (const [name, data] of [
      ['x.txt', 'test'],
      ['x.csv', 'title\n"oops'],
      ['x.csv', 'a,b\n1'],
      ['x.json', '{}'],
      ['x.json', '['],
      ['x.csv', 'title\n' + 't\n'.repeat(5001)],
    ])
      expect(() => parseTable(name, data)).toThrow();
    expect(() => imported('duration\n60')).toThrow();
  });
  it('resolves exact IDs, distinguishes technical numbers and reports collisions', () => {
    const s = imported(
      'title,video_url\nX,https://youtube.com/watch?v=ABCDEFGH123\n10.1 AVL Tree,\nPython 3.12,\nDuplicate,\nMissing,'
    );
    const local = items([
      'Y [ABCDEFGH123]',
      '10.1 AVL Tree(1080P_HD)',
      'Python 3.11',
      'Folder 1/Duplicate',
      'Folder 2/Duplicate',
    ]);
    const r = matchCourse(s, local);
    expect(r.map((e) => e.local)).toEqual([
      local[0].id,
      local[1].id,
      undefined,
      undefined,
      undefined,
    ]);
    expect(r[3].status).toBe('Conflict');
  });
  it('rejects duplicate claims and preserves prior verified choices', () => {
    const s = imported('title\nA\nA');
    const v = items(['A', 'B']);
    expect(matchCourse(s, v).every((x) => x.status === 'Conflict')).toBe(true);
    s.entries[0].local = 'B';
    s.entries[0].manual = true;
    expect(matchCourse(s, v).map((e) => e.local)).toEqual(['B', 'A']);
    s.entries[1].local = 'B';
    expect(() => validateSource(s, new Set(['B']))).toThrow();
  });
  it('requires independent evidence for similar titles', () => {
    const s = imported('title,duration\nDesign and analysis of red black search trees,600');
    const v = items(['New design and analysis of red black search trees']);
    expect(matchCourse(s, v)[0].local).toBe(v[0].id);
    v[0].duration = 200;
    expect(matchCourse(s, v)[0].status).toBe('Requires review');
  });
});
