import { fetchAllStandalonePricePages } from './standalonePriceQueryHelpers';

/**
 * Batches per-SKU company-price lookups into one standalone-price request.
 *
 * useAuthorizedBuyerCompanyPricing caches each SKU's company price under its own react-query key,
 * so every reader of a SKU (its B2B PLP row, SearchWrapper's list-level map) shares one entry. The
 * queryFn of each entry calls `loadCompanyPrice`, which waits one frame for the other SKUs mounted
 * alongside it and then requests them together — instead of one request per row plus a re-request
 * of the whole list every time it grew.
 */

export type CompanyPriceScope = {
  accountId: string;
  currencyCode: string;
  channelId: string;
};

type Waiter = { resolve: (cents: number | null) => void; reject: (error: unknown) => void };

type Batch = { scope: CompanyPriceScope; waiters: Map<string, Waiter[]> };

// Long enough to collect the SKUs queued by one render commit (and the list-level reader that
// follows it), short enough not to be noticed.
const BATCH_WINDOW_MS = 16;

// Matches StandalonePricesProvider's PRICING_FETCH_BATCH_SIZE: keeps the `sku in (…)` predicate
// to a size commercetools accepts.
const MAX_SKUS_PER_REQUEST = 250;

const LIMIT = 500;

const pending = new Map<string, Batch>();

const scopeKey = ({ accountId, currencyCode, channelId }: CompanyPriceScope) =>
  `${accountId}|${currencyCode}|${channelId}`;

const chunk = <T>(items: T[], size: number) =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, i) =>
    items.slice(i * size, i * size + size)
  );

const flush = async (key: string) => {
  const batch = pending.get(key);
  pending.delete(key);
  if (!batch) {
    return;
  }

  const { scope, waiters } = batch;

  await Promise.all(
    chunk([...waiters.keys()], MAX_SKUS_PER_REQUEST).map(async (skus) => {
      try {
        const prices = await fetchAllStandalonePricePages({
          skuList: skus,
          currencyCode: scope.currencyCode,
          distributionChannelId: scope.channelId,
          customerGroupKey: scope.accountId,
          limit: LIMIT,
        });

        const centsBySku = new Map<string, number>();
        prices.forEach((price) => {
          if (typeof price.value?.centAmount === 'number') {
            centsBySku.set(price.sku, price.value.centAmount);
          }
        });

        // A SKU without a company price resolves to null ("none"), so it is cached as answered.
        skus.forEach((sku) =>
          waiters.get(sku)?.forEach(({ resolve }) => resolve(centsBySku.get(sku) ?? null))
        );
      } catch (error) {
        skus.forEach((sku) => waiters.get(sku)?.forEach(({ reject }) => reject(error)));
      }
    })
  );
};

/** Resolves to the SKU's company price in cents, or null when it has none. */
export const loadCompanyPrice = (scope: CompanyPriceScope, sku: string): Promise<number | null> =>
  new Promise((resolve, reject) => {
    const key = scopeKey(scope);
    let batch = pending.get(key);

    if (!batch) {
      batch = { scope, waiters: new Map() };
      pending.set(key, batch);
      setTimeout(() => void flush(key), BATCH_WINDOW_MS);
    }

    const waiters = batch.waiters.get(sku) ?? [];
    waiters.push({ resolve, reject });
    batch.waiters.set(sku, waiters);
  });
