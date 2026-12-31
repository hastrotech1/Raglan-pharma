import type { ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/src/components/ui/Button';
import type { PageMeta } from '@/src/services/contracts';
import { cn } from '@/src/lib/utils';

export interface Column<T> {
  header: string;
  cell: (row: T) => ReactNode;
  align?: 'right';
  /** Hides the column below the given width. Its value must also be reachable another way. */
  hideBelow?: 'sm' | 'md' | 'lg';
  /** This cell names the row, for screen readers. */
  rowHeader?: boolean;
}

const HIDE = { sm: 'hidden sm:table-cell', md: 'hidden md:table-cell', lg: 'hidden lg:table-cell' };

export function DataTable<T>({
  caption,
  columns,
  rows,
  rowKey,
  dense = false,
}: {
  /** Read by screen readers only. The section heading shows the same thing on screen. */
  caption: string;
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  dense?: boolean;
}) {
  const cellClasses = (column: Column<T>) =>
    cn('px-3 align-top sm:px-4', dense ? 'py-2' : 'py-3', column.align === 'right' && 'text-right tabular-nums', column.hideBelow && HIDE[column.hideBelow]);

  return (
    // Focusable so the table can be scrolled sideways with the arrow keys.
    <div role="group" aria-label={caption} tabIndex={0} className="overflow-x-auto focus-visible:-outline-offset-2">
      <table className="w-full border-collapse text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-700">
            {columns.map((column) => (
              <th key={column.header} scope="col" className={cn(cellClasses(column), 'font-bold whitespace-nowrap')}>
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {rows.map((row) => (
            <tr key={rowKey(row)} className="transition-colors hover:bg-slate-50">
              {columns.map((column) =>
                column.rowHeader ? (
                  <th key={column.header} scope="row" className={cn(cellClasses(column), 'font-semibold')}>
                    {column.cell(row)}
                  </th>
                ) : (
                  <td key={column.header} className={cellClasses(column)}>
                    {column.cell(row)}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Pagination({ label, page, onChange }: { label: string; page: PageMeta; onChange: (page: number) => void }) {
  const first = page.totalItems === 0 ? 0 : (page.number - 1) * page.size + 1;
  const last = Math.min(page.number * page.size, page.totalItems);
  return (
    <nav aria-label={label} className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3">
      <p role="status" className="text-xs text-slate-600 tabular-nums">
        {first} to {last} of {page.totalItems}
      </p>
      {page.totalPages > 1 && (
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" disabled={page.number <= 1} onClick={() => onChange(page.number - 1)}>
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            Previous
          </Button>
          <span className="text-xs text-slate-600 tabular-nums">
            Page {page.number} of {page.totalPages}
          </span>
          <Button variant="secondary" size="sm" disabled={page.number >= page.totalPages} onClick={() => onChange(page.number + 1)}>
            Next
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      )}
    </nav>
  );
}
