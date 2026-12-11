/**
 * @jest-environment jsdom
 */
import { ONE_HOUR_MS, readBrowserCache, withBrowserCache } from 'lib/browserCache';

describe('withBrowserCache', () => {
  beforeEach(() => {
    localStorage.clear();
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-12-09T10:00:00Z'));
  });

  afterEach(() => jest.useRealTimers());

  it('fetches once and then serves the stored value until it expires', async () => {
    const fetcher = jest.fn().mockResolvedValue(['USD', 'GBP']);

    await expect(withBrowserCache('currencies', ONE_HOUR_MS, fetcher)).resolves.toEqual([
      'USD',
      'GBP',
    ]);
    await expect(withBrowserCache('currencies', ONE_HOUR_MS, fetcher)).resolves.toEqual([
      'USD',
      'GBP',
    ]);
    expect(fetcher).toHaveBeenCalledTimes(1);

    jest.advanceTimersByTime(ONE_HOUR_MS);
    await withBrowserCache('currencies', ONE_HOUR_MS, fetcher);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('does not store a result shouldStore rejects (e.g. an empty fallback)', async () => {
    const fetcher = jest.fn().mockResolvedValue([]);
    const shouldStore = (list: string[]) => list.length > 0;

    await withBrowserCache('channels', ONE_HOUR_MS, fetcher, shouldStore);
    await withBrowserCache('channels', ONE_HOUR_MS, fetcher, shouldStore);

    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(readBrowserCache('channels', ONE_HOUR_MS)).toBeUndefined();
  });

  it('propagates a fetch failure without caching it', async () => {
    const fetcher = jest.fn().mockRejectedValue(new Error('network'));

    await expect(withBrowserCache('currencies', ONE_HOUR_MS, fetcher)).rejects.toThrow('network');
    expect(readBrowserCache('currencies', ONE_HOUR_MS)).toBeUndefined();
  });
});
