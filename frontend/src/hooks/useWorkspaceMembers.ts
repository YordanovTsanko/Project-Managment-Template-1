import { useQuery } from '@tanstack/react-query';
import { workspaceApi } from '@/services/endpoints';
import { qk } from './queryKeys';

export function useWorkspaceMembers(workspaceId: string | null | undefined) {
  return useQuery({
    queryKey: qk.members(workspaceId ?? '', { all: true }),
    queryFn: () => workspaceApi.members(workspaceId!, { limit: 100 }),
    enabled: Boolean(workspaceId),
    select: (d) => d.items,
  });
}
