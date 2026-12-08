import { useQuery } from '@tanstack/react-query';
import { QUERY_KEYS } from 'constants/index';
import { ONE_HOUR_MS, withBrowserCache } from 'lib/browserCache';
import { getServiceLayerAPI } from 'utils/index';

const query = async () => {
  const api = await getServiceLayerAPI();
  const { data } = await api.post('', {
    query: 'GET_CURRENCIES',
  });

  return data?.data?.project?.currencies || [];
};

export default function useGetCurrencies() {
  const { data, isLoading, error } = useQuery({
    queryKey: [QUERY_KEYS.CURRENCIES],
    // The project's currency list is the same for everyone and changes only with a commercetools
    // project change, so it is kept across page loads instead of re-fetched on every one.
    queryFn: () =>
      withBrowserCache('currencies', ONE_HOUR_MS, query, (currencies) => currencies.length > 0),
    staleTime: ONE_HOUR_MS,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    retry: false,
  });

  return {
    currencies: data || [],
    currenciesIsLoading: isLoading,
    currenciesErrors: error,
  };
}
