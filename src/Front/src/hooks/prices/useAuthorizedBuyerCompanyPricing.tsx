import { useCallback, useMemo } from 'react';
import { useQueries, type UseQueryResult } from '@tanstack/react-query';

import { QUERY_KEYS } from 'constants/index';
import { useUserSession } from 'providers/index';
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

/**
 * Company prices for `skuList`, one react-query entry per SKU (see companyPriceBatcher): every
 * B2B PLP row and SearchWrapper's list-level map read the same entries, and the SKUs that need
 * fetching are requested together. Previously each row made its own request and the list re-
 * requested every SKU whenever its list grew.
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

  return useQueries({
    queries: skus.map((sku) => ({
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
}
