import { Link } from 'react-router-dom';
import { m } from 'motion/react';
import { cn } from '@/src/lib/utils';

export interface Stat {
  label: string;
  value: number | string;
  hint?: string;
  to?: string;
  /** Marks a number that needs someone to act. */
  attention?: boolean;
}

export function StatStrip({ label, stats }: { label: string; stats: Stat[] }) {
  return (
    <section aria-label={label}>
      <ul className="grid grid-cols-2 gap-3 lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none">
        {stats.map((stat, index) => {
          const content = (
            <>
              <span className="block text-xs font-semibold text-slate-600">{stat.label}</span>
              <span className={cn('mt-1 block text-2xl font-bold tabular-nums', stat.attention ? 'text-warning' : 'text-ink')}>{stat.value}</span>
              {stat.hint && <span className="mt-0.5 block text-xs text-slate-600">{stat.hint}</span>}
            </>
          );
          return (
            <m.li
              key={stat.label}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18, delay: index * 0.03 }}
              className="rounded-lg border border-slate-200 bg-white"
            >
              {stat.to ? (
                <Link to={stat.to} className="block h-full rounded-lg p-4 transition-colors hover:bg-slate-50">
                  {content}
                </Link>
              ) : (
                <div className="p-4">{content}</div>
              )}
            </m.li>
          );
        })}
      </ul>
    </section>
  );
}
