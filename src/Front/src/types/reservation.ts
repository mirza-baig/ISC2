export type ExamAppointment = {
  sku: string;
  testCenter: string;
  startsAt: string;
  timeZone: string;
};

export type ReservationSession = {
  status: 'pending' | 'received';
  holdExpiresAt?: string;
  appointments?: ExamAppointment[];
};
