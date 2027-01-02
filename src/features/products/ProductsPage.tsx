import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Plus, Search } from 'lucide-react';
import { useSession } from '@/src/app/providers/SessionContext';
import { EmptyState, QueryView } from '@/src/components/feedback/StateDisplays';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { DecisionNote } from '@/src/components/shared/DecisionNote';
import { DataTable } from '@/src/components/tables/DataTable';
import { Button } from '@/src/components/ui/Button';
import { Dialog } from '@/src/components/ui/Dialog';
import { Input, Label } from '@/src/components/ui/FormControls';
import { formatMoney } from '@/src/lib/utils';
import { ProductDialog, StockDialog } from '@/src/features/products/ProductDialogs';
import { clientService } from '@/src/services';
import type { ProductView } from '@/src/types/domain';

export default function ProductsPage() {
  const { preferences, hasPermission } = useSession();
  const canEdit = hasPermission('product:manage');
  const canStock = hasPermission('stock:manage');
  const [open, setOpen] = useState<{ kind: 'add' } | { kind: 'edit' | 'stock'; product: ProductView } | null>(null);
  const [q, setQ] = useState('');
  const products = useQuery({
    queryKey: ['products', { q }],
    queryFn: () => clientService.getProducts({ q }),
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <PageHeader breadcrumbs={[{ label: 'Products' }]} title="Products"
        description="Product codes, prices and stock."
        actions={
          canEdit && (
            <Button size="lg" onClick={() => setOpen({ kind: 'add' })}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add product
            </Button>
          )
        }
      />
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
                  { header: 'In stock', align: 'right', cell: (p) => p.stockOnHand },
                  { header: 'Free', align: 'right', cell: (p) => (p.available === 0 ? <strong className="text-danger">0</strong> : p.available) },
                  { header: 'Can be ordered', hideBelow: 'md', cell: (p) => (p.active ? 'Yes' : 'No') },
                  ...(canEdit || canStock
                    ? [
                        {
                          header: 'Actions',
                          cell: (p: ProductView) => (
                            <div className="flex gap-2">
                              {canStock && (
                                <Button variant="secondary" size="sm" aria-label={`Record stock of ${p.name}`} onClick={() => setOpen({ kind: 'stock', product: p })}>
                                  Stock
                                </Button>
                              )}
                              {canEdit && (
                                <Button variant="secondary" size="sm" aria-label={`Edit ${p.name}`} onClick={() => setOpen({ kind: 'edit', product: p })}>
                                  Edit
                                </Button>
                              )}
                            </div>
                          ),
                        },
                      ]
                    : []),
                ]}
              />
            )}
          </div>
        )}
      </QueryView>
      <div className="mt-3 space-y-1">
        <DecisionNote id="OD-09">Prices are not final. Tax is not included.</DecisionNote>
        <DecisionNote id="OD-23">Which system owns product records is undecided.</DecisionNote>
      </div>
      <Dialog open={Boolean(open)} onOpenChange={(next) => !next && setOpen(null)}>
        {open?.kind === 'add' && <ProductDialog onClose={() => setOpen(null)} />}
        {open?.kind === 'edit' && <ProductDialog product={open.product} onClose={() => setOpen(null)} />}
        {open?.kind === 'stock' && <StockDialog product={open.product} onClose={() => setOpen(null)} />}
      </Dialog>
    </>
  );
}
