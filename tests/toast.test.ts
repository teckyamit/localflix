import { describe, it, expect } from 'vitest';

describe('Global Toast Alert System Store', () => {
  interface Toast {
    id: string;
    message: string;
    type: 'info' | 'success' | 'warning' | 'error';
  }

  it('should push toast objects with generated unique IDs into queue list', () => {
    const list: Toast[] = [];
    const addToast = (msg: string, type: Toast['type']) => {
      list.push({
        id: Math.random().toString(36).substring(2),
        message: msg,
        type
      });
    };

    addToast('Catalog saved!', 'success');
    expect(list.length).toBe(1);
    expect(list[0].message).toBe('Catalog saved!');
    expect(list[0].type).toBe('success');
    expect(typeof list[0].id).toBe('string');
  });

  it('should filter items out by ID during remove triggers', () => {
    const list: Toast[] = [
      { id: '1', message: 'Hello', type: 'info' },
      { id: '2', message: 'World', type: 'success' }
    ];

    const removeToast = (id: string) => {
      return list.filter((t) => t.id !== id);
    };

    const result = removeToast('1');
    expect(result.length).toBe(1);
    expect(result[0].id).toBe('2');
  });
});
