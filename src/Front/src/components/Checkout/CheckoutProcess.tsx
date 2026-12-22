import { useMemo } from 'react';

import { useCart, useCheckoutProcess } from 'providers/index';
import { isBundleLineItem } from 'utils/index';
import useExamReservation from 'hooks/reservation/useExamReservation';
import ScheduledExamDetails from 'components/Reservation/ScheduledExamDetails';
import { CartLineItem } from 'types/index';

import PersonalInformationForm from './PersonalInformation/PersonalInformationForm';
import PaymentInformationForm from './PaymentInformation/PaymentInformationForm';
import PaypalProvider from './PaymentProviders/Paypal';
import StripeProvider from './PaymentProviders/Stripe';
import { CHECKOUT_STEPS } from 'constants/index';

const reservationSkus = (lineItem: CartLineItem): string[] => {
  if (isBundleLineItem(lineItem)) {
    return lineItem.products
      .map((product) => product.variant?.sku)
      .filter((sku): sku is string => Boolean(sku));
  }

  return lineItem.variant?.sku ? [lineItem.variant.sku] : [];
};

export default function CheckoutProcess() {
  const { activeStep, personalInformation, setPersonalInformation } = useCheckoutProcess();
  const { activeCart } = useCart();
  const { getAppointment } = useExamReservation();
  const skus = useMemo(() => {
    const values = (activeCart.lineItems ?? []).flatMap(reservationSkus);

    return [...new Set(values)].filter((sku) => getAppointment(sku));
  }, [activeCart.lineItems, getAppointment]);

  return (
    <div className="flex-1">
      {skus.length > 0 && (
        <div className="mb-5 flex flex-col gap-3">
          {skus.map((sku) => (
            <ScheduledExamDetails key={sku} sku={sku} />
          ))}
        </div>
      )}
      {activeStep === CHECKOUT_STEPS.PERSONAL_INFORMATION && personalInformation && (
        <PersonalInformationForm
          initialData={personalInformation}
          onStepComplete={setPersonalInformation}
        />
      )}

      {activeStep === CHECKOUT_STEPS.PAYMENT_INFORMATION && (
        <PaypalProvider>
          <StripeProvider>
            <PaymentInformationForm personalInformation={personalInformation} />
          </StripeProvider>
        </PaypalProvider>
      )}
    </div>
  );
}
