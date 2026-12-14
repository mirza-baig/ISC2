// TODO(ITDEV-1125): confirm the parameter name Pearson VUE returns the customer with.
export const RESERVATION_ID_PARAM_NAME = 'reservationId';

export const RESERVATION_STARTED_AT_KEY = 'reservation-started-at-isc2';

export const RESERVATION_POLL_INTERVAL_MS = 2 * 1000;

/** How long the customer waits before being offered a way forward without the schedule record. */
export const RESERVATION_DELAYED_AFTER_MS = 20 * 1000;

/** Polling outlives the delayed message, so a late record still counts, but not a forgotten tab. */
export const RESERVATION_POLL_LIMIT_MS = 5 * 60 * 1000;
