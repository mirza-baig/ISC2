import { useCallback, useEffect, useRef, useState } from 'react';
import { useSitecoreContext } from '@sitecore-jss/sitecore-jss-nextjs';

import { useB2BCartAccess, useCartPreload } from 'hooks/index';
import { useCart, useModal } from 'providers/index';
import { useFeatureFlag } from 'providers/featureFlags';
import { B2B_FEATURE_FLAG, B2B_LISTING_TEMPLATE_NAME } from 'constants/b2b';
import type { CartWarningPopupNoticeFields } from 'types/cart';
import { clearCartSkuFromUrl, ROUTER_WRITE_SETTLE_MS } from 'utils/cartSkuUrl';

import { CartWarningModal } from './CartWarningModal';

const EXCLUDED_ROUTE_NAMES = ['Cart', 'Checkout'];

type WarningFields = CartWarningPopupNoticeFields['fields'];
type PopupFieldsInput = Partial<WarningFields> | null;

const DEFAULT_WARNING_FIELDS: WarningFields = {
  heading: { value: 'Please Check The Cart' },
  description: {
    value:
      '<p>It appears that a product in the <strong>URL</strong> that was used may be incorrect.&nbsp; Please check the <strong>URL</strong> and try again or contact our support team.</p>',
  },
  primaryCtaLabel: { value: 'Close' },
};

const textOf = (field: unknown): string => {
  const value = (field as { value?: unknown } | null | undefined)?.value;
  return typeof value === 'string' ? value : '';
};

export const resolveWarningFields = (popupFields?: PopupFieldsInput): WarningFields => {
  const description = textOf(popupFields?.description);
  if (!description.trim()) {
    return DEFAULT_WARNING_FIELDS;
  }
  return {
    heading: { value: textOf(popupFields?.heading) },
    description: { value: description },
    primaryCtaLabel: { value: textOf(popupFields?.primaryCtaLabel) },
  };
};

const AddToCartLinkHandler = ({ popupFields }: { popupFields?: PopupFieldsInput }): null => {
  const reclearTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const clearCartSkuParams = useCallback(() => {
    clearCartSkuFromUrl();
    reclearTimerRef.current = setTimeout(clearCartSkuFromUrl, ROUTER_WRITE_SETTLE_MS);
  }, []);
  useEffect(() => () => clearTimeout(reclearTimerRef.current), []);

  const { canEditQuantity, isResolvingAccess } = useB2BCartAccess();
  const { isPreloading, hasPreloadWarning } = useCartPreload({
    openCartOnSuccess: true,
    onSettled: clearCartSkuParams,
    allowUrlQuantity: canEditQuantity,
    isUrlQuantityResolving: isResolvingAccess,
  });

  const { setModalContent } = useModal();
  const shouldWarn = hasPreloadWarning && !isPreloading;
  const warnedRef = useRef(false);

  useEffect(() => {
    if (!shouldWarn || warnedRef.current) {
      return;
    }
    warnedRef.current = true;
    setModalContent(<CartWarningModal fields={resolveWarningFields(popupFields)} />);
  }, [shouldWarn, popupFields, setModalContent]);

  return null;
};

interface AddToCartLinkProps {
  popupFields?: PopupFieldsInput;
}

const AddToCartLink = ({ popupFields }: AddToCartLinkProps): JSX.Element | null => {
  const { sitecoreContext } = useSitecoreContext();
  const routeName = sitecoreContext?.route?.name;
  const templateName = sitecoreContext?.route?.templateName;
  const isEditing = Boolean(sitecoreContext?.pageEditing);
  const isB2BFeatureEnabled = useFeatureFlag(B2B_FEATURE_FLAG);
  const { activeCart } = useCart();
  const [hasCartSkuParam, setHasCartSkuParam] = useState(false);

  useEffect(() => {
    const keys = Array.from(new URLSearchParams(window.location.search).keys());
    setHasCartSkuParam(keys.some((key) => key.toLowerCase() === 'cart-sku'));
  }, []);

  const isDisabled =
    !hasCartSkuParam ||
    isEditing ||
    EXCLUDED_ROUTE_NAMES.includes(routeName ?? '') ||
    (isB2BFeatureEnabled && templateName === B2B_LISTING_TEMPLATE_NAME) ||
    Boolean(activeCart?.computed?.isB2B);

  return isDisabled ? null : <AddToCartLinkHandler popupFields={popupFields} />;
};

export default AddToCartLink;
