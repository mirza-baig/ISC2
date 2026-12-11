import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ProductHit } from 'types/index';
import { QUERY_KEYS } from 'constants/index';
import { getProductSelectorSearchResult } from 'utils/index';

export default function useGetAlgoliaSearchData({ productKeys }: { productKeys: string[] | [] }) {
  // De-duplicated and sorted so callers asking for the same products in another order share one
  // request (as useGetAlgoliaSitecoreData does).
  const keys = useMemo(
    () => Array.from(new Set((productKeys ?? []).filter(Boolean))).sort(),
    [productKeys]
  );

  const { data, isLoading, error } = useQuery({
    // 'product-selector' keeps this apart from useGetAlgoliaSitecoreData's line-item lookups, which
    // query another index for other fields.
    queryKey: [QUERY_KEYS.ALGOLIA_DATA, 'product-selector', keys],
    queryFn: async () => {
      const { hits } = await getProductSelectorSearchResult({
        productKeys: keys,
      });

      if (hits.length) {
        return hits;
      }

      return [];
    },
    enabled: keys.length > 0,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    retry: false,
  });

  return {
    algoliaData: data as ProductHit[],
    algoliaDataIsLoading: isLoading,
    algoliaDataError: error,
  };
}
