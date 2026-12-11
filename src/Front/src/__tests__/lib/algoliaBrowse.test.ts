import { BROWSE_CACHE_TTL_MS, browseViaProxy, clearBrowseCache } from 'lib/algoliaBrowse';

const okResponse = (body: unknown) =>
  Promise.resolve({ ok: true, json: () => Promise.resolve(body) } as Response);

describe('browseViaProxy', () => {
  const fetchMock = jest.fn();
  const requests = [{ indexName: 'products', params: { query: '', facetFilters: ['a'] } }];

  beforeEach(() => {
    clearBrowseCache();
    fetchMock.mockReset();
    global.fetch = fetchMock;
    jest.useFakeTimers();
  });

  afterEach(() => jest.useRealTimers());

  it('shares one request between identical searches, including while it is in flight', async () => {
    fetchMock.mockReturnValue(okResponse({ results: ['r'] }));
    const fallback = jest.fn();

    const [first, second] = await Promise.all([
      browseViaProxy(requests, fallback),
      browseViaProxy(requests, fallback),
    ]);
    const third = await browseViaProxy(JSON.parse(JSON.stringify(requests)), fallback);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect([first, second, third]).toEqual([
      { results: ['r'] },
      { results: ['r'] },
      { results: ['r'] },
    ]);
    expect(fallback).not.toHaveBeenCalled();
  });

  it('asks again for a different search, or once the answer has expired', async () => {
    fetchMock.mockImplementation(() => okResponse({ results: [] }));

    await browseViaProxy(requests, jest.fn());
    await browseViaProxy([{ ...requests[0], params: { query: '' } }], jest.fn());
    expect(fetchMock).toHaveBeenCalledTimes(2);

    jest.advanceTimersByTime(BROWSE_CACHE_TTL_MS);
    await browseViaProxy(requests, jest.fn());
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('falls back to Algolia when the route fails', async () => {
    fetchMock.mockResolvedValue({ ok: false } as Response);
    const fallback = jest.fn().mockResolvedValue({ results: ['direct'] });

    await expect(browseViaProxy(requests, fallback)).resolves.toEqual({ results: ['direct'] });
  });

  it('keeps nothing from a search that failed both ways', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    const fallback = jest.fn().mockRejectedValue(new Error('algolia down'));

    await expect(browseViaProxy(requests, fallback)).rejects.toThrow('algolia down');

    fetchMock.mockReturnValue(okResponse({ results: ['r'] }));
    await expect(browseViaProxy(requests, jest.fn())).resolves.toEqual({ results: ['r'] });
  });
});
