import { cn } from '@/src/lib/utils';
import type { Client } from '@/src/types/domain';

const LIFECYCLE = {
  ACTIVE: { label: 'Active', classes: 'border-green-300 bg-brand-soft text-brand-dark' },
  PROSPECT: { label: 'Prospect', classes: 'border-amber-300 bg-amber-50 text-amber-900' },
  REJECTED: { label: 'Rejected', classes: 'border-red-300 bg-red-50 text-danger-dark' },
};

export function ClientBadge({ client }: { client: Client }) {
  const { label, classes } = LIFECYCLE[client.lifecycleStatus];
  return (
    <span className="inline-flex flex-col items-start gap-0.5">
      <span className={cn('inline-flex rounded border px-2 py-0.5 text-xs font-semibold', classes)}>{label}</span>
      {client.accountStatus === 'ON_HOLD' && <span className="text-xs text-warning">Illustrative account flag</span>}
    </span>
  );
}
