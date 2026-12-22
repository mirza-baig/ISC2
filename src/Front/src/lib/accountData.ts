export const ACCOUNT_DATA_QUERY_KEY = 'accountData';

export const ACCOUNT_DATA_STALE_TIME_MS = 5 * 60 * 1000;

export const accountDataQueryKey = (externalID?: string) =>
  [ACCOUNT_DATA_QUERY_KEY, externalID] as const;

export const fetchAccountData = async <T = unknown>(): Promise<T> => {
  const response = await fetch('/api/salesforce/user/getAccountData');

  if (!response.ok) {
    throw new Error('Failed to fetch account data');
  }

  return response.json();
};

export const accountDataQueryOptions = <T = unknown>(externalID?: string) => ({
  queryKey: accountDataQueryKey(externalID),
  queryFn: () => fetchAccountData<T>(),
  staleTime: ACCOUNT_DATA_STALE_TIME_MS,
  refetchOnWindowFocus: false,
  retry: false,
});
