import { loadCompanyPrice } from 'hooks/prices/companyPriceBatcher';
import { fetchAllStandalonePricePages } from 'hooks/prices/standalonePriceQueryHelpers';

jest.mock('hooks/prices/standalonePriceQueryHelpers', () => ({
  fetchAllStandalonePricePages: jest.fn(),
}));

const mockFetch = fetchAllStandalonePricePages as jest.MockedFunction<
  typeof fetchAllStandalonePricePages
>;

const scope = { accountId: 'acct-1', currencyCode: 'USD', channelId: 'ch-1' };
const priceRow = (sku: string, centAmount: number) =>
  ({ sku, value: { centAmount } } as unknown as Awaited<
    ReturnType<typeof fetchAllStandalonePricePages>
  >[number]);

describe('companyPriceBatcher', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('requests SKUs queued within one window together, once each', async () => {
    mockFetch.mockResolvedValue([priceRow('A', 1000), priceRow('B', 2000)]);

    const results = Promise.all([
      loadCompanyPrice(scope, 'A'),
      loadCompanyPrice(scope, 'B'),
      loadCompanyPrice(scope, 'A'),
      loadCompanyPrice(scope, 'C'),
    ]);
    await jest.runAllTimersAsync();

    await expect(results).resolves.toEqual([1000, 2000, 1000, null]);
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(mockFetch).toHaveBeenCalledWith(
      expect.objectContaining({
        skuList: ['A', 'B', 'C'],
        customerGroupKey: 'acct-1',
        currencyCode: 'USD',
        distributionChannelId: 'ch-1',
      })
    );
  });

  it('keeps different accounts, currencies and channels in separate requests', async () => {
    mockFetch.mockResolvedValue([]);

    const results = Promise.all([
      loadCompanyPrice(scope, 'A'),
      loadCompanyPrice({ ...scope, currencyCode: 'GBP' }, 'A'),
    ]);
    await jest.runAllTimersAsync();
    await results;

    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it('splits more than 250 SKUs into several requests', async () => {
    mockFetch.mockResolvedValue([]);
    const skus = Array.from({ length: 251 }, (_, i) => `SKU-${i}`);

    const results = Promise.all(skus.map((sku) => loadCompanyPrice(scope, sku)));
    await jest.runAllTimersAsync();
    await results;

    expect(mockFetch).toHaveBeenCalledTimes(2);
    expect(mockFetch.mock.calls[0][0].skuList).toHaveLength(250);
    expect(mockFetch.mock.calls[1][0].skuList).toHaveLength(1);
  });

  it('rejects every waiter of a failed request', async () => {
    mockFetch.mockRejectedValue(new Error('boom'));

    const a = loadCompanyPrice(scope, 'A');
    const b = loadCompanyPrice(scope, 'B');
    const settled = Promise.allSettled([a, b]);
    await jest.runAllTimersAsync();

    expect((await settled).map(({ status }) => status)).toEqual(['rejected', 'rejected']);
  });
});
