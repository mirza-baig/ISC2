import { LOCALSTORAGE_KEYS } from 'constants/localStorageKeys';
import { Cart } from 'types/index';
import { ExamAppointment, ReservationSession } from 'types/reservation';
import { getServiceLayerAPI } from 'utils/getServiceLayerAPI';

const MOCK_RECEIVED_AFTER_MS = 5 * 1000;
const MOCK_DEFAULT_HOLD_MINUTES = 30;
const MOCK_STARTED_AT_KEY = 'reservation-mock-started-at-isc2';

// Kept in localStorage so that the cart, after a reload, sees the same mock reservation.
const getMockStartedAt = (reservationId: string) => {
  const key = `${MOCK_STARTED_AT_KEY}-${reservationId}`;
  const stored = Number(localStorage.getItem(key));

  if (stored) {
    return stored;
  }

  const now = Date.now();
  localStorage.setItem(key, String(now));

  return now;
};

// With no SKU configured, the mock schedules the exam already in the active cart.
const findExamSkuInCart = async (): Promise<string | undefined> => {
  try {
    const cartID = JSON.parse(localStorage.getItem(LOCALSTORAGE_KEYS.ACTIVE_CART_ID) || '""');

    if (!cartID) {
      return undefined;
    }

    const api = await getServiceLayerAPI();
    const { data } = await api.post('', {
      query: 'GET_ACTIVE_CART',
      variables: { cartInfo: { cartID } },
    });
    const lineItems: Cart['lineItems'] = data?.data?.isc2GetCart?.lineItems ?? [];
    const typeOf = (lineItem: Cart['lineItems'][number]) =>
      lineItem.productType?.name?.toLowerCase();
    const line =
      lineItems.find((lineItem) => typeOf(lineItem) === 'exams') ??
      lineItems.find((lineItem) => typeOf(lineItem)?.includes('exam')) ??
      lineItems[0];

    return line?.variant?.sku;
  } catch {
    return undefined;
  }
};

const getMockAppointments = async (receivedAt: number): Promise<ExamAppointment[]> => {
  const sku = process.env.NEXT_PUBLIC_RESERVATION_MOCK_SKU || (await findExamSkuInCart());

  if (!sku) {
    console.warn('Mock reservation: no exam in the cart, so nothing is shown as scheduled.');
    return [];
  }

  const startsAt = new Date(receivedAt + 14 * 24 * 60 * 60 * 1000);
  startsAt.setUTCHours(15, 0, 0, 0);

  return [
    {
      sku,
      testCenter: 'Pearson VUE Testing Center — New Ulm, MN',
      startsAt: startsAt.toISOString(),
      timeZone: 'America/Chicago',
    },
  ];
};

const getMockSession = async (
  reservationId: string,
  scenario: string
): Promise<ReservationSession> => {
  const receivedAt = getMockStartedAt(reservationId) + MOCK_RECEIVED_AFTER_MS;

  if (scenario !== 'received' || Date.now() < receivedAt) {
    return { status: 'pending' };
  }

  const holdMinutes =
    Number(process.env.NEXT_PUBLIC_RESERVATION_MOCK_HOLD_MINUTES) || MOCK_DEFAULT_HOLD_MINUTES;

  return {
    status: 'received',
    holdExpiresAt: new Date(receivedAt + holdMinutes * 60 * 1000).toISOString(),
    appointments: await getMockAppointments(receivedAt),
  };
};

// TEMPORARY (QA): the mock runs by default, with no environment settings needed. Remove it, or put
// the "not configured" check back, before this reaches production.
const MOCK_DEFAULT_SCENARIO = 'received';

/**
 * The only place that knows where the reservation comes from.
 *
 * TODO(ITDEV-1125): the service layer has no reservation operation yet. Replace the body with the
 * real request and map its response to ReservationSession. Until then it returns mock data:
 * NEXT_PUBLIC_RESERVATION_MOCK_SCENARIO picks "received" (the default) or "delayed",
 * NEXT_PUBLIC_RESERVATION_MOCK_HOLD_MINUTES shortens the hold (default 30), and
 * NEXT_PUBLIC_RESERVATION_MOCK_SKU picks the exam it schedules (by default, the exam in the cart).
 */
export const fetchReservationSession = async (
  reservationId: string
): Promise<ReservationSession> => {
  const scenario = process.env.NEXT_PUBLIC_RESERVATION_MOCK_SCENARIO || MOCK_DEFAULT_SCENARIO;

  return getMockSession(reservationId, scenario);
};
