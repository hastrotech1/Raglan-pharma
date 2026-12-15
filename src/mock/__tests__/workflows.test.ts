import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mockClientFileService,
  mockCreditService,
  mockInvoiceService,
  mockOrderService,
  mockSalesAdminService,
  mockWarehouseService,
  resetDemoDatabase,
} from '@/src/mock/services/mockApi';

test('Existing client full end-to-end journey: Draft -> Submit -> Release -> Pick -> Check Fail -> Re-Pick -> Check Pass -> Dispatch -> Invoice', async () => {
  resetDemoDatabase();

  // 1. Salesman (Alice) creates and submits existing client order
  const draft = await mockOrderService.createOrder('u-sales-1', {
    clientRequestId: 'test-req-1',
    clientId: 'c-101',
    delivery: {
      line1: '18 St Mary Street',
      city: 'Cardiff',
      postcode: 'CF10 1AA',
      country: 'GB',
    },
    deliveryInstructions: 'Side door',
    notes: 'Test run',
    lines: [{ productId: 'p-1', quantity: 5 }],
    capturedAt: new Date().toISOString(),
  });
  assert.equal(draft.status, 'DRAFT');

  const submitted = await mockOrderService.submitOrder('u-sales-1', draft.id, draft.version);
  assert.equal(submitted.status, 'RELEASED');
  assert.equal(submitted.statusDetail, 'AWAITING_PICK');
  assert.match(submitted.reference ?? '', /^RGL-\d{4}$/);

  // 2. Warehouse Team picks order
  const pick1 = await mockWarehouseService.confirmPick('u-wh-1', draft.id, [
    { orderItemId: submitted.lines[0].id, quantityPicked: 4 },
  ]);
  assert.equal(pick1.attempt, 1);

  // 3. Segregation of duties: picker cannot check their own pick
  await assert.rejects(
    () =>
      mockWarehouseService.submitCheck('u-wh-1', draft.id, {
        result: 'PASS',
        lines: [{ orderItemId: submitted.lines[0].id, expectedQty: 5, actualQty: 4 }],
      }),
    /permission|Segregation/i,
  );

  // 4. Supervisor fails check -> returns to RELEASED (AWAITING_REPICK)
  const failed = await mockWarehouseService.submitCheck('u-sup-1', draft.id, {
    result: 'FAIL',
    reasonCode: 'DC-01',
    reasonText: 'Short by 1 pack',
    lines: [{ orderItemId: submitted.lines[0].id, expectedQty: 5, actualQty: 4, reasonCode: 'DC-01' }],
  });
  assert.equal(failed.order.status, 'RELEASED');
  assert.equal(failed.order.statusDetail, 'AWAITING_REPICK');

  // 5. Dispatch blocked while not CHECKED
  await assert.rejects(
    () => mockWarehouseService.confirmDispatch('u-wh-1', draft.id),
    /dispatch/i,
  );

  // 6. Re-pick and Supervisor PASS
  await mockWarehouseService.confirmPick('u-wh-1', draft.id, [
    { orderItemId: submitted.lines[0].id, quantityPicked: 5 },
  ]);
  const passed = await mockWarehouseService.submitCheck('u-sup-1', draft.id, {
    result: 'PASS',
    lines: [{ orderItemId: submitted.lines[0].id, expectedQty: 5, actualQty: 5 }],
  });
  assert.equal(passed.order.status, 'CHECKED');

  // 7. Dispatch and Generate Invoice
  const dispatch = await mockWarehouseService.confirmDispatch('u-wh-1', draft.id);
  assert.ok(dispatch.dispatchReference.startsWith('DSP-'));

  const invoice = await mockInvoiceService.generateInvoice('u-ledger-1', draft.id);
  assert.ok(invoice.invoiceNumber.startsWith('INV-'));
  assert.equal(invoice.dispatchId, dispatch.id);
});

test('New prospect journey: Credit approval + Client File completion and Credit rejection notice', async () => {
  resetDemoDatabase();

  // New prospect order -> PENDING_CREDIT_APPROVAL
  const draft = await mockOrderService.createOrder('u-sales-1', {
    clientRequestId: 'test-req-new-1',
    clientId: null,
    newClient: {
      name: 'Test Prospect Pharmacy',
      contactName: 'Jane Doe',
      phone: '01234 567890',
      email: 'jane@prospectpharmacy.co.uk',
    },
    delivery: {
      line1: '10 High St',
      city: 'Bath',
      postcode: 'BA1 1AA',
      country: 'GB',
    },
    deliveryInstructions: '',
    notes: '',
    lines: [{ productId: 'p-2', quantity: 10 }],
    capturedAt: new Date().toISOString(),
  });

  const submitted = await mockOrderService.submitOrder('u-sales-1', draft.id, draft.version);
  assert.equal(submitted.status, 'PENDING_CREDIT_APPROVAL');
  assert.equal(submitted.statusDetail, 'AWAITING_CREDIT_DECISION');

  // Second order from same PROSPECT still routes to PENDING_CREDIT_APPROVAL
  const draft2 = await mockOrderService.createOrder('u-sales-1', {
    clientRequestId: 'test-req-new-2',
    clientId: submitted.clientId,
    delivery: {
      line1: '10 High St',
      city: 'Bath',
      postcode: 'BA1 1AA',
      country: 'GB',
    },
    deliveryInstructions: '',
    notes: '',
    lines: [{ productId: 'p-3', quantity: 5 }],
    capturedAt: new Date().toISOString(),
  });
  const submitted2 = await mockOrderService.submitOrder('u-sales-1', draft2.id, draft2.version);
  assert.equal(submitted2.status, 'PENDING_CREDIT_APPROVAL');

  // Credit approves first order -> stays PENDING_CREDIT_APPROVAL (AWAITING_CLIENT_FILE)
  const approved = await mockCreditService.submitCreditDecision('u-credit-1', submitted.id, {
    decision: 'APPROVED',
    reasonCode: 'CR-01',
    reasonText: 'Approved for client file setup',
  });
  assert.equal(approved.status, 'PENDING_CREDIT_APPROVAL');
  assert.equal(approved.statusDetail, 'AWAITING_CLIENT_FILE');

  // Sales Ledger completes client file -> promotes client to ACTIVE & releases order
  const released = await mockClientFileService.completeClientFile('u-ledger-1', submitted.id, {
    tradingName: 'Test Prospect Pharmacy',
    premisesRegRef: 'GPHC-TEST-99',
    primaryContactName: 'Jane Doe',
    primaryContactEmail: 'jane@prospectpharmacy.co.uk',
    primaryContactPhone: '01234 567890',
    billingAddressLine1: '10 High St',
    billingCity: 'Bath',
    billingPostcode: 'BA1 1AA',
    accountReferenceNotes: 'Verified',
    verifiedChecklistConfirmed: true,
  });
  assert.equal(released.status, 'RELEASED');
  assert.ok(released.clientAccountNumber?.startsWith('ACC-'));

  // Credit rejects second order -> REJECTED + Sales Admin issues notice
  const rejected = await mockCreditService.submitCreditDecision('u-credit-1', submitted2.id, {
    decision: 'REJECTED',
    reasonCode: 'CR-02',
    reasonText: 'Application declined during test',
  });
  assert.equal(rejected.status, 'REJECTED');
  assert.equal(rejected.statusDetail, 'REJECTED_NOTICE_PENDING');

  const noticed = await mockSalesAdminService.issueRejectionNotice('u-admin-1', submitted2.id);
  assert.equal(noticed.statusDetail, 'REJECTED');
});
