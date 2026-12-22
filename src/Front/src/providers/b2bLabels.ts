import axios from 'axios';
import config from 'temp/config';
import { ONE_HOUR_MS, readBrowserCache, writeBrowserCache } from 'lib/browserCache';
import { emptyB2BLabelGroups, type B2BLabelGroups } from 'types/b2bLabels';

const CACHE_KEY = 'b2b-labels';

let inFlight: Promise<B2BLabelGroups> | null = null;

const requestB2BLabels = async (): Promise<B2BLabelGroups> => {
  try {
    const response = await axios.get<B2BLabelGroups>('/api/b2bLabels', {
      headers: {
        'x-api-key': config.sitecoreApiKey,
      },
    });

    if (!response.data) {
      return emptyB2BLabelGroups();
    }
    writeBrowserCache(CACHE_KEY, response.data);
    return response.data;
  } catch {
    return emptyB2BLabelGroups();
  }
};
export const fetchB2BLabels = (): Promise<B2BLabelGroups> => {
  const cached = readBrowserCache<B2BLabelGroups>(CACHE_KEY, ONE_HOUR_MS);
  if (cached) {
    return Promise.resolve(cached);
  }

  inFlight ??= requestB2BLabels().finally(() => {
    inFlight = null;
  });

  return inFlight;
};
