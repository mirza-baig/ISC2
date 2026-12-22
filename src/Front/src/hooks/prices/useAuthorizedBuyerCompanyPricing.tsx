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

const COMPANY_PRICE_STALE_TIME_MS = 5 * 60 * 1000;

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
