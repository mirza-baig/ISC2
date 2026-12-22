import { fetchAllStandalonePricePages } from './standalonePriceQueryHelpers';

export type CompanyPriceScope = {
  accountId: string;
  currencyCode: string;
  channelId: string;
};

type Waiter = { resolve: (cents: number | null) => void; reject: (error: unknown) => void };

type Batch = { scope: CompanyPriceScope; waiters: Map<string, Waiter[]> };

const BATCH_WINDOW_MS = 16;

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

        skus.forEach((sku) =>
          waiters.get(sku)?.forEach(({ resolve }) => resolve(centsBySku.get(sku) ?? null))
        );
      } catch (error) {
        skus.forEach((sku) => waiters.get(sku)?.forEach(({ reject }) => reject(error)));
      }
    })
  );
};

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
