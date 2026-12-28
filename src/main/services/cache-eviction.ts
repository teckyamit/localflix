import { AdaptiveHardwareEngine } from './pipeline/adaptive-hardware';

export class CacheEvictionManager<K, V> {
  private cache = new Map<K, V>();
  private maxEntries: number;

  constructor(customMaxEntries?: number) {
    this.maxEntries = customMaxEntries || AdaptiveHardwareEngine.getInstance().getConfig().cacheMaxEntries;
  }

  public get(key: K): V | undefined {
    const value = this.cache.get(key);
    if (value !== undefined) {
      // Refresh key access order (LRU)
      this.cache.delete(key);
      this.cache.set(key, value);
    }
    return value;
  }

  public set(key: K, value: V): void {
    if (this.cache.has(key)) {
      this.cache.delete(key);
    } else if (this.cache.size >= this.maxEntries) {
      // Evict oldest entry (first item in iterator)
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey !== undefined) {
        this.cache.delete(oldestKey);
      }
    }
    this.cache.set(key, value);
  }

  public has(key: K): boolean {
    return this.cache.has(key);
  }

  public clear(): void {
    this.cache.clear();
  }

  public size(): number {
    return this.cache.size;
  }
}
