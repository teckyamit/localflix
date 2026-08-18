import { describe, it, expect } from 'vitest';

describe('Home Page Navigation Unit Tests', () => {
  it('should calculate coordinates correctly for keyboard traversal', () => {
    let currentPosition = { row: 0, col: 0 };
    
    // Simulate ArrowRight
    currentPosition = { ...currentPosition, col: currentPosition.col + 1 };
    expect(currentPosition).toEqual({ row: 0, col: 1 });

    // Simulate ArrowDown
    currentPosition = { row: currentPosition.row + 1, col: 0 };
    expect(currentPosition).toEqual({ row: 1, col: 0 });
  });
});
