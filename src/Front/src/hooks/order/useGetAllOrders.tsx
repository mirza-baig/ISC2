import { useQuery } from '@tanstack/react-query';
import { B2B_FEATURE_FLAG, QUERY_KEYS } from 'constants/index';
import { PrintableOrder } from 'types/index';
import { useFeatureFlag } from 'providers/featureFlags';
import { CAD_CURRENCY_FEATURE_FLAG } from 'utils/currencies';
import {
  getServiceLayerAPI,
  normalizePrintableOrder,
  collapseSalesforceOrderShells,
} from 'utils/index';
import { useLoggedUser } from '..';

type GetAllOrdersResponse = {
  orders: PrintableOrder[] | [];
};

// ITDEV-1453: cartType (used to keep paid CPQ orders under Myself) is only requested while the
// CAD_Currency flag is on, so with the flag off order history behaves exactly as before.
const getOrdersQueryName = (isB2BOrderHistoryEnabled: boolean, isCadEnabled: boolean) => {
  if (!isB2BOrderHistoryEnabled) {
    return 'GET_ALL_ORDERS_WITHOUT_B2B_FIELDS';
  }

  return isCadEnabled ? 'GET_ALL_ORDERS_WITH_CART_TYPE' : 'GET_ALL_ORDERS';
};

export default function useGetAllOrders() {
  const { externalID, email } = useLoggedUser();
  const isB2BOrderHistoryEnabled = useFeatureFlag(B2B_FEATURE_FLAG);
  const isCadEnabled = useFeatureFlag(CAD_CURRENCY_FEATURE_FLAG);

  const { data, isLoading, error } = useQuery<GetAllOrdersResponse>({
    queryKey: [QUERY_KEYS.ALL_ORDERS, externalID, email, isB2BOrderHistoryEnabled, isCadEnabled],
    queryFn: async () => {
      const api = await getServiceLayerAPI();

      try {
        const orderResponse = await api.post('', {
          query: getOrdersQueryName(isB2BOrderHistoryEnabled, isCadEnabled),
        });

        const ordersData: PrintableOrder[] = orderResponse?.data?.data?.salesforceGetOrders || [];

        return {
          orders: isB2BOrderHistoryEnabled
            ? collapseSalesforceOrderShells(ordersData.map(normalizePrintableOrder))
            : ordersData,
        };
      } catch (requestError) {
        console.error('Error during get all orders', requestError);
        throw requestError;
      }
    },
    enabled: Boolean(externalID),
    refetchOnWindowFocus: false,
    refetchOnMount: isB2BOrderHistoryEnabled,
  });

  return {
    isGettingAllOrders: isLoading,
    getAllOrdersError: error,
    orders: data?.orders || [],
  };
}
