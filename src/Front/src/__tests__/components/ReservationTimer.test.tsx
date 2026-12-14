/**
 * @jest-environment jsdom
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import ReservationTimer from 'components/Reservation/ReservationTimer';
import ScheduledExamDetails from 'components/Reservation/ScheduledExamDetails';
import { setActiveReservationId } from 'lib/reservation/activeReservation';

const mockFetchSession = jest.fn();
let mockLineItems: { variant: { sku: string } }[] = [];

jest.mock('../../lib/reservation/fetchReservationSession', () => ({
  fetchReservationSession: (id: string) => mockFetchSession(id),
}));
jest.mock('../../providers/index', () => ({
  useCart: () => ({ activeCart: { lineItems: mockLineItems } }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const NOW = new Date('2026-12-14T12:00:00Z').getTime();

const heldSession = (minutes: number) => ({
  status: 'received',
  holdExpiresAt: new Date(NOW + minutes * 60_000).toISOString(),
  appointments: [
    {
      sku: 'EXAM-CISSP',
      testCenter: 'Pearson VUE Testing Center — New Ulm, MN',
      startsAt: '2026-10-15T15:00:00Z',
      timeZone: 'America/Chicago',
    },
  ],
});

let container: HTMLDivElement;
let root: Root;
let queryClient: QueryClient;

const advance = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms));

const render = async (sku = 'EXAM-CISSP') => {
  queryClient = new QueryClient();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root.render(
      <QueryClientProvider client={queryClient}>
        <ScheduledExamDetails sku={sku} />
        <ReservationTimer variant="summary" />
      </QueryClientProvider>
    );
  });
  await advance(0);
};

const text = () => container.textContent ?? '';

describe('scheduled exam details and seat timer', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(NOW);
    localStorage.clear();
    mockLineItems = [{ variant: { sku: 'EXAM-CISSP' } }];
    mockFetchSession.mockResolvedValue(heldSession(30));
    setActiveReservationId('res-1');
  });

  afterEach(() => {
    act(() => root.unmount());
    queryClient.clear();
    container.remove();
    jest.useRealTimers();
  });

  it('shows the test center, start time and a ticking countdown', async () => {
    await render();

    expect(mockFetchSession).toHaveBeenCalledWith('res-1');
    expect(text()).toContain('Scheduled');
    expect(text()).toContain('Pearson VUE Testing Center — New Ulm, MN');
    expect(text()).toContain('October 15, 2026 at 10:00 AM CDT');
    expect(text()).toContain('30:00');

    await advance(61_000);
    expect(text()).toContain('28:59');
    expect(container.querySelector('[role="timer"]')?.getAttribute('aria-label')).toBe(
      'Exam seat held for 28 more minutes'
    );
  });

  it('removes both once the hold ends', async () => {
    mockFetchSession.mockResolvedValue(heldSession(1));
    await render();
    expect(text()).toContain('01:00');

    await advance(60_000);
    expect(text()).toBe('');
  });

  it('shows nothing for a line that is not the scheduled exam', async () => {
    mockLineItems = [{ variant: { sku: 'TEXTBOOK' } }];
    await render('TEXTBOOK');

    expect(text()).toBe('');
  });

  it('shows nothing while the record is still pending', async () => {
    mockFetchSession.mockResolvedValue({ status: 'pending' });
    await render();

    expect(text()).toBe('');
  });

  it('shows nothing without a reservation', async () => {
    setActiveReservationId(null);
    await render();

    expect(mockFetchSession).not.toHaveBeenCalled();
    expect(text()).toBe('');
  });

  it('picks up a reservation saved after it mounted', async () => {
    setActiveReservationId(null);
    await render();
    expect(text()).toBe('');

    act(() => setActiveReservationId('res-2'));
    await advance(0);
    expect(mockFetchSession).toHaveBeenCalledWith('res-2');
    expect(text()).toContain('30:00');
  });
});
