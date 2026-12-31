import { seedClients } from '@/src/mock/data/clients';
import { seedProducts } from '@/src/mock/data/products';
import type {
  DispatchRecord,
  Invoice,
  Order,
  OrderItem,
  PickList,
  WarehouseCheck,
  WarehousePick,
} from '@/src/types/domain';

const COUNT = 17;
const MINUTE = 60_000;
const at = (base: number, minutes: number) => new Date(base + minutes * MINUTE).toISOString();

interface CompletedOrders {
  orders: Order[];
  pickLists: PickList[];
  picks: WarehousePick[];
  checks: WarehouseCheck[];
  dispatches: DispatchRecord[];
  invoices: Invoice[];
}

/**
 * Seventeen finished orders (DEMO-0001 to DEMO-0017) that give lists something to page through
 * and dashboards something to plot. Values come from the index alone, so they never change.
 */
export function buildCompletedOrders(): CompletedOrders {
  const out: CompletedOrders = { orders: [], pickLists: [], picks: [], checks: [], dispatches: [], invoices: [] };
  const clients = seedClients.filter((c) => c.lifecycleStatus === 'ACTIVE' && c.accountStatus === 'GOOD_STANDING');

  for (let n = 1; n <= COUNT; n += 1) {
    const client = clients[n % clients.length];
    const address = client.addresses[0];
    const salesmanId = client.allocatedSalesmanId ?? 'u-sales-1';
    const start = Date.UTC(2026, 11, 1 + Math.floor((n - 1) * 0.65), 8 + (n % 5), (n * 7) % 60);
    const failedFirst = n % 6 === 0;
    const id = `ord-c${String(n).padStart(2, '0')}`;
    const reference = `DEMO-${String(n).padStart(4, '0')}`;
    const pickMinutes = 55 + ((n * 13) % 70);
    const checkMinutes = pickMinutes + 20 + ((n * 5) % 25);
    const repickMinutes = checkMinutes + 35;
    const finalCheck = failedFirst ? repickMinutes + 20 : checkMinutes;
    const dispatchMinutes = finalCheck + 40 + ((n * 11) % 50);
    const invoiceMinutes = dispatchMinutes + 15 + ((n * 3) % 20);
    const picker = n % 2 ? { id: 'u-wh-1', name: 'Tomoko Sato' } : { id: 'u-wh-2', name: 'Ben Carter' };

    const lines: OrderItem[] = [n % seedProducts.length, (n * 3 + 1) % seedProducts.length]
      .filter((p, i, all) => all.indexOf(p) === i)
      .map((p, i) => {
        const product = seedProducts[p];
        return {
          id: `oi-c${n}-${i + 1}`,
          lineNo: i + 1,
          productId: product.id,
          productCodeSnapshot: product.code,
          productNameSnapshot: product.name,
          unitOfMeasureSnapshot: product.unitOfMeasure,
          quantity: 6 + ((n * 4 + i * 5) % 22),
          unitPriceSnapshot: product.listPrice,
        };
      });
    const delivery = { line1: address.line1, city: address.city, postcode: address.postcode, country: address.country };

    out.orders.push({
      id,
      reference,
      clientRequestId: `req-c${n}`,
      createdByUserId: salesmanId,
      salesmanId,
      clientId: client.id,
      clientTypeAtSubmission: 'EXISTING',
      status: 'INVOICED',
      holdState: 'NONE',
      holdReason: null,
      source: 'DIRECT',
      delivery,
      deliveryInstructions: '',
      notes: '',
      lines,
      capturedAt: at(start, -6),
      submittedAt: at(start, 0),
      releasedAt: at(start, 0),
      pickAttempt: failedFirst ? 2 : 1,
      failedCheckCount: failedFirst ? 1 : 0,
      version: failedFirst ? 9 : 7,
      deletedAt: null,
      createdAt: at(start, -10),
      updatedAt: at(start, invoiceMinutes),
    });

    out.pickLists.push({
      id: `pl-c${n}`,
      orderId: id,
      reference: `DEMO-PL-${String(n).padStart(6, '0')}`,
      generatedAt: at(start, 0),
    });

    const addPick = (attempt: number, minutes: number, shortBy: number) =>
      out.picks.push({
        id: `pk-c${n}-${attempt}`,
        orderId: id,
        attempt,
        pickedByUserId: picker.id,
        pickedByName: picker.name,
        pickedAt: at(start, minutes),
        lines: lines.map((l, i) => ({
          orderItemId: l.id,
          productCode: l.productCodeSnapshot,
          productName: l.productNameSnapshot,
          orderedQty: l.quantity,
          quantityPicked: l.quantity - (i === 0 ? shortBy : 0),
          batchNo: null,
          expiryDate: null,
        })),
      });
    const addCheck = (attempt: number, minutes: number, shortBy: number) =>
      out.checks.push({
        id: `chk-c${n}-${attempt}`,
        orderId: id,
        pickId: `pk-c${n}-${attempt}`,
        result: shortBy ? 'FAIL' : 'PASS',
        checkedByUserId: 'u-sup-1',
        checkedByName: 'Gareth Davies',
        checkedAt: at(start, minutes),
        reasonCode: shortBy ? 'DC-01' : undefined,
        reasonText: shortBy ? `${lines[0].productNameSnapshot} short by ${shortBy}.` : undefined,
        lines: lines.map((l, i) => ({
          orderItemId: l.id,
          productCode: l.productCodeSnapshot,
          productName: l.productNameSnapshot,
          expectedQty: l.quantity,
          actualQty: l.quantity - (i === 0 ? shortBy : 0),
          reasonCode: shortBy && i === 0 ? 'DC-01' : undefined,
        })),
      });

    addPick(1, pickMinutes, failedFirst ? 2 : 0);
    addCheck(1, checkMinutes, failedFirst ? 2 : 0);
    if (failedFirst) {
      addPick(2, repickMinutes, 0);
      addCheck(2, finalCheck, 0);
    }

    const dispatchReference = `DEMO-DSP-${String(n).padStart(6, '0')}`;
    out.dispatches.push({
      id: `dsp-c${n}`,
      orderId: id,
      checkId: `chk-c${n}-${failedFirst ? 2 : 1}`,
      dispatchReference,
      dispatchedByUserId: picker.id,
      dispatchedByName: picker.name,
      dispatchedAt: at(start, dispatchMinutes),
    });

    const invoiceLines = lines.map((l) => ({
      orderItemId: l.id,
      productCode: l.productCodeSnapshot,
      description: l.productNameSnapshot,
      quantity: l.quantity,
      unitPrice: l.unitPriceSnapshot ?? '0.00',
      lineNet: (Number(l.unitPriceSnapshot ?? 0) * l.quantity).toFixed(2),
    }));
    out.invoices.push({
      id: `inv-c${n}`,
      orderId: id,
      orderReference: reference,
      dispatchId: `dsp-c${n}`,
      dispatchReference,
      invoiceNumber: `DEMO-INV-${String(n).padStart(6, '0')}`,
      generatedAt: at(start, invoiceMinutes),
      currency: 'GBP',
      subtotal: invoiceLines.reduce((sum, l) => sum + Number(l.lineNet), 0).toFixed(2),
      taxTotal: null,
      total: null,
      billTo: { clientName: client.name, accountNumber: client.accountNumber, ...delivery },
      deliveryStatus: 'NOT_SENT',
      lines: invoiceLines,
    });
  }
  return out;
}
