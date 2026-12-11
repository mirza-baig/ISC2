/**
 * Dev-only fallbacks for the IP-allowlisted Salesforce/CloudHub endpoints.
 *
 * The deployed environments call CloudHub from an allowlisted egress IP. A developer's laptop is
 * not on that allowlist, so these endpoints 500 from localhost even though the rest of the app is
 * fine — which blocks local testing of anything downstream (the cart, currency, subscriptions UI).
 *
 * These fallbacks let you run the app locally against mock payloads WITHOUT touching the allowlist.
 * They are inert unless BOTH hold:
 *   - NODE_ENV !== 'production'  (never compiled into a production build), and
 *   - SALESFORCE_DEV_MOCKS === 'true'  (opt in from your .env.local)
 *
 * Each route uses them only in its failure path, so when you ARE on the VPN (or your IP is
 * allowlisted) the real upstream answers and these never run. Edit the payloads to match the
 * account you want to simulate.
 */

export const devMocksEnabled = (): boolean =>
  process.env.NODE_ENV !== 'production' && process.env.SALESFORCE_DEV_MOCKS === 'true';

/** Shape returned by /api/salesforce/user/getSubscriptions (an array; the hook picks one). */
export const mockSubscriptions = () => [
  {
    enrollmentStart: '2026-01-01',
    enrollmentEnd: '2027-01-01',
    isCancelled: 'false',
    cancelledReason: null,
    gracePeriodEndDate: '2027-02-01',
    paymentStatus: 'not due',
    status: 'active',
    AMFType: 'Standard',
    UpgradeAMFType: '',
    remainingDays: 365,
    sku: 'CISSP-AMF',
    subscriptionPaidThroughDate: '2027-01-01',
    cpeStatus: null,
  },
];

/** Shape returned by /api/salesforce/user/getAccountData. */
export const mockAccountData = () => ({
  data: {
    salesforceGetAccountData: {
      communicationPreferences: {},
      PreferredLanguage: 'en',
      boardElectionEligible: false,
      bodNominationAccess: false,
      accountContactRelations: [],
    },
  },
});
