/**
 * Sends an empty-query ("browse") Algolia search through /api/algolia/browse, sharing answers.
 *
 * The search UIs (SearchWrapper, ChapterFinder) route browse searches through that API route. Unlike
 * Algolia's own client, which caches responses in memory, the route had no cache, so InstantSearch
 * re-issuing an identical request (remounts, returning to a filter state, back/forward) was another
 * serverless call each time. Identical requests now share one response — also while it is in
 * flight — for BROWSE_CACHE_TTL_MS.
 *
 * Results are the same for every visitor (public index data), so sharing them is safe.
 */

export const BROWSE_CACHE_TTL_MS = 2 * 60 * 1000;
const MAX_ENTRIES = 50;

const cache = new Map<string, { storedAt: number; response: Promise<unknown> }>();

export const browseViaProxy = <T>(requests: unknown, fallback: () => Promise<T>): Promise<T> => {
  const key = JSON.stringify(requests);
  const now = Date.now();
  const cached = cache.get(key);

  if (cached && now - cached.storedAt < BROWSE_CACHE_TTL_MS) {
    return cached.response as Promise<T>;
  }

  // Same fallback as before: Algolia directly when the route fails or answers with an error.
  const response: Promise<T> = fetch('/api/algolia/browse', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ requests }),
  })
    .then((res) => (res.ok ? (res.json() as Promise<T>) : fallback()))
    .catch(() => fallback());

  cache.delete(key);
  cache.set(key, { storedAt: now, response });
  // Nothing is kept from a request that failed both ways; the next search asks again.
  response.catch(() => cache.delete(key));

  if (cache.size > MAX_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) {
      cache.delete(oldestKey);
    }
  }

  return response;
};

/** Test helper. */
export const clearBrowseCache = () => cache.clear();
