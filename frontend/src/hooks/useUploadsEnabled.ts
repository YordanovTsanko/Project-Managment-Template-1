import { useQuery } from '@tanstack/react-query';
import { configApi } from '@/services/endpoints';
import { qk } from './queryKeys';

export function useUploadsEnabled() {
  const { data } = useQuery({ queryKey: qk.config, queryFn: configApi.get, staleTime: 5 * 60_000 });
  return data?.uploadsEnabled ?? false;
}
