/**
 * @jest-environment jsdom
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { StandalonePricesProvider, useStandalonePrices } from 'providers/standalonePrices';
import type { OtherGroupPriceCents } from 'hooks/prices/useGetStandalonePrices';
import type { StandalonePrice, StandalonePriceMapping } from 'types/pricing';

const mockRefetch = jest.fn();
let mockSkuList: string[] = [];
let mockResponse: StandalonePriceMapping | undefined;
let mockOtherGroups: OtherGroupPriceCents | undefined;
let mockError: Error | null = null;
let mockIsResolvingAccess = false;
let mockIsFetching = false;

jest.mock('hooks/index', () => ({
  useGetStandalonePrices: ({ skuList }: { skuList: string[] }) => {
    mockSkuList = skuList;
    return {
      standalonePrices: mockResponse,
      otherGroupPriceCents: mockOtherGroups,
      standalonePricesError: mockError,
      isGettingStandalonePrices: mockIsFetching,
      refetch: mockRefetch,
    };
  },
  useGetDistributionChannel: () => ({
    distributionChannel: { id: 'ch-1', key: 'ch-key' },
    distributionChannels: [],
    isGettingDistributionChannel: false,
  }),
  useB2BCartAccess: () => ({
    isFeatureEnabled: true,
    isAuthorizedBuyer: false,
    isResolvingAccess: mockIsResolvingAccess,
  }),
  useLoggedUser: () => ({ isUserNotLoggedIn: true, isGettingUser: false }),
  useGetSubscriptions: () => ({ isGettingSubscriptions: false, isSuspended: false }),
}));
jest.mock('providers/userSession', () => ({
  useUserSession: () => ({ currencyCode: 'USD' }),
}));
jest.mock('next/router', () => ({
  useRouter: () => ({ events: { on: jest.fn(), off: jest.fn() } }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const price = (sku: string) =>
  ({ 'cg-non-members': { sku } as unknown as StandalonePrice } as StandalonePriceMapping[string]);

let context: ReturnType<typeof useStandalonePrices>;
const Probe = () => {
  context = useStandalonePrices();
  return null;
};

let container: HTMLDivElement;
let root: Root;
const render = () =>
  act(() => {
    root.render(
      <StandalonePricesProvider>
        <Probe />
      </StandalonePricesProvider>
    );
  });

const advance = (ms: number) =>
  act(() => {
    jest.advanceTimersByTime(ms);
  });

const queue = (skus: string[]) => act(() => context.addSkuToPricingQueue(skus));

describe('StandalonePricesProvider', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockSkuList = [];
    mockResponse = undefined;
    mockOtherGroups = undefined;
    mockError = null;
    mockIsResolvingAccess = false;
    mockIsFetching = false;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    jest.useRealTimers();
  });

  it('sends SKUs queued a moment apart in one request', () => {
    render();

    queue(['A']);
    advance(20);
    queue(['B']);
    expect(mockRefetch).not.toHaveBeenCalled();

    advance(50);
    expect(mockRefetch).toHaveBeenCalledTimes(1);
    expect(mockSkuList).toEqual(['A', 'B']);
  });

  it('settles a batch and does not request its SKUs again', () => {
    render();
    queue(['A', 'B']);
    advance(50);

    // The request runs, then answers.
    mockIsFetching = true;
    render();
    mockIsFetching = false;
    mockResponse = { A: price('A') };
    render();
    expect(context.productPrices).toEqual({ A: price('A'), B: {} });

    queue(['A', 'B', 'C']);
    advance(50);
    expect(mockRefetch).toHaveBeenCalledTimes(2);
    expect(mockSkuList).toEqual(['C']);
  });

  it('settles a failed batch as answered so waiting rows are released', () => {
    render();
    queue(['A']);
    advance(50);

    mockError = new Error('gateway');
    render();

    expect(context.productPrices).toEqual({ A: {} });
  });

  it("exposes the response's other customer-group prices (e.g. company prices)", () => {
    render();
    queue(['A']);
    advance(50);

    mockResponse = { A: price('A') };
    mockOtherGroups = { A: { 'acct-1': 900 } };
    render();

    expect(context.otherGroupPriceCents).toEqual({ A: { 'acct-1': 900 } });
  });

  it('publishes its pricing channel only once B2B access is resolved', () => {
    mockIsResolvingAccess = true;
    render();
    expect(context.pricingChannelId).toBeUndefined();

    mockIsResolvingAccess = false;
    render();
    expect(context.pricingChannelId).toBe('ch-1');
  });
});
