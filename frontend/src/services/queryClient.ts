import { QueryClient } from '@tanstack/react-query';
import { parseError } from './api';

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: false,
        retry: (count, err) => {
          const status = parseError(err).status;
          // Never retry client errors (401/403/404/400); retry network/5xx twice.
          return (status === undefined || status >= 500) && count < 2;
        },
      },
      mutations: { retry: false },
    },
  });
}
