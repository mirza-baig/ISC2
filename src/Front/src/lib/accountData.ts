/**
 * The one definition of the Salesforce account-data query (/api/salesforce/user/getAccountData).
 *
 * Several hooks read this payload — useLoggedUser's preload, useGetAccountData, useAuthorizedBuyer,
 * useActiveBusinessAccount, useRefreshShopperOrganizationCurrency — and each used to declare its
 * own query, some under a different key and some with react-query's default `staleTime: 0`, so the
 * same request went out on nearly every component mount and tab focus. They now all share this key
 * and fetcher, so one response serves every reader on the page.
 *
 * Readers that must see live values (checkout balances) still force a refresh — see
 * useActiveBusinessAccount — and that refresh updates every other reader too.
 */

export const ACCOUNT_DATA_QUERY_KEY = 'accountData';

// Account relations, roles and preferences change rarely and every mutation of them invalidates
// this key (see useUpdateCommunicationPreferences), so five minutes of reuse is safe.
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
