/**
 * @jest-environment jsdom
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';

import CartReservation from 'components/CartReservation/CartReservation';
import { QUERY_KEYS } from 'constants/queryKeys';

const mockFetchSession = jest.fn();
const mockRouter = {
  query: {} as Record<string, string>,
  isReady: true,
  replace: jest.fn(),
};
let mockPageEditing = false;

jest.mock('../../lib/reservation/fetchReservationSession', () => ({
  fetchReservationSession: (id: string) => mockFetchSession(id),
}));
jest.mock('next/router', () => ({ useRouter: () => mockRouter }));
jest.mock('@sitecore-jss/sitecore-jss-nextjs', () => ({
  useSitecoreContext: () => ({ sitecoreContext: { pageEditing: mockPageEditing } }),
}));
jest.mock('../../icons/index', () => ({ DangerIcon: () => null }));
jest.mock('../../ui/index', () => ({
  LoadingIndicator: () => null,
  Button: ({ label, onClick }: { label: string; onClick: () => void }) => (
    <button onClick={onClick}>{label}</button>
  ),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const WAITING = 'We are confirming your scheduled exam.';
const DELAYED = "We're having trouble connecting with Pearson";

const mockFetchCart = jest.fn();

// Stands in for the mini cart in the header, which keeps the cart query active on this page.
const MiniCart = () => {
  useQuery({
    queryKey: [QUERY_KEYS.ACTIVE_CART, 'cart-1'],
    queryFn: mockFetchCart,
    staleTime: Infinity,
  });
  return null;
};

let container: HTMLDivElement;
let root: Root;
let queryClient: QueryClient;

const advance = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms));

const renderPage = async () => {
  queryClient = new QueryClient();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root.render(
      <QueryClientProvider client={queryClient}>
        <MiniCart />
        <CartReservation />
      </QueryClientProvider>
    );
  });
  await advance(0);
};

const closePage = () => {
  act(() => root.unmount());
  queryClient.clear();
  container.remove();
};

describe('CartReservation', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    sessionStorage.clear();
    localStorage.clear();
    mockPageEditing = false;
    mockRouter.query = { reservationId: 'res-1' };
    mockRouter.isReady = true;
    mockFetchCart.mockResolvedValue({ id: 'cart-1' });
    mockFetchSession.mockResolvedValue({ status: 'pending' });
  });

  afterEach(() => {
    closePage();
    jest.useRealTimers();
  });

  it('keeps the customer waiting while the record is pending', async () => {
    await renderPage();
    await advance(10_000);

    expect(container.textContent).toContain(WAITING);
    expect(mockFetchSession.mock.calls.length).toBeGreaterThan(3);
    expect(mockFetchSession).toHaveBeenCalledWith('res-1');
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });

  it('refreshes the cart before returning the customer to it', async () => {
    await renderPage();
    expect(mockFetchCart).toHaveBeenCalledTimes(1);

    let finishCart: (cart: unknown) => void = () => undefined;
    mockFetchCart.mockReturnValue(new Promise((resolve) => (finishCart = resolve)));
    mockFetchSession.mockResolvedValue({ status: 'received' });
    await advance(2_100);

    expect(mockFetchCart).toHaveBeenCalledTimes(2);
    expect(mockRouter.replace).not.toHaveBeenCalled();

    finishCart({ id: 'cart-1' });
    await advance(0);
    expect(mockRouter.replace).toHaveBeenCalledTimes(1);
    expect(mockRouter.replace).toHaveBeenCalledWith('/cart');

    const calls = mockFetchSession.mock.calls.length;
    await advance(10_000);
    expect(mockFetchSession).toHaveBeenCalledTimes(calls);
  });

  it('does not strand the customer when the cart refresh hangs', async () => {
    await renderPage();
    mockFetchCart.mockReturnValue(new Promise(() => undefined));
    mockFetchSession.mockResolvedValue({ status: 'received' });

    await advance(2_100);
    expect(mockRouter.replace).not.toHaveBeenCalled();
    await advance(5_000);
    expect(mockRouter.replace).toHaveBeenCalledWith('/cart');
  });

  it('offers a way forward after 20 seconds and still acts on a late record', async () => {
    await renderPage();
    await advance(19_900);
    expect(container.textContent).toContain(WAITING);

    await advance(200);
    expect(container.textContent).toContain(DELAYED);
    expect(container.textContent).not.toContain(WAITING);

    mockFetchSession.mockResolvedValue({ status: 'received' });
    await advance(2_100);
    expect(mockRouter.replace).toHaveBeenCalledWith('/cart');
  });

  it('takes the customer to the cart from the delayed message', async () => {
    await renderPage();
    await advance(20_100);

    act(() => container.querySelector('button')?.click());
    await advance(0);
    expect(mockRouter.replace).toHaveBeenCalledWith('/cart');
  });

  it('remembers the reservation for the cart and checkout', async () => {
    await renderPage();

    expect(localStorage.getItem('active-reservation-id-isc2')).toBe('res-1');
  });

  it('keeps polling through request errors', async () => {
    mockFetchSession.mockRejectedValueOnce(new Error('offline'));
    await renderPage();
    expect(container.textContent).toContain(WAITING);

    mockFetchSession.mockResolvedValue({ status: 'received' });
    await advance(2_100);
    expect(mockRouter.replace).toHaveBeenCalledWith('/cart');
  });

  it('does not restart the wait when the page is refreshed', async () => {
    await renderPage();
    await advance(15_000);
    closePage();

    await renderPage();
    expect(container.textContent).toContain(WAITING);
    await advance(5_100);
    expect(container.textContent).toContain(DELAYED);
  });

  it('stops polling a forgotten tab', async () => {
    await renderPage();
    await advance(5 * 60_000 + 2_000);

    const calls = mockFetchSession.mock.calls.length;
    await advance(60_000);
    expect(mockFetchSession).toHaveBeenCalledTimes(calls);
  });

  it('offers the way forward at once when there is no reservation id', async () => {
    mockRouter.query = {};
    await renderPage();

    expect(container.textContent).toContain(DELAYED);
    expect(mockFetchSession).not.toHaveBeenCalled();
  });

  it('shows both states and stays put in the Sitecore editor', async () => {
    mockPageEditing = true;
    mockFetchSession.mockResolvedValue({ status: 'received' });
    await renderPage();
    await advance(5_000);

    expect(container.textContent).toContain(WAITING);
    expect(container.textContent).toContain(DELAYED);
    expect(mockFetchSession).not.toHaveBeenCalled();
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });
});
