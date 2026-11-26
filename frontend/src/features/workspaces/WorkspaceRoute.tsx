import { useEffect } from 'react';
import { Outlet, useParams } from 'react-router';
import { EmptyState, Spinner } from '@/components/ui/Display';
import { useWorkspace } from '@/context/WorkspaceContext';
import { Link } from 'react-router';
import { Lock } from 'lucide-react';

/** Keeps the current workspace in sync with /w/:workspaceId and guards unknown ids. */
export function WorkspaceRoute() {
  const { workspaceId } = useParams();
  const { workspaces, isLoading, setCurrentId } = useWorkspace();
  const exists = workspaces.some((w) => w.id === workspaceId);

  useEffect(() => {
    if (workspaceId && exists) setCurrentId(workspaceId);
  }, [workspaceId, exists, setCurrentId]);

  if (isLoading) return <Spinner />;
  if (!exists) {
    return (
      <div className="page">
        <EmptyState
          icon={<Lock size={22} />}
          title="Workspace not found"
          description="This workspace doesn’t exist or you don’t have access to it."
          action={
            <Link to="/" className="btn-pl btn-pl--primary">
              Go to my workspaces
            </Link>
          }
        />
      </div>
    );
  }
  return <Outlet />;
}
