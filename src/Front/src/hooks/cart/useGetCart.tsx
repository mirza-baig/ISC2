import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import { QUERY_KEYS } from 'constants/index';
import { Cart, CartWithComputedData } from 'types/index';
import {
  getServiceLayerAPI,
  addComputedFieldsToLineItems,
  CurrencyCodes,
  getComputedFieldsFromCart,
  removeBundleDiscountCodes,
} from 'utils/index';

import useLoggedUser from 'hooks/useLoggedUser';
import { useUserSession, useShopperContext } from 'providers/index';

import { fetchActiveCart } from './fetchActiveCart';

type ShopperContextPayload = {
  type: 'myself' | 'organization';
  businessAccountId?: string;
  businessAccountName?: string;
};

type GetCartPayload = {
  enabled: boolean;
  includeUserEmail?: boolean;
  cartID?: string;
  currency?: CurrencyCodes;
  country?: string;
  onSuccess?: (cart: Cart) => void;
};

const formatPayload = ({
  payload,
  userEmailAddress,
  externalID,
  country,
  shopperContext,
}: {
  payload: Omit<GetCartPayload, 'enabled'>;
  userEmailAddress?: string;
  externalID?: string;
  country?: string;
  shopperContext?: ShopperContextPayload;
}) => {
  const { includeUserEmail, ...cartPayload } = payload;
  const context = shopperContext ? { shopperContext } : {};

  if (includeUserEmail && userEmailAddress && externalID) {
    return { ...cartPayload, ...context, userEmailAddress, userExternalId: externalID, country };
  }

  return { ...cartPayload, ...context };
};

const CART_KEY_CHANGE_STALE_TIME_MS = 30 * 1000;

export default function useGetCart({ enabled, onSuccess, ...payload }: GetCartPayload) {
  const { externalID, email, isGettingUser } = useLoggedUser();
  const { userCountry } = useUserSession();
  const { shopperContext: selection } = useShopperContext();

  const shopperContext: ShopperContextPayload | undefined = selection
    ? {
        type: selection.type,
        businessAccountId: selection.organization?.id,
        businessAccountName: selection.organization?.name,
      }
    : undefined;

  const contextKey = shopperContext?.businessAccountId || shopperContext?.type || '';
  const queryClient = useQueryClient();
  const cacheId = payload.cartID || contextKey;

  const { data, isLoading, error, refetch, isSuccess } = useQuery<Cart>({
    queryKey: [QUERY_KEYS.ACTIVE_CART, cacheId],
    queryFn: async () => {
      const api = await getServiceLayerAPI();

      const cart = await fetchActiveCart(
        async (cartInfo) => {
          const { data } = await api.post('', {
            query: 'GET_ACTIVE_CART',
            variables: { cartInfo },
          });

          return data;
        },
        formatPayload({
          payload,
          userEmailAddress: email,
          externalID,
          country: userCountry,
          shopperContext,
        })
      );

      // A cart looked up without its id (first visit) is cached under the shopper-context key, but
      // onSuccess below stores the id and every reader then asks for [ACTIVE_CART, cart.id] — an
      // empty entry, so the same cart was fetched a second time. Seed that entry first.
      if (cart?.id && cart.id !== cacheId) {
        queryClient.setQueryData([QUERY_KEYS.ACTIVE_CART, cart.id], cart);
      }

      if (onSuccess) {
        onSuccess(cart);
      }

      return cart;
    },
    enabled: enabled && !isGettingUser,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
    // With mount/focus refetches off, staleTime only matters when the key changes: react-query
    // re-fetches a new key whose cached cart is stale, and at 0 even a cart written a moment ago
    // (the seed above, or useAddToCart's setQueryData after creating a cart) counts as stale.
    // Invalidation still refetches immediately, regardless of staleTime.
    staleTime: CART_KEY_CHANGE_STALE_TIME_MS,
  });

  const cart = useMemo(() => {
    if (data) {
      const newCart = removeBundleDiscountCodes(data);

      return addComputedFieldsToLineItems(newCart);
    }

    return null;
  }, [data]);

  const computed = useMemo(() => getComputedFieldsFromCart(cart, isSuccess), [cart, isSuccess]);

  return {
    activeCart: {
      ...cart,
      computed,
    } as CartWithComputedData,
    getCartSuccess: isSuccess,
    activeCartData: cart,
    cartError: error,
    getActiveCart: refetch,
    isGettingCart: isLoading,
  };
}
