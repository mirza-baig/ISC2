export type ExamAppointment = {
  /** The exam's cart line is the one with this variant SKU. */
  sku: string;
  testCenter: string;
  /** ISO 8601 instant. */
  startsAt: string;
  /** IANA zone of the test center, e.g. America/Chicago. */
  timeZone: string;
};

export type ReservationSession = {
  /** `received` once ISC2 has the schedule record from Pearson VUE. */
  status: 'pending' | 'received';
  /** ISO 8601 instant the seat hold ends: 30 minutes after the first schedule record. */
  holdExpiresAt?: string;
  appointments?: ExamAppointment[];
};
