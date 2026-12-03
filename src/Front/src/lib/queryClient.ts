import { QueryClient } from '@tanstack/react-query';

/**
 * The app's single react-query client factory. `_app` builds its client here, and so does the API
 * call-budget harness (src/__tests__/apiCallBudget), so the harness always measures the exact cache
 * defaults production runs with.
 */
export const createQueryClient = () => new QueryClient();
