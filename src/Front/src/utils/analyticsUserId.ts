import crypto from 'crypto';

const normalizeIp = (value: string): string => {
  const trimmed = value.trim();
  if (!trimmed || trimmed.toLowerCase() === 'unknown') {
    return '';
  }

  const withoutMappedPrefix = trimmed.startsWith('::ffff:')
    ? trimmed.slice('::ffff:'.length)
    : trimmed;
  const ipv4WithPort = withoutMappedPrefix.match(/^(\d{1,3}(?:\.\d{1,3}){3}):\d+$/);

  return ipv4WithPort ? ipv4WithPort[1] : withoutMappedPrefix;
};

export const clientIp = (
  forwardedFor: string | string[] | undefined,
  remoteAddress?: string | null
): string => {
  const headerValue = Array.isArray(forwardedFor) ? forwardedFor[0] : forwardedFor;
  const candidate = headerValue?.split(',')[0] || remoteAddress || '';

  return normalizeIp(candidate);
};

export const hashedUserIdFromIp = (ip: string): string | null => {
  const normalized = normalizeIp(ip);
  if (!normalized) {
    return null;
  }

  return crypto.createHash('sha256').update(normalized).digest('hex');
};
