import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/renderer/src/components/common/MediaArtwork', () => ({
  getFormattedMediaUrl: (p?: string | null) => (p ? `media://artwork/?path=${encodeURIComponent(p)}` : null),
}));

import {
  BoundedLruMap,
  BoundedLruSet,
  buildArtworkCacheKey,
} from '../src/renderer/src/utils/artworkCache';

describe('artworkCache bounds and isolation', () => {
  it('evicts least-recently-used resolved entries when capacity is exceeded', () => {
    const cache = new BoundedLruMap<string, string>(3);
    cache.set('a', '1');
    cache.set('b', '2');
    cache.set('c', '3');
    // Touch 'a' so 'b' becomes least-recently-used
    expect(cache.get('a')).toBe('1');
    cache.set('d', '4');
    expect(cache.size).toBe(3);
    expect(cache.get('b')).toBeUndefined();
    expect(cache.get('a')).toBe('1');
    expect(cache.get('c')).toBe('3');
    expect(cache.get('d')).toBe('4');
  });

  it('evicts oldest failed entries when capacity is exceeded', () => {
    const set = new BoundedLruSet<string>(2);
    set.add('x');
    set.add('y');
    expect(set.has('x')).toBe(true);
    set.add('z');
    expect(set.size).toBe(2);
    expect(set.has('y')).toBe(false);
    expect(set.has('x')).toBe(true);
    expect(set.has('z')).toBe(true);
  });

  it('scopes cache keys by profileId, videoId, and role', () => {
    expect(buildArtworkCacheKey('study', 'v1', 'cover')).not.toBe(
      buildArtworkCacheKey('ent', 'v1', 'cover')
    );
    expect(buildArtworkCacheKey('ent', 'v1', 'hero')).not.toBe(
      buildArtworkCacheKey('ent', 'v1', 'poster')
    );
  });
});
