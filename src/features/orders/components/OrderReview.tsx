import { useEffect, useRef } from 'react';
import { Facts, Section } from '@/src/components/layout/Section';
import { Notice } from '@/src/components/feedback/Notice';
import { DecisionNote } from '@/src/components/shared/DecisionNote';
import { DataTable } from '@/src/components/tables/DataTable';
import { Button } from '@/src/components/ui/Button';
import type { OrderFormValues } from '@/src/features/orders/orderFormSchema';
import { formatMoney } from '@/src/lib/utils';
import type { Client, Product } from '@/src/types/domain';

function whatHappensNext(client: Client | undefined) {
  if (client?.lifecycleStatus !== 'ACTIVE') return 'This is a new client, so Credit Control looks at the order before anything else happens.';
  if (client.accountStatus === 'ON_HOLD') return 'This client carries an account flag, so Sales Administration reviews the order first.';
  return 'This client has no flag, so the order is released to the warehouse straight away.';
}

export function OrderReview({
  values,
  client,
  salesmanName,
  products,
  busy,
  onBack,
  onSubmit,
}: {
  values: OrderFormValues;
  client: Client | undefined;
  salesmanName?: string;
  products: Product[];
  busy: boolean;
  onBack: () => void;
  onSubmit: () => void;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    window.scrollTo(0, 0);
    headingRef.current?.focus();
  }, []);

  const lines = values.lines.flatMap((line) => {
    const product = products.find((p) => p.id === line.productId);
    return product ? [{ product, quantity: line.quantity, net: Number(product.listPrice ?? 0) * line.quantity }] : [];
  });

  return (
    <div className="space-y-6">
      <div>
        <h2 ref={headingRef} tabIndex={-1} className="text-lg font-bold outline-none">
          Check the order, then submit it
        </h2>
        <p className="text-sm text-slate-600">You can change or cancel it until picking starts (OD-17).</p>
      </div>
      <Notice title="What happens next">{whatHappensNext(client)}</Notice>
      <div className="grid gap-6 lg:grid-cols-3">
        <Section title="Client and delivery">
          <Facts
            items={[
              ['Client', client?.name ?? `${values.newClientName} (new)`],
              ...(salesmanName ? ([['Salesman', salesmanName]] as Array<[string, string]>) : []),
              ['Deliver to', [values.line1, values.line2, values.city, values.postcode.toUpperCase()].filter(Boolean).join(', ')],
              ['Delivery instructions', values.deliveryInstructions || 'None'],
              ['Notes', values.notes || 'None'],
            ]}
          />
        </Section>
        <Section title="Products" className="lg:col-span-2" flush>
          <DataTable
            caption="Products on this order"
            rows={lines}
            rowKey={(l) => l.product.id}
            columns={[
              { header: 'Product', rowHeader: true, cell: (l) => l.product.name },
              { header: 'Quantity', align: 'right', cell: (l) => l.quantity },
              { header: 'Unit price', align: 'right', hideBelow: 'sm', cell: (l) => formatMoney(l.product.listPrice) },
              { header: 'Net', align: 'right', cell: (l) => formatMoney(l.net) },
            ]}
          />
          <div className="space-y-1 border-t border-slate-200 px-4 py-3 text-right">
            <p className="text-sm">
              Subtotal <strong className="ml-2 tabular-nums">{formatMoney(lines.reduce((sum, l) => sum + l.net, 0))}</strong>
            </p>
            <DecisionNote id="OD-09">Prices are not final. Tax is not included.</DecisionNote>
          </div>
        </Section>
      </div>
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="secondary" size="lg" onClick={onBack} disabled={busy}>
          Back to editing
        </Button>
        <Button size="lg" onClick={onSubmit} disabled={busy}>
          {busy ? 'Submitting…' : 'Submit order'}
        </Button>
      </div>
    </div>
  );
}
