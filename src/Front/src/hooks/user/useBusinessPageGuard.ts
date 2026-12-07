import { useEffect } from 'react';
import { useRouter } from 'next/router';

import { useShopperContext } from 'providers/index';
import { useFeatureFlag } from 'providers/featureFlags';
import { B2B_FEATURE_FLAG, UNAUTHORIZED_ACCESS_PATH } from 'constants/index';
import { RouteFields } from 'types/index';

export default function useBusinessPageGuard(
  fields: RouteFields | undefined,
  isPageEditing: boolean | undefined
): boolean {
  const router = useRouter();
  const { shopperContext, isShopperContextReady } = useShopperContext();
  const isB2BFlowEnabled = useFeatureFlag(B2B_FEATURE_FLAG);

  const isBusinessOnlyPage =
    isB2BFlowEnabled && !isPageEditing && Boolean(fields?.b2bAccount?.value);
  const isBusinessContextConfirmed =
    isShopperContextReady && shopperContext?.type === 'organization';
  const shouldRedirect =
    isBusinessOnlyPage && isShopperContextReady && shopperContext?.type === 'myself';

  useEffect(() => {
    if (shouldRedirect && router.asPath !== UNAUTHORIZED_ACCESS_PATH) {
      router.replace(UNAUTHORIZED_ACCESS_PATH);
    }
  }, [shouldRedirect, router]);

  return isBusinessOnlyPage && !isBusinessContextConfirmed;
}
