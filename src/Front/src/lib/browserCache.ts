/**
 * A small localStorage cache for reference data that is the same for every shopper and changes
 * rarely (currencies, distribution channels, Sitecore-managed labels).
 *
 * react-query's cache lives in memory, so every full page load used to re-fetch this data. Reading
 * it from here inside the queryFn (not as `initialData`) keeps the server render and the first
 * client render identical, so there is no hydration mismatch; the queryFn simply resolves without a
 * network round trip when a fresh entry exists.
 *
 * Never store anything user-specific here: localStorage outlives the session and is shared by every
 * tab and every account used on this browser.
 */

const PREFIX = 'isc2:cache:';
// Bump to invalidate every entry written by an older deploy (e.g. when a payload's shape changes).
const VERSION = 1;

export const ONE_HOUR_MS = 60 * 60 * 1000;

type Entry<T> = { version: number; storedAt: number; data: T };

const storage = (): Storage | undefined => {
  try {
    return typeof window === 'undefined' ? undefined : window.localStorage;
  } catch {
    // Access can throw (e.g. storage disabled by the browser's privacy settings).
    return undefined;
  }
};

export const readBrowserCache = <T>(key: string, maxAgeMs: number): T | undefined => {
  try {
    const raw = storage()?.getItem(PREFIX + key);
    if (!raw) {
      return undefined;
    }

    const entry = JSON.parse(raw) as Entry<T>;
    const isFresh = Date.now() - entry.storedAt < maxAgeMs;

    return entry.version === VERSION && isFresh ? entry.data : undefined;
  } catch {
    return undefined;
  }
};

export const writeBrowserCache = <T>(key: string, data: T) => {
  try {
    const entry: Entry<T> = { version: VERSION, storedAt: Date.now(), data };
    storage()?.setItem(PREFIX + key, JSON.stringify(entry));
  } catch {
    // Quota exceeded or storage unavailable: caching is an optimisation, never a requirement.
  }
};

/**
 * Returns the cached value when fresh; otherwise calls `fetcher` and caches its result if
 * `shouldStore` accepts it (use it to keep fallbacks/empty error results out of the cache).
 */
export const withBrowserCache = async <T>(
  key: string,
  maxAgeMs: number,
  fetcher: () => Promise<T>,
  shouldStore: (data: T) => boolean = () => true
): Promise<T> => {
  const cached = readBrowserCache<T>(key, maxAgeMs);
  if (cached !== undefined) {
    return cached;
  }

  const data = await fetcher();
  if (shouldStore(data)) {
    writeBrowserCache(key, data);
  }

  return data;
};
