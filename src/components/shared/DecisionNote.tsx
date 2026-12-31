import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { DECISION_BY_ID, type DecisionId } from '@/src/app/config/decisions';
import { cn } from '@/src/lib/utils';

/** Marks a screen or value that stands in for a decision Raglan has not made yet. */
export function DecisionNote({ id, children, className }: { id: DecisionId; children?: ReactNode; className?: string }) {
  return (
    <p className={cn('text-xs text-slate-600', className)}>
      <span className="font-semibold text-warning">Subject to Raglan approval.</span> {children ?? DECISION_BY_ID[id].prototypeDefault}{' '}
      <Link to={`/demo-guide#${id}`} className="font-semibold whitespace-nowrap text-brand underline underline-offset-2">
        {id}
      </Link>
    </p>
  );
}
