/**
 * @jest-environment jsdom
 */
import { fetchReservationSession } from 'lib/reservation/fetchReservationSession';

const mockPost = jest.fn();

jest.mock('../../utils/getServiceLayerAPI', () => ({
  getServiceLayerAPI: async () => ({ post: mockPost }),
}));

const cartWith = (...lines: [string, string][]) => ({
  data: {
    data: {
      isc2GetCart: {
        lineItems: lines.map(([type, sku]) => ({ productType: { name: type }, variant: { sku } })),
      },
    },
  },
});

const ENV_KEYS = [
  'NEXT_PUBLIC_RESERVATION_MOCK_SCENARIO',
  'NEXT_PUBLIC_RESERVATION_MOCK_SKU',
  'NEXT_PUBLIC_RESERVATION_MOCK_HOLD_MINUTES',
];

describe('fetchReservationSession', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-12-14T12:00:00Z'));
    localStorage.clear();
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    ENV_KEYS.forEach((key) => delete process.env[key]);
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('uses the received scenario when none is configured', async () => {
    process.env.NEXT_PUBLIC_RESERVATION_MOCK_SKU = 'EXAM-CISSP';

    await expect(fetchReservationSession('unset')).resolves.toEqual({ status: 'pending' });
    jest.advanceTimersByTime(5_000);

    await expect(fetchReservationSession('unset')).resolves.toMatchObject({
      status: 'received',
      holdExpiresAt: '2026-12-14T12:30:05.000Z',
    });
  });

  it('reports the record and its hold after a short wait in the received scenario', async () => {
    process.env.NEXT_PUBLIC_RESERVATION_MOCK_SCENARIO = 'received';
    process.env.NEXT_PUBLIC_RESERVATION_MOCK_SKU = 'EXAM-CISSP';

    await expect(fetchReservationSession('a')).resolves.toEqual({ status: 'pending' });
    jest.advanceTimersByTime(5_000);

    const session = await fetchReservationSession('a');
    expect(session.status).toBe('received');
    expect(session.holdExpiresAt).toBe('2026-12-14T12:30:05.000Z');
    expect(session.appointments).toEqual([
      expect.objectContaining({ sku: 'EXAM-CISSP', timeZone: 'America/Chicago' }),
    ]);
  });

  it('schedules the exam already in the cart when no SKU is set', async () => {
    process.env.NEXT_PUBLIC_RESERVATION_MOCK_SCENARIO = 'received';
    localStorage.setItem('active-cart-id-isc2', JSON.stringify('cart-1'));
    mockPost.mockResolvedValue(
      cartWith(['Exam Prep', 'PREP-BOOK'], ['Exams', 'EXAM-CCSP'], ['Kits', 'KIT'])
    );
    await fetchReservationSession('e');
    jest.advanceTimersByTime(5_000);

    const session = await fetchReservationSession('e');
    expect(mockPost).toHaveBeenCalledWith('', {
      query: 'GET_ACTIVE_CART',
      variables: { cartInfo: { cartID: 'cart-1' } },
    });
    expect(session.appointments?.map(({ sku }) => sku)).toEqual(['EXAM-CCSP']);
  });

  it('schedules nothing when there is no cart', async () => {
    process.env.NEXT_PUBLIC_RESERVATION_MOCK_SCENARIO = 'received';
    await fetchReservationSession('f');
    jest.advanceTimersByTime(5_000);

    await expect(fetchReservationSession('f')).resolves.toMatchObject({ appointments: [] });
    expect(mockPost).not.toHaveBeenCalled();
  });

  it('keeps the same reservation across page loads', async () => {
    process.env.NEXT_PUBLIC_RESERVATION_MOCK_SCENARIO = 'received';
    await fetchReservationSession('b');
    jest.advanceTimersByTime(60_000);

    await jest.isolateModulesAsync(async () => {
      // A fresh module, as after a reload: the start time comes from storage.
      const fresh = await import('lib/reservation/fetchReservationSession');

      await expect(fresh.fetchReservationSession('b')).resolves.toMatchObject({
        holdExpiresAt: '2026-12-14T12:30:05.000Z',
      });
    });
  });

  it('can shorten the hold for testing', async () => {
    process.env.NEXT_PUBLIC_RESERVATION_MOCK_SCENARIO = 'received';
    process.env.NEXT_PUBLIC_RESERVATION_MOCK_HOLD_MINUTES = '2';
    await fetchReservationSession('c');
    jest.advanceTimersByTime(5_000);

    await expect(fetchReservationSession('c')).resolves.toMatchObject({
      holdExpiresAt: '2026-12-14T12:02:05.000Z',
    });
  });

  it('stays pending in the delayed scenario', async () => {
    process.env.NEXT_PUBLIC_RESERVATION_MOCK_SCENARIO = 'delayed';

    await fetchReservationSession('d');
    jest.advanceTimersByTime(60_000);
    await expect(fetchReservationSession('d')).resolves.toEqual({ status: 'pending' });
  });
});
