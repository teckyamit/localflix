import { describe, it, expect } from 'vitest';
import { getTagStyles } from '../src/renderer/src/pages/Tags';

describe('Tags System Calculations and Filtering Suite', () => {
  // Mock intersection tag filter
  const filterByTags = (
    items: { title: string; tags?: { tag: { name: string } }[] }[],
    filters: string[]
  ) => {
    if (filters.length === 0) return [];
    return items.filter(item => 
      filters.every(filterName => 
        item.tags?.some(vt => vt.tag.name.toLowerCase() === filterName.toLowerCase())
      )
    );
  };

  it('should generate deterministic colors based on tag names', () => {
    const style1 = getTagStyles('React');
    const style2 = getTagStyles('React');
    const style3 = getTagStyles('Python');

    // Identical tag names should yield identical colors
    expect(style1).toEqual(style2);

    // Different tag names can yield different colors
    // (There could be collisions, but for 'React' and 'Python' they differ)
    expect(style1).not.toEqual(style3);
  });

  it('should filter items using intersection logic matching all selected tags', () => {
    const list = [
      {
        title: 'Video A',
        tags: [
          { tag: { name: 'Action' } },
          { tag: { name: 'Marvel' } }
        ]
      },
      {
        title: 'Video B',
        tags: [
          { tag: { name: 'Comedy' } },
          { tag: { name: 'Marvel' } }
        ]
      },
      {
        title: 'Video C',
        tags: [
          { tag: { name: 'Action' } }
        ]
      }
    ];

    // Filter by single tag
    const resultMarvel = filterByTags(list, ['Marvel']);
    expect(resultMarvel.map(r => r.title)).toEqual(['Video A', 'Video B']);

    // Filter by intersecting tags (must have Action AND Marvel)
    const resultActionMarvel = filterByTags(list, ['Action', 'Marvel']);
    expect(resultActionMarvel.map(r => r.title)).toEqual(['Video A']);

    // Filter by non-existent combinations
    const resultNone = filterByTags(list, ['Comedy', 'Action']);
    expect(resultNone.length).toBe(0);
  });
});
