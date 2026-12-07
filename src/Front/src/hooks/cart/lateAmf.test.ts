import { isLateAmfInCart } from './lateAmf';

describe('isLateAmfInCart', () => {
  const amfSku = 'MEM-AMF-PROF';

  it('is true when the subscription is past due and its AMF SKU is in the cart', () => {
    expect(isLateAmfInCart(['EXM-EXM-CISSP-EXM', amfSku], amfSku, true)).toBe(true);
  });

  it('is false when the subscription is not past due', () => {
    expect(isLateAmfInCart([amfSku], amfSku, false)).toBe(false);
  });

  it('is false when the AMF SKU is not in the cart', () => {
    expect(isLateAmfInCart(['EXM-EXM-CISSP-EXM'], amfSku, true)).toBe(false);
  });

  it('is false for an empty cart', () => {
    expect(isLateAmfInCart([], amfSku, true)).toBe(false);
  });

  it('is false when the subscription SKU is unknown', () => {
    expect(isLateAmfInCart([undefined, amfSku], undefined, true)).toBe(false);
  });
});
