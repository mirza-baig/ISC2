import { useQuery } from '@tanstack/react-query';
import { accountDataQueryOptions } from 'lib/accountData';
import useLoggedUser from './useLoggedUser';

interface CommunicationPreferences {
  certificationResources: boolean;
  continuingEducation: boolean;
  memberOffers: boolean;
  newsAndResources: boolean;
  centerForCyber: boolean;
}

/**
 * Salesforce B2B account relationship. `roles` is a semicolon-delimited multi-picklist
 * (e.g. "Allocator;Authorized Buyer") — split on `;` before comparing.
 */
export interface AccountContactRelation {
  accountId?: string;
  accountName?: string;
  roles?: string | null;
  accountType?: string;
}

interface AccountData {
  data: {
    salesforceGetAccountData: {
      communicationPreferences: CommunicationPreferences;
      boardElectionEligible?: boolean;
      bodNominationAccess?: boolean;
      PreferredLanguage?: string;
      accountContactRelations?: AccountContactRelation[];
    };
  };
}

export default function useGetAccountData() {
  const { externalID } = useLoggedUser();

  // Shared with every other account-data reader (see lib/accountData). This used to keep
  // react-query's defaults, so it re-requested on every banner mount and every tab focus.
  return useQuery<AccountData>({
    ...accountDataQueryOptions<AccountData>(externalID),
    enabled: !!externalID,
  });
}
