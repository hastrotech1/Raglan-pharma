import type { ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import { cn } from '@/src/lib/utils';

const TONES = {
  info: { icon: Info, classes: 'border-slate-300 bg-slate-50 text-slate-800' },
  warning: { icon: AlertTriangle, classes: 'border-amber-300 bg-amber-50 text-amber-950' },
  danger: { icon: AlertTriangle, classes: 'border-red-200 bg-red-50 text-red-900' },
  success: { icon: CheckCircle2, classes: 'border-green-300 bg-brand-soft/60 text-brand-deep' },
};

export function Notice({
  tone = 'info',
  title,
  children,
  alert = false,
  className,
}: {
  tone?: keyof typeof TONES;
  title?: ReactNode;
  children?: ReactNode;
  /** Announces the notice at once. Only for something that has just gone wrong. */
  alert?: boolean;
  className?: string;
}) {
  const { icon: Icon, classes } = TONES[tone];
  return (
    <div role={alert ? 'alert' : undefined} className={cn('flex items-start gap-2.5 rounded-lg border p-3.5 text-sm', classes, className)}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0">
        {title && <p className="font-bold">{title}</p>}
        {children && <div className={title ? 'mt-0.5' : undefined}>{children}</div>}
      </div>
    </div>
  );
}
