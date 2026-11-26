import { Compass } from 'lucide-react';
import { Link } from 'react-router';
import { EmptyState } from '@/components/ui/Display';
import { useBreadcrumbs } from '@/layouts/Breadcrumbs';

export default function NotFoundPage() {
  useBreadcrumbs([{ label: 'Not found' }]);
  return (
    <div className="page">
      <EmptyState
        icon={<Compass size={22} />}
        title="Page not found"
        description="The page you’re looking for doesn’t exist or was moved."
        action={
          <Link to="/" className="btn-pl btn-pl--primary">
            Back to dashboard
          </Link>
        }
      />
    </div>
  );
}
