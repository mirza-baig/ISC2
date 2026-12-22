import { LOCALSTORAGE_KEYS } from 'constants/localStorageKeys';

const KEY = LOCALSTORAGE_KEYS.ACTIVE_RESERVATION_ID;

export const setActiveReservationId = (reservationId: string | null) => {
  if (reservationId) {
    localStorage.setItem(KEY, reservationId);
  } else {
    localStorage.removeItem(KEY);
  }

  window.dispatchEvent(new StorageEvent('storage', { key: KEY, newValue: reservationId }));
};

export const getActiveReservationId = () => localStorage.getItem(KEY);

export const subscribeToActiveReservationId = (onChange: () => void) => {
  const listener = (event: StorageEvent) => {
    if (event.key === KEY || event.key === null) {
      onChange();
    }
  };

  window.addEventListener('storage', listener);

  return () => window.removeEventListener('storage', listener);
};
