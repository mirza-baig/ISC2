import { fetchAccountData } from 'lib/accountData';

import { mapAccountContactRelationsToAccounts } from './mapFromAccountContactRelations';
import type { AuthorizedBuyerAccount, AuthorizedBuyerResponse } from './types';

type AccountDataPayload = {
  data?: { salesforceGetAccountData?: { accountContactRelations?: unknown } | null } | null;
};

/** Loads the raw getAccountData payload; rejects when it cannot. */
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

/**
 * Never rejects: any failure resolves to no accounts. Pass `loadAccountData` to read the payload
 * through the shared react-query account-data query (see lib/accountData) instead of a request of
 * its own.
 */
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
