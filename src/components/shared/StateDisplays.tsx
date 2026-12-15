import React from 'react';
import { Inbox, AlertCircle } from 'lucide-react';
import { ApiProblemError } from '@/src/mock/store/mockDb';
import { Button } from '@/src/components/ui/Button';

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-lg border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
      <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-500">
        <Inbox className="h-5 w-5" aria-hidden="true" />
      </div>
      <h3 className="text-sm font-bold text-[#111827]">{title}</h3>
      <p className="mx-auto mt-1 max-w-md text-xs text-slate-600 leading-relaxed">
        {description}
      </p>
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

export function ErrorState({
  error,
  onRetry,
}: {
  error: unknown;
  onRetry?: () => void;
}) {
  const problem = error instanceof ApiProblemError ? error.problem : null;
  const title = problem?.title ?? 'Unable to load records';
  const detail =
    problem?.detail ??
    (error instanceof Error ? error.message : 'An unexpected error occurred.');

  return (
    <div
      role="alert"
      className="rounded-lg border border-red-200 bg-red-50/70 p-5 text-sm text-[#991B1B]"
    >
      <div className="flex items-start gap-3">
        <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="flex-1 min-w-0">
          <p className="font-bold text-[#991B1B]">{title}</p>
          <p className="text-xs text-red-900 mt-1">{detail}</p>
          {problem && (
            <p className="text-[11px] font-mono text-red-800 mt-1.5">
              {problem.code} · Status {problem.status}
              {problem.rule ? ` · Rule ${problem.rule}` : ''}
            </p>
          )}
          {onRetry && (
            <div className="mt-3">
              <Button variant="secondary" size="sm" onClick={onRetry}>
                Retry
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
