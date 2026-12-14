import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { useQuery } from '@tanstack/react-query';

import { QUERY_KEYS } from 'constants/queryKeys';
import {
  getActiveReservationId,
  subscribeToActiveReservationId,
} from 'lib/reservation/activeReservation';
import { fetchReservationSession } from 'lib/reservation/fetchReservationSession';
import { ExamAppointment, ReservationSession } from 'types/reservation';

const DETAILS_STALE_TIME_MS = 60 * 1000;

const getServerSnapshot = () => null;

/**
 * The exam the customer scheduled with Pearson VUE and how long its seat is held. Nothing is
 * returned once the hold has ended.
 */
export default function useExamReservation() {
  const reservationId = useSyncExternalStore(
    subscribeToActiveReservationId,
    getActiveReservationId,
    getServerSnapshot
  );

  const { data } = useQuery<ReservationSession>({
    queryKey: [QUERY_KEYS.RESERVATION_DETAILS, reservationId],
    queryFn: () => fetchReservationSession(reservationId as string),
    enabled: Boolean(reservationId),
    staleTime: DETAILS_STALE_TIME_MS,
    refetchOnWindowFocus: false,
    retry: false,
  });

  const expiresAt =
    data?.status === 'received' && data.holdExpiresAt ? Date.parse(data.holdExpiresAt) : NaN;
  const [isExpired, setIsExpired] = useState(false);

  useEffect(() => {
    if (Number.isNaN(expiresAt)) {
      return;
    }

    const remaining = expiresAt - Date.now();
    setIsExpired(remaining <= 0);

    if (remaining <= 0) {
      return;
    }

    const timer = setTimeout(() => setIsExpired(true), remaining);

    return () => clearTimeout(timer);
  }, [expiresAt]);

  const isHeld = !Number.isNaN(expiresAt) && !isExpired;
  const appointments = data?.appointments;

  const getAppointment = useCallback(
    (sku?: string): ExamAppointment | undefined =>
      isHeld && sku ? appointments?.find((appointment) => appointment.sku === sku) : undefined,
    [appointments, isHeld]
  );

  return { getAppointment, holdExpiresAt: isHeld ? expiresAt : undefined };
}
