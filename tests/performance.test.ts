import { describe, it, expect } from 'vitest';

describe('Virtual Scrolling & Catalog Index Ranges Calculations', () => {
  const getVisibleIndexBounds = (
    totalItems: number,
    scrollTop: number,
    itemHeight: number,
    containerHeight: number,
    buffer = 5
  ) => {
    const startIndex = Math.max(0, Math.floor(scrollTop / itemHeight) - buffer);
    const endIndex = Math.min(totalItems, Math.ceil((scrollTop + containerHeight) / itemHeight) + buffer);
    return { startIndex, endIndex };
  };

  it('should calculate valid slice indices for scroll positions', () => {
    // 100,000 files in library catalog
    const totalFilesCount = 100000;
    const itemHeight = 50;
    const containerHeight = 500;

    // Viewport at top (scrollTop = 0)
    const boundsTop = getVisibleIndexBounds(totalFilesCount, 0, itemHeight, containerHeight, 5);
    expect(boundsTop.startIndex).toBe(0);
    expect(boundsTop.endIndex).toBe(15); // (500/50) + 5 buffer = 15 items

    // Viewport scrolled down (scrollTop = 5000)
    const boundsMiddle = getVisibleIndexBounds(totalFilesCount, 5000, itemHeight, containerHeight, 5);
    expect(boundsMiddle.startIndex).toBe(95); // (5000/50) - 5 buffer = 95
    expect(boundsMiddle.endIndex).toBe(115); // (5500/50) + 5 buffer = 115
    expect(boundsMiddle.endIndex - boundsMiddle.startIndex).toBe(20);
  });
});
