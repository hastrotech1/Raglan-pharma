import { DataTable } from '@/src/components/tables/DataTable';
import { Notice } from '@/src/components/feedback/Notice';
import { Facts } from '@/src/components/layout/Section';
import { formatDate, formatMoney } from '@/src/lib/utils';
import type { Invoice } from '@/src/types/domain';

export function InvoiceDocument({ invoice }: { invoice: Invoice }) {
  const { billTo } = invoice;
  return (
    <div className="space-y-5">
      <Notice tone="warning" title="Mock invoice. Not a demand for payment.">
        Client, prices and numbers are made up.
      </Notice>
      <Facts
        columns={2}
        items={[
          ['Client', billTo.clientName],
          ['Account', billTo.accountNumber ?? 'None'],
          ['Address', [billTo.line1, billTo.city, billTo.postcode].filter(Boolean).join(', ')],
          ['Date', formatDate(invoice.generatedAt)],
          ['Order', invoice.orderReference],
          ['Dispatch', invoice.dispatchReference],
        ]}
      />
      <DataTable
        caption={`Lines on ${invoice.invoiceNumber}`}
        dense
        rows={invoice.lines}
        rowKey={(l) => l.orderItemId}
        columns={[
          { header: 'Product', rowHeader: true, cell: (l) => l.description },
          { header: 'Quantity', align: 'right', cell: (l) => l.quantity },
          { header: 'Unit price', align: 'right', cell: (l) => formatMoney(l.unitPrice, invoice.currency) },
          { header: 'Net', align: 'right', cell: (l) => formatMoney(l.lineNet, invoice.currency) },
        ]}
      />
      <dl className="ml-auto max-w-72 space-y-1.5 text-sm">
        <div className="flex justify-between">
          <dt>Subtotal</dt>
          <dd className="font-bold tabular-nums">{formatMoney(invoice.subtotal, invoice.currency)}</dd>
        </div>
        <div className="flex justify-between text-slate-600">
          <dt>Tax</dt>
          <dd>Not calculated (OD-09)</dd>
        </div>
        <div className="flex justify-between text-slate-600">
          <dt>Total</dt>
          <dd>Waits for the tax rules</dd>
        </div>
      </dl>
    </div>
  );
}
