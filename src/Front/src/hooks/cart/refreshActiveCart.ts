import { QueryClient } from '@tanstack/react-query';

import { QUERY_KEYS } from 'constants/queryKeys';

const MAX_WAIT_MS = 5 * 1000;

/**
 * Makes the next cart view show what the server has now. useGetCart does not refetch on mount, so
 * a cart changed outside the app has to be refetched where it is on screen (the mini cart) and
 * dropped where it is only cached. Never rejects, and never holds the customer up for long.
 */
export const refreshActiveCart = async (queryClient: QueryClient): Promise<void> => {
  const queryKey = [QUERY_KEYS.ACTIVE_CART];
  let timer: ReturnType<typeof setTimeout> | undefined;

  queryClient.removeQueries({ queryKey, type: 'inactive' });

  await Promise.race([
    queryClient.refetchQueries({ queryKey, type: 'active' }),
    new Promise<void>((resolve) => {
      timer = setTimeout(resolve, MAX_WAIT_MS);
    }),
  ]);

  clearTimeout(timer);
};
