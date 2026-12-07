/* eslint-disable @typescript-eslint/no-empty-function */
import { createContext, useCallback, useContext, useEffect, useMemo } from 'react';

import { useGetCart } from 'hooks/index';
import useGetSubscriptions from 'hooks/user/useGetSubscriptions';
import { isLateAmfInCart } from 'hooks/cart/lateAmf';
import { SERVICE_LAYER_ERROR_CODES } from 'lib/serviceLayerErrors';
import { Cart, CartWithComputedData } from 'types/index';
import { forgetCartId } from 'utils/cartIdStore';
import {
  CAD_CURRENCY_FEATURE_FLAG,
  CurrencyCodes,
  getCurrencyByCountryCode,
} from 'utils/currencies';

import { useUserSession } from './userSession';
import { useShopperContext } from './shopperContext';
import { B2B_FEATURE_FLAG, FREE_PRICE } from 'constants/index';
import { resolveAccountCurrency } from 'lib/authorizedBuyer';
import { useFeatureFlag } from './featureFlags';

type CartContextProps = {
  activeCart: CartWithComputedData;
  isGettingCart: boolean;
  cartError: Error | null;
  getCartSuccess: boolean;
  isIdURLParamDefined: boolean;
  isFreeOrder: boolean;
  isLateAmfInCart: boolean;
};

const CartContext = createContext<CartContextProps>({
  activeCart: {} as CartWithComputedData,
  isGettingCart: false,
  cartError: null,
  getCartSuccess: false,
  isIdURLParamDefined: false,
  isFreeOrder: false,
  isLateAmfInCart: false,
});

type ConditionalProps =
  | {
      overrideWithCart?: never;
      id?: string;
    }
  | {
      overrideWithCart: CartWithComputedData;
      id?: never;
    };

type CartProviderProps = { children: React.ReactNode } & ConditionalProps;

const CartProvider: React.FC<CartProviderProps> = ({ id, children, overrideWithCart }) => {
  const {
    cartId,
    currencyCode,
    userCountry,
    setCartId,
    syncCurrencyCode,
    isCurrencyManualOverride,
    setIsCurrencyManualOverride,
  } = useUserSession();
  const { shopperContext } = useShopperContext();
  const isB2BFlowEnabled = useFeatureFlag(B2B_FEATURE_FLAG);
  const isCadEnabled = useFeatureFlag(CAD_CURRENCY_FEATURE_FLAG);
  const isAuthorizedBuyerSession = shopperContext?.type === 'organization';
  const accountCurrency =
    isB2BFlowEnabled && isAuthorizedBuyerSession
      ? resolveAccountCurrency(shopperContext?.organization?.currency, isCadEnabled)
      : undefined;

  const getPayloadForUserActiveCart = useCallback(() => {
    if (Boolean(cartId)) {
      return { cartID: cartId, enabled: true };
    }

    return {
      currency: currencyCode,
      country: userCountry,
      enabled: Boolean(currencyCode && userCountry),
    };
  }, [cartId, currencyCode, userCountry]);

  const getCartPayload = useMemo(() => {
    /*
      If we need to override the active cart with an specific cart
      information, for example within the order details page
    */
    if (overrideWithCart) {
      return { enabled: false };
    }

    /*
      If id is defined it means that we are in the B2B flow
      so instead of using the user's cart id we need to use
      the url param one (with no user email included so the cart is not
      assigned to them)
    */
    if (id) {
      return { cartID: id, enabled: true, includeUserEmail: false };
    }

    /*
      If none of the above, then we need to use the user session's
      info for getting the active cart
    */
    return {
      includeUserEmail: true,
      ...getPayloadForUserActiveCart(),
      onSuccess: (cart: Cart) => {
        if (cart && cart.id !== cartId) {
          setCartId(cart.id);
        }

        const cartCurrency = cart?.totalPrice?.currencyCode as CurrencyCodes | undefined;
        if (!cartCurrency || !CurrencyCodes[cartCurrency]) {
          return;
        }

        const hasLineItems = Boolean(cart?.lineItems?.length);

        // Only inherit currency from carts that actually have items. An empty cart can
        // retain a stale currency (e.g. GBP) and that breaks US-channel price lookups.
        if (hasLineItems) {
          if (cartCurrency !== currencyCode) {
            syncCurrencyCode(cartCurrency);
          }
          return;
        }

        if (!userCountry) {
          return;
        }

        // Authorized buyers shopping as a company keep their manually chosen
        // currency on an empty cart (needed for the currency-switch add-to-cart
        // flow). Every other shopper keeps the original country-derived reset.
        if (isAuthorizedBuyerSession && isCurrencyManualOverride) {
          return;
        }

        if (accountCurrency) {
          return;
        }

        const countryCurrency = getCurrencyByCountryCode(userCountry, isCadEnabled);
        if (countryCurrency !== currencyCode) {
          syncCurrencyCode(countryCurrency);
          setIsCurrencyManualOverride(false);
        }
      },
    };
  }, [
    accountCurrency,
    cartId,
    currencyCode,
    getPayloadForUserActiveCart,
    id,
    isAuthorizedBuyerSession,
    isCadEnabled,
    isCurrencyManualOverride,
    overrideWithCart,
    setCartId,
    setIsCurrencyManualOverride,
    syncCurrencyCode,
    userCountry,
  ]);

  const { activeCart, isGettingCart, cartError, getCartSuccess } = useGetCart(getCartPayload);

  const hasCartLineItems = Boolean(activeCart?.lineItems?.length);
  const isUserSessionCart = !id && !overrideWithCart;

  const { subscription, isPastDue } = useGetSubscriptions({
    enabled: isUserSessionCart && hasCartLineItems,
  });

  const hasLateAmf = useMemo(
    () =>
      isUserSessionCart &&
      isLateAmfInCart(
        (activeCart?.lineItems ?? []).map((lineItem) => lineItem.variant?.sku),
        subscription?.sku,
        isPastDue
      ),
    [activeCart?.lineItems, isPastDue, isUserSessionCart, subscription?.sku]
  );

  useEffect(() => {
    if (hasLateAmf && currencyCode !== CurrencyCodes.USD) {
      syncCurrencyCode(CurrencyCodes.USD);
    }
  }, [currencyCode, hasLateAmf, syncCurrencyCode]);

  useEffect(() => {
    if (
      !accountCurrency ||
      id ||
      overrideWithCart ||
      !getCartSuccess ||
      hasCartLineItems ||
      isCurrencyManualOverride
    ) {
      return;
    }

    syncCurrencyCode(accountCurrency);
  }, [
    accountCurrency,
    getCartSuccess,
    hasCartLineItems,
    id,
    isCurrencyManualOverride,
    overrideWithCart,
    syncCurrencyCode,
  ]);

  const isSessionCart = !id && !overrideWithCart && Boolean(cartId);

  useEffect(() => {
    if (!isSessionCart) {
      return;
    }

    const errorCode = (cartError as { extensions?: { code?: string } } | null)?.extensions?.code;

    if (errorCode !== SERVICE_LAYER_ERROR_CODES.CART_NOT_FOUND) {
      return;
    }

    forgetCartId(cartId);
    setCartId('');
  }, [cartError, cartId, isSessionCart, setCartId]);

  const isFreeOrder = useMemo(() => {
    return overrideWithCart
      ? overrideWithCart.computed?.totalPrice === FREE_PRICE
      : activeCart.computed?.totalPrice === FREE_PRICE;
  }, [activeCart, overrideWithCart]);

  return (
    <CartContext.Provider
      value={{
        activeCart: overrideWithCart ?? activeCart,
        isGettingCart: overrideWithCart ? false : isGettingCart,
        isIdURLParamDefined: Boolean(id),
        getCartSuccess,
        cartError,
        isFreeOrder,
        isLateAmfInCart: hasLateAmf,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

const useCart = () => useContext(CartContext);

export { CartProvider, useCart };
