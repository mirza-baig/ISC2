import type { FieldErrors } from 'react-hook-form';

import { BUSINESS_STEP_ONE_DEFAULT_LABELS } from 'constants/index';
import type { PersonalInformation, StepOneLabels } from 'types/index';
import { getBillingAddressLabels, getMailingAddressLabels } from './BusinessAddressFields';

type FieldLabels = Record<string, string | undefined>;

const REQUIRED_ERROR_TYPE = 'too_small';
const STATE_REQUIRED_MESSAGE = 'state_required';

export const getStepOneFieldLabels = (stepOneLabels: StepOneLabels): FieldLabels => {
  const billing = getBillingAddressLabels(stepOneLabels);
  const mailing = getMailingAddressLabels(stepOneLabels);

  return {
    poNumber: stepOneLabels.poNumberLabel || BUSINESS_STEP_ONE_DEFAULT_LABELS.poNumberLabel,
    poAttachment:
      stepOneLabels.poAttachmentLabel || BUSINESS_STEP_ONE_DEFAULT_LABELS.poAttachmentLabel,
    customerOrderReference:
      stepOneLabels.customerOrderReferenceLabel ||
      BUSINESS_STEP_ONE_DEFAULT_LABELS.customerOrderReferenceLabel,
    courseDeliveryDate:
      stepOneLabels.courseDeliveryDateLabel ||
      BUSINESS_STEP_ONE_DEFAULT_LABELS.courseDeliveryDateLabel,
    firstName: stepOneLabels.firstNameLabel,
    lastName: stepOneLabels.lastNameLabel,
    employer: stepOneLabels.companyNameLabel,
    'billingAddress.street': billing.addressLineOneLabel,
    'billingAddress.city': billing.cityLabel,
    'billingAddress.stateCode': billing.stateLabel,
    'billingAddress.countryCode': billing.countryLabel,
    'billingAddress.postalCode': billing.zipCodeLabel,
    'mailingAddress.street': mailing.addressLineOneLabel,
    'mailingAddress.city': mailing.cityLabel,
    'mailingAddress.stateCode': mailing.stateLabel,
    'mailingAddress.countryCode': mailing.countryLabel,
    'mailingAddress.postalCode': mailing.zipCodeLabel,
    email: stepOneLabels.emailAddressLabel,
    phoneNumber: stepOneLabels.phoneNumberLabel,
  };
};

const collectRequiredPaths = (errors: unknown, parentPath = '', found = new Set<string>()) => {
  if (!errors || typeof errors !== 'object') {
    return found;
  }

  Object.entries(errors as Record<string, unknown>).forEach(([key, value]) => {
    if (key === 'ref' || !value || typeof value !== 'object') {
      return;
    }

    const path = parentPath ? `${parentPath}.${key}` : key;
    const { type, message } = value as { type?: unknown; message?: unknown };

    if (typeof type === 'string') {
      if (type === REQUIRED_ERROR_TYPE || message === STATE_REQUIRED_MESSAGE) {
        found.add(path);
      }
      return;
    }

    collectRequiredPaths(value, path, found);
  });

  return found;
};

const findLabelPath = (path: string, labels: FieldLabels) => {
  const segments = path.split('.');
  for (let length = segments.length; length > 0; length -= 1) {
    const candidate = segments.slice(0, length).join('.');
    if (labels[candidate]) {
      return candidate;
    }
  }
  return undefined;
};

const formatRequiredMessage = (template: string | undefined, label: string) =>
  template?.includes('{field}') ? template.replaceAll('{field}', label) : `${label} is required`;

/**
 * One message per required field the user left empty, in form order, with the field's own
 * label filled in ("PO Number is required"). Empty when no labelled required field failed.
 */
export const getRequiredFieldMessages = (
  errors: FieldErrors<PersonalInformation>,
  stepOneLabels: StepOneLabels
): string[] => {
  const labels = getStepOneFieldLabels(stepOneLabels);
  const failedLabelPaths = new Set(
    Array.from(collectRequiredPaths(errors))
      .map((path) => findLabelPath(path, labels))
      .filter((path): path is string => Boolean(path))
  );

  return Object.keys(labels)
    .filter((path) => failedLabelPaths.has(path))
    .map((path) =>
      formatRequiredMessage(stepOneLabels.requiredErrorMessage, labels[path] as string)
    );
};
