export const isLateAmfInCart = (
  cartSkus: (string | undefined)[],
  subscriptionSku: string | undefined,
  isPastDue: boolean
) => Boolean(isPastDue && subscriptionSku && cartSkus.includes(subscriptionSku));
