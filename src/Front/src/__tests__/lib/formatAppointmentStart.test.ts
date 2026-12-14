import { formatAppointmentStart } from 'lib/reservation/formatAppointmentStart';

describe('formatAppointmentStart', () => {
  it('shows the start in the test center time zone', () => {
    expect(formatAppointmentStart('2026-10-15T15:00:00Z', 'America/Chicago')).toBe(
      'October 15, 2026 at 10:00 AM CDT'
    );
    expect(formatAppointmentStart('2026-12-29T14:30:00Z', 'Europe/London')).toBe(
      'December 29, 2026 at 2:30 PM GMT'
    );
  });

  it('still shows a time when the zone is unknown', () => {
    expect(formatAppointmentStart('2026-10-15T15:00:00Z', 'Not/AZone')).toMatch(
      /^October 15, 2026 at \d{1,2}:00 [AP]M /
    );
  });

  it('shows nothing for an unreadable start', () => {
    expect(formatAppointmentStart('soon', 'America/Chicago')).toBe('');
  });
});
