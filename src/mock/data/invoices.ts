import type { Invoice, InvoiceAttempt } from '@/src/types/domain';

export const seedInvoices: Invoice[] = [
  {
    id: 'inv-118',
    orderId: 'ord-118',
    orderReference: 'DEMO-0018',
    dispatchId: 'dsp-118',
    dispatchReference: 'DEMO-DSP-000018',
    invoiceNumber: 'DEMO-INV-000018',
    generatedAt: '2026-12-12T15:30:00Z',
    currency: 'GBP',
    subtotal: '127.00',
    taxTotal: null,
    total: null,
    billTo: {
      clientName: 'Quillfeather Pharmacy (Demo)',
      accountNumber: 'DEMO-ACC-10421',
      line1: '18 Demo Street',
      city: 'Exampleton',
      postcode: 'ZZ10 1AA',
      country: 'GB',
    },
    deliveryStatus: 'NOT_SENT',
    lines: [
      {
        orderItemId: 'oi-118-1',
        productCode: 'DEMO-AMOX-500-21',
        description: 'Amoxicillin 500mg Capsules',
        quantity: 20,
        unitPrice: '4.25',
        lineNet: '85.00',
      },
      {
        orderItemId: 'oi-118-2',
        productCode: 'DEMO-ATOR-20-28',
        description: 'Atorvastatin 20mg Film-Coated Tablets',
        quantity: 15,
        unitPrice: '2.80',
        lineNet: '42.00',
      },
    ],
  },
];

export const seedInvoiceAttempts: InvoiceAttempt[] = [
  {
    id: 'ia-118-1',
    orderId: 'ord-118',
    attemptNo: 1,
    outcome: 'SUCCESS',
    attemptedByName: 'Fiona Grant',
    attemptedAt: '2026-12-12T15:30:00Z',
  },
];
