import { NextApiRequest, NextApiResponse } from 'next';
import { fetchAccountDataFromMulesoft, setAPIRouteHeaders, validateApiRequest } from 'utils/index';
import { devMocksEnabled, mockAccountData } from 'lib/devSalesforceMocks';

const ALLOWED_ACCOUNT_FIELDS = [
  'communicationPreferences',
  'PreferredLanguage',
  'boardElectionEligible',
  'bodNominationAccess',
  'accountContactRelations',
] as const;

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  setAPIRouteHeaders(res, 'GET', req);
  const identity = await validateApiRequest(req, res);
  if (!identity) return;

  const { externalID, email } = identity;

  try {
    const data = await fetchAccountDataFromMulesoft(externalID, email);
    const accountData = data?.data?.salesforceGetAccountData;

    if (!accountData) {
      return res.status(200).send({ data: {} });
    }

    const salesforceGetAccountData: Partial<typeof accountData> = {};
    ALLOWED_ACCOUNT_FIELDS.forEach((field) => {
      if (field in accountData) {
        Object.assign(salesforceGetAccountData, { [field]: accountData[field] });
      }
    });

    return res.status(200).send({ data: { salesforceGetAccountData } });
  } catch (error) {
    console.error('Error while fetching account data', error);

    // Local-only mock when the allowlisted upstream is unreachable from a dev IP (see
    // devSalesforceMocks). Never active in production.
    if (devMocksEnabled()) {
      console.warn('[dev-mock] getAccountData upstream failed; serving mock payload');
      return res.status(200).send(mockAccountData());
    }

    return res.status(500).send({ error: 'Error while fetching account data.' });
  }
}
