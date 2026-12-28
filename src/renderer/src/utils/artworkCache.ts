import { useCallback, useEffect, useRef, useState } from 'react';
import { onLibraryInvalidated } from '../stores/useMediaStore';
import { getFormattedMediaUrl } from '../components/common/MediaArtwork';

export type ArtRole = 'default' | 'hero' | 'landscape' | 'poster' | 'episode' | 'playlist' | 'cover';
export type ArtPriority = 'hero' | 'next' | 'prev' | 'high' | 'low';

export interface ArtState {
  status: 'loading' | 'ready' | 'fallback';
  src: string | null;
}

const MAX_RESOLVED_CACHE_ENTRIES = 250;
const MAX_FAILED_CACHE_ENTRIES = 600;

/** Simple bounded insertion-order LRU map to prevent unbounded renderer memory growth. */
class BoundedLruMap<K, V> {
  private map = new Map<K, V>();
  constructor(private readonly maxSize: number) {}

  get(key: K): V | undefined {
    const val = this.map.get(key);
    if (val === undefined) return undefined;
    // Refresh recency
    this.map.delete(key);
    this.map.set(key, val);
    return val;
  }

  set(key: K, value: V): void {
    if (this.map.has(key)) {
      this.map.delete(key);
    } else if (this.map.size >= this.maxSize) {
      const oldest = this.map.keys().next().value;
      if (oldest !== undefined) this.map.delete(oldest);
    }
    this.map.set(key, value);
  }

  delete(key: K): void {
    this.map.delete(key);
  }

  clear(): void {
    this.map.clear();
  }

  get size(): number {
    return this.map.size;
  }
}

class BoundedLruSet<K> {
  private map = new Map<K, true>();
  constructor(private readonly maxSize: number) {}

  has(key: K): boolean {
    if (!this.map.has(key)) return false;
    this.map.delete(key);
    this.map.set(key, true);
    return true;
  }

  add(key: K): void {
    if (this.map.has(key)) {
      this.map.delete(key);
    } else if (this.map.size >= this.maxSize) {
      const oldest = this.map.keys().next().value;
      if (oldest !== undefined) this.map.delete(oldest);
    }
    this.map.set(key, true);
  }

  clear(): void {
    this.map.clear();
  }

  get size(): number {
    return this.map.size;
  }
}

const resolvedArt = new BoundedLruMap<string, string>(MAX_RESOLVED_CACHE_ENTRIES);
const failedArt = new BoundedLruSet<string>(MAX_FAILED_CACHE_ENTRIES);
const inFlightArt = new Map<string, Promise<string | null>>();

export function resetArtworkCache(): void {
  resolvedArt.clear();
  failedArt.clear();
  inFlightArt.clear();
}

export function getArtworkCacheStats(): { resolved: number; failed: number; inFlight: number } {
  return {
    resolved: resolvedArt.size,
    failed: failedArt.size,
    inFlight: inFlightArt.size,
  };
}

onLibraryInvalidated(resetArtworkCache);

export function buildArtworkCacheKey(profileId: string | undefined, id: string, role: ArtRole): string {
  return `${profileId || ''}:${id}:${role}`;
}

export function resolveArtworkPath(
  profileId: string | undefined,
  id: string,
  filePath: string,
  role: ArtRole,
  priority: ArtPriority
): Promise<string | null> {
  const key = buildArtworkCacheKey(profileId, id, role);
  const existing = resolvedArt.get(key);
  if (existing) return Promise.resolve(existing);
  if (failedArt.has(key)) return Promise.resolve(null);
  const inflight = inFlightArt.get(key);
  if (inflight) return inflight;

  const promise = (async () => {
    try {
      const local = await window.api?.localArt?.(id, role).catch(() => null);
      if (local) {
        resolvedArt.set(key, local);
        return local;
      }
      const generated = await window.api
        ?.getThumbnail?.(id, filePath, role, priority)
        .catch(() => null);
      if (generated) {
        resolvedArt.set(key, generated);
        return generated;
      }
      failedArt.add(key);
      return null;
    } finally {
      inFlightArt.delete(key);
    }
  })();
  inFlightArt.set(key, promise);
  return promise;
}

export interface UseLazyArtworkOptions {
  profileId?: string;
  id: string;
  filePath: string;
  role: ArtRole;
  priority?: ArtPriority;
  eager?: boolean;
  unavailable?: boolean;
  revision?: number;
  rootMargin?: string;
}

/**
 * Shared single-source-of-truth lazy artwork hook with bounded LRU cache,
 * in-flight deduplication, IntersectionObserver gating, and one-shot error retry.
 */
export function useLazyArtwork<T extends HTMLElement = HTMLElement>({
  profileId,
  id,
  filePath,
  role,
  priority,
  eager = false,
  unavailable = false,
  revision = 0,
  rootMargin = '64px',
}: UseLazyArtworkOptions) {
  const effectivePriority: ArtPriority = priority ?? (eager ? 'hero' : 'high');
  const cacheKey = buildArtworkCacheKey(profileId, id, role);
  const ref = useRef<T | null>(null);
  const retriedRef = useRef('');

  const [state, setState] = useState<ArtState>(() => {
    if (unavailable || !id) return { status: 'fallback', src: null };
    const cached = resolvedArt.get(cacheKey);
    if (cached) return { status: 'ready', src: getFormattedMediaUrl(cached) };
    if (failedArt.has(cacheKey)) return { status: 'fallback', src: null };
    return { status: 'loading', src: null };
  });

  useEffect(() => {
    retriedRef.current = '';
    if (unavailable || !id) {
      setState({ status: 'fallback', src: null });
      return;
    }
    const cached = resolvedArt.get(cacheKey);
    if (cached) {
      setState({ status: 'ready', src: getFormattedMediaUrl(cached) });
      return;
    }
    if (failedArt.has(cacheKey)) {
      setState({ status: 'fallback', src: null });
      return;
    }
    setState({ status: 'loading', src: null });

    let active = true;
    const load = () => {
      void resolveArtworkPath(profileId, id, filePath, role, effectivePriority).then(
        (resolvedPath) => {
          if (!active) return;
          const url = getFormattedMediaUrl(resolvedPath);
          if (url) setState({ status: 'ready', src: url });
          else setState({ status: 'fallback', src: null });
        }
      );
    };

    if (eager || effectivePriority === 'hero' || effectivePriority === 'next' || effectivePriority === 'prev') {
      load();
      return () => {
        active = false;
      };
    }

    const node = ref.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      load();
      return () => {
        active = false;
      };
    }

    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          io.disconnect();
          load();
        }
      },
      { rootMargin }
    );
    io.observe(node);
    return () => {
      active = false;
      io.disconnect();
    };
  }, [cacheKey, profileId, id, filePath, role, effectivePriority, eager, unavailable, revision, rootMargin]);

  const handleError = useCallback(() => {
    resolvedArt.delete(cacheKey);
    if (!unavailable && id && retriedRef.current !== cacheKey) {
      retriedRef.current = cacheKey;
      setState({ status: 'loading', src: null });
      void window.api
        ?.getThumbnail?.(id, filePath, role, 'high')
        .then((nextPath) => {
          const nextUrl = getFormattedMediaUrl(nextPath);
          if (nextUrl && nextPath) {
            resolvedArt.set(cacheKey, nextPath);
            setState({ status: 'ready', src: nextUrl });
          } else {
            failedArt.add(cacheKey);
            setState({ status: 'fallback', src: null });
          }
        })
        .catch(() => {
          failedArt.add(cacheKey);
          setState({ status: 'fallback', src: null });
        });
    } else {
      failedArt.add(cacheKey);
      setState({ status: 'fallback', src: null });
    }
  }, [cacheKey, unavailable, id, filePath, role]);

  return { ref, state, handleError };
}

export { BoundedLruMap, BoundedLruSet };
