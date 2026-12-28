import { expect, it, vi } from 'vitest';
import { byteRange } from '../src/main/server';
vi.mock('../src/main/db', () => ({ prisma: {} }));
it.each([
  ['bytes=0-9', 0, 9],
  ['bytes=-4', 96, 99],
  ['bytes=80-', 80, 99],
  ['bytes=93-200', 93, 99],
])('handles %s', (value, start, end) => {
  expect(byteRange(value, 100)).toEqual({ start, end });
});
it.each(['bytes=-', 'bytes=80-2', 'bytes=100-', 'bytes=0-2,4-8', 'bytes=-0', 'other=3-4'])(
  'rejects invalid range %s',
  (value) => {
    expect(byteRange(value, 100)).toBeNull();
  }
);
it('handles offsets above 4GiB without truncating', () => {
  expect(byteRange('bytes=5000000000-', 6000000000)).toEqual({
    start: 5000000000,
    end: 5999999999,
  });
});
