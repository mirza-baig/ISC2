import { filterRawQueryParts } from 'components/Search/b2bQueryString';

export const withoutCartSkuParams = (search: string): string =>
  filterRawQueryParts(search, (key) => key !== 'cart-sku').join('&');

export const clearCartSkuFromUrl = (): void => {
  if (typeof window === 'undefined') {
    return;
  }
  const { origin, pathname, search, hash } = window.location;
  const nextQuery = withoutCartSkuParams(search);
  if (nextQuery === search.replace(/^\?/, '')) {
    return;
  }
  window.history.replaceState(
    window.history.state,
    '',
    `${origin}${pathname}${nextQuery ? `?${nextQuery}` : ''}${hash}`
  );
};

export const ROUTER_WRITE_SETTLE_MS = 500;
