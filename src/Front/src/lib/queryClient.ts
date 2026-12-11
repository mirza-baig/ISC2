import { QueryClient } from '@tanstack/react-query';

/**
 * Whether a failed query is worth sending again. react-query's default retries every failure three
 * times (four requests), including failures that can only fail again: GraphQL errors such as
 * CART_NOT_FOUND (a stale cart id cost four GET_ACTIVE_CART calls before the cart was forgotten),
 * 4xx responses and application errors. Only a transient failure — no response at all, or a 5xx —
 * is retried, and only once.
 */
export const MAX_QUERY_RETRIES = 1;

export const shouldRetryQuery = (failureCount: number, error: unknown): boolean => {
  if (failureCount >= MAX_QUERY_RETRIES) {
    return false;
  }

  const { isAxiosError, response } = (error ?? {}) as {
    isAxiosError?: boolean;
    response?: { status?: number };
  };

  if (isAxiosError) {
    const status = response?.status;
    return status === undefined || status >= 500;
  }

  // fetch() rejects with a TypeError only when the request never got a response (network down).
  return error instanceof TypeError && /fetch|network/i.test(error.message);
};

/**
 * The app's single react-query client factory. `_app` builds its client here; tests that need a
 * real client should too, so they run with the exact cache defaults production uses.
 *
 * Defaults (a query's own options still win):
 * - retry: see shouldRetryQuery.
 * - refetchOnWindowFocus: off. Almost every query already turned it off itself; this covers the
 *   rest, so switching tabs never re-sends requests. Queries that must stay live on focus (e.g.
 *   useActiveBusinessAccount's balances) opt back in.
 */
export const createQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: {
        retry: shouldRetryQuery,
        refetchOnWindowFocus: false,
      },
    },
  });
