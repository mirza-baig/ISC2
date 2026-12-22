import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';

import { useShopperContext } from 'providers/index';
import { useFeatureFlag } from 'providers/featureFlags';
import { B2B_FEATURE_FLAG } from 'constants/index';
import { CAD_CURRENCY_FEATURE_FLAG } from 'utils/currencies';
import {
  mapAccountContactRelationsToAccounts,
  resolveAccountCurrency,
  type AuthorizedBuyerAccount,
} from 'lib/authorizedBuyer';

import useLoggedUser from '../useLoggedUser';
import { accountDataQueryOptions } from 'lib/accountData';

type AccountDataPayload = {
  data?: { salesforceGetAccountData?: { accountContactRelations?: unknown } | null } | null;
};

export default function useRefreshShopperOrganizationCurrency() {
  const { externalID, email } = useLoggedUser();
  const { shopperContext, setShopperContext } = useShopperContext();
  const isB2BFlowEnabled = useFeatureFlag(B2B_FEATURE_FLAG);
  const isCadEnabled = useFeatureFlag(CAD_CURRENCY_FEATURE_FLAG);

  const organization = shopperContext?.organization;
  const isOrganizationSession = shopperContext?.type === 'organization' && Boolean(organization);

  const { data: accounts } = useQuery<AccountDataPayload, Error, AuthorizedBuyerAccount[]>({
    ...accountDataQueryOptions<AccountDataPayload>(externalID),
    enabled: isB2BFlowEnabled && isOrganizationSession && Boolean(externalID) && Boolean(email),
    select: (payload) =>
      mapAccountContactRelationsToAccounts(
        payload?.data?.salesforceGetAccountData?.accountContactRelations
      ),
  });

  useEffect(() => {
    if (!isB2BFlowEnabled || !organization || !isOrganizationSession) {
      return;
    }

    const liveCurrency = resolveAccountCurrency(
      accounts?.find(({ accountId }) => accountId === organization.id)?.currency,
      isCadEnabled
    );

    if (
      liveCurrency &&
      liveCurrency !== resolveAccountCurrency(organization.currency, isCadEnabled)
    ) {
      setShopperContext({
        type: 'organization',
        organization: { ...organization, currency: liveCurrency },
      });
    }
  }, [
    accounts,
    isB2BFlowEnabled,
    isCadEnabled,
    isOrganizationSession,
    organization,
    setShopperContext,
  ]);
}
