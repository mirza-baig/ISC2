import { Field, useSitecoreContext } from '@sitecore-jss/sitecore-jss-nextjs';
import { QueryClient, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';

import { QUERY_KEYS } from 'constants/queryKeys';
import { RESERVATION_ID_PARAM_NAME } from 'constants/reservation';
import { DEFAULT_CART_HREF } from 'hooks/cart/b2bBuyerContext';
import { refreshActiveCart } from 'hooks/cart/refreshActiveCart';
import useReservationSession from 'hooks/reservation/useReservationSession';
import { setActiveReservationId } from 'lib/reservation/activeReservation';
import { DangerIcon } from 'icons/index';
import { Button, LoadingIndicator } from 'ui/index';

type CartReservationFields = {
  waitingTitle?: Field<string>;
  waitingDescription?: Field<string>;
  delayedTitle?: Field<string>;
  delayedDescription?: Field<string>;
  delayedCtaLabel?: Field<string>;
};

type CartReservationProps = {
  fields?: CartReservationFields;
};

const refreshBeforeCart = (queryClient: QueryClient) => {
  // The mini cart may have looked the reservation up while it was still pending. Not awaited:
  // the lookup carries on across the navigation and must not hold the customer here.
  void queryClient.invalidateQueries({ queryKey: [QUERY_KEYS.RESERVATION_DETAILS] });

  return refreshActiveCart(queryClient);
};

const CartReservation = ({ fields }: CartReservationProps) => {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { sitecoreContext } = useSitecoreContext();
  const isPageEditing = Boolean(sitecoreContext?.pageEditing);

  const reservationIdParam = router.query[RESERVATION_ID_PARAM_NAME];
  const reservationId = Array.isArray(reservationIdParam)
    ? reservationIdParam[0]
    : reservationIdParam;

  const { isReceived, isDelayed } = useReservationSession(
    isPageEditing ? undefined : reservationId
  );

  // Without an id there is nothing to wait for, so offer the way forward straight away. Set after
  // mount because isReady can differ between the server render and the first client render.
  const [isMissingReservation, setIsMissingReservation] = useState(false);
  useEffect(() => {
    setIsMissingReservation(router.isReady && !reservationId);
  }, [router.isReady, reservationId]);

  const showDelayed = isDelayed || isMissingReservation;

  // The cart and checkout look the appointment up by this, including when the record arrives late.
  useEffect(() => {
    if (reservationId && !isPageEditing) {
      setActiveReservationId(reservationId);
    }
  }, [isPageEditing, reservationId]);

  useEffect(() => {
    if (!isReceived) {
      return;
    }

    let isCancelled = false;

    refreshBeforeCart(queryClient).then(() => {
      if (!isCancelled) {
        // replace, so that Back from the cart does not land on this page and bounce forward again.
        router.replace(DEFAULT_CART_HREF);
      }
    });

    return () => {
      isCancelled = true;
    };
  }, [isReceived, queryClient, router]);

  const goToCart = async () => {
    await refreshBeforeCart(queryClient);
    router.replace(DEFAULT_CART_HREF);
  };

  return (
    <main
      aria-live="polite"
      className="max-width-container flex min-h-[60vh] flex-col items-center justify-center py-10 text-center"
    >
      {(!showDelayed || isPageEditing) && (
        <>
          <LoadingIndicator className="text-isc2-green" />
          <h1 className="body-l max-w-lg text-gray-90">
            {fields?.waitingTitle?.value || 'We are confirming your scheduled exam.'}
          </h1>
          <p className="body-s mt-2 max-w-md text-gray-70">
            {fields?.waitingDescription?.value ||
              "This usually takes just a moment. Please don't close this page."}
          </p>
        </>
      )}

      {(showDelayed || isPageEditing) && (
        <>
          <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-full bg-gray-30 text-gray-90">
            <DangerIcon size={28} />
          </div>
          <h1 className="headline-s mb-4 text-gray-90">
            {fields?.delayedTitle?.value || "We're having trouble connecting with Pearson"}
          </h1>
          <p className="body-m mb-6 max-w-lg text-gray-70">
            {fields?.delayedDescription?.value ||
              'Pearson will email your confirmation, and your dashboard will show your appointment as soon as we receive their update.'}
          </p>
          <Button
            variant="primary"
            className="!self-center"
            label={fields?.delayedCtaLabel?.value || 'Proceed to payment'}
            onClick={goToCart}
          />
        </>
      )}
    </main>
  );
};

export default CartReservation;
