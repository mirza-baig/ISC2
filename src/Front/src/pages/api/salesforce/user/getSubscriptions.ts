import { NextApiRequest, NextApiResponse } from 'next';
import { setAPIRouteHeaders, validateApiRequest } from 'utils/index';
import { devMocksEnabled, mockSubscriptions } from 'lib/devSalesforceMocks';

export default async function getSubscriptions(req: NextApiRequest, res: NextApiResponse) {
  setAPIRouteHeaders(res, 'GET', req);

  const identity = await validateApiRequest(req, res);
  if (!identity) return;

  const { externalID, email } = identity;

  try {
    const response = await fetch(
      `${process.env.SALESFORCE_CLOUDHUB_URL}/v1/user/subscriptions?externalID=${encodeURIComponent(
        externalID
      )}&email=${encodeURIComponent(email)}`,
      {
        method: 'GET',
        headers: {
          client_id: process.env.SALESFORCE_CLOUDHUB_ID ?? '',
          client_secret: process.env.SALESFORCE_CLOUDHUB_SECRET ?? '',
        },
      }
    );

    const data = await response.json();

    if (!response.ok || data?.error) {
      // Includes the upstream HTTP status so an IP-allowlist rejection (commonly 403) is
      // distinguishable from bad credentials (401) in the server log.
      console.error(
        `Error while fetching subscriptions (upstream ${response.status})`,
        data.error || data.message || data.Description
      );
      throw 'Error while fetching subscriptions. See server logs for more information.';
    }

    return res.status(200).send(data || []);
  } catch (error) {
    // Local-only: when the CloudHub upstream is unreachable from a non-allowlisted dev IP, serve a
    // mock so the rest of the app runs. Never active in production (see devSalesforceMocks).
    if (devMocksEnabled()) {
      console.warn('[dev-mock] getSubscriptions upstream failed; serving mock payload');
      return res.status(200).send(mockSubscriptions());
    }

    return res.status(500).send({ error });
  }
}
