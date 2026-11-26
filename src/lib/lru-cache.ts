interface CacheEntry<V> {
  value: V;
  expiresAt: number;
}

/**
 * Bounded in-memory LRU cache with per-entry TTL.
 * Uses JavaScript Map insertion order for O(1) get/set/eviction.
 */
export class LruCache<K, V> {
  private readonly store = new Map<K, CacheEntry<V>>();
  private readonly maxEntries: number;
  private readonly defaultTtlMs: number;

  constructor(options: { maxEntries: number; defaultTtlMs: number }) {
    this.maxEntries = options.maxEntries;
    this.defaultTtlMs = options.defaultTtlMs;
  }

  get(key: K): V | undefined {
    const entry = this.store.get(key);
    if (!entry) {
      return undefined;
    }

    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return undefined;
    }

    // Refresh key recency
    this.store.delete(key);
    this.store.set(key, entry);
    return entry.value;
  }

  set(key: K, value: V, ttlMs = this.defaultTtlMs): void {
    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }

    this.store.set(key, {
      value,
      expiresAt: Date.now() + ttlMs,
    });
  }

  has(key: K): boolean {
    return this.get(key) !== undefined;
  }

  delete(key: K): boolean {
    return this.store.delete(key);
  }

  clear(): void {
    this.store.clear();
  }

  get size(): number {
    return this.store.size;
  }
}

/**
 * Deduplicates concurrent in-flight promises for identical cache keys so
 * bursts of requests hit the upstream PokéAPI only once.
 */
export class AsyncCache<V> {
  private readonly cache: LruCache<string, V>;
  private readonly inFlight = new Map<string, Promise<V>>();

  constructor(options: { maxEntries: number; defaultTtlMs: number }) {
    this.cache = new LruCache<string, V>(options);
  }

  async getOrLoad(key: string, loader: () => Promise<V>, ttlMs?: number): Promise<V> {
    const cached = this.cache.get(key);
    if (cached !== undefined) {
      return cached;
    }

    const pending = this.inFlight.get(key);
    if (pending) {
      return pending;
    }

    const promise = loader()
      .then((value) => {
        this.cache.set(key, value, ttlMs);
        return value;
      })
      .finally(() => {
        this.inFlight.delete(key);
      });

    this.inFlight.set(key, promise);
    return promise;
  }

  get(key: string): V | undefined {
    return this.cache.get(key);
  }

  set(key: string, value: V, ttlMs?: number): void {
    this.cache.set(key, value, ttlMs);
  }

  clear(): void {
    this.cache.clear();
    this.inFlight.clear();
  }
}
