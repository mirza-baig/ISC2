import { LearningJourneyElement, SpecialAccommodation } from 'types/index';

const CALENDAR_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})/;

const toCalendarDate = (value?: string | null): string | null => {
  if (!value) {
    return null;
  }

  const match = CALENDAR_DATE_PATTERN.exec(value.trim());
  if (!match) {
    return null;
  }

  const [, year, month, day] = match;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  const isValid =
    date.getUTCFullYear() === Number(year) &&
    date.getUTCMonth() === Number(month) - 1 &&
    date.getUTCDate() === Number(day);

  return isValid ? `${year}-${month}-${day}` : null;
};

export const getActiveSpecialAccommodations = (
  element: LearningJourneyElement
): SpecialAccommodation[] =>
  (element.specialAccommodations ?? []).filter((sa) => sa.status.toLowerCase() === 'active');

export const isExamEndAfterSpecialAccommodationExpiration = (
  element: LearningJourneyElement
): boolean => {
  const examEndDate = toCalendarDate(element.productInfo.endDate);
  if (!examEndDate) {
    return false;
  }

  return getActiveSpecialAccommodations(element).some((sa) => {
    const expirationDate = toCalendarDate(sa.expirationDate);
    return expirationDate !== null && examEndDate > expirationDate;
  });
};
