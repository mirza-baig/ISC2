const PREFIX = 'isc2:cache:';
const VERSION = 1;

export const ONE_HOUR_MS = 60 * 60 * 1000;

type Entry<T> = { version: number; storedAt: number; data: T };

const storage = (): Storage | undefined => {
  try {
    return typeof window === 'undefined' ? undefined : window.localStorage;
  } catch {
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
  } catch {}
};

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
