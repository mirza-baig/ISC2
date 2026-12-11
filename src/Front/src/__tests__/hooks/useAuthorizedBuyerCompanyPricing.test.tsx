/**
 * @jest-environment jsdom
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { QueryClientProvider } from '@tanstack/react-query';

import useAuthorizedBuyerCompanyPricing from 'hooks/prices/useAuthorizedBuyerCompanyPricing';
import { loadCompanyPrice } from 'hooks/prices/companyPriceBatcher';
import { createQueryClient } from 'lib/queryClient';

const mockAddSkuToPricingQueue = jest.fn();
let mockPricingChannelId: string | undefined;
let mockProductPrices: Record<string, object> = {};
let mockOtherGroupPriceCents: Record<string, Record<string, number>> = {};

jest.mock('providers/index', () => ({
  useUserSession: () => ({ currencyCode: 'USD' }),
  useStandalonePrices: () => ({
    productPrices: mockProductPrices,
    otherGroupPriceCents: mockOtherGroupPriceCents,
    pricingChannelId: mockPricingChannelId,
    addSkuToPricingQueue: mockAddSkuToPricingQueue,
  }),
}));
jest.mock('hooks/cart/useAuthorizedBuyerPricingVoucher', () => ({
  __esModule: true,
  default: () => ({ voucher: 'voucher-token' }),
}));
jest.mock('lib/authorizedBuyer', () => ({
  decodeAuthorizedBuyerPricingVoucher: () => ({ accountId: 'acct-1' }),
}));
jest.mock('hooks/prices/useGetDistributionChannel', () => ({
  __esModule: true,
  default: () => ({
    distributionChannel: { id: 'ch-own', key: 'tier20-ch' },
    distributionChannels: [{ id: 'ch-base', key: 'tier10-ch' }],
  }),
}));
jest.mock('hooks/prices/companyPriceBatcher', () => ({
  loadCompanyPrice: jest.fn().mockResolvedValue(1234),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SKUS = ['A', 'B'];
let result: ReturnType<typeof useAuthorizedBuyerCompanyPricing>;
const Harness = () => {
  result = useAuthorizedBuyerCompanyPricing(SKUS);
  return null;
};

let container: HTMLDivElement;
let root: Root;
const render = async () => {
  const client = createQueryClient();
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <Harness />
      </QueryClientProvider>
    );
  });
};

describe('useAuthorizedBuyerCompanyPricing', () => {
  beforeEach(() => {
    mockPricingChannelId = undefined;
    mockProductPrices = {};
    mockOtherGroupPriceCents = {};
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('reads company prices from the catalogue response when it prices the same channel', async () => {
    mockPricingChannelId = 'ch-base';
    mockProductPrices = { A: {}, B: {} };
    mockOtherGroupPriceCents = { A: { 'acct-1': 900, 'acct-2': 500 } };

    await render();

    expect(loadCompanyPrice).not.toHaveBeenCalled();
    expect(mockAddSkuToPricingQueue).toHaveBeenCalledWith(SKUS);
    expect([...result.companyPriceCentsBySku]).toEqual([['A', 900]]);
    expect(result.isGettingCompanyPrices).toBe(false);
  });

  it('is still loading while the catalogue has not settled a SKU', async () => {
    mockPricingChannelId = 'ch-base';
    mockProductPrices = { A: {} };

    await render();

    expect(result.isGettingCompanyPrices).toBe(true);
    expect(loadCompanyPrice).not.toHaveBeenCalled();
  });

  it('requests company prices itself when the catalogue prices another channel', async () => {
    mockPricingChannelId = 'ch-own';

    await render();

    expect(loadCompanyPrice).toHaveBeenCalledTimes(2);
    expect(loadCompanyPrice).toHaveBeenCalledWith(
      { accountId: 'acct-1', currencyCode: 'USD', channelId: 'ch-base' },
      'A'
    );
    expect(mockAddSkuToPricingQueue).not.toHaveBeenCalled();
  });

  it('makes no request until the catalogue channel is known', async () => {
    await render();

    expect(loadCompanyPrice).not.toHaveBeenCalled();
    expect(result.isGettingCompanyPrices).toBe(true);
  });
});
