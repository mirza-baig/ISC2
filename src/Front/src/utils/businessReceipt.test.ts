import { CartLineItem } from 'types/index';

import { getPrepaidDiscountCentAmount, splitReceiptValue } from './businessReceipt';

jest.mock('providers/index', () => ({}));
jest.mock('hooks/index', () => ({}));

const money = (centAmount: number) => ({
  type: 'centPrecision',
  currencyCode: 'USD',
  centAmount,
  fractionDigits: 2,
});

const lineItem = (unitCentAmount: number, quantity: number, totalCentAmount: number) =>
  ({
    price: { value: money(unitCentAmount) },
    quantity,
    totalPrice: money(totalCentAmount),
  } as unknown as CartLineItem);

describe('getPrepaidDiscountCentAmount', () => {
  it('counts a line whose discount is the prepaid percentage', () => {
    expect(getPrepaidDiscountCentAmount([lineItem(36000, 5, 162000)], 10)).toBe(18000);
  });

  it('skips a line where the contracted discount beat the prepaid percentage', () => {
    expect(getPrepaidDiscountCentAmount([lineItem(20000, 1, 15000)], 10)).toBe(0);
  });

  it('counts only the prepaid lines in a mixed cart', () => {
    expect(
      getPrepaidDiscountCentAmount([lineItem(36000, 1, 32400), lineItem(20000, 1, 15000)], 10)
    ).toBe(3600);
  });

  it('allows a cent of rounding per unit', () => {
    expect(getPrepaidDiscountCentAmount([lineItem(33335, 2, 60001)], 10)).toBe(6669);
  });

  it('ignores lines without a discount', () => {
    expect(getPrepaidDiscountCentAmount([lineItem(36000, 1, 36000)], 10)).toBe(0);
  });
});

describe('splitReceiptValue', () => {
  it('splits a long unbroken reference into single characters', () => {
    const reference = '1234567890'.repeat(7) + '12345';
    const parts = splitReceiptValue(reference);

    expect(parts).toHaveLength(75);
    expect(parts.every((part) => part.length === 1)).toBe(true);
    expect(parts.join('')).toBe(reference);
  });

  it('keeps short words whole with their spacing', () => {
    expect(splitReceiptValue('PO 12345 ABC')).toEqual(['PO ', '12345 ', 'ABC']);
  });

  it('splits only the long words in a mixed value', () => {
    expect(splitReceiptValue('Ref 12345678901234 ok')).toEqual([
      'Ref ',
      ...'1234567890123'.split(''),
      '4 ',
      'ok',
    ]);
  });

  it('returns no parts for an empty value', () => {
    expect(splitReceiptValue('')).toEqual([]);
  });
});
