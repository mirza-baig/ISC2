import { LearningJourneyElement } from 'types/index';
import MyAccountSectionCard, { MyAccountSectionCardFields } from '../MyAccountSectionCard';
import { LeaningJourneyLabels } from './LearningJourney';
import { useCallback, useMemo } from 'react';
import { useLineItems } from 'providers/index';
import { useFeatureFlag } from 'providers/featureFlags';
import {
  formatDate,
  getActiveSpecialAccommodations,
  isExamEndAfterSpecialAccommodationExpiration,
} from 'utils/index';
import { EXAM_VALUE } from './LearningJourneyFilters';
import useGetAlgoliaSitecoreData from 'hooks/useGetAlgoliaSitecoreData';
import { useValidateEnrollmentAccess } from 'hooks/index';

interface LeaningJourneyProps {
  fields: {
    elements: LearningJourneyElement[];
    labels: LeaningJourneyLabels;
  };
}

const SA_EXPIRATION_WARNING_DEFAULTS = {
  text: 'Exam availability may be limited based on Special Accommodation eligibility, please',
  linkText: 'contact us',
  linkUrl: '/contact-us',
  linkPostText: 'to renew your special accommodation.',
};

const LearningJourneyContent = ({ fields }: LeaningJourneyProps) => {
  const { elements, labels } = fields;
  const { algoliaIndex } = useLineItems();

  const productKeysList = elements.map((element) => element.productInfo.key);
  const { algoliaBulkData, algoliaDataIsLoading } = useGetAlgoliaSitecoreData({
    productKeysList,
    algoliaIndex,
  });

  const { enrollmentValidations } = useValidateEnrollmentAccess({
    products: elements,
  });

  const specialAccommodationsEnabled = useFeatureFlag('Special_Accommodations');

  const getLabelsForProduct = useCallback(
    (learningJourneyElement: LearningJourneyElement) => {
      const productLabels = [];
      const { productInfo, productType } = learningJourneyElement;

      if (productInfo.description) {
        productLabels.push({ content: productInfo.description });
      }

      if (productInfo.allocatedBy) {
        productLabels.push({
          title: labels.assignedBy,
          content: productInfo.allocatedBy,
        });
      }

      // For exams, use dateTime field if available
      if (productType === EXAM_VALUE && productInfo.dateTime) {
        productLabels.push({
          title: labels.date,
          content: formatDate({ value: productInfo.dateTime }),
        });
      }
      // For non-exam products or exams without dateTime, use existing logic
      else if (productInfo.startDate && productInfo.endDate) {
        productLabels.push({
          title: productType === EXAM_VALUE ? labels?.schedulePeriod : labels?.accessPeriod,
          content: `${formatDate({ value: productInfo.startDate })} - ${formatDate({
            value: productInfo.endDate,
          })}`,
        });
      } else if (productInfo.startDate) {
        productLabels.push({
          title: labels.date,
          content: formatDate({ value: productInfo.startDate }),
        });
      }

      if (specialAccommodationsEnabled && productType === EXAM_VALUE) {
        const activeSAs = getActiveSpecialAccommodations(learningJourneyElement);

        activeSAs.forEach((sa) => {
          productLabels.push({
            title: labels.specialAccommodationsTitle,
            content: sa.expirationDate
              ? `${sa.name} - ${labels.saExpirationDateLabel}: ${formatDate({
                  value: sa.expirationDate,
                })}`
              : sa.name,
          });
        });
      }

      return productLabels;
    },
    [labels, specialAccommodationsEnabled]
  );

  const getCtaForProduct = useCallback(
    (
      productStatus: LearningJourneyElement['productStatus'],
      productType: string,
      elementIndex: number,
      element: LearningJourneyElement
    ) => {
      const { specialAccommodations, error } = element;

      if (!productStatus) {
        return null;
      }

      if (productStatus.type === 'button') {
        if (error?.code || error?.message) {
          return {
            type: 'button',
            label: productStatus.label,
            href: productStatus.href,
            disabled: true,
            tooltip: error.message,
            supportingText: error.message,
          };
        }

        if (
          specialAccommodationsEnabled &&
          productType === EXAM_VALUE &&
          specialAccommodations?.length
        ) {
          const requiresCallToSchedule = getActiveSpecialAccommodations(element).some(
            (sa) => !sa.unrestrictedWhenPreApproved
          );

          if (requiresCallToSchedule) {
            return {
              type: 'button',
              label: labels.callToScheduleLabel,
              disabled: true,
              supportingText: labels.callToScheduleSupportingText,
              supportingLinkHref: labels.callToScheduleLinkUrl,
              supportingLinkLabel: labels.callToScheduleLinkText,
              supportingLinkPostText: labels.callToScheduleLinkPostText,
            };
          }
        }

        const shouldApplyEnrollmentValidation = productType !== EXAM_VALUE;
        const validation = shouldApplyEnrollmentValidation
          ? enrollmentValidations[elementIndex]
          : null;

        if (validation && validation.isBeforeEnrollment && validation.formattedDate) {
          const availableText = labels.availableLabel || 'Available';
          return {
            type: 'button',
            label: `${availableText} ${validation.formattedDate}`,
            href: productStatus.href,
            disabled: true,
          };
        }

        const showSaExpirationWarning =
          specialAccommodationsEnabled &&
          productType === EXAM_VALUE &&
          isExamEndAfterSpecialAccommodationExpiration(element);

        return {
          type: 'button',
          label: productStatus.label,
          href: productStatus.href,
          disabled: false,
          ...(showSaExpirationWarning && {
            supportingText: labels.saExpirationWarningText || SA_EXPIRATION_WARNING_DEFAULTS.text,
            supportingLinkHref:
              labels.saExpirationWarningLinkUrl || SA_EXPIRATION_WARNING_DEFAULTS.linkUrl,
            supportingLinkLabel:
              labels.saExpirationWarningLinkText || SA_EXPIRATION_WARNING_DEFAULTS.linkText,
            supportingLinkPostText:
              labels.saExpirationWarningLinkPostText || SA_EXPIRATION_WARNING_DEFAULTS.linkPostText,
          }),
        };
      }

      const status = productStatus?.status.toLowerCase();
      const label = productStatus?.label.toLowerCase();

      const grayLabels = [
        'expired',
        'ineligible',
        'blocked',
        'no show',
        'refused',
        'enrolled',
        'client revoked',
      ];
      const grayStatuses = ['no show', 'refused', 'enrolled', 'client revoked', 'taken'];

      const pillType =
        status === 'failed'
          ? 'warning-pill'
          : (status === 'action-required' && grayLabels.includes(label ?? '')) ||
            grayStatuses.includes(status ?? '')
          ? 'gray-pill'
          : 'success-pill';

      if (error?.code) {
        return {
          type: 'gray-pill',
          label: productStatus?.label,
          disabled: true,
          tooltip: error?.message || undefined,
          supportingText: error?.message || undefined,
        };
      }

      return {
        type: pillType,
        label: productStatus?.label,
        tooltip: error?.message,
        supportingText: error?.message,
      };
    },
    [enrollmentValidations, labels, specialAccommodationsEnabled]
  );

  const cardsContent = useMemo(
    () =>
      elements.map((learningJourneyElement, index) => {
        const { productInfo, productStatus, productType } = learningJourneyElement;
        const productImage = algoliaBulkData?.find(
          (product) => product.objectID === productInfo.key
        );

        return {
          name: productInfo.name,
          labels: getLabelsForProduct(learningJourneyElement),
          cta: getCtaForProduct(productStatus, productType, index, learningJourneyElement),
          image: {
            src: productImage?.thumbnailImage,
            alt: productInfo.name,
          },
        } as MyAccountSectionCardFields;
      }),
    [algoliaBulkData, elements, getCtaForProduct, getLabelsForProduct]
  );

  return (
    <>
      {cardsContent.map((card, index) => (
        <MyAccountSectionCard
          key={`${card.name}-${index}`}
          fields={{ ...card, imagesAreLoading: algoliaDataIsLoading }}
        />
      ))}
    </>
  );
};

export default LearningJourneyContent;
