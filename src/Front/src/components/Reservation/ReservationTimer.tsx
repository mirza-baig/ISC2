import clsx from 'clsx';
import { useEffect, useState } from 'react';

import useExamReservation from 'hooks/reservation/useExamReservation';
import { useCart } from 'providers/index';

type ReservationTimerProps = {
  /** `summary` for the cart and checkout Order Summary, `minicart` for the mini cart footer. */
  variant: 'summary' | 'minicart';
  className?: string;
};

const getRemainingSeconds = (expiresAt: number) =>
  Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000));

const ClockIcon = ({ size }: { size: number }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden className="shrink-0">
    <circle cx="8" cy="8" r="7" stroke="currentColor" strokeWidth="1.4" />
    <path
      d="M8 4.5v3.75l2.5 1.5"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

/** How much longer Pearson VUE holds the seat of the exam scheduled for a line in this cart. */
const ReservationTimer = ({ variant, className }: ReservationTimerProps) => {
  const { activeCart } = useCart();
  const { getAppointment, holdExpiresAt } = useExamReservation();
  const [remaining, setRemaining] = useState<number | null>(null);

  useEffect(() => {
    if (holdExpiresAt === undefined) {
      setRemaining(null);
      return;
    }

    setRemaining(getRemainingSeconds(holdExpiresAt));
    const interval = setInterval(() => setRemaining(getRemainingSeconds(holdExpiresAt)), 1000);

    return () => clearInterval(interval);
  }, [holdExpiresAt]);

  const hasScheduledExam = activeCart?.lineItems?.some((lineItem) =>
    getAppointment(lineItem.variant?.sku)
  );

  if (!hasScheduledExam || remaining === null || remaining === 0) {
    return null;
  }

  const minutes = Math.floor(remaining / 60);
  const display = `${String(minutes).padStart(2, '0')}:${String(remaining % 60).padStart(2, '0')}`;
  // Read out by the minute: a label that changes every second would be noise to a screen reader.
  const label = `Exam seat held for ${
    minutes < 1 ? 'less than a minute' : `${minutes} more minutes`
  }`;
  const colors = 'border border-[#b7eacb] bg-[#e8f8ef] text-[#1e8449]';

  if (variant === 'minicart') {
    return (
      <div
        role="timer"
        aria-label={label}
        className={clsx(
          'flex items-center justify-between gap-2 rounded px-3 py-2',
          colors,
          className
        )}
      >
        <span className="flex items-center gap-1.5 body-s">
          <ClockIcon size={13} />
          Exam seat held for
        </span>
        <span aria-hidden className="font-bold tabular-nums tracking-wider">
          {display}
        </span>
      </div>
    );
  }

  return (
    <div
      role="timer"
      aria-label={label}
      className={clsx('flex items-start gap-3 rounded p-3', colors, className)}
    >
      <span className="mt-0.5">
        <ClockIcon size={16} />
      </span>
      <div aria-hidden className="flex flex-col">
        <span className="body-s">Your exam seat will be held for</span>
        <span className="text-2xl font-bold leading-tight tabular-nums tracking-wider">
          {display}
        </span>
        <span className="body-s opacity-80">
          Complete checkout to finalize your exam appointment.
        </span>
      </div>
    </div>
  );
};

export default ReservationTimer;
