import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ListTodo } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { EmptyState, ErrorState, Pagination, SkeletonList } from '@/components/ui/Display';
import { qk } from '@/hooks/queryKeys';
import { errorMessage } from '@/services/api';
import { taskApi } from '@/services/endpoints';
import type { useTaskFilters } from './useTaskFilters';
import { TaskTable } from './TaskTable';

/** Server-side filtered, sorted and paginated table of a project's tasks. */
export function ListView({
  projectId,
  state,
  onOpen,
}: {
  projectId: string;
  state: ReturnType<typeof useTaskFilters>;
  onOpen: (id: string) => void;
}) {
  const { filters, setFilters, reset, activeCount } = state;
  const query = { ...filters, limit: 15 };
  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: qk.tasks(projectId, query),
    queryFn: () => taskApi.list(projectId, query),
    placeholderData: keepPreviousData,
  });

  if (isError) return <ErrorState message={errorMessage(error)} onRetry={() => void refetch()} />;
  if (isLoading) return <SkeletonList rows={8} />;
  if (!data!.items.length) {
    return (
      <div className="card-pl">
        <EmptyState
          icon={<ListTodo size={22} />}
          title={activeCount ? 'No tasks match these filters' : 'No tasks yet'}
          description={
            activeCount ? 'Try removing a filter or searching for something else.' : 'Tasks created in this project will be listed here.'
          }
          action={activeCount ? <Button onClick={reset}>Reset filters</Button> : undefined}
        />
      </div>
    );
  }
  return (
    <div className="card-pl" style={{ opacity: isFetching ? 0.75 : 1, transition: 'opacity 150ms' }}>
      <TaskTable tasks={data!.items} filters={filters} onSort={(sort, order) => setFilters({ sort, order })} onOpen={(t) => onOpen(t.id)} />
      <Pagination {...data!.meta} onPage={(page) => setFilters({ page })} />
    </div>
  );
}
