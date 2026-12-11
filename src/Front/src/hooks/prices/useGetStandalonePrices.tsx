import { useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CUSTOMER_PRICING_GROUP_MAP } from 'types/index';

import { QUERY_KEYS } from 'constants/index';
import { CurrencyCodes } from 'utils/index';
import { useUserSession } from 'providers/index';
import { StandalonePrice, StandalonePriceMapping } from 'types/index';
import { fetchAllStandalonePricePages } from './standalonePriceQueryHelpers';

interface Variables {
  skuList: string[];
  currencyCode: string;
  distributionChannelId?: string;
  enabled?: boolean;
}

const DEFINED_GROUPS = Object.values(CUSTOMER_PRICING_GROUP_MAP);

const STANDALONE_PRICE_STALE_TIME_MS = 5 * 60 * 1000;

/** Cents per SKU per customer-group key, for the groups outside CUSTOMER_PRICING_GROUP_MAP. */
export type OtherGroupPriceCents = Record<string, Record<string, number>>;

// `sku|group` pairs already sent to /api/client-log on this page. Every request returned the same
// rows again, so each one re-sent the same report — one serverless call per price request.
const reportedUnrecognizedRows = new Set<string>();

export default function useGetStandalonePrices({
  skuList,
  distributionChannelId,
  customCurrencyCode,
  enabled = true,
}: Pick<
  Variables & { customCurrencyCode?: CurrencyCodes },
  'skuList' | 'distributionChannelId' | 'customCurrencyCode' | 'enabled'
>) {
  const { currencyCode } = useUserSession();
  // 500 is commercetools' maximum page size. A SKU carries one price per customer group, so a batch
  // of N SKUs returns several times N rows and can still overflow one page.
  const limit = 500;
  // The currency actually requested belongs in the key: PaymentInformation asks for USD on a past-
  // due account, and keying that on the session currency mixed two currencies under one entry.
  const requestCurrencyCode = customCurrencyCode ?? currencyCode;
  const { data, isPending, isFetching, error, refetch } = useQuery<StandalonePrice[]>({
    queryKey: [QUERY_KEYS.STANDALONE_PRICE, distributionChannelId, requestCurrencyCode, ...skuList],
    queryFn: () =>
      fetchAllStandalonePricePages({
        skuList,
        currencyCode: requestCurrencyCode,
        distributionChannelId,
        limit,
      }),
    enabled: enabled && Boolean(skuList.length && skuList.every(Boolean) && distributionChannelId),
    refetchOnWindowFocus: false,
    retry: false,
    // For callers that run this query themselves (PaymentInformation): at the default of 0 every
    // mount re-requested the same price. StandalonePricesProvider is unaffected — it calls refetch()
    // explicitly for each batch, which ignores staleTime.
    staleTime: STANDALONE_PRICE_STALE_TIME_MS,
  });

  const { standalonePrices, otherGroupPriceCents, unrecognizedCustomerGroupPrices } =
    useMemo(() => {
      if (!data) {
        return {
          standalonePrices: undefined,
          otherGroupPriceCents: undefined,
          unrecognizedCustomerGroupPrices: [],
        };
      }

      const misses: { sku: string; customerGroupKey?: string }[] = [];
      // The request is not filtered by customer group, so it also returns other groups' rows —
      // notably an authorized buyer's company (negotiated) prices, whose group key is the account
      // id. They are kept here so useAuthorizedBuyerCompanyPricing can read them instead of
      // requesting the same SKUs, channel and currency a second time.
      const otherGroups: OtherGroupPriceCents = {};

      const prices = data.reduce((accum, price) => {
        const customerGroupKey = price.customerGroup?.key;

        if (!customerGroupKey || !DEFINED_GROUPS.includes(customerGroupKey)) {
          misses.push({ sku: price.sku, customerGroupKey });

          if (customerGroupKey && typeof price.value?.centAmount === 'number') {
            otherGroups[price.sku] = {
              ...otherGroups[price.sku],
              [customerGroupKey]: price.value.centAmount,
            };
          }
          return accum;
        }

        if (!accum[price.sku]) {
          accum[price.sku] = {};
        }

        return {
          ...accum,
          [price.sku]: {
            ...accum[price.sku],
            [customerGroupKey]: price,
          },
        };
      }, {} as StandalonePriceMapping);

      return {
        standalonePrices: prices,
        otherGroupPriceCents: otherGroups,
        unrecognizedCustomerGroupPrices: misses,
      };
    }, [data]);

  useEffect(() => {
    const unreported = unrecognizedCustomerGroupPrices.filter(({ sku, customerGroupKey }) => {
      const key = `${sku}|${customerGroupKey ?? ''}`;
      if (reportedUnrecognizedRows.has(key)) {
        return false;
      }
      reportedUnrecognizedRows.add(key);
      return true;
    });

    if (!unreported.length) {
      return;
    }

    console.warn(
      '[STANDALONE-PRICE] Price row(s) with an unrecognized/missing customer group',
      unreported
    );

    void fetch('/api/client-log', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({
        event: 'standalone_price_unrecognized_customer_group',
        level: 'warn',
        payload: { prices: unreported },
      }),
    }).catch((err) => {
      console.warn('[STANDALONE-PRICE] Failed to send client log', err);
    });
  }, [unrecognizedCustomerGroupPrices]);

  const isGettingStandalonePrices = useMemo(
    () => (enabled ? isPending : isFetching),
    [enabled, isPending, isFetching]
  );

  return {
    refetch,
    standalonePrices,
    otherGroupPriceCents,
    standalonePricesError: error,
    isGettingStandalonePrices,
  };
}
