const format = (date: Date, options: Intl.DateTimeFormatOptions, timeZone?: string) =>
  new Intl.DateTimeFormat('en-US', { ...options, timeZone }).format(date);

const formatIn = (date: Date, timeZone?: string) => {
  const day = format(date, { month: 'long', day: 'numeric', year: 'numeric' }, timeZone);
  const time = format(
    date,
    { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' },
    timeZone
  );

  return `${day} at ${time}`;
};

/** "October 15, 2026 at 10:00 AM CDT", in the test center's own time zone. */
export const formatAppointmentStart = (startsAt: string, timeZone: string) => {
  const date = new Date(startsAt);

  if (Number.isNaN(date.getTime())) {
    return '';
  }

  try {
    return formatIn(date, timeZone);
  } catch {
    // An unknown zone name: the customer's own zone, still labelled, beats no time at all.
    return formatIn(date);
  }
};
