export const DEFAULT_FRACTION_DIGITS = 2;

export const ensureTwoDecimalMoney = (display: string): string => {
  const match = display.match(/^(\D*)(-?\d[\d,]*(?:\.\d+)?)/);

  if (!match) {
    return display;
  }

  const amount = parseFloat(match[2].replace(/,/g, ''));

  if (!Number.isFinite(amount)) {
    return display;
  }

  const fixed = Math.abs(amount).toFixed(DEFAULT_FRACTION_DIGITS);
  const formatted = match[2].includes(',')
    ? Number(fixed).toLocaleString('en-US', {
        minimumFractionDigits: DEFAULT_FRACTION_DIGITS,
        maximumFractionDigits: DEFAULT_FRACTION_DIGITS,
      })
    : fixed;

  return `${match[1]}${amount < 0 ? '-' : ''}${formatted}`;
};

export type B2BCartTotalsInput = {
  isCpq: boolean;
  symbol: string;
  selfServeTotalDisplay: string;
  subtotal: number;
  fractionDigits: number;
  total: string | number;
  taxValue: string | number;
  taxesTbdLabel: string;
};

export type B2BCartTotals = {
  subtotalDisplay: string;
  taxesDisplay: string;
  totalDisplay: string;
  showTaxNote: boolean;
};

export const buildB2BCartTotals = ({
  isCpq,
  symbol,
  selfServeTotalDisplay,
  subtotal,
  fractionDigits,
  total,
  taxValue,
  taxesTbdLabel,
}: B2BCartTotalsInput): B2BCartTotals => {
  if (!isCpq) {
    const display = ensureTwoDecimalMoney(selfServeTotalDisplay);

    return {
      subtotalDisplay: display,
      taxesDisplay: taxesTbdLabel,
      totalDisplay: display,
      showTaxNote: true,
    };
  }

  return {
    subtotalDisplay: `${symbol}${subtotal.toFixed(fractionDigits)}`,
    taxesDisplay: taxValue ? `${symbol}${taxValue}` : taxesTbdLabel,
    totalDisplay: `${symbol}${total}`,
    showTaxNote: !taxValue,
  };
};
