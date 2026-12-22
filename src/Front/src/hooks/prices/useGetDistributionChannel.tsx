import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';

import { QUERY_KEYS } from 'constants/index';
import { useUserSession } from 'providers/index';
import { getServiceLayerAPI } from 'utils/getServiceLayerAPI';
import { Channel } from 'types/index';
import { useLoggedUser } from 'hooks/index';
import { getChannel } from 'utils/product-form';
import { ONE_HOUR_MS, withBrowserCache } from 'lib/browserCache';

export type DistributionChannel = Pick<Channel, 'key' | 'id'>;

const fetchDistributionChannels = async (): Promise<Channel[]> => {
  const api = await getServiceLayerAPI();

  const { data } = await api.post('', {
    query: 'GET_CHANNELS',
    variables: {
      where: `roles contains all ("ProductDistribution")`,
    },
  });

  return data?.data?.channels?.results ?? [];
};

export default function useGetDistributionChannel() {
  const { userCountry, geolocationCountry } = useUserSession();
  const { user, isGettingUser } = useLoggedUser();

  const country = isGettingUser ? undefined : user ? userCountry : geolocationCountry;

  const hasCountry = Boolean(country?.trim());

  const {
    data: channels,
    isPending,
    error,
  } = useQuery<Channel[]>({
    queryKey: [QUERY_KEYS.DISTRIBUTION_CHANNEL],
    queryFn: () =>
      withBrowserCache(
        'distribution-channels',
        ONE_HOUR_MS,
        fetchDistributionChannels,
        (results) => results.length > 0
      ),
    enabled: hasCountry,
    staleTime: ONE_HOUR_MS,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
    retry: false,
  });

  const distributionChannel = useMemo(() => {
    if (!channels || !hasCountry) {
      return undefined;
    }

    const { id, key } = getChannel(channels, country);
    return { id, key };
  }, [channels, country, hasCountry]);

  return {
    distributionChannel: distributionChannel as Channel,
    distributionChannels: hasCountry ? channels : undefined,
    distributionChannelError: error,
    isGettingDistributionChannel: isPending,
  };
}
