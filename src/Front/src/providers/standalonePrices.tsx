/* eslint-disable @typescript-eslint/no-empty-function */
import {
  useB2BCartAccess,
  useGetDistributionChannel,
  useGetStandalonePrices,
  useGetSubscriptions,
  useLoggedUser,
} from 'hooks/index';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useRouter } from 'next/router';
import { CT_DEFAULT_TIER, StandalonePriceMapping } from 'types/pricing';
import type { OtherGroupPriceCents } from 'hooks/prices/useGetStandalonePrices';
import { useUserSession } from './userSession';

export type PriceForRole = {
  forRegularUser: boolean;
  forMemberUser: boolean;
  forAssociateUser: boolean;
  forCandidateUser: boolean;
};

type StandalonePricesContextProps = {
  productPrices: StandalonePriceMapping;
  /**
   * Prices of the customer groups outside CUSTOMER_PRICING_GROUP_MAP (e.g. an authorized buyer's
   * company prices, keyed by account id), from the same responses as `productPrices` — so known
   * for every SKU settled there.
   */
  otherGroupPriceCents: OtherGroupPriceCents;
  /** The channel `productPrices` are priced on (undefined until it is known). */
  pricingChannelId?: string;
  isGettingStandalonePrices: boolean;
  pendingStandalonePriceSkus: string[];
  addSkuToPricingQueue: (sku: string[]) => void;
  showPriceForRole: PriceForRole;
  isGettingPricesForRole: boolean;
};

const StandalonePricesContext = createContext<StandalonePricesContextProps>({
  productPrices: {},
  otherGroupPriceCents: {},
  isGettingStandalonePrices: false,
  pendingStandalonePriceSkus: [],
  addSkuToPricingQueue: () => {},
  showPriceForRole: {
    forRegularUser: true,
    forMemberUser: false,
    forAssociateUser: false,
    forCandidateUser: false,
  },
  isGettingPricesForRole: true,
});

type StandalonePricesProviderProps = {
  children: React.ReactNode;
};

// The commercetools standalone-price query takes its SKUs as a literal `sku in ("a", "b", …)`
// predicate, so the queue must never be flushed as one unbounded request: a few hundred SKUs
// produce an enormous predicate and a long serial page-walk, and past a certain size the query is
// rejected outright — which strands those SKUs permanently unpriced, since the query does not
// retry. The B2B PLP's price sort queues its entire result set at once (hundreds of SKUs, most of
// all right after Clear), so the queue is drained in bounded waves instead: the effect below
// re-runs as each wave lands and picks up the next one.
//
// Waves are sequential, so the size is a balance: small enough that the predicate stays modest,
// large enough that a big queue does not turn into a long chain of waves. 250 SKUs is roughly a
// 6KB predicate, and (since the pages within a wave are now fetched in parallel) each wave costs
// about two round trips no matter how many price rows it returns.
const PRICING_FETCH_BATCH_SIZE = 250;

// How long an idle queue waits for more SKUs before it starts a wave. Rows, cards and the product
// form queue their SKUs from separate effects and renders (and search hits arrive page by page), so
// starting on the very first SKU sent it alone and every SKU queued a moment later waited for a
// second request. Short enough not to be seen next to the request itself.
const WAVE_GATHER_MS = 50;

const StandalonePricesProvider: React.FC<StandalonePricesProviderProps> = ({ children }) => {
  const { distributionChannel, distributionChannels, isGettingDistributionChannel } =
    useGetDistributionChannel();
  const { isFeatureEnabled, isAuthorizedBuyer, isResolvingAccess } = useB2BCartAccess();
  const { currencyCode } = useUserSession();
  const {
    isRegisterUser,
    isUserNotLoggedIn,
    isUserMember,
    isUserAssociate,
    isUserCandidate,
    isB2BAdminUser,
    isGettingUser,
  } = useLoggedUser();
  const baseTierChannelId = distributionChannels?.find(({ key }) => key === CT_DEFAULT_TIER)?.id;
  const isAccessUnresolved = isFeatureEnabled && (isGettingUser || isResolvingAccess);
  const isAuthorizedBuyerPricing = isFeatureEnabled && isAuthorizedBuyer;
  const pricingChannelId =
    (isAuthorizedBuyerPricing && baseTierChannelId) || distributionChannel?.id;
  const { isGettingSubscriptions, isSuspended } = useGetSubscriptions();

  const [pendingSkus, setPendingSkus] = useState<string[]>([]);
  const [skusToBeFetched, setSkusToBeFetched] = useState<string[]>([]);
  const [productPrices, setProductPrices] = useState<StandalonePriceMapping>({});
  const [otherGroupPriceCents, setOtherGroupPriceCents] = useState<OtherGroupPriceCents>({});

  const isFetchQueued = useRef(false);
  const lastFetchedSkusRef = useRef<string[]>([]);
  const router = useRouter();

  useEffect(() => {
    // Only `pendingSkus` (rows currently asking for a price) gets cleared here. `skusToBeFetched`
    // must NOT be reset: it is the `skuList` behind useGetStandalonePrices' query key, and since
    // that hook is always called with `enabled: false`, `isGettingStandalonePrices` reflects
    // whichever query key is *currently* active. Clearing it while a fetch for the previous batch
    // is still in flight swaps the active key to an empty one before the in-flight request
    // resolves, so react-query updates a cache entry nothing is subscribed to any more — the
    // response (with real prices) lands, but `standalonePrices` never changes and those SKUs are
    // never marked resolved. Leaving `skusToBeFetched` alone lets that fetch settle against its own
    // unchanged key first; the picker effect below then naturally moves on to whatever is next in
    // `pendingSkus` once it does.
    const handleRouteChange = () => {
      isFetchQueued.current = false;
      setPendingSkus([]);
    };
    router.events.on('routeChangeStart', handleRouteChange);
    return () => router.events.off('routeChangeStart', handleRouteChange);
  }, []);

  const {
    standalonePrices,
    otherGroupPriceCents: fetchedOtherGroupPriceCents,
    isGettingStandalonePrices,
    refetch,
    standalonePricesError,
  } = useGetStandalonePrices({
    skuList: skusToBeFetched,
    distributionChannelId: pricingChannelId,
    enabled: false,
  });

  // Prices rules used for PDP, PLP and analytics
  const showPriceForRole = useMemo(() => {
    return {
      forRegularUser: Boolean(isSuspended || isRegisterUser || isUserNotLoggedIn || isB2BAdminUser),
      forCandidateUser: Boolean(
        !isSuspended && (isUserNotLoggedIn || isUserCandidate || isB2BAdminUser)
      ),
      forMemberUser: Boolean(!isSuspended && (isUserNotLoggedIn || isUserMember || isB2BAdminUser)),
      forAssociateUser: Boolean(!isSuspended && isUserAssociate),
    };
  }, [
    isB2BAdminUser,
    isRegisterUser,
    isSuspended,
    isUserAssociate,
    isUserCandidate,
    isUserMember,
    isUserNotLoggedIn,
  ]);

  const pendingStandalonePriceSkus = useMemo(() => {
    return isGettingStandalonePrices ? skusToBeFetched : [];
  }, [skusToBeFetched, isGettingStandalonePrices]);

  const resetPrices = useCallback(() => {
    isFetchQueued.current = false;
    setSkusToBeFetched([]);
    setProductPrices({});
    setOtherGroupPriceCents({});
  }, []);

  useEffect(() => {
    if (currencyCode && pricingChannelId) {
      resetPrices();
    }
  }, [currencyCode, pricingChannelId, resetPrices]);

  const addSkuToPricingQueue = useCallback((skus: string[]) => {
    setPendingSkus((prev) => {
      const newSkus = skus.filter((sku) => !prev.includes(sku));
      return newSkus.length ? [...prev, ...newSkus] : prev;
    });
  }, []);

  const canFetchPrices = !isAccessUnresolved && Boolean(pricingChannelId);
  const canFetchPricesRef = useRef(canFetchPrices);
  canFetchPricesRef.current = canFetchPrices;

  // Read by the wave timer, which fires after the render that scheduled it.
  const pendingSkusRef = useRef(pendingSkus);
  pendingSkusRef.current = pendingSkus;
  const productPricesRef = useRef(productPrices);
  productPricesRef.current = productPrices;
  const waveTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(waveTimerRef.current), []);

  useEffect(() => {
    if (
      !canFetchPrices ||
      isGettingStandalonePrices ||
      isFetchQueued.current ||
      waveTimerRef.current ||
      !pendingSkus.some((sku) => !productPrices[sku])
    ) {
      return;
    }

    // Not a debounce: SKUs keep joining until the timer fires, but more of them never delay it.
    waveTimerRef.current = setTimeout(() => {
      waveTimerRef.current = undefined;
      setSkusToBeFetched((prevSkusToBeFetched) => {
        const newSkusToFetch = pendingSkusRef.current
          .filter((sku) => !productPricesRef.current[sku] && !prevSkusToBeFetched.includes(sku))
          .slice(0, PRICING_FETCH_BATCH_SIZE);
        return newSkusToFetch.length ? newSkusToFetch : prevSkusToBeFetched;
      });
    }, WAVE_GATHER_MS);
  }, [pendingSkus, productPrices, isGettingStandalonePrices, canFetchPrices]);

  useEffect(() => {
    if (canFetchPricesRef.current && skusToBeFetched.length) {
      lastFetchedSkusRef.current = skusToBeFetched;
      isFetchQueued.current = true;
      refetch();
    }
  }, [skusToBeFetched, refetch]);

  useEffect(() => {
    if (isGettingStandalonePrices) {
      isFetchQueued.current = false;
    }
  }, [isGettingStandalonePrices]);

  // Closes out the batch in `lastFetchedSkusRef`: merges whatever prices came back and records
  // every SKU of that batch the response did not price as resolved-with-no-price. Without that
  // sentinel a consumer waiting on a SKU appearing in `productPrices` would wait forever (the B2B
  // PLP price sort holds its rows until every SKU resolves) and the queue would never advance past
  // it — the query does not retry (`retry: false`), so nothing else would ever fill the gap.
  const settleFetchedBatch = useCallback((fetched?: StandalonePriceMapping) => {
    setProductPrices((prevProductPrices) => {
      const next = { ...prevProductPrices, ...fetched };
      lastFetchedSkusRef.current.forEach((sku) => {
        if (!(sku in next)) next[sku] = {};
      });
      return next;
    });
  }, []);

  useEffect(() => {
    if (!standalonePricesError || !lastFetchedSkusRef.current.length) {
      return;
    }

    settleFetchedBatch();
  }, [standalonePricesError, settleFetchedBatch]);

  useEffect(() => {
    if (standalonePrices !== undefined) {
      settleFetchedBatch(standalonePrices);
    }
  }, [standalonePrices, settleFetchedBatch]);

  useEffect(() => {
    if (fetchedOtherGroupPriceCents && Object.keys(fetchedOtherGroupPriceCents).length) {
      setOtherGroupPriceCents((prev) => ({ ...prev, ...fetchedOtherGroupPriceCents }));
    }
  }, [fetchedOtherGroupPriceCents]);

  return (
    <StandalonePricesContext.Provider
      value={{
        productPrices,
        otherGroupPriceCents,
        // Published only once it is final: it switches to the base tier when B2B access resolves.
        pricingChannelId: canFetchPrices ? pricingChannelId : undefined,
        isGettingStandalonePrices,
        pendingStandalonePriceSkus,
        addSkuToPricingQueue,
        showPriceForRole,
        isGettingPricesForRole:
          isGettingUser ||
          isAccessUnresolved ||
          isGettingSubscriptions ||
          isGettingStandalonePrices ||
          isGettingDistributionChannel,
      }}
    >
      {children}
    </StandalonePricesContext.Provider>
  );
};

const useStandalonePrices = () => useContext(StandalonePricesContext);

export { StandalonePricesProvider, useStandalonePrices };
