import { QueryClient } from '@tanstack/react-query';

import { QUERY_KEYS } from 'constants/queryKeys';

const MAX_WAIT_MS = 5 * 1000;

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
