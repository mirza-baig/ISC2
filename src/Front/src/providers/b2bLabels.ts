import axios from 'axios';
import config from 'temp/config';
import { ONE_HOUR_MS, readBrowserCache, writeBrowserCache } from 'lib/browserCache';
import { emptyB2BLabelGroups, type B2BLabelGroups } from 'types/b2bLabels';

const CACHE_KEY = 'b2b-labels';

// One request shared by every caller on the page (the B2B PLP and each shopper-context modal open).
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

    // Only a real response is cached — the empty fallback below must not hide authored labels for
    // an hour after a transient failure.
    writeBrowserCache(CACHE_KEY, response.data);
    return response.data;
  } catch {
    return emptyB2BLabelGroups();
  }
};

/**
 * Fetches the B2B Product List labels (grouped, Sitecore-managed). Never throws — on any failure it
 * resolves to empty groups so callers render their code fallbacks. Mirrors fetchSearchWrapperSettings.
 *
 * The labels are the same for every shopper and change only when an author publishes, so a
 * successful response is reused for an hour across page loads instead of being re-requested on
 * every mount.
 */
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
