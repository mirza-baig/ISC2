import { createQueryClient, shouldRetryQuery } from 'lib/queryClient';

const axiosError = (status?: number) => ({
  isAxiosError: true,
  response: status === undefined ? undefined : { status },
});

describe('shouldRetryQuery', () => {
  it('retries a network failure or a 5xx once', () => {
    expect(shouldRetryQuery(0, axiosError())).toBe(true);
    expect(shouldRetryQuery(0, axiosError(503))).toBe(true);
    expect(shouldRetryQuery(0, new TypeError('Failed to fetch'))).toBe(true);

    expect(shouldRetryQuery(1, axiosError(503))).toBe(false);
  });

  it('never retries a failure that can only fail again', () => {
    // A GraphQL error as the service layer returns it (e.g. a stale cart id).
    expect(
      shouldRetryQuery(0, { message: 'not found', extensions: { code: 'CART_NOT_FOUND' } })
    ).toBe(false);
    expect(shouldRetryQuery(0, axiosError(404))).toBe(false);
    expect(shouldRetryQuery(0, axiosError(401))).toBe(false);
    expect(shouldRetryQuery(0, new Error('Failed to fetch account data'))).toBe(false);
    expect(shouldRetryQuery(0, undefined)).toBe(false);
  });
});

describe('createQueryClient', () => {
  it('applies the retry policy and turns off refetch on window focus by default', () => {
    const defaults = createQueryClient().getDefaultOptions().queries;

    expect(defaults?.retry).toBe(shouldRetryQuery);
    expect(defaults?.refetchOnWindowFocus).toBe(false);
  });
});
