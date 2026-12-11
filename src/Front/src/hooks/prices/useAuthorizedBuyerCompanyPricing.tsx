import { useCallback, useEffect, useMemo } from 'react';
import { useQueries, type UseQueryResult } from '@tanstack/react-query';

import { QUERY_KEYS } from 'constants/index';
import { useStandalonePrices, useUserSession } from 'providers/index';
import { decodeAuthorizedBuyerPricingVoucher } from 'lib/authorizedBuyer';
import { CT_DEFAULT_TIER } from 'types/pricing';

import useAuthorizedBuyerPricingVoucher from '../cart/useAuthorizedBuyerPricingVoucher';
import useGetDistributionChannel from './useGetDistributionChannel';
import { loadCompanyPrice } from './companyPriceBatcher';

interface UseAuthorizedBuyerCompanyPricingResult {
  companyPriceCentsBySku: Map<string, number>;
  isGettingCompanyPrices: boolean;
}

// Company (negotiated) prices change far less often than a browsing session lasts; the catalogue
// prices next to them are kept for the whole session by StandalonePricesProvider.
const COMPANY_PRICE_STALE_TIME_MS = 5 * 60 * 1000;

const EMPTY_PRICES = new Map<string, number>();

/**
 * Company prices for `skuList`.
 *
 * Normally read from StandalonePricesProvider, with no request of its own: a company price is a
 * standalone price whose customer group is the account, and the provider's catalogue request (not
 * filtered by group) already returns those rows whenever it prices the same channel — the base
 * tier for an authorized buyer. Requesting them again duplicated that request SKU for SKU.
 *
 * Only when the provider prices another channel does it fall back to its own requests: one
 * react-query entry per SKU (see companyPriceBatcher), so every B2B PLP row and SearchWrapper's
 * list-level map share them and the SKUs to fetch go out together.
 */
export default function useAuthorizedBuyerCompanyPricing(
  skuList: string[]
): UseAuthorizedBuyerCompanyPricingResult {
  const { voucher } = useAuthorizedBuyerPricingVoucher();
  const accountId = decodeAuthorizedBuyerPricingVoucher(voucher)?.accountId;

  const { currencyCode } = useUserSession();
  const { distributionChannel, distributionChannels } = useGetDistributionChannel();
  const channelId =
    distributionChannels?.find(({ key }) => key === CT_DEFAULT_TIER)?.id ?? distributionChannel?.id;

  const enabled = Boolean(accountId && channelId);

  const skus = useMemo(() => [...new Set(skuList.filter(Boolean))], [skuList]);

  const { productPrices, otherGroupPriceCents, pricingChannelId, addSkuToPricingQueue } =
    useStandalonePrices();
  // pricingChannelId is undefined until the provider knows which channel it prices (it waits on the
  // shopper's B2B access); deciding before that could start requests the catalogue then repeats.
  const isServedByCatalogue = enabled && pricingChannelId === channelId;
  const needsOwnRequests = enabled && Boolean(pricingChannelId) && !isServedByCatalogue;

  // Queued so the catalogue request covers them; SKUs it has already priced are not re-requested.
  useEffect(() => {
    if (isServedByCatalogue && skus.length) {
      addSkuToPricingQueue(skus);
    }
  }, [addSkuToPricingQueue, isServedByCatalogue, skus]);

  const fromCatalogue = useMemo(() => {
    const companyPriceCentsBySku = new Map<string, number>();
    skus.forEach((sku) => {
      const cents = otherGroupPriceCents[sku]?.[accountId!];
      if (typeof cents === 'number') {
        companyPriceCentsBySku.set(sku, cents);
      }
    });

    return {
      companyPriceCentsBySku,
      // A SKU is answered once it is settled in productPrices (priced, unpriced or failed).
      isGettingCompanyPrices: skus.some((sku) => !(sku in productPrices)),
    };
  }, [accountId, otherGroupPriceCents, productPrices, skus]);

  const combine = useCallback(
    (results: UseQueryResult<number | null>[]) => {
      const companyPriceCentsBySku = new Map<string, number>();
      results.forEach(({ data }, index) => {
        if (typeof data === 'number') {
          companyPriceCentsBySku.set(skus[index], data);
        }
      });

      return {
        companyPriceCentsBySku,
        isGettingCompanyPrices: enabled && results.some(({ isPending }) => isPending),
      };
    },
    [enabled, skus]
  );

  const fromOwnRequests = useQueries({
    queries: (needsOwnRequests ? skus : []).map((sku) => ({
      queryKey: [
        QUERY_KEYS.AUTHORIZED_BUYER_COMPANY_PRICE,
        accountId,
        currencyCode,
        channelId,
        sku,
      ],
      queryFn: () =>
        loadCompanyPrice({ accountId: accountId!, currencyCode, channelId: channelId! }, sku),
      enabled,
      staleTime: COMPANY_PRICE_STALE_TIME_MS,
      refetchOnWindowFocus: false,
      retry: false,
    })),
    combine,
  });

  if (isServedByCatalogue) {
    return fromCatalogue;
  }

  if (needsOwnRequests) {
    return fromOwnRequests;
  }

  // No account (not an authorized buyer) → nothing to price; otherwise still deciding where from.
  return {
    companyPriceCentsBySku: EMPTY_PRICES,
    isGettingCompanyPrices: enabled && skus.length > 0,
  };
}
