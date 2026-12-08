import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';

import { QUERY_KEYS } from 'constants/index';
import { ONE_HOUR_MS, withBrowserCache } from 'lib/browserCache';
import { useUserSession } from 'providers/index';
import { getServiceLayerAPI } from 'utils/getServiceLayerAPI';
import { Channel } from 'types/index';
import { useLoggedUser } from 'hooks/index';
import { getChannel } from 'utils/product-form';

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
  // A signed-in shopper's channel comes from their profile country. Until the profile has loaded
  // there is no channel yet — falling back to geolocation meant pricing a first batch on the
  // geolocated channel and throwing it away (StandalonePricesProvider resets on a channel change)
  // once the profile arrived. Nothing is shown meanwhile: prices already wait on isGettingUser.
  const country = isGettingUser ? undefined : user ? userCountry : geolocationCountry;
  // Without a country there is no channel to pick (as before, when the country was in the key).
  const hasCountry = Boolean(country?.trim());

  // The request does not depend on the country — it returns every distribution channel and the
  // shopper's one is picked below — so the country is deliberately NOT part of the query key.
  // Keying on it re-fetched the identical list whenever the country resolved from geolocation to
  // the profile country on sign-in. The list is the same for everyone, so it is also kept across
  // page loads.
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
