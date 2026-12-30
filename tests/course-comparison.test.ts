import { describe, it, expect } from 'vitest';
import { matchCourse, watchUrl } from '../src/shared/course-match';
import {
  compareCourse,
  offlineOrder,
  exportComparison,
  snapshot,
  savedRows,
} from '../src/shared/course-report';
import {
  parseTable,
  sourceFrom,
  autoFields,
  validateSource,
  type Source,
} from '../src/shared/course-import';
const local = (names: string[]) =>
  names.map((title) => ({ id: title, title, filePath: 'folder/' + title + '.mp4', duration: 300 }));
const imported = (titles: string[]): Source => ({
  name: 'Sample',
  fileOrder: false,
  warnings: 0,
  entries: titles.map((title, i) => ({
    position: String(i + 1),
    title,
    youtube: '',
    duration: 300,
  })),
});
const compare = (titles: string[], names: string[], absent: string[] = []) => {
  const media = local(names);
  return compareCourse(matchCourse(imported(titles), media), offlineOrder(media, names, absent));
};
describe('effective offline positions', () => {
  it('ignores gaps and does not move an already ordered subset', () => {
    const { summary, details } = compare(
      ['Intro', 'Variables', 'Data', 'Types'],
      ['Intro', 'Types']
    );
    expect(summary).toMatchObject({
      sourceCoverage: 50,
      offlineCoverage: 100,
      matched: 2,
      correct: 2,
      moved: 0,
      missing: 2,
    });
    expect(details[3]).toMatchObject({ sourcePosition: '4', previous: 2, next: 2, movement: 0 });
  });
  it('compares actual positions in a misordered, filtered or partial collection', () => {
    const { details, summary } = compare(
      ['Introduction', 'Variables', 'Data Types', 'Operators'],
      ['Introduction', 'Data Types', 'Variables']
    );
    expect(summary).toMatchObject({ correct: 1, moved: 2, missing: 1, extra: 0 });
    expect(details.map((d) => [d.previous, d.next, d.movement])).toEqual([
      [1, 1, 0],
      [3, 2, -1],
      [2, 3, 1],
      [null, null, null],
    ]);
  });
  it('keeps unplayable files out of effective positions and appends extras naturally', () => {
    const r = compare(
      ['Alpha', 'Beta', 'Gamma'],
      ['Alpha', 'Beta', 'Gamma', '10 Extra', '2 Extra'],
      ['Beta']
    );
    expect(r.summary).toMatchObject({
      matched: 2,
      correct: 2,
      moved: 0,
      missing: 0,
      extra: 2,
      unavailable: 1,
    });
    expect(r.details.map((d) => d.next)).toEqual([1, null, 2, 3, 4]);
    expect(r.details.at(-1)?.localId).toBe('10 Extra');
  });
  it('handles invalid rows and empty input without dividing by zero', () => {
    expect(compare([], []).summary).toMatchObject({ sourceCoverage: 0, offlineCoverage: 0 });
    expect(compare(['', '[Private video]', 'Intro'], ['Intro']).summary).toMatchObject({
      invalid: 2,
      matched: 1,
      sourceCoverage: 100,
    });
  });
  it('separates competing claims and pending locals from missing and extra videos', () => {
    const result = compare(['Intro', 'Intro', 'Missing'], ['Intro', 'Extra']);
    expect(result.summary).toMatchObject({
      unresolved: 2,
      conflicts: 2,
      missing: 1,
      extra: 1,
      pending: 1,
      matched: 0,
    });
  });
  it('retains the completed comparison through a correction and sync without storing raw source twice', () => {
    const src = imported(['B', 'A', 'C']),
      media = local(['A', 'B']);
    src.entries = matchCourse(src, media);
    const report = snapshot('My course', media, src, {
      before: ['A', 'B'],
      unavailable: [],
      format: 'JSON',
    });
    const history = () => compareCourse(savedRows(src, report), report.offline);
    const result = history();
    expect(result.summary).toMatchObject({ moved: 2, missing: 1 });
    src.entries[0].local = undefined;
    src.entries[0].skip = true;
    src.entries = matchCourse(src, local(['A', 'B', 'C']));
    expect(history()).toEqual(result);
    expect(savedRows(src)[2].local).toBe('C');
    expect(savedRows(src)[0].status).toBe('Skipped');
    expect(report.links[0]).not.toHaveProperty('title');
  });
  it('rejects incomplete or repeated snapshots', () => {
    for (const before of [['A', 'A'], ['A'], ['X', 'B']])
      expect(() => offlineOrder(local(['A', 'B']), before, [])).toThrow();
  });
});
describe('comparison matching', () => {
  it('accepts a strong title with a different runtime and wrappers', () => {
    const s = imported(['#1 Python Tutorial for Beginners | Introduction to Python']);
    s.entries[0].duration = 512;
    for (const title of [
      '_1 Python Tutorial for Beginners _ Introduction to Python(720P_HD)',
      'python Tutorial for Beginners - introduction to python 1080p',
    ]) {
      expect(matchCourse(s, local([title]))[0].local).toBe(title);
    }
  });
  it('requires independent evidence when a numbered long topic was renumbered', () => {
    const s = imported(['#13 Tutorial for Beginners | Set up editor']);
    const v = local(['_17 Tutorial for Beginners _ Set up editor']);
    expect(matchCourse(s, v)[0].local).toBe(v[0].id);
    v[0].duration = 600;
    expect(matchCourse(s, v)[0].status).toBe('Requires review');
  });
  it('does not erase technical numbers or split titles into paths', () => {
    const s = imported(['0/1 Knapsack', 'Install Python 3.12', 'C++']);
    const r = matchCourse(s, local(['0_1 Knapsack', 'Install Python 3.11', 'C']));
    expect(r[0].local).toBe('0_1 Knapsack');
    expect(r.slice(1).every((e) => !e.local)).toBe(true);
  });
  it('does not double assign a repeated video ID', () => {
    const s = imported(['Intro', 'Extra']);
    for (const e of s.entries) e.youtube = 'Abc_1234567';
    const r = matchCourse(s, local(['Intro', 'Extra']));
    expect(r.map((e) => e.status)).toEqual(['Confident match', 'Conflict']);
  });
  it('persists review status and only valid candidate IDs', () => {
    const src = imported(['Duplicate']);
    src.entries = matchCourse(src, local(['1 Duplicate', '2 Duplicate']));
    const clean = validateSource(src, new Set(['1 Duplicate']));
    expect(savedRows(clean)[0]).toMatchObject({ status: 'Conflict', candidates: ['1 Duplicate'] });
  });
  it('preserves equivalent JSON and CSV metadata and constructs only known video links', () => {
    const src = (file: string, s: string) => {
      const t = parseTable(file, s);
      return sourceFrom(t, autoFields(t.headers));
    };
    expect(
      src('m.csv', 'title,video_id,position,duration\n"Title, one",Abc_1234567,1,05:00')
    ).toEqual(
      src(
        'm.json',
        '{"entries":[{"title":"Title, one","video_id":"Abc_1234567","position":1,"duration":300}]}'
      )
    );
    expect(watchUrl('Abc_1234567')).toBe('https://www.youtube.com/watch?v=Abc_1234567');
    for (const value of ['javascript:1', 'https://example.org', 'A123456789&', ''])
      expect(watchUrl(value)).toBe('');
  });
});
describe('safe exports', () => {
  const meta = {
    sourceName: 'Unicode पाठ',
    offlineName: 'Offline',
    format: 'CSV',
    view: 'Preview',
    importedAt: '',
  };
  it('escapes spreadsheet cells without corrupting JSON values', () => {
    const titles = ['=1+1', '  -23', '+5', '@example', '\t=2', '"Hi", पाठ'];
    const r = compare(titles, []);
    const csv = exportComparison('missing', meta, r);
    expect(csv).toContain('"""Hi"", पाठ"');
    for (const t of titles.slice(0, 5)) expect(csv).toContain('"' + "'" + t + '"');
    expect(JSON.parse(exportComparison('json', meta, r)).details).toEqual(r.details);
    expect(exportComparison('reordered', meta, r).trim().split('\n')).toHaveLength(1);
  });
  it('filters moved and missing rows independently', () => {
    const r = compare(['Missing', 'A', 'B'], ['B', 'A', 'Other']);
    expect(exportComparison('missing', meta, r).trim().split('\n')).toHaveLength(2);
    expect(exportComparison('reordered', meta, r).trim().split('\n')).toHaveLength(3);
    expect(exportComparison('csv', meta, r).trim().split('\n')).toHaveLength(5);
  });
});
