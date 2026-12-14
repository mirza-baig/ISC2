import clsx from 'clsx';

import useExamReservation from 'hooks/reservation/useExamReservation';
import { formatAppointmentStart } from 'lib/reservation/formatAppointmentStart';

type ScheduledExamDetailsProps = {
  sku?: string;
  className?: string;
};

/** The test center and start time of the exam on this cart line, if it has been scheduled. */
const ScheduledExamDetails = ({ sku, className }: ScheduledExamDetailsProps) => {
  const { getAppointment } = useExamReservation();
  const appointment = getAppointment(sku);

  if (!appointment) {
    return null;
  }

  const startsAt = formatAppointmentStart(appointment.startsAt, appointment.timeZone);

  return (
    <div className={clsx('flex flex-col gap-1 body-s text-gray-90', className)}>
      <span className="flex w-fit items-center gap-1 rounded-full bg-[#e8f8ef] px-2 py-0.5 text-[#1e8449]">
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden>
          <circle cx="6" cy="6" r="5" stroke="currentColor" strokeWidth="1.2" />
          <path
            d="M3.5 6l1.75 1.75L8.5 4.5"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        Scheduled
      </span>
      <span className="flex items-start gap-1.5">
        <svg
          width="13"
          height="13"
          viewBox="0 0 13 13"
          fill="none"
          aria-hidden
          className="mt-1 shrink-0"
        >
          <path
            d="M6.5 1.5C4.01 1.5 2 3.51 2 6c0 3.3 4.5 6.5 4.5 6.5S11 9.3 11 6c0-2.49-2.01-4.5-4.5-4.5z"
            stroke="currentColor"
            strokeWidth="1.2"
          />
          <circle cx="6.5" cy="6" r="1.5" stroke="currentColor" strokeWidth="1.2" />
        </svg>
        <span className="sr-only">Test center: </span>
        {appointment.testCenter}
      </span>
      {startsAt && (
        <span className="flex items-start gap-1.5">
          <svg
            width="13"
            height="13"
            viewBox="0 0 13 13"
            fill="none"
            aria-hidden
            className="mt-1 shrink-0"
          >
            <rect
              x="1.5"
              y="2.5"
              width="10"
              height="9"
              rx="1"
              stroke="currentColor"
              strokeWidth="1.2"
            />
            <path
              d="M4.5 1v2M8.5 1v2M1.5 5.5h10"
              stroke="currentColor"
              strokeWidth="1.2"
              strokeLinecap="round"
            />
          </svg>
          <span className="sr-only">Exam date and time: </span>
          {startsAt}
        </span>
      )}
    </div>
  );
};

export default ScheduledExamDetails;
