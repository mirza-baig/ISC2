import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';

import { QUERY_KEYS } from 'constants/queryKeys';
import {
  RESERVATION_DELAYED_AFTER_MS,
  RESERVATION_POLL_INTERVAL_MS,
  RESERVATION_POLL_LIMIT_MS,
  RESERVATION_STARTED_AT_KEY,
} from 'constants/reservation';
import { fetchReservationSession } from 'lib/reservation/fetchReservationSession';
import { ReservationSession } from 'types/reservation';

// Kept in sessionStorage so that refreshing the page does not restart the wait.
const getStartedAt = (reservationId: string) => {
  const key = `${RESERVATION_STARTED_AT_KEY}-${reservationId}`;
  const stored = Number(sessionStorage.getItem(key));

  if (stored) {
    return stored;
  }

  const now = Date.now();
  sessionStorage.setItem(key, String(now));

  return now;
};

export default function useReservationSession(reservationId?: string) {
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [isDelayed, setIsDelayed] = useState(false);

  useEffect(() => {
    if (!reservationId) {
      return;
    }

    const start = getStartedAt(reservationId);
    setStartedAt(start);
    setIsDelayed(false);

    const timer = setTimeout(
      () => setIsDelayed(true),
      Math.max(0, start + RESERVATION_DELAYED_AFTER_MS - Date.now())
    );

    return () => clearTimeout(timer);
  }, [reservationId]);

  const { data } = useQuery<ReservationSession>({
    queryKey: [QUERY_KEYS.RESERVATION_SESSION, reservationId],
    queryFn: () => fetchReservationSession(reservationId as string),
    enabled: Boolean(reservationId) && startedAt !== null,
    // A failed request is not a failed reservation: the next poll is the retry.
    retry: false,
    refetchInterval: ({ state }) => {
      const isFinished =
        state.data?.status === 'received' ||
        (startedAt !== null && Date.now() - startedAt >= RESERVATION_POLL_LIMIT_MS);

      return isFinished ? false : RESERVATION_POLL_INTERVAL_MS;
    },
    refetchIntervalInBackground: true,
    // A status cached from an earlier visit must not send the customer on.
    gcTime: 0,
  });

  const isReceived = data?.status === 'received';

  return { isReceived, isDelayed: isDelayed && !isReceived };
}
