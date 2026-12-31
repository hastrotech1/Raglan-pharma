import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { useSession } from '@/src/app/providers/SessionContext';
import { EmptyState, QueryView } from '@/src/components/feedback/StateDisplays';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { DecisionNote } from '@/src/components/shared/DecisionNote';
import { DataTable } from '@/src/components/tables/DataTable';
import { Input, Label } from '@/src/components/ui/FormControls';
import { formatMoney } from '@/src/lib/utils';
import { clientService } from '@/src/services';

export default function ProductsPage() {
  const { preferences } = useSession();
  const [q, setQ] = useState('');
  const products = useQuery({
    queryKey: ['products', { q }],
    queryFn: () => clientService.getProducts({ q }),
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <PageHeader breadcrumbs={[{ label: 'Products' }]} title="Products" description="Placeholder products with made-up codes and prices." />
      <div role="search" aria-label="Products" className="mb-4 max-w-xl">
        <Label htmlFor="product-filter">Search</Label>
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
          <Input id="product-filter" type="search" className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or code" />
        </div>
      </div>
      <QueryView query={products}>
        {(rows) => (
          <div className="rounded-lg border border-slate-200 bg-white">
            {rows.length === 0 ? (
              <EmptyState title="No products match" />
            ) : (
              <DataTable
                caption="Products"
                dense={preferences.tableDensity === 'compact'}
                rows={rows}
                rowKey={(p) => p.id}
                columns={[
                  { header: 'Product', rowHeader: true, cell: (p) => p.name },
                  { header: 'Code', hideBelow: 'sm', cell: (p) => <span className="font-mono text-xs">{p.code}</span> },
                  { header: 'Pack', cell: (p) => p.packSize },
                  { header: 'Price', align: 'right', cell: (p) => formatMoney(p.listPrice) },
                  { header: 'Available to order', hideBelow: 'md', cell: (p) => (p.active ? 'Yes' : 'No') },
                ]}
              />
            )}
          </div>
        )}
      </QueryView>
      <div className="mt-3 space-y-1">
        <DecisionNote id="OD-09">Placeholder prices, no tax.</DecisionNote>
        <DecisionNote id="OD-23">Which system owns product records is undecided.</DecisionNote>
      </div>
    </>
  );
}
