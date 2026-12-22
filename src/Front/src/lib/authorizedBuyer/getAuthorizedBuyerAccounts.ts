import { fetchAccountData } from 'lib/accountData';

import { mapAccountContactRelationsToAccounts } from './mapFromAccountContactRelations';
import type { AuthorizedBuyerAccount, AuthorizedBuyerResponse } from './types';

type AccountDataPayload = {
  data?: { salesforceGetAccountData?: { accountContactRelations?: unknown } | null } | null;
};

export type AccountDataLoader = () => Promise<unknown>;

const fetchLiveAuthorizedBuyerAccounts = async (
  buyerId: string,
  loadAccountData: AccountDataLoader
): Promise<AuthorizedBuyerAccount[]> => {
  if (typeof window === 'undefined' || !buyerId) {
    return [];
  }

  try {
    const payload = (await loadAccountData()) as AccountDataPayload | undefined;
    const relations = payload?.data?.salesforceGetAccountData?.accountContactRelations;

    return mapAccountContactRelationsToAccounts(relations);
  } catch (error) {
    console.error('Failed to load live authorized buyer accounts', error);

    return [];
  }
};

export const getAuthorizedBuyerAccounts = async (
  buyerId: string,
  loadAccountData: AccountDataLoader = fetchAccountData
): Promise<AuthorizedBuyerResponse> => {
  const accounts = await fetchLiveAuthorizedBuyerAccounts(buyerId, loadAccountData);

  return {
    buyerId,
    accounts,
  };
};
