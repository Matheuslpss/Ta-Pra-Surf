// Small localStorage cache with an expiration time.
// If localStorage isn't available (private mode, full quota) the app still
// works, it just doesn't cache anything.

interface CacheEntry<T> {
  savedAt: number;
  value: T;
}

export function readCache<T>(key: string, ttlMs: number): CacheEntry<T> | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const entry = JSON.parse(raw) as CacheEntry<T>;
    if (Date.now() - entry.savedAt > ttlMs) return null;
    return entry;
  } catch {
    return null;
  }
}

/** Saves the value and returns the timestamp it was saved with. */
export function writeCache<T>(key: string, value: T): number {
  const savedAt = Date.now();
  try {
    localStorage.setItem(key, JSON.stringify({ savedAt, value }));
  } catch {
    // no cache, no problem
  }
  return savedAt;
}
