import type { ReactNode } from 'react';
import type { UseQueryResult } from '@tanstack/react-query';
import { AlertCircle, Inbox } from 'lucide-react';
import { ApiProblemError, errorMessage } from '@/src/services/errors';
import { Button } from '@/src/components/ui/Button';
import { LoadingBlock } from '@/src/components/ui/Skeleton';

export function EmptyState({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="px-6 py-10 text-center">
      <Inbox className="mx-auto mb-3 h-6 w-6 text-slate-400" aria-hidden="true" />
      <p className="text-sm font-bold text-ink">{title}</p>
      {description && <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">{description}</p>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const title = error instanceof ApiProblemError ? error.problem.title : 'This did not load';
  return (
    <div role="alert" className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900">
      <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
      <div>
        <p className="font-bold">{title}</p>
        <p className="mt-1">{errorMessage(error)}</p>
        {onRetry && (
          <Button variant="secondary" size="sm" className="mt-3" onClick={onRetry}>
            Try again
          </Button>
        )}
      </div>
    </div>
  );
}

/** Renders the loading, error and loaded states of one query in the same way everywhere. */
export function QueryView<T>({
  query,
  children,
  skeletonClassName,
}: {
  query: UseQueryResult<T>;
  children: (data: T) => ReactNode;
  skeletonClassName?: string;
}) {
  if (query.isPending) return <LoadingBlock className={skeletonClassName} />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  return <>{children(query.data)}</>;
}
