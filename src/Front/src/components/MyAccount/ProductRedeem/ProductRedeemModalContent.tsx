import { useCallback, useEffect, useMemo, useState } from 'react';
import ProductErrorModalContent from './ModalContent/ProductErrorModalContent';
import ProductScheduleModalContent from './ModalContent/ProductScheduleModalContent';
import ProductRedeemedModalContent from './ModalContent/ProductRedeemedModalContent';
import ProductCancelModalContent from './ModalContent/ProductCancelModalContent';
import { ProductRedeemLabels, RedeemProductInformation } from './ProductRedeemModal';
import ProductConsentModalContent from './ModalContent/ProductConsentModalContent';
import { useLineItems, useModal } from 'providers/index';
import {
  useAcceptAllocation,
  useGetAlgoliaSitecoreData,
  useGetAllocationById,
  useLoggedUser,
} from 'hooks/index';
import {
  ALLOCATION_ID,
  PRODUCT_REDEEM_MODAL_ERRORS,
  PRODUCT_REDEEM_MODAL_STATUS,
} from 'constants/index';
import LoadingIndicator from 'ui/LoadingIndicator';
import { getAllocationErrorMessage, removeUrlParameter } from 'utils/index';

type AcceptAllocationResponse = {
  success?: boolean;
  message?: PRODUCT_REDEEM_MODAL_ERRORS;
};

const acceptRequests = new Map<string, Promise<AcceptAllocationResponse>>();

const ACCEPTED_ALLOCATION_STORAGE_PREFIX = 'isc2-allocation-accepted';

const acceptedAllocationStorageKey = (userId: string, allocationId: string) =>
  `${ACCEPTED_ALLOCATION_STORAGE_PREFIX}:${userId}:${allocationId}`;

const wasAllocationAccepted = (userId: string | undefined, allocationId: string) => {
  if (!userId) {
    return false;
  }

  try {
    return sessionStorage.getItem(acceptedAllocationStorageKey(userId, allocationId)) === 'true';
  } catch {
    return false;
  }
};

const rememberAllocationAccepted = (userId: string | undefined, allocationId: string) => {
  if (!userId) {
    return;
  }

  try {
    sessionStorage.setItem(acceptedAllocationStorageKey(userId, allocationId), 'true');
  } catch {}
};

export namespace ProductRedeemModalContent {
  export type Props = {
    labels: ProductRedeemLabels;
    allocationId: string;
    modalStatus: PRODUCT_REDEEM_MODAL_STATUS;
    setModalStatus: (modalStatus: PRODUCT_REDEEM_MODAL_STATUS) => void;
  };
}

export default function ProductRedeemModalContent(
  { labels, allocationId, modalStatus, setModalStatus } = ProductRedeemModalContent.Props
) {
  const { algoliaIndex } = useLineItems();
  const { allocation, allocationError, isGettingAllocation } = useGetAllocationById({
    allocationId,
  });
  const productKey = allocation?.productInfo?.key;
  const { algoliaData, algoliaDataIsLoading } = useGetAlgoliaSitecoreData({
    productKeysList: productKey ? [productKey] : [],
    algoliaIndex,
  });
  const { acceptAllocationAsync, isAcceptingAllocation } = useAcceptAllocation();
  const { externalID } = useLoggedUser();
  const [errorMessage, setErrorMessage] = useState<string | undefined>(undefined);
  const defaultErrorMessage = labels.unsuccessDescription.value?.toString();

  const [isWaitingForAccept, setIsWaitingForAccept] = useState(false);
  const [isRedeemed, setIsRedeemed] = useState(false);
  const { closeModal } = useModal();

  const productName = allocation?.productInfo?.name || '';
  const productPath = algoliaData?.path;
  const productInformations = useMemo<RedeemProductInformation | undefined>(() => {
    if (!productKey || algoliaDataIsLoading) {
      return undefined;
    }

    return {
      productName,
      url: `${process.env.REAL_PUBLIC_URL}${productPath}`,
      labels: [],
    };
  }, [algoliaDataIsLoading, productKey, productName, productPath]);

  const closeModalAction = useCallback(() => {
    removeUrlParameter(ALLOCATION_ID);
    setModalStatus(PRODUCT_REDEEM_MODAL_STATUS.Closed);
    closeModal();
  }, [closeModal, setModalStatus]);

  const triggerErrorMessage = useCallback(
    (message?: string) => {
      setErrorMessage(message || defaultErrorMessage);
      console.error(message || defaultErrorMessage);
      return;
    },
    [defaultErrorMessage]
  );

  const acceptAllocation = useCallback(
    async ({ consent }: { consent: boolean }) => {
      if (consent && wasAllocationAccepted(externalID, allocationId)) {
        setIsRedeemed(true);
        setModalStatus(PRODUCT_REDEEM_MODAL_STATUS.Redeemed);

        return;
      }

      const requestKey = `${allocationId}:${consent}`;
      let request = acceptRequests.get(requestKey);

      if (!request) {
        request = acceptAllocationAsync({ allocationId, consent });
        acceptRequests.set(requestKey, request);
      }

      setIsWaitingForAccept(true);

      try {
        const response = await request;

        if (!response.success || !consent) {
          acceptRequests.delete(requestKey);
          setErrorMessage(getAllocationErrorMessage(labels, response.message));

          return;
        }

        rememberAllocationAccepted(externalID, allocationId);
        setIsRedeemed(true);
        setModalStatus(PRODUCT_REDEEM_MODAL_STATUS.Redeemed);
      } catch (error) {
        acceptRequests.delete(requestKey);
        setErrorMessage(getAllocationErrorMessage(labels, PRODUCT_REDEEM_MODAL_ERRORS.DEFAULT));
      } finally {
        setIsWaitingForAccept(false);
      }
    },
    [acceptAllocationAsync, allocationId, externalID, labels, setModalStatus]
  );

  useEffect(() => {
    const getData = async () => {
      if (!allocation || algoliaDataIsLoading) {
        return;
      }

      const flowType = allocation.productInfo?.flowType?.toLowerCase();
      const allocationErrorMessage = getAllocationErrorMessage(labels, allocation.message);

      if (!productKey || !flowType || allocationErrorMessage) {
        triggerErrorMessage(
          !productKey
            ? `Allocation error: No product key provided for allocation ${allocationId}. ${defaultErrorMessage}`
            : !flowType
            ? `Allocation error: No flow type specified for allocation ${allocationId}. ${defaultErrorMessage}`
            : allocationErrorMessage
        );

        return;
      }

      if (flowType === PRODUCT_REDEEM_MODAL_STATUS.Consent) {
        setModalStatus(PRODUCT_REDEEM_MODAL_STATUS.Consent);
      } else if (flowType === PRODUCT_REDEEM_MODAL_STATUS.Schedule) {
        if (!algoliaData?.path) {
          triggerErrorMessage(
            `Allocation error: No redirect URL for product key ${productKey}. ${defaultErrorMessage}`
          );

          return;
        }

        setModalStatus(PRODUCT_REDEEM_MODAL_STATUS.Schedule);
      } else {
        acceptAllocation({ consent: true });
      }
    };

    if (modalStatus !== PRODUCT_REDEEM_MODAL_STATUS.Default || !allocation) {
      return;
    }

    getData();
  }, [
    acceptAllocation,
    algoliaData,
    algoliaDataIsLoading,
    allocation,
    allocationId,
    defaultErrorMessage,
    labels,
    modalStatus,
    productKey,
    setModalStatus,
    triggerErrorMessage,
  ]);

  if (isGettingAllocation || isAcceptingAllocation || isWaitingForAccept || algoliaDataIsLoading) {
    return <LoadingIndicator className="justify-self-center" />;
  }

  if (errorMessage || allocationError) {
    return (
      <ProductErrorModalContent
        labels={labels}
        errorMessage={errorMessage}
        productInformations={productInformations}
        closeModalAction={closeModalAction}
      />
    );
  }

  if (!productInformations) {
    return null;
  }

  if (modalStatus === PRODUCT_REDEEM_MODAL_STATUS.Default && !isRedeemed) {
    return <LoadingIndicator className="justify-self-center" />;
  }

  switch (modalStatus) {
    case PRODUCT_REDEEM_MODAL_STATUS.Closed:
      return null;
    case PRODUCT_REDEEM_MODAL_STATUS.Cancel:
      return (
        <ProductCancelModalContent
          labels={labels}
          setModalStatus={setModalStatus}
          closeModalAction={closeModalAction}
        />
      );
    case PRODUCT_REDEEM_MODAL_STATUS.Consent:
      return (
        <ProductConsentModalContent
          labels={labels}
          acceptAllocation={acceptAllocation}
          isAcceptingAllocation={isAcceptingAllocation}
        />
      );
    case PRODUCT_REDEEM_MODAL_STATUS.Schedule:
      return (
        <ProductScheduleModalContent
          labels={labels}
          productInformations={productInformations}
          allocationId={allocationId}
          setModalStatus={setModalStatus}
        />
      );
    case PRODUCT_REDEEM_MODAL_STATUS.Redeemed:
    default:
      return (
        <ProductRedeemedModalContent
          labels={labels}
          productInformations={productInformations}
          closeModalAction={closeModalAction}
        />
      );
  }
}
