import { ROLE_PERMISSION_MATRIX } from '@/src/mock/data/seed';
import {
  allocateRef,
  appendAuditAndHistory,
  canUserReadOrder,
  getActor,
  getUserPermissions,
  loadMockState,
  makeProblem,
  requirePermission,
  resetMockState,
  saveMockState,
  simulateLatency,
  toOrderSummaryView,
} from '@/src/mock/store/mockDb';
import { generateUuid } from '@/src/lib/utils';
import type {
  AdminService,
  ClientFileService,
  ClientService,
  CreateClientInput,
  CreateClientResponse,
  CreateOrderInput,
  CreditService,
  InvoiceService,
  NotificationService,
  OrderFilterParams,
  OrderService,
  PaginatedResult,
  ReportSummary,
  SalesAdminService,
  UpdateOrderDraftInput,
  WarehouseService,
} from '@/src/services/contracts';
import type {
  Client,
  ClientFile,
  DispatchRecord,
  Invoice,
  Order,
  OrderDetailBundle,
  OrderItem,
  OrderStatus,
  OrderSummaryView,
  WarehousePick,
} from '@/src/types/domain';

function buildOrderItems(
  lines: Array<{ productId: string; quantity: number }>,
  products: ReturnType<typeof loadMockState>['products'],
  snapshotPrice: boolean,
): OrderItem[] {
  return lines.map((line, index) => {
    const prod = products.find((p) => p.id === line.productId);
    if (!prod) {
      throw makeProblem(422, 'VALIDATION_FAILED', 'Invalid product', `Product ${line.productId} not found.`);
    }
    return {
      id: `oi-${generateUuid().slice(0, 8)}`,
      lineNo: index + 1,
      productId: prod.id,
      productCodeSnapshot: prod.code,
      productNameSnapshot: prod.name,
      unitOfMeasureSnapshot: prod.unitOfMeasure,
      quantity: line.quantity,
      unitPriceSnapshot: snapshotPrice ? prod.listPrice : null,
    };
  });
}

function releaseOrderToWarehouse(
  state: ReturnType<typeof loadMockState>,
  order: Order,
  correlationId: string,
  command: string,
  note: string,
): void {
  const prevStatus = order.status;
  order.status = 'RELEASED';
  order.holdState = 'NONE';
  order.holdReason = null;
  order.releasedAt = new Date().toISOString();
  order.version += 1;
  order.updatedAt = order.releasedAt;

  const existingPickList = state.pickLists.find((pl) => pl.orderId === order.id);
  const plRef = existingPickList?.reference ?? allocateRef('PL', state.nextPickListSeq++);
  if (!existingPickList) {
    state.pickLists.push({
      id: `pl-${generateUuid().slice(0, 8)}`,
      orderId: order.id,
      reference: plRef,
      generatedAt: order.releasedAt,
    });
  }

  state.tasks.push({
    id: `tsk-${generateUuid().slice(0, 8)}`,
    orderId: order.id,
    orderReference: order.reference,
    type: 'PICK',
    status: 'OPEN',
    requiredPermission: 'warehouse:picklist:read',
    createdAt: order.releasedAt,
    completedBy: null,
    completedAt: null,
    summary: `Pick list ${plRef} ready for picking`,
  });

  state.notifications.unshift({
    id: `notif-${generateUuid().slice(0, 8)}`,
    orderId: order.id,
    orderReference: order.reference,
    recipientRole: 'WAREHOUSE_TEAM',
    recipientUserId: null,
    type: 'ORDER_RELEASED',
    title: `Order Released — ${order.reference}`,
    message: `Pick list ${plRef} is ready for picking in the warehouse queue.`,
    createdAt: order.releasedAt,
    readAt: null,
  });

  appendAuditAndHistory(state, {
    order,
    fromStatus: prevStatus,
    toStatus: 'RELEASED',
    command,
    entityType: 'ORDER',
    entityId: order.id,
    eventType: 'ORDER_RELEASED',
    actorId: 'system',
    actorDisplayName: 'Workflow Engine (System)',
    actorType: 'SYSTEM',
    previousState: prevStatus,
    newState: 'RELEASED',
    correlationId,
    note,
    metadata: { pickListReference: plRef },
  });
}

export const mockOrderService: OrderService = {
  async getOrders(actorId: string, filters: OrderFilterParams = {}): Promise<PaginatedResult<OrderSummaryView>> {
    await simulateLatency();
    const state = loadMockState();
    const actor = getActor(state, actorId);

    let items = state.orders
      .filter((o) => canUserReadOrder(o, actor))
      .map((o) => toOrderSummaryView(o, actor, state));

    if (filters.status && filters.status !== 'ALL') {
      items = items.filter((o) => o.status === filters.status);
    }
    if (filters.statusDetail && filters.statusDetail !== 'ALL') {
      items = items.filter((o) => o.statusDetail === filters.statusDetail);
    }
    if (filters.clientId) {
      items = items.filter((o) => o.clientId === filters.clientId);
    }
    if (filters.q && filters.q.trim() !== '') {
      const q = filters.q.trim().toLowerCase();
      items = items.filter(
        (o) =>
          (o.reference ?? 'draft').toLowerCase().includes(q) ||
          o.clientName.toLowerCase().includes(q) ||
          o.salesmanName.toLowerCase().includes(q) ||
          o.delivery.postcode.toLowerCase().includes(q),
      );
    }

    const sort = filters.sort ?? 'updatedAt_desc';
    items.sort((a, b) => {
      if (sort === 'reference_asc') return (a.reference ?? 'ZZZ').localeCompare(b.reference ?? 'ZZZ');
      if (sort === 'reference_desc') return (b.reference ?? '').localeCompare(a.reference ?? '');
      if (sort === 'submittedAt_desc') return (b.submittedAt ?? b.updatedAt).localeCompare(a.submittedAt ?? a.updatedAt);
      return b.updatedAt.localeCompare(a.updatedAt);
    });

    const page = filters.page ?? 1;
    const pageSize = filters.pageSize ?? 25;
    const totalItems = items.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    const sliced = items.slice((page - 1) * pageSize, page * pageSize);

    return {
      data: sliced,
      page: { number: page, size: pageSize, totalItems, totalPages },
    };
  },

  async getOrderById(actorId: string, orderId: string): Promise<OrderDetailBundle | null> {
    await simulateLatency();
    const state = loadMockState();
    const actor = getActor(state, actorId);
    const order = state.orders.find((o) => o.id === orderId);
    if (!order || !canUserReadOrder(order, actor)) {
      return null;
    }

    const perms = getUserPermissions(actor);
    const isWarehouseOnly =
      (perms.has('warehouse:picklist:read') || perms.has('warehouse:check:read')) &&
      !perms.has('order:read:all');

    const client = order.clientId ? state.clients.find((c) => c.id === order.clientId) ?? null : null;

    return {
      order: toOrderSummaryView(order, actor, state),
      client: isWarehouseOnly && client
        ? { ...client, accountNumber: client.accountNumber } // Warehouse sees minimal delivery info; credit decisions excluded below
        : client,
      statusHistory: state.statusHistory
        .filter((h) => h.orderId === order.id)
        .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt)),
      tasks: state.tasks.filter((t) => t.orderId === order.id),
      creditAssessment: isWarehouseOnly
        ? null
        : state.creditAssessments.find((a) => a.orderId === order.id) ?? null,
      rejectionNotice: isWarehouseOnly
        ? null
        : state.rejectionNotices.find((r) => r.orderId === order.id) ?? null,
      accountReview: isWarehouseOnly
        ? null
        : state.accountReviews.find((ar) => ar.orderId === order.id) ?? null,
      clientFile:
        !isWarehouseOnly && order.clientId
          ? state.clientFiles.find((cf) => cf.clientId === order.clientId) ?? null
          : null,
      pickList: state.pickLists.find((pl) => pl.orderId === order.id) ?? null,
      picks: state.picks.filter((p) => p.orderId === order.id).sort((a, b) => a.attempt - b.attempt),
      checks: state.checks.filter((c) => c.orderId === order.id).sort((a, b) => a.checkedAt.localeCompare(b.checkedAt)),
      dispatch: state.dispatches.find((d) => d.orderId === order.id) ?? null,
      invoice: state.invoices.find((inv) => inv.orderId === order.id) ?? null,
      invoiceAttempts: state.invoiceAttempts.filter((ia) => ia.orderId === order.id),
    };
  },

  async createOrder(actorId: string, input: CreateOrderInput): Promise<OrderSummaryView> {
    await simulateLatency();
    const state = loadMockState();
    const actor = getActor(state, actorId);
    const perms = getUserPermissions(actor);

    const isOnBehalf = Boolean(input.onBehalfOfSalesmanId && input.onBehalfOfSalesmanId !== actor.id);
    if (isOnBehalf) {
      requirePermission(actor, 'order:create:on-behalf');
    } else {
      requirePermission(actor, 'order:create');
    }

    // Idempotency guard on clientRequestId
    const existing = state.orders.find(
      (o) => o.createdByUserId === actor.id && o.clientRequestId === input.clientRequestId && !o.deletedAt,
    );
    if (existing) {
      return toOrderSummaryView(existing, actor, state);
    }

    const effectiveSalesmanId = isOnBehalf ? input.onBehalfOfSalesmanId! : actor.id;
    let clientId = input.clientId;

    if (!clientId && input.newClient) {
      const now = new Date().toISOString();
      const createdClient: Client = {
        id: `c-${generateUuid().slice(0, 8)}`,
        accountNumber: null,
        name: input.newClient.name.trim(),
        normalisedName: input.newClient.name.trim().toLowerCase(),
        externalIdentifier: input.newClient.externalIdentifier?.trim() || null,
        contactName: input.newClient.contactName.trim(),
        phone: input.newClient.phone.trim(),
        email: input.newClient.email.trim(),
        lifecycleStatus: 'PROSPECT',
        accountStatus: 'GOOD_STANDING',
        allocatedSalesmanId: effectiveSalesmanId,
        addresses: [
          {
            id: `addr-${generateUuid().slice(0, 8)}`,
            line1: input.delivery.line1,
            line2: input.delivery.line2,
            city: input.delivery.city,
            postcode: input.delivery.postcode,
            country: input.delivery.country || 'GB',
            isDefault: true,
          },
        ],
        createdAt: now,
        updatedAt: now,
      };
      state.clients.push(createdClient);
      clientId = createdClient.id;
    }

    if (clientId && !perms.has('order:create:on-behalf')) {
      const client = state.clients.find((c) => c.id === clientId);
      if (client && client.allocatedSalesmanId && client.allocatedSalesmanId !== effectiveSalesmanId) {
        throw makeProblem(403, 'FORBIDDEN', 'Client outside allocation', 'Salesman may only create orders for allocated clients or new prospects.');
      }
    }

    const now = new Date().toISOString();
    const order: Order = {
      id: `ord-${generateUuid().slice(0, 8)}`,
      reference: null,
      clientRequestId: input.clientRequestId,
      createdByUserId: actor.id,
      salesmanId: effectiveSalesmanId,
      clientId,
      clientTypeAtSubmission: null,
      status: 'DRAFT',
      holdState: 'NONE',
      holdReason: null,
      source: input.source ?? 'DIRECT',
      paperFormNumber: input.paperFormNumber ?? null,
      delivery: input.delivery,
      deliveryInstructions: input.deliveryInstructions,
      notes: input.notes,
      lines: buildOrderItems(input.lines, state.products, false),
      capturedAt: input.capturedAt || now,
      submittedAt: null,
      releasedAt: null,
      pickAttempt: 0,
      failedCheckCount: 0,
      version: 1,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    };

    state.orders.unshift(order);
    appendAuditAndHistory(state, {
      order,
      fromStatus: null,
      toStatus: 'DRAFT',
      command: isOnBehalf ? 'CREATE_DRAFT_ON_BEHALF' : 'CREATE_DRAFT',
      entityType: 'ORDER',
      entityId: order.id,
      eventType: 'ORDER_CREATED',
      actorId: actor.id,
      actorDisplayName: actor.displayName,
      actorType: 'USER',
      previousState: null,
      newState: 'DRAFT',
      correlationId: generateUuid(),
      metadata: {
        source: order.source,
        paperFormNumber: order.paperFormNumber ?? null,
      },
    });

    saveMockState(state);
    return toOrderSummaryView(order, actor, state);
  },

  async updateDraft(actorId: string, orderId: string, input: UpdateOrderDraftInput): Promise<OrderSummaryView> {
    await simulateLatency();
    const state = loadMockState();
    const actor = getActor(state, actorId);
    const order = state.orders.find((o) => o.id === orderId && !o.deletedAt);
    if (!order) throw makeProblem(404, 'NOT_FOUND', 'Order not found', 'Order does not exist.');
    if (order.salesmanId !== actor.id && !getUserPermissions(actor).has('order:create:on-behalf')) {
      throw makeProblem(404, 'NOT_FOUND', 'Order not found', 'Order outside caller scope.');
    }
    if (order.status !== 'DRAFT') {
      throw makeProblem(409, 'ILLEGAL_TRANSITION', 'Order immutable after submission', 'Submitted orders cannot be modified.');
    }
    if (order.version !== input.expectedVersion) {
      throw makeProblem(409, 'VERSION_CONFLICT', 'Draft version conflict', 'This draft was updated elsewhere. Reload and try again.');
    }

    order.clientId = input.clientId;
    order.delivery = input.delivery;
    order.deliveryInstructions = input.deliveryInstructions;
    order.notes = input.notes;
    order.lines = buildOrderItems(input.lines, state.products, false);
    order.version += 1;
    order.updatedAt = new Date().toISOString();

    saveMockState(state);
    return toOrderSummaryView(order, actor, state);
  },

  async deleteDraft(actorId: string, orderId: string): Promise<void> {
    await simulateLatency();
    const state = loadMockState();
    const actor = getActor(state, actorId);
    const order = state.orders.find((o) => o.id === orderId && !o.deletedAt);
    if (!order) throw makeProblem(404, 'NOT_FOUND', 'Order not found', 'Order does not exist.');
    if (order.status !== 'DRAFT') {
      throw makeProblem(409, 'ILLEGAL_TRANSITION', 'Only drafts can be deleted', 'Submitted orders cannot be deleted.');
    }
    if (order.salesmanId !== actor.id && !getUserPermissions(actor).has('order:create:on-behalf')) {
      throw makeProblem(403, 'FORBIDDEN', 'Forbidden', 'Cannot delete another salesman draft.');
    }
    order.deletedAt = new Date().toISOString();
    saveMockState(state);
  },

  async submitOrder(actorId: string, orderId: string, expectedVersion: number): Promise<OrderSummaryView> {
    await simulateLatency(200);
    const state = loadMockState();
    const actor = getActor(state, actorId);
    const order = state.orders.find((o) => o.id === orderId && !o.deletedAt);
    if (!order) throw makeProblem(404, 'NOT_FOUND', 'Order not found', 'Order does not exist.');

    const canOnBehalf = getUserPermissions(actor).has('order:create:on-behalf');
    if (!canOnBehalf) {
      requirePermission(actor, 'order:submit');
      if (order.salesmanId !== actor.id) {
        throw makeProblem(404, 'NOT_FOUND', 'Order not found', 'Order outside caller scope.');
      }
    }

    if (order.status !== 'DRAFT') {
      throw makeProblem(409, 'ILLEGAL_TRANSITION', 'Already submitted', 'Only DRAFT orders may be submitted.');
    }
    if (order.version !== expectedVersion) {
      throw makeProblem(409, 'VERSION_CONFLICT', 'Version conflict', 'Draft version mismatch.');
    }

    // BRL-01 mandatory fields validation
    const fieldErrors: Array<{ field: string; code: string; message: string }> = [];
    if (!order.clientId) {
      fieldErrors.push({ field: 'clientId', code: 'REQUIRED', message: 'A client must be selected.' });
    }
    if (!order.delivery.line1?.trim()) {
      fieldErrors.push({ field: 'delivery.line1', code: 'REQUIRED', message: 'Delivery address line 1 is required.' });
    }
    if (!order.delivery.postcode?.trim()) {
      fieldErrors.push({ field: 'delivery.postcode', code: 'REQUIRED', message: 'Delivery postcode is required.' });
    }
    if (!order.lines.length || order.lines.some((l) => l.quantity <= 0)) {
      fieldErrors.push({ field: 'lines', code: 'MUST_BE_POSITIVE', message: 'At least one product line with quantity > 0 is required.' });
    }
    if (fieldErrors.length > 0) {
      throw makeProblem(422, 'VALIDATION_FAILED', 'Mandatory details missing', 'Order failed mandatory submission checks.', 'MANDATORY_FIELDS', fieldErrors);
    }

    const client = state.clients.find((c) => c.id === order.clientId);
    if (!client) {
      throw makeProblem(422, 'VALIDATION_FAILED', 'Client missing', 'Selected client record does not exist.');
    }

    const correlationId = generateUuid();
    const now = new Date().toISOString();
    order.reference = allocateRef('RGL', state.nextOrderSeq++);
    order.submittedAt = now;
    // Snapshot prices at submission
    order.lines = order.lines.map((l) => {
      const prod = state.products.find((p) => p.id === l.productId);
      return { ...l, unitPriceSnapshot: prod?.listPrice ?? null };
    });

    // Only ACTIVE lifecycle counts as EXISTING
    const clientType = client.lifecycleStatus === 'ACTIVE' ? 'EXISTING' : 'NEW';
    order.clientTypeAtSubmission = clientType;
    order.status = 'SUBMITTED';
    order.version += 1;
    order.updatedAt = now;

    appendAuditAndHistory(state, {
      order,
      fromStatus: 'DRAFT',
      toStatus: 'SUBMITTED',
      command: 'SUBMIT_ORDER',
      entityType: 'ORDER',
      entityId: order.id,
      eventType: 'ORDER_SUBMITTED',
      actorId: actor.id,
      actorDisplayName: actor.displayName,
      actorType: 'USER',
      previousState: 'DRAFT',
      newState: 'SUBMITTED',
      correlationId,
      metadata: { clientTypeAtSubmission: clientType, reference: order.reference },
    });

    // Evaluate routing in the same transaction
    if (clientType === 'NEW') {
      order.status = 'PENDING_CREDIT_APPROVAL';
      state.tasks.push({
        id: `tsk-${generateUuid().slice(0, 8)}`,
        orderId: order.id,
        orderReference: order.reference,
        type: 'CREDIT_REVIEW',
        status: 'OPEN',
        requiredPermission: 'credit:read',
        createdAt: now,
        completedBy: null,
        completedAt: null,
        summary: `New client credit review for ${client.name}`,
      });
      state.notifications.unshift({
        id: `notif-${generateUuid().slice(0, 8)}`,
        orderId: order.id,
        orderReference: order.reference,
        recipientRole: 'CREDIT_CONTROL',
        recipientUserId: null,
        type: 'CREDIT_DECISION',
        title: `New Credit Application — ${order.reference}`,
        message: `${client.name} (${client.lifecycleStatus}) submitted by ${actor.displayName}.`,
        createdAt: now,
        readAt: null,
      });
      appendAuditAndHistory(state, {
        order,
        fromStatus: 'SUBMITTED',
        toStatus: 'PENDING_CREDIT_APPROVAL',
        command: 'ROUTE_NEW_CLIENT_CREDIT',
        entityType: 'ORDER',
        entityId: order.id,
        eventType: 'CREDIT_REQUESTED',
        actorId: 'system',
        actorDisplayName: 'Workflow Engine (System)',
        actorType: 'SYSTEM',
        previousState: 'SUBMITTED',
        newState: 'PENDING_CREDIT_APPROVAL',
        correlationId,
        note: `Client lifecycle is ${client.lifecycleStatus}; routed to Credit Control.`,
      });
    } else {
      const checkEnabled = state.config['workflow.accountCheck.enabled'];
      if (checkEnabled && client.accountStatus !== 'GOOD_STANDING') {
        order.holdState = 'AWAITING_ACCOUNT_REVIEW';
        order.holdReason = `Account status is ${client.accountStatus} at submission.`;
        state.accountReviews.push({
          id: `ar-${generateUuid().slice(0, 8)}`,
          orderId: order.id,
          flagReason: order.holdReason,
          status: 'OPEN',
          openedAt: now,
          decisions: [],
        });
        state.tasks.push({
          id: `tsk-${generateUuid().slice(0, 8)}`,
          orderId: order.id,
          orderReference: order.reference,
          type: 'ACCOUNT_REVIEW',
          status: 'OPEN',
          requiredPermission: 'account-review:read',
          createdAt: now,
          completedBy: null,
          completedAt: null,
          summary: `Account review for ${client.name} (${client.accountStatus})`,
        });
        state.notifications.unshift({
          id: `notif-${generateUuid().slice(0, 8)}`,
          orderId: order.id,
          orderReference: order.reference,
          recipientRole: 'SALES_ADMIN',
          recipientUserId: null,
          type: 'ACCOUNT_FLAGGED',
          title: `Account Review Required — ${order.reference}`,
          message: `${client.name} flagged (${client.accountStatus}) at submission.`,
          createdAt: now,
          readAt: null,
        });
        appendAuditAndHistory(state, {
          entityType: 'ORDER',
          entityId: order.id,
          eventType: 'ACCOUNT_FLAGGED',
          actorId: 'system',
          actorDisplayName: 'Workflow Engine (System)',
          actorType: 'SYSTEM',
          previousState: 'SUBMITTED',
          newState: 'SUBMITTED',
          correlationId,
          metadata: { holdState: 'AWAITING_ACCOUNT_REVIEW' },
        });
      } else {
        releaseOrderToWarehouse(
          state,
          order,
          correlationId,
          'AUTO_RELEASE_EXISTING',
          'Existing client in good standing; released automatically to warehouse.',
        );
      }
    }

    saveMockState(state);
    return toOrderSummaryView(order, actor, state);
  },
};

export const mockClientService: ClientService = {
  async getClients(actorId: string, params = {}): Promise<Client[]> {
    await simulateLatency();
    const state = loadMockState();
    const actor = getActor(state, actorId);
    const perms = getUserPermissions(actor);

    let list = [...state.clients];
    if (perms.has('order:read:own') && !perms.has('order:read:all') && !perms.has('user:manage')) {
      list = list.filter((c) => c.allocatedSalesmanId === actor.id);
    }
    if (params.lifecycleStatus && params.lifecycleStatus !== 'ALL') {
      list = list.filter((c) => c.lifecycleStatus === params.lifecycleStatus);
    }
    if (params.q && params.q.trim() !== '') {
      const q = params.q.trim().toLowerCase();
      list = list.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          (c.accountNumber ?? '').toLowerCase().includes(q) ||
          (c.externalIdentifier ?? '').toLowerCase().includes(q) ||
          c.addresses.some((a) => a.postcode.toLowerCase().includes(q)),
      );
    }
    return list.sort((a, b) => a.name.localeCompare(b.name));
  },

  async getClientById(actorId: string, clientId: string): Promise<Client | null> {
    await simulateLatency();
    const state = loadMockState();
    const actor = getActor(state, actorId);
    const perms = getUserPermissions(actor);
    const client = state.clients.find((c) => c.id === clientId);
    if (!client) return null;
    if (perms.has('order:read:own') && !perms.has('order:read:all') && client.allocatedSalesmanId !== actor.id) {
      return null;
    }
    return client;
  },

  async createProspectClient(actorId: string, input: CreateClientInput): Promise<CreateClientResponse> {
    await simulateLatency();
    const state = loadMockState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'order:create');

    const norm = input.name.trim().toLowerCase();
    const postcodeNorm = input.address.postcode.trim().toLowerCase().replace(/\s+/g, '');

    // F14: Duplicate warning only, never auto-merge or auto-promote
    const possibleDuplicates = state.clients.filter((c) => {
      const nameMatch = c.normalisedName.includes(norm.split(' ')[0] ?? '') || norm.includes(c.normalisedName.split(' ')[0] ?? '');
      const pcMatch = c.addresses.some(
        (a) => a.postcode.toLowerCase().replace(/\s+/g, '') === postcodeNorm,
      );
      const extMatch = Boolean(
        input.externalIdentifier &&
          c.externalIdentifier &&
          c.externalIdentifier.toLowerCase() === input.externalIdentifier.trim().toLowerCase(),
      );
      return extMatch || pcMatch || (norm.length > 4 && nameMatch);
    });

    const now = new Date().toISOString();
    const client: Client = {
      id: `c-${generateUuid().slice(0, 8)}`,
      accountNumber: null,
      name: input.name.trim(),
      normalisedName: norm,
      externalIdentifier: input.externalIdentifier?.trim() || null,
      contactName: input.contactName.trim(),
      phone: input.phone.trim(),
      email: input.email.trim(),
      lifecycleStatus: 'PROSPECT',
      accountStatus: 'GOOD_STANDING',
      allocatedSalesmanId: actor.id,
      addresses: [
        {
          id: `addr-${generateUuid().slice(0, 8)}`,
          line1: input.address.line1.trim(),
          line2: input.address.line2?.trim(),
          city: input.address.city.trim(),
          postcode: input.address.postcode.trim(),
          country: input.address.country.trim() || 'GB',
          isDefault: true,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };

    state.clients.push(client);
    appendAuditAndHistory(state, {
      entityType: 'CLIENT',
      entityId: client.id,
      eventType: 'PROSPECT_CREATED',
      actorId: actor.id,
      actorDisplayName: actor.displayName,
      actorType: 'USER',
      previousState: null,
      newState: 'PROSPECT',
      correlationId: generateUuid(),
      metadata: { duplicateWarnings: possibleDuplicates.length },
    });

    saveMockState(state);
    return { client, possibleDuplicates };
  },

  async getProducts(params = {}) {
    await simulateLatency(80);
    const state = loadMockState();
    let list = [...state.products];
    if (params.activeOnly) {
      list = list.filter((p) => p.active);
    }
    if (params.q && params.q.trim() !== '') {
      const q = params.q.trim().toLowerCase();
      list = list.filter((p) => p.name.toLowerCase().includes(q) || p.code.toLowerCase().includes(q));
    }
    return list;
  },
};

export const mockSalesAdminService: SalesAdminService = {
  async getAccountReviews(actorId: string) {
    await simulateLatency();
    const state = loadMockState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'account-review:read');

    const nowMs = Date.now();
    return state.accountReviews
      .filter((ar) => ar.status !== 'RELEASED')
      .map((review) => {
        const order = state.orders.find((o) => o.id === review.orderId)!;
        const openedMs = new Date(review.openedAt).getTime();
        const isStale = review.status === 'HELD' && nowMs - openedMs > 24 * 60 * 60 * 1000;
        return {
          order: toOrderSummaryView(order, actor, state),
          review,
          isStale,
        };
      })
      .sort((a, b) => a.review.openedAt.localeCompare(b.review.openedAt));
  },

  async decideAccountReview(actorId, orderId, input) {
    await simulateLatency(180);
    const state = loadMockState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'account-review:decide');

    const order = state.orders.find((o) => o.id === orderId);
    if (!order || order.status !== 'SUBMITTED') {
      throw makeProblem(409, 'ILLEGAL_TRANSITION', 'Invalid order state', 'Order must be SUBMITTED for account review.');
    }
    if (order.createdByUserId === actor.id) {
      throw makeProblem(422, 'SEGREGATION_OF_DUTIES', 'Segregation of duties', 'Order creator cannot decide its account review.');
    }
    if (!input.reasonText.trim()) {
      throw makeProblem(422, 'VALIDATION_FAILED', 'Reason required', 'Reason text is mandatory.');
    }

    const review = state.accountReviews.find((ar) => ar.orderId === orderId && ar.status !== 'RELEASED');
    if (!review) {
      throw makeProblem(404, 'NOT_FOUND', 'Review not found', 'No open account review for this order.');
    }

    const now = new Date().toISOString();
    const correlationId = generateUuid();
    review.decisions.push({
      id: `ard-${generateUuid().slice(0, 8)}`,
      decision: input.decision,
      reasonCode: input.reasonCode,
      reasonText: input.reasonText.trim(),
      decidedByUserId: actor.id,
      decidedByName: actor.displayName,
      decidedAt: now,
    });

    if (input.decision === 'HOLD') {
      review.status = 'HELD';
      order.holdState = 'HELD';
      order.holdReason = input.reasonText.trim();
      order.version += 1;
      order.updatedAt = now;

      appendAuditAndHistory(state, {
        entityType: 'ORDER',
        entityId: order.id,
        eventType: 'ACCOUNT_REVIEW_HELD',
        actorId: actor.id,
        actorDisplayName: actor.displayName,
        actorType: 'USER',
        previousState: 'AWAITING_ACCOUNT_REVIEW',
        newState: 'ON_HOLD',
        correlationId,
        metadata: { reasonCode: input.reasonCode },
      });
    } else {
      review.status = 'RELEASED';
      const task = state.tasks.find((t) => t.orderId === orderId && t.type === 'ACCOUNT_REVIEW' && t.status === 'OPEN');
      if (task) {
        task.status = 'DONE';
        task.completedBy = actor.displayName;
        task.completedAt = now;
      }
      appendAuditAndHistory(state, {
        entityType: 'ORDER',
        entityId: order.id,
        eventType: 'ACCOUNT_REVIEW_RELEASED',
        actorId: actor.id,
        actorDisplayName: actor.displayName,
        actorType: 'USER',
        previousState: order.holdState,
        newState: 'RELEASED',
        correlationId,
        metadata: { reasonCode: input.reasonCode },
      });
      releaseOrderToWarehouse(
        state,
        order,
        correlationId,
        'ACCOUNT_REVIEW_RELEASE',
        `Released after Sales Administration review by ${actor.displayName}: ${input.reasonText.trim()}`,
      );
    }

    saveMockState(state);
    return toOrderSummaryView(order, actor, state);
  },

  async getPendingRejections(actorId: string) {
    await simulateLatency();
    const state = loadMockState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'rejection-notice:issue');

    const openTasks = state.tasks.filter((t) => t.type === 'REJECTION_NOTICE' && t.status === 'OPEN');
    return openTasks
      .map((t) => {
        const order = state.orders.find((o) => o.id === t.orderId);
        const assessment = state.creditAssessments.find((a) => a.orderId === t.orderId);
        if (!order || !assessment) return null;
        return { order: toOrderSummaryView(order, actor, state), assessment };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  },

  async issueRejectionNotice(actorId: string, orderId: string, customNotes?: string) {
    await simulateLatency(160);
    const state = loadMockState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'rejection-notice:issue');

    const order = state.orders.find((o) => o.id === orderId);
    if (!order || order.status !== 'REJECTED') {
      throw makeProblem(409, 'ILLEGAL_TRANSITION', 'Invalid order state', 'Order must be REJECTED.');
    }
    const task = state.tasks.find((t) => t.orderId === orderId && t.type === 'REJECTION_NOTICE' && t.status === 'OPEN');
    if (!task) {
      throw makeProblem(409, 'ILLEGAL_TRANSITION', 'Notice already issued', 'No open rejection notice task.');
    }

    const client = state.clients.find((c) => c.id === order.clientId);
    const assessment = state.creditAssessments.find((a) => a.orderId === orderId);
    const now = new Date().toISOString();

    task.status = 'DONE';
    task.completedBy = actor.displayName;
    task.completedAt = now;

    const standardText = [
      `CREDIT APPLICATION REJECTION NOTICE`,
      `Applicant: ${client?.name ?? 'Prospective Client'}`,
      `Order Reference: ${order.reference}`,
      `Reason Code: ${assessment?.reasonCode ?? 'CR-02'}`,
      `Summary: ${assessment?.reasonText ?? 'Application declined following underwriting review.'}`,
      customNotes?.trim() ? `Administration Note: ${customNotes.trim()}` : null,
    ]
      .filter(Boolean)
      .join('\n');

    state.rejectionNotices.push({
      id: `rn-${generateUuid().slice(0, 8)}`,
      orderId: order.id,
      issuedByUserId: actor.id,
      issuedByName: actor.displayName,
      issuedAt: now,
      recipientSummary: `${client?.contactName ?? 'Applicant'} (${client?.email ?? 'on file'})`,
      standardText,
    });

    appendAuditAndHistory(state, {
      entityType: 'ORDER',
      entityId: order.id,
      eventType: 'REJECTION_NOTICE_ISSUED',
      actorId: actor.id,
      actorDisplayName: actor.displayName,
      actorType: 'USER',
      previousState: 'REJECTED_NOTICE_PENDING',
      newState: 'REJECTED',
      correlationId: generateUuid(),
      metadata: { noticeIssued: true },
    });

    saveMockState(state);
    return toOrderSummaryView(order, actor, state);
  },
};

export const mockCreditService: CreditService = {
  async getCreditQueue(actorId: string) {
    await simulateLatency();
    const state = loadMockState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'credit:read');

    return state.orders
      .filter((o) => {
        if (o.status !== 'PENDING_CREDIT_APPROVAL') return false;
        return !state.creditAssessments.some((a) => a.orderId === o.id);
      })
      .sort((a, b) => (a.submittedAt ?? a.createdAt).localeCompare(b.submittedAt ?? b.createdAt))
      .map((o) => toOrderSummaryView(o, actor, state));
  },

  async getCreditHistory(actorId: string) {
    await simulateLatency();
    const state = loadMockState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'credit:read');

    return state.creditAssessments
      .map((assessment) => {
        const order = state.orders.find((o) => o.id === assessment.orderId);
        if (!order) return null;
        return { order: toOrderSummaryView(order, actor, state), assessment };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((a, b) => b.assessment.decidedAt.localeCompare(a.assessment.decidedAt));
  },

  async submitCreditDecision(actorId, orderId, input) {
    await simulateLatency(200);
    const state = loadMockState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'credit:decide');

    const order = state.orders.find((o) => o.id === orderId);
    if (!order || order.status !== 'PENDING_CREDIT_APPROVAL') {
      throw makeProblem(409, 'ILLEGAL_TRANSITION', 'Invalid status', 'Order is not awaiting a credit decision.');
    }
    if (order.salesmanId === actor.id) {
      throw makeProblem(422, 'SEGREGATION_OF_DUTIES', 'Segregation of duties', 'Order salesman cannot make the credit decision.');
    }
    if (state.creditAssessments.some((a) => a.orderId === order.id)) {
      throw makeProblem(409, 'DUPLICATE_RESOURCE', 'Already assessed', 'A credit decision has already been recorded for this order.');
    }
    if (!input.reasonText.trim()) {
      throw makeProblem(422, 'VALIDATION_FAILED', 'Reason required', 'Decision reason text is mandatory.');
    }

    const client = state.clients.find((c) => c.id === order.clientId)!;
    const now = new Date().toISOString();
    const correlationId = generateUuid();

    state.creditAssessments.push({
      id: `ca-${generateUuid().slice(0, 8)}`,
      orderId: order.id,
      clientId: client.id,
      decision: input.decision,
      reasonCode: input.reasonCode,
      reasonText: input.reasonText.trim(),
      decidedByUserId: actor.id,
      decidedByName: actor.displayName,
      decidedAt: now,
    });

    const creditTask = state.tasks.find(
      (t) => t.orderId === order.id && t.type === 'CREDIT_REVIEW' && t.status === 'OPEN',
    );
    if (creditTask) {
      creditTask.status = 'DONE';
      creditTask.completedBy = actor.displayName;
      creditTask.completedAt = now;
    }

    if (input.decision === 'REJECTED') {
      order.status = 'REJECTED';
      order.version += 1;
      order.updatedAt = now;

      state.tasks.push({
        id: `tsk-${generateUuid().slice(0, 8)}`,
        orderId: order.id,
        orderReference: order.reference,
        type: 'REJECTION_NOTICE',
        status: 'OPEN',
        requiredPermission: 'rejection-notice:issue',
        createdAt: now,
        completedBy: null,
        completedAt: null,
        summary: `Issue rejection notice for ${client.name}`,
      });

      state.notifications.unshift(
        {
          id: `notif-${generateUuid().slice(0, 8)}`,
          orderId: order.id,
          orderReference: order.reference,
          recipientRole: 'SALESMAN',
          recipientUserId: order.salesmanId,
          type: 'REJECTION_NOTICE',
          title: `Credit Decision: Rejected — ${order.reference}`,
          message: `Application rejected for ${client.name} (${input.reasonCode}). Reason: ${input.reasonText.trim()}`,
          createdAt: now,
          readAt: null,
        },
        {
          id: `notif-${generateUuid().slice(0, 8)}`,
          orderId: order.id,
          orderReference: order.reference,
          recipientRole: 'SALES_ADMIN',
          recipientUserId: null,
          type: 'REJECTION_NOTICE',
          title: `Rejection Notice Required — ${order.reference}`,
          message: `Issue standard rejection notice for ${client.name}.`,
          createdAt: now,
          readAt: null,
        },
      );

      appendAuditAndHistory(state, {
        order,
        fromStatus: 'PENDING_CREDIT_APPROVAL',
        toStatus: 'REJECTED',
        command: 'CREDIT_REJECTED',
        entityType: 'ORDER',
        entityId: order.id,
        eventType: 'CREDIT_REJECTED',
        actorId: actor.id,
        actorDisplayName: actor.displayName,
        actorType: 'USER',
        previousState: 'PENDING_CREDIT_APPROVAL',
        newState: 'REJECTED',
        correlationId,
        note: `${input.reasonCode}: ${input.reasonText.trim()}`,
        metadata: { reasonCode: input.reasonCode },
      });
    } else {
      // APPROVED: remains PENDING_CREDIT_APPROVAL (statusDetail = AWAITING_CLIENT_FILE) until client file completes
      order.version += 1;
      order.updatedAt = now;

      const existingFile = state.clientFiles.find((cf) => cf.clientId === client.id);
      if (!existingFile) {
        const defaultAddr = client.addresses[0];
        state.clientFiles.push({
          id: `cf-${generateUuid().slice(0, 8)}`,
          clientId: client.id,
          status: 'IN_PROGRESS',
          prepopulatedFromOrderId: order.id,
          data: {
            tradingName: client.name,
            premisesRegRef: client.externalIdentifier ?? '',
            primaryContactName: client.contactName,
            primaryContactEmail: client.email,
            primaryContactPhone: client.phone,
            billingAddressLine1: order.delivery.line1 || defaultAddr?.line1 || '',
            billingCity: order.delivery.city || defaultAddr?.city || '',
            billingPostcode: order.delivery.postcode || defaultAddr?.postcode || '',
            accountReferenceNotes: `Pre-populated from ${order.reference} after credit approval.`,
            verifiedChecklistConfirmed: false,
          },
          completedByUserId: null,
          completedByName: null,
          completedAt: null,
          updatedAt: now,
        });
      }

      state.tasks.push({
        id: `tsk-${generateUuid().slice(0, 8)}`,
        orderId: order.id,
        orderReference: order.reference,
        type: 'CLIENT_FILE',
        status: 'OPEN',
        requiredPermission: 'client-file:read',
        createdAt: now,
        completedBy: null,
        completedAt: null,
        summary: `Complete client file for ${client.name} to release ${order.reference}`,
      });

      state.notifications.unshift({
        id: `notif-${generateUuid().slice(0, 8)}`,
        orderId: order.id,
        orderReference: order.reference,
        recipientRole: 'SALES_LEDGER',
        recipientUserId: null,
        type: 'CLIENT_FILE_REQUIRED',
        title: `New Client File Task — ${order.reference}`,
        message: `Credit approved for ${client.name}. Complete client file before order can release to warehouse.`,
        createdAt: now,
        readAt: null,
      });

      appendAuditAndHistory(state, {
        entityType: 'ORDER',
        entityId: order.id,
        eventType: 'CREDIT_APPROVED',
        actorId: actor.id,
        actorDisplayName: actor.displayName,
        actorType: 'USER',
        previousState: 'AWAITING_CREDIT_DECISION',
        newState: 'AWAITING_CLIENT_FILE',
        correlationId,
        metadata: { reasonCode: input.reasonCode, awaitingClientFile: true },
      });
    }

    saveMockState(state);
    return toOrderSummaryView(order, actor, state);
  },
};

export const mockClientFileService: ClientFileService = {
  async getPendingClientFiles(actorId: string) {
    await simulateLatency();
    const state = loadMockState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'client-file:read');

    const openTasks = state.tasks.filter((t) => t.type === 'CLIENT_FILE' && t.status === 'OPEN');
    return openTasks
      .map((t) => {
        const order = state.orders.find((o) => o.id === t.orderId);
        if (!order || !order.clientId) return null;
        const client = state.clients.find((c) => c.id === order.clientId);
        const clientFile = state.clientFiles.find((cf) => cf.clientId === order.clientId);
        const creditAssessment = state.creditAssessments.find((a) => a.orderId === order.id);
        if (!client || !clientFile || !creditAssessment) return null;
        return {
          order: toOrderSummaryView(order, actor, state),
          client,
          clientFile,
          creditAssessment,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  },

  async getAllClientFiles(actorId: string) {
    await simulateLatency();
    const state = loadMockState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'client-file:read');

    return state.clientFiles
      .map((clientFile) => {
        const client = state.clients.find((c) => c.id === clientFile.clientId);
        if (!client) return null;
        return { client, clientFile };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  },

  async saveClientFileProgress(actorId: string, orderId: string, data: ClientFile['data']) {
    await simulateLatency();
    const state = loadMockState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'client-file:complete');

    const order = state.orders.find((o) => o.id === orderId);
    if (!order || !order.clientId) {
      throw makeProblem(404, 'NOT_FOUND', 'Order not found', 'Order does not exist.');
    }
    const cf = state.clientFiles.find((f) => f.clientId === order.clientId);
    if (!cf) {
      throw makeProblem(404, 'NOT_FOUND', 'Client file not found', 'Client file does not exist.');
    }

    cf.data = { ...data };
    cf.updatedAt = new Date().toISOString();
    saveMockState(state);
    return cf;
  },

  async completeClientFile(actorId: string, orderId: string, data: ClientFile['data']) {
    await simulateLatency(200);
    const state = loadMockState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'client-file:complete');

    const order = state.orders.find((o) => o.id === orderId);
    if (!order || !order.clientId) {
      throw makeProblem(404, 'NOT_FOUND', 'Order not found', 'Order does not exist.');
    }

    const assessment = state.creditAssessments.find((a) => a.orderId === order.id);
    if (!assessment || assessment.decision !== 'APPROVED') {
      throw makeProblem(
        409,
        'ILLEGAL_TRANSITION',
        'Credit approval required',
        'Cannot complete release: new-client order lacks an APPROVED credit assessment.',
        'CREDIT_APPROVAL_REQUIRED',
      );
    }

    if (!data.tradingName.trim() || !data.billingAddressLine1.trim() || !data.billingPostcode.trim() || !data.verifiedChecklistConfirmed) {
      throw makeProblem(422, 'VALIDATION_FAILED', 'Client file incomplete', 'Required client fields and verification confirmation must be completed.');
    }

    const client = state.clients.find((c) => c.id === order.clientId)!;
    const cf = state.clientFiles.find((f) => f.clientId === client.id);
    if (!cf) {
      throw makeProblem(404, 'NOT_FOUND', 'Client file missing', 'Client file record not found.');
    }

    const now = new Date().toISOString();
    const correlationId = generateUuid();

    cf.data = { ...data };
    cf.status = 'COMPLETE';
    cf.completedByUserId = actor.id;
    cf.completedByName = actor.displayName;
    cf.completedAt = now;
    cf.updatedAt = now;

    // Promote client from PROSPECT -> ACTIVE with account number
    client.lifecycleStatus = 'ACTIVE';
    if (!client.accountNumber) {
      client.accountNumber = `ACC-${state.nextAccountSeq++}`;
    }
    client.externalIdentifier = data.premisesRegRef.trim() || client.externalIdentifier;
    client.updatedAt = now;

    const cfTask = state.tasks.find((t) => t.orderId === order.id && t.type === 'CLIENT_FILE' && t.status === 'OPEN');
    if (cfTask) {
      cfTask.status = 'DONE';
      cfTask.completedBy = actor.displayName;
      cfTask.completedAt = now;
    }

    appendAuditAndHistory(state, {
      entityType: 'CLIENT',
      entityId: client.id,
      eventType: 'CLIENT_FILE_COMPLETED',
      actorId: actor.id,
      actorDisplayName: actor.displayName,
      actorType: 'USER',
      previousState: 'PROSPECT',
      newState: 'ACTIVE',
      correlationId,
      metadata: { accountNumber: client.accountNumber, orderId: order.id },
    });

    releaseOrderToWarehouse(
      state,
      order,
      correlationId,
      'CLIENT_FILE_RELEASE',
      `Client file completed by ${actor.displayName} (Account ${client.accountNumber}). Order released to warehouse.`,
    );

    saveMockState(state);
    return toOrderSummaryView(order, actor, state);
  },
};

export const mockWarehouseService: WarehouseService = {
  async getPickQueue(actorId: string) {
    await simulateLatency();
    const state = loadMockState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'warehouse:picklist:read');

    return state.orders
      .filter((o) => o.status === 'RELEASED')
      .map((order) => {
        const pickList = state.pickLists.find((pl) => pl.orderId === order.id) ?? null;
        const checks = state.checks
          .filter((c) => c.orderId === order.id)
          .sort((a, b) => b.checkedAt.localeCompare(a.checkedAt));
        return {
          order: toOrderSummaryView(order, actor, state),
          pickList,
          isRepick: order.pickAttempt > 0,
          latestCheck: checks[0] ?? null,
        };
      })
      .sort((a, b) => Number(b.isRepick) - Number(a.isRepick));
  },

  async confirmPick(actorId, orderId, lines): Promise<WarehousePick> {
    await simulateLatency(180);
    const state = loadMockState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'warehouse:pick');

    const order = state.orders.find((o) => o.id === orderId);
    if (!order || order.status !== 'RELEASED') {
      throw makeProblem(409, 'ILLEGAL_TRANSITION', 'Invalid status', 'Order must be RELEASED to confirm pick.');
    }

    for (const line of lines) {
      const item = order.lines.find((l) => l.id === line.orderItemId);
      if (!item) {
        throw makeProblem(422, 'VALIDATION_FAILED', 'Invalid line', 'Order item does not belong to this order.');
      }
      if (line.quantityPicked < 0 || line.quantityPicked > item.quantity) {
        throw makeProblem(422, 'VALIDATION_FAILED', 'Invalid pick quantity', `Picked quantity for ${item.productCodeSnapshot} cannot exceed ordered quantity (${item.quantity}).`);
      }
    }

    const now = new Date().toISOString();
    const correlationId = generateUuid();
    const isRepick = order.pickAttempt > 0;
    const nextAttempt = order.pickAttempt + 1;

    const pick: WarehousePick = {
      id: `pk-${generateUuid().slice(0, 8)}`,
      orderId: order.id,
      attempt: nextAttempt,
      pickedByUserId: actor.id,
      pickedByName: actor.displayName,
      pickedAt: now,
      lines: lines.map((l) => {
        const item = order.lines.find((oi) => oi.id === l.orderItemId)!;
        return {
          orderItemId: item.id,
          productCode: item.productCodeSnapshot,
          productName: item.productNameSnapshot,
          orderedQty: item.quantity,
          quantityPicked: l.quantityPicked,
          batchNo: l.batchNo?.trim() || null,
          expiryDate: l.expiryDate?.trim() || null,
        };
      }),
    };

    state.picks.push(pick);
    order.pickAttempt = nextAttempt;
    order.status = 'PICKED';
    order.version += 1;
    order.updatedAt = now;

    const pickTask = state.tasks.find(
      (t) => t.orderId === order.id && (t.type === 'PICK' || t.type === 'REPICK') && t.status === 'OPEN',
    );
    if (pickTask) {
      pickTask.status = 'DONE';
      pickTask.completedBy = actor.displayName;
      pickTask.completedAt = now;
    }

    state.tasks.push({
      id: `tsk-${generateUuid().slice(0, 8)}`,
      orderId: order.id,
      orderReference: order.reference,
      type: 'CHECK',
      status: 'OPEN',
      requiredPermission: 'warehouse:check:read',
      createdAt: now,
      completedBy: null,
      completedAt: null,
      summary: `Supervisor verification required (Pick #${nextAttempt} by ${actor.displayName})`,
    });

    appendAuditAndHistory(state, {
      order,
      fromStatus: 'RELEASED',
      toStatus: 'PICKED',
      command: isRepick ? 'CONFIRM_REPICK' : 'CONFIRM_PICK',
      entityType: 'ORDER',
      entityId: order.id,
      eventType: isRepick ? 'ORDER_REPICKED' : 'ORDER_PICKED',
      actorId: actor.id,
      actorDisplayName: actor.displayName,
      actorType: 'USER',
      previousState: 'RELEASED',
      newState: 'PICKED',
      correlationId,
      note: `Pick attempt #${nextAttempt} confirmed by ${actor.displayName}.`,
      metadata: { attempt: nextAttempt },
    });

    saveMockState(state);
    return pick;
  },

  async getCheckQueue(actorId: string) {
    await simulateLatency();
    const state = loadMockState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'warehouse:check:read');

    return state.orders
      .filter((o) => o.status === 'PICKED')
      .map((order) => {
        const orderPicks = state.picks
          .filter((p) => p.orderId === order.id)
          .sort((a, b) => b.attempt - a.attempt);
        const previousChecks = state.checks
          .filter((c) => c.orderId === order.id)
          .sort((a, b) => b.checkedAt.localeCompare(a.checkedAt));
        return {
          order: toOrderSummaryView(order, actor, state),
          latestPick: orderPicks[0],
          previousChecks,
        };
      })
      .filter((item) => Boolean(item.latestPick));
  },

  async getCheckHistory(actorId: string) {
    await simulateLatency();
    const state = loadMockState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'warehouse:check:read');

    return state.checks
      .map((check) => {
        const order = state.orders.find((o) => o.id === check.orderId);
        if (!order) return null;
        return { order: toOrderSummaryView(order, actor, state), check };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((a, b) => b.check.checkedAt.localeCompare(a.check.checkedAt));
  },

  async submitCheck(actorId, orderId, input) {
    await simulateLatency(180);
    const state = loadMockState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'warehouse:check');

    const order = state.orders.find((o) => o.id === orderId);
    if (!order || order.status !== 'PICKED') {
      throw makeProblem(409, 'ILLEGAL_TRANSITION', 'Invalid status', 'Order must be PICKED to perform supervisor check.');
    }

    const latestPick = state.picks
      .filter((p) => p.orderId === order.id)
      .sort((a, b) => b.attempt - a.attempt)[0];
    if (!latestPick) {
      throw makeProblem(404, 'NOT_FOUND', 'Pick missing', 'No pick record found for order.');
    }

    if (state.config['warehouse.segregationPickCheck'] && latestPick.pickedByUserId === actor.id) {
      throw makeProblem(
        422,
        'SEGREGATION_OF_DUTIES',
        'Picker and checker must differ',
        'Segregation policy prevents the picker from verifying their own pick.',
        'SEGREGATION_OF_DUTIES',
      );
    }

    if (input.result === 'FAIL' && (!input.reasonCode || !input.reasonText?.trim())) {
      throw makeProblem(422, 'VALIDATION_FAILED', 'Failure reason mandatory', 'Failed checks require a discrepancy reason code and explanation.');
    }

    const now = new Date().toISOString();
    const correlationId = generateUuid();

    const check = {
      id: `chk-${generateUuid().slice(0, 8)}`,
      orderId: order.id,
      pickId: latestPick.id,
      result: input.result,
      checkedByUserId: actor.id,
      checkedByName: actor.displayName,
      checkedAt: now,
      reasonCode: input.result === 'FAIL' ? input.reasonCode : undefined,
      reasonText: input.result === 'FAIL' ? input.reasonText?.trim() : undefined,
      lines: input.lines.map((l) => {
        const oi = order.lines.find((item) => item.id === l.orderItemId)!;
        return {
          orderItemId: oi.id,
          productCode: oi.productCodeSnapshot,
          productName: oi.productNameSnapshot,
          expectedQty: l.expectedQty,
          actualQty: l.actualQty,
          reasonCode: l.reasonCode,
        };
      }),
    };
    state.checks.push(check);

    const checkTask = state.tasks.find((t) => t.orderId === order.id && t.type === 'CHECK' && t.status === 'OPEN');
    if (checkTask) {
      checkTask.status = 'DONE';
      checkTask.completedBy = actor.displayName;
      checkTask.completedAt = now;
    }

    let escalationRaised = false;

    if (input.result === 'PASS') {
      order.status = 'CHECKED';
      order.version += 1;
      order.updatedAt = now;

      state.tasks.push({
        id: `tsk-${generateUuid().slice(0, 8)}`,
        orderId: order.id,
        orderReference: order.reference,
        type: 'DISPATCH',
        status: 'OPEN',
        requiredPermission: 'warehouse:dispatch',
        createdAt: now,
        completedBy: null,
        completedAt: null,
        summary: `Verified PASS by ${actor.displayName}. Ready for dispatch.`,
      });

      appendAuditAndHistory(state, {
        order,
        fromStatus: 'PICKED',
        toStatus: 'CHECKED',
        command: 'CHECK_PASS',
        entityType: 'ORDER',
        entityId: order.id,
        eventType: 'CHECK_PASSED',
        actorId: actor.id,
        actorDisplayName: actor.displayName,
        actorType: 'USER',
        previousState: 'PICKED',
        newState: 'CHECKED',
        correlationId,
        note: `Supervisor verification PASS (Pick #${latestPick.attempt}).`,
      });
    } else {
      // FAIL -> returns PICKED to RELEASED with AWAITING_REPICK (OD-11)
      order.status = 'RELEASED';
      order.failedCheckCount += 1;
      order.version += 1;
      order.updatedAt = now;

      state.tasks.push({
        id: `tsk-${generateUuid().slice(0, 8)}`,
        orderId: order.id,
        orderReference: order.reference,
        type: 'REPICK',
        status: 'OPEN',
        requiredPermission: 'warehouse:picklist:read',
        createdAt: now,
        completedBy: null,
        completedAt: null,
        summary: `Re-pick required (${input.reasonCode}): ${input.reasonText?.trim()}`,
      });

      const threshold = state.config['warehouse.failedCheckAlertThreshold'];
      if (threshold !== null && order.failedCheckCount >= threshold) {
        escalationRaised = true;
        state.notifications.unshift({
          id: `notif-${generateUuid().slice(0, 8)}`,
          orderId: order.id,
          orderReference: order.reference,
          recipientRole: 'MANAGER',
          recipientUserId: null,
          type: 'WAREHOUSE_ESCALATION',
          title: `Warehouse Escalation Alert — ${order.reference}`,
          message: `Order reached ${order.failedCheckCount} failed supervisor checks (alert threshold ${threshold}). Latest reason: ${input.reasonText?.trim()}`,
          createdAt: now,
          readAt: null,
        });
      }

      appendAuditAndHistory(state, {
        order,
        fromStatus: 'PICKED',
        toStatus: 'RELEASED',
        command: 'CHECK_FAIL_REPICK',
        entityType: 'ORDER',
        entityId: order.id,
        eventType: escalationRaised ? 'ESCALATION_RAISED' : 'CHECK_FAILED',
        actorId: actor.id,
        actorDisplayName: actor.displayName,
        actorType: 'USER',
        previousState: 'PICKED',
        newState: 'RELEASED',
        correlationId,
        note: `Check failed (${input.reasonCode}): ${input.reasonText?.trim()}`,
        metadata: {
          failedCheckCount: order.failedCheckCount,
          reasonCode: input.reasonCode ?? null,
          escalationRaised,
        },
      });
    }

    saveMockState(state);
    return {
      order: toOrderSummaryView(order, actor, state),
      check,
      escalationRaised,
    };
  },

  async getDispatchQueue(actorId: string) {
    await simulateLatency();
    const state = loadMockState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'warehouse:dispatch');

    return state.orders
      .filter((o) => o.status === 'CHECKED')
      .map((order) => {
        const latestPick = state.picks
          .filter((p) => p.orderId === order.id)
          .sort((a, b) => b.attempt - a.attempt)[0];
        const latestCheck = state.checks.find(
          (c) => c.orderId === order.id && c.pickId === latestPick?.id && c.result === 'PASS',
        )!;
        return {
          order: toOrderSummaryView(order, actor, state),
          latestCheck,
        };
      })
      .filter((x) => Boolean(x.latestCheck));
  },

  async confirmDispatch(actorId: string, orderId: string): Promise<DispatchRecord> {
    await simulateLatency(180);
    const state = loadMockState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'warehouse:dispatch');

    const order = state.orders.find((o) => o.id === orderId);
    if (!order || order.status !== 'CHECKED') {
      throw makeProblem(
        409,
        'ILLEGAL_TRANSITION',
        'Dispatch blocked',
        'Order cannot be dispatched before passing supervisor verification.',
        'SUPERVISOR_CHECK_REQUIRED',
      );
    }

    const latestPick = state.picks
      .filter((p) => p.orderId === order.id)
      .sort((a, b) => b.attempt - a.attempt)[0];
    const latestCheck = state.checks.find(
      (c) => c.orderId === order.id && c.pickId === latestPick?.id && c.result === 'PASS',
    );
    if (!latestCheck) {
      throw makeProblem(
        409,
        'ILLEGAL_TRANSITION',
        'Passing check required',
        'No PASS supervisor check matches the latest pick.',
        'SUPERVISOR_CHECK_REQUIRED',
      );
    }

    const now = new Date().toISOString();
    const correlationId = generateUuid();
    const dispatchRef = allocateRef('DSP', state.nextDispatchSeq++);

    const dispatch: DispatchRecord = {
      id: `dsp-${generateUuid().slice(0, 8)}`,
      orderId: order.id,
      checkId: latestCheck.id,
      dispatchReference: dispatchRef,
      dispatchedByUserId: actor.id,
      dispatchedByName: actor.displayName,
      dispatchedAt: now,
    };

    state.dispatches.push(dispatch);
    order.status = 'DISPATCHED';
    order.version += 1;
    order.updatedAt = now;

    const dispTask = state.tasks.find((t) => t.orderId === order.id && t.type === 'DISPATCH' && t.status === 'OPEN');
    if (dispTask) {
      dispTask.status = 'DONE';
      dispTask.completedBy = actor.displayName;
      dispTask.completedAt = now;
    }

    appendAuditAndHistory(state, {
      order,
      fromStatus: 'CHECKED',
      toStatus: 'DISPATCHED',
      command: 'DISPATCH_ORDER',
      entityType: 'ORDER',
      entityId: order.id,
      eventType: 'ORDER_DISPATCHED',
      actorId: actor.id,
      actorDisplayName: actor.displayName,
      actorType: 'USER',
      previousState: 'CHECKED',
      newState: 'DISPATCHED',
      correlationId,
      note: `Dispatched with reference ${dispatchRef}. Ready for Sales Ledger invoicing.`,
      metadata: { dispatchReference: dispatchRef },
    });

    saveMockState(state);
    return dispatch;
  },
};

export const mockInvoiceService: InvoiceService = {
  async getInvoices(actorId: string) {
    await simulateLatency();
    const state = loadMockState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'invoice:read');
    return [...state.invoices].sort((a, b) => b.generatedAt.localeCompare(a.generatedAt));
  },

  async getDispatchAwaitingInvoice(actorId: string) {
    await simulateLatency();
    const state = loadMockState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'invoice:read');

    return state.orders
      .filter((o) => o.status === 'DISPATCHED')
      .map((order) => {
        const dispatch = state.dispatches.find((d) => d.orderId === order.id)!;
        const attempts = state.invoiceAttempts.filter((ia) => ia.orderId === order.id);
        return {
          order: toOrderSummaryView(order, actor, state),
          dispatch,
          attempts,
        };
      })
      .filter((x) => Boolean(x.dispatch));
  },

  async generateInvoice(actorId: string, orderId: string, simulateFailure = false): Promise<Invoice> {
    await simulateLatency(220);
    const state = loadMockState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'invoice:generate');

    const order = state.orders.find((o) => o.id === orderId);
    if (!order) throw makeProblem(404, 'NOT_FOUND', 'Order not found', 'Order does not exist.');

    const existing = state.invoices.find((inv) => inv.orderId === order.id);
    if (existing) return existing;

    if (order.status !== 'DISPATCHED') {
      throw makeProblem(
        409,
        'ILLEGAL_TRANSITION',
        'Dispatch required before invoicing',
        'An invoice cannot be generated until the order is DISPATCHED.',
        'DISPATCH_REQUIRED',
      );
    }

    const dispatch = state.dispatches.find((d) => d.orderId === order.id);
    if (!dispatch) {
      throw makeProblem(409, 'ILLEGAL_TRANSITION', 'Dispatch missing', 'No dispatch record exists.', 'DISPATCH_REQUIRED');
    }

    const now = new Date().toISOString();
    const prevAttempts = state.invoiceAttempts.filter((ia) => ia.orderId === order.id).length;
    const currency = state.config['pricing.currency'];

    if (!currency || simulateFailure) {
      const errorCode = !currency ? 'INTEGRATION_NOT_CONFIGURED' : 'INVOICE_RENDER_TIMEOUT';
      const errorDetail = !currency
        ? 'Settlement currency is unconfigured. Configure pricing currency in System Administration or retry.'
        : 'Invoice rendering worker timed out. Retry invoicing without generating duplicate invoice numbers.';

      state.invoiceAttempts.push({
        id: `ia-${generateUuid().slice(0, 8)}`,
        orderId: order.id,
        attemptNo: prevAttempts + 1,
        outcome: 'FAILURE',
        errorCode,
        errorDetail,
        attemptedByName: actor.displayName,
        attemptedAt: now,
      });

      const hasOpenExc = state.tasks.some(
        (t) => t.orderId === order.id && t.type === 'INVOICE_EXCEPTION' && t.status === 'OPEN',
      );
      if (!hasOpenExc) {
        state.tasks.push({
          id: `tsk-${generateUuid().slice(0, 8)}`,
          orderId: order.id,
          orderReference: order.reference,
          type: 'INVOICE_EXCEPTION',
          status: 'OPEN',
          requiredPermission: 'invoice-exception:manage',
          createdAt: now,
          completedBy: null,
          completedAt: null,
          summary: errorDetail,
        });
      }

      saveMockState(state);
      throw makeProblem(
        !currency ? 503 : 500,
        errorCode,
        'Invoice generation paused',
        errorDetail,
        !currency ? 'CURRENCY_CONFIG_REQUIRED' : undefined,
      );
    }

    const client = state.clients.find((c) => c.id === order.clientId)!;
    const lines = order.lines.map((line) => {
      const prod = state.products.find((p) => p.id === line.productId);
      const unitPrice = Number(line.unitPriceSnapshot ?? prod?.listPrice ?? '0');
      const net = unitPrice * line.quantity;
      return {
        orderItemId: line.id,
        productCode: line.productCodeSnapshot,
        description: line.productNameSnapshot,
        quantity: line.quantity,
        unitPrice: unitPrice.toFixed(2),
        taxCode: prod?.taxCode ?? 'STD-20',
        lineNet: net.toFixed(2),
      };
    });

    const subtotalNum = lines.reduce((sum, l) => sum + Number(l.lineNet), 0);
    const taxNum = lines.reduce(
      (sum, l) => sum + (l.taxCode === 'ZERO-0' ? 0 : Number(l.lineNet) * 0.2),
      0,
    );
    const totalNum = subtotalNum + taxNum;
    const invoiceNumber = allocateRef('INV', state.nextInvoiceSeq++);

    const invoice: Invoice = {
      id: `inv-${generateUuid().slice(0, 8)}`,
      orderId: order.id,
      orderReference: order.reference!,
      dispatchId: dispatch.id,
      dispatchReference: dispatch.dispatchReference,
      invoiceNumber,
      generatedAt: now,
      currency,
      subtotal: subtotalNum.toFixed(2),
      taxTotal: taxNum.toFixed(2),
      total: totalNum.toFixed(2),
      billTo: {
        clientName: client.name,
        accountNumber: client.accountNumber,
        line1: order.delivery.line1,
        city: order.delivery.city,
        postcode: order.delivery.postcode,
        country: order.delivery.country,
      },
      deliveryStatus: 'NOT_SENT',
      lines,
    };

    state.invoices.push(invoice);
    state.invoiceAttempts.push({
      id: `ia-${generateUuid().slice(0, 8)}`,
      orderId: order.id,
      attemptNo: prevAttempts + 1,
      outcome: 'SUCCESS',
      attemptedByName: actor.displayName,
      attemptedAt: now,
    });

    const excTask = state.tasks.find(
      (t) => t.orderId === order.id && t.type === 'INVOICE_EXCEPTION' && t.status === 'OPEN',
    );
    if (excTask) {
      excTask.status = 'DONE';
      excTask.completedBy = actor.displayName;
      excTask.completedAt = now;
    }

    order.status = 'INVOICED';
    order.version += 1;
    order.updatedAt = now;

    appendAuditAndHistory(state, {
      order,
      fromStatus: 'DISPATCHED',
      toStatus: 'INVOICED',
      command: 'GENERATE_INVOICE',
      entityType: 'ORDER',
      entityId: order.id,
      eventType: 'INVOICE_GENERATED',
      actorId: actor.id,
      actorDisplayName: actor.displayName,
      actorType: 'USER',
      previousState: 'DISPATCHED',
      newState: 'INVOICED',
      correlationId: generateUuid(),
      note: `Invoice ${invoiceNumber} generated and queued for ledger dispatch.`,
      metadata: { invoiceNumber, total: invoice.total },
    });

    saveMockState(state);
    return invoice;
  },
};

export const mockAdminService: AdminService = {
  async getUsers() {
    await simulateLatency(90);
    return [...loadMockState().users];
  },

  async updateUserStatus(actorId, userId, status) {
    await simulateLatency();
    const state = loadMockState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'user:manage');

    const user = state.users.find((u) => u.id === userId);
    if (!user) throw makeProblem(404, 'NOT_FOUND', 'User not found', 'User does not exist.');
    const prev = user.status;
    user.status = status;

    appendAuditAndHistory(state, {
      entityType: 'USER',
      entityId: user.id,
      eventType: 'USER_STATUS_CHANGED',
      actorId: actor.id,
      actorDisplayName: actor.displayName,
      actorType: 'USER',
      previousState: prev,
      newState: status,
      correlationId: generateUuid(),
      metadata: { targetEmail: user.email },
    });
    saveMockState(state);
    return user;
  },

  async assignUserRoles(actorId, userId, roles) {
    await simulateLatency();
    const state = loadMockState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'user-role:assign');

    if (roles.length === 0) {
      throw makeProblem(422, 'VALIDATION_FAILED', 'Role required', 'User must retain at least one role.');
    }
    const user = state.users.find((u) => u.id === userId);
    if (!user) throw makeProblem(404, 'NOT_FOUND', 'User not found', 'User does not exist.');

    const prev = user.roles.join(', ');
    user.roles = [...roles];
    appendAuditAndHistory(state, {
      entityType: 'USER',
      entityId: user.id,
      eventType: 'USER_ROLES_ASSIGNED',
      actorId: actor.id,
      actorDisplayName: actor.displayName,
      actorType: 'USER',
      previousState: prev,
      newState: roles.join(', '),
      correlationId: generateUuid(),
      metadata: { targetEmail: user.email },
    });
    saveMockState(state);
    return user;
  },

  async getRolePermissionsMatrix() {
    await simulateLatency(60);
    return ROLE_PERMISSION_MATRIX;
  },

  async getConfig() {
    await simulateLatency(60);
    return { ...loadMockState().config };
  },

  async updateConfig(actorId, key, value) {
    await simulateLatency();
    const state = loadMockState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'config:manage');

    const prev = String(state.config[key]);
    state.config[key] = value;

    appendAuditAndHistory(state, {
      entityType: 'CONFIG',
      entityId: key,
      eventType: 'CONFIG_UPDATED',
      actorId: actor.id,
      actorDisplayName: actor.displayName,
      actorType: 'USER',
      previousState: prev,
      newState: String(value),
      correlationId: generateUuid(),
      metadata: { configKey: key },
    });
    saveMockState(state);
    return { ...state.config };
  },

  async getReasonCodes() {
    await simulateLatency(60);
    return [...loadMockState().reasonCodes];
  },

  async addReasonCode(actorId, input) {
    await simulateLatency();
    const state = loadMockState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'reference:manage');

    const created = {
      id: `rc-${generateUuid().slice(0, 8)}`,
      ...input,
      active: true,
    };
    state.reasonCodes.push(created);
    saveMockState(state);
    return created;
  },

  async getAuditLogs(orderId?: string) {
    await simulateLatency(90);
    const state = loadMockState();
    if (orderId) {
      return state.auditLogs.filter((a) => a.entityId === orderId);
    }
    return [...state.auditLogs];
  },

  async updateOwnProfile(actorId, patch) {
    await simulateLatency(120);
    const state = loadMockState();
    const actor = getActor(state, actorId);
    const displayName = patch.displayName?.trim();
    if (!displayName) {
      throw makeProblem(422, 'VALIDATION_FAILED', 'Name required', 'Display name cannot be empty.');
    }
    const prevName = actor.displayName;
    actor.displayName = displayName;
    if (patch.phone !== undefined) actor.phone = patch.phone.trim();
    if (patch.jobTitle !== undefined) actor.jobTitle = patch.jobTitle.trim();
    if (patch.department !== undefined) actor.department = patch.department.trim();
    if (patch.branch !== undefined) actor.branch = patch.branch.trim();

    appendAuditAndHistory(state, {
      entityType: 'USER',
      entityId: actor.id,
      eventType: 'USER_PROFILE_UPDATED',
      actorId: actor.id,
      actorDisplayName: actor.displayName,
      actorType: 'USER',
      previousState: prevName,
      newState: actor.displayName,
      correlationId: generateUuid(),
      metadata: {
        email: actor.email,
        department: actor.department ?? null,
        branch: actor.branch ?? null,
      },
    });
    saveMockState(state);
    return { ...actor };
  },

  async recordLogin(userId) {
    await simulateLatency(80);
    const state = loadMockState();
    const user = getActor(state, userId);
    const now = new Date().toISOString();
    user.lastLoginAt = now;
    saveMockState(state);
    return { ...user };
  },
};

export const mockNotificationService: NotificationService = {
  async getTasksForRole(actorId: string) {
    await simulateLatency(80);
    const state = loadMockState();
    const actor = getActor(state, actorId);
    const perms = getUserPermissions(actor);

    return state.tasks
      .filter((t) => t.status === 'OPEN' && perms.has(t.requiredPermission))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  },

  async getNotifications(actorId: string) {
    await simulateLatency(80);
    const state = loadMockState();
    const actor = getActor(state, actorId);
    return state.notifications.filter(
      (n) =>
        (n.recipientUserId && n.recipientUserId === actor.id) ||
        (n.recipientRole && actor.roles.includes(n.recipientRole)) ||
        actor.roles.includes('MANAGER') ||
        actor.roles.includes('SYSTEM_ADMIN'),
    );
  },

  async markNotificationRead(actorId: string, notificationId: string) {
    const state = loadMockState();
    getActor(state, actorId);
    const n = state.notifications.find((item) => item.id === notificationId);
    if (n && !n.readAt) {
      n.readAt = new Date().toISOString();
      saveMockState(state);
    }
  },

  async markAllRead(actorId: string) {
    const state = loadMockState();
    const list = await this.getNotifications(actorId);
    const now = new Date().toISOString();
    for (const item of list) {
      if (!item.readAt) item.readAt = now;
    }
    saveMockState(state);
  },

  async getReportSummary(actorId: string): Promise<ReportSummary> {
    await simulateLatency();
    const state = loadMockState();
    getActor(state, actorId);

    const activeOrders = state.orders.filter((o) => !o.deletedAt);
    const byStatus: Record<OrderStatus, number> = {
      DRAFT: 0,
      SUBMITTED: 0,
      PENDING_CREDIT_APPROVAL: 0,
      REJECTED: 0,
      RELEASED: 0,
      PICKED: 0,
      CHECKED: 0,
      DISPATCHED: 0,
      INVOICED: 0,
    };

    for (const o of activeOrders) {
      byStatus[o.status] += 1;
    }

    const reasonMap = new Map<string, number>();
    for (const chk of state.checks) {
      if (chk.result === 'FAIL' && chk.reasonCode) {
        reasonMap.set(chk.reasonCode, (reasonMap.get(chk.reasonCode) ?? 0) + 1);
      }
    }

    const checkFailureReasons = Array.from(reasonMap.entries()).map(([code, count]) => {
      const rc = state.reasonCodes.find((r) => r.code === code);
      return { code, label: rc?.label ?? code, count };
    });

    // Compute measured cycle times from order timestamps
    const submitToReleaseMins: number[] = [];
    const releaseToDispatchMins: number[] = [];
    for (const o of activeOrders) {
      if (o.submittedAt && o.releasedAt) {
        const diff = (new Date(o.releasedAt).getTime() - new Date(o.submittedAt).getTime()) / 60000;
        if (diff >= 0) submitToReleaseMins.push(diff);
      }
      const disp = state.dispatches.find((d) => d.orderId === o.id);
      if (o.releasedAt && disp) {
        const diff = (new Date(disp.dispatchedAt).getTime() - new Date(o.releasedAt).getTime()) / 60000;
        if (diff >= 0) releaseToDispatchMins.push(diff);
      }
    }

    const avg = (arr: number[]) =>
      arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : null;

    return {
      totalOrders: activeOrders.length,
      byStatus,
      pendingCredit: byStatus.PENDING_CREDIT_APPROVAL,
      awaitingWarehouse: byStatus.RELEASED + byStatus.PICKED + byStatus.CHECKED,
      dispatchedCount: byStatus.DISPATCHED,
      invoicedCount: byStatus.INVOICED,
      openTasksCount: state.tasks.filter((t) => t.status === 'OPEN').length,
      heldOrdersCount: activeOrders.filter((o) => o.status === 'SUBMITTED' && o.holdState === 'HELD').length,
      failedChecksTotal: state.checks.filter((c) => c.result === 'FAIL').length,
      avgSubmitToReleaseMinutes: avg(submitToReleaseMins),
      avgReleaseToDispatchMinutes: avg(releaseToDispatchMins),
      checkFailureReasons,
    };
  },
};

export function resetDemoDatabase(): void {
  resetMockState();
}
