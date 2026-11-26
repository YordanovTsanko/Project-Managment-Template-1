import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ListChecks } from 'lucide-react';
import { useNavigate } from 'react-router';
import { Button } from '@/components/ui/Button';
import { EmptyState, ErrorState, Pagination, SkeletonList } from '@/components/ui/Display';
import { useWorkspace } from '@/context/WorkspaceContext';
import { qk } from '@/hooks/queryKeys';
import { useBreadcrumbs } from '@/layouts/Breadcrumbs';
import { errorMessage } from '@/services/api';
import { taskApi } from '@/services/endpoints';
import { TaskFilterBar } from './TaskFilterBar';
import { TaskTable } from './TaskTable';
import { useTaskFilters } from './useTaskFilters';

export default function MyTasksPage() {
  const { current } = useWorkspace();
  const navigate = useNavigate();
  const state = useTaskFilters({ sort: 'dueDate' });
  const { filters, setFilters, reset, activeCount } = state;
  useBreadcrumbs([{ label: current?.name ?? 'Workspace', to: `/w/${current?.id}` }, { label: 'My tasks' }]);
  const query = { ...filters, limit: 20 };
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: qk.myTasks(current!.id, query),
    queryFn: () => taskApi.mine(current!.id, query),
    placeholderData: keepPreviousData,
  });

  return (
    <div className="page">
      <div className="page__header">
        <div>
          <h1 className="page__title">My tasks</h1>
          <p className="page__subtitle">Everything assigned to you across {current?.name}.</p>
        </div>
      </div>
      <TaskFilterBar state={state} hideAssignee />
      {isError ? (
        <ErrorState message={errorMessage(error)} onRetry={() => void refetch()} />
      ) : isLoading ? (
        <SkeletonList rows={8} />
      ) : !data!.items.length ? (
        <div className="card-pl">
          <EmptyState
            icon={<ListChecks size={22} />}
            title={activeCount ? 'No tasks match these filters' : 'Nothing assigned to you'}
            description={activeCount ? 'Try removing a filter.' : 'Tasks assigned to you in any project will appear here.'}
            action={activeCount ? <Button onClick={reset}>Reset filters</Button> : undefined}
          />
        </div>
      ) : (
        <div className="card-pl">
          <TaskTable
            showProject
            tasks={data!.items}
            filters={filters}
            onSort={(sort, order) => setFilters({ sort, order })}
            onOpen={(t) => navigate(`/projects/${typeof t.project === 'object' ? t.project.id : t.project}?task=${t.id}`)}
          />
          <Pagination {...data!.meta} onPage={(page) => setFilters({ page })} />
        </div>
      )}
    </div>
  );
}
