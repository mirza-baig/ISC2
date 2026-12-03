import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';

import { useShopperContext } from 'providers/index';
import { accountDataQueryOptions } from 'lib/accountData';
import {
  findAccountOwnerEmail,
  isAuthorizedBuyer as matchAuthorizedBuyer,
  mapAccountContactRelationsToAccounts,
  toAccountContactRelations,
  type AccountContactRelation,
  type AuthorizedBuyerAccount,
} from 'lib/authorizedBuyer';

import useLoggedUser from '../useLoggedUser';

type AccountDataResponse = {
  data?: {
    salesforceGetAccountData?: {
      accountContactRelations?: unknown;
    } | null;
  } | null;
};

export type AuthorizedBuyerState = {
  isAuthorizedBuyer: boolean;
  isResolvingAuthorizedBuyer: boolean;
  relations: AccountContactRelation[];
  authorizedBuyerAccounts: AuthorizedBuyerAccount[];
  accountOwnerEmail?: string;
};

export type AuthorizedBuyerOptions = {
  enabled?: boolean;
};

export default function useAuthorizedBuyer({
  enabled = true,
}: AuthorizedBuyerOptions = {}): AuthorizedBuyerState {
  const { externalID } = useLoggedUser();
  const { shopperContext } = useShopperContext();

  const isQueryEnabled = enabled && Boolean(externalID);

  const { data, isLoading } = useQuery<AccountDataResponse>({
    ...accountDataQueryOptions<AccountDataResponse>(externalID),
    enabled: isQueryEnabled,
    refetchOnMount: false,
  });

  const rawRelations = data?.data?.salesforceGetAccountData?.accountContactRelations;

  const relations = useMemo(() => toAccountContactRelations(rawRelations), [rawRelations]);

  const authorizedBuyerAccounts = useMemo(
    () => mapAccountContactRelationsToAccounts(rawRelations),
    [rawRelations]
  );

  const selectedAccountId = shopperContext?.organization?.id;

  const hasRole = useMemo(
    () => matchAuthorizedBuyer(relations, selectedAccountId),
    [relations, selectedAccountId]
  );

  const accountOwnerEmail = useMemo(
    () => findAccountOwnerEmail(relations, selectedAccountId),
    [relations, selectedAccountId]
  );

  return {
    isAuthorizedBuyer: hasRole,
    isResolvingAuthorizedBuyer: isQueryEnabled && isLoading,
    relations,
    authorizedBuyerAccounts,
    accountOwnerEmail,
  };
}
