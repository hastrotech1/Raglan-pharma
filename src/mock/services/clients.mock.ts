import { seesOwnRecordsOnly } from '@/src/app/config/permissions';
import { loadState, nextId, nextReference, saveState, tick } from '@/src/mock/store/database';
import { problem, request } from '@/src/mock/store/network';
import { audit, getActor, isInStock, notify, releaseToWarehouse, requirePermission, requireText, salesmanFor, toProductView } from '@/src/mock/services/rules';
import type { MockDatabaseState } from '@/src/mock/types/database';
import type { ClientService, NewClientInput } from '@/src/services/contracts';
import type { Client, DeliveryDetails, Product, UserRecord } from '@/src/types/domain';

const compact = (value: string) => value.toLowerCase().replace(/\s+/g, '');

/** Adds a client as a prospect. Only a completed client file can make it an active account. */
export function addProspect(
  state: MockDatabaseState,
  actor: UserRecord,
  salesmanId: string,
  input: NewClientInput,
  address: DeliveryDetails,
): Client {
  const client: Client = {
    id: nextId(state, 'c'),
    accountNumber: null,
    name: requireText(input.name, 'name', 'Enter the pharmacy name.'),
    normalisedName: input.name.trim().toLowerCase(),
    externalIdentifier: input.externalIdentifier?.trim() || null,
    contactName: input.contactName.trim(),
    phone: input.phone.trim(),
    email: input.email.trim(),
    lifecycleStatus: 'PROSPECT',
    accountStatus: 'GOOD_STANDING',
    allocatedSalesmanId: salesmanId,
    addresses: [{ ...address, id: nextId(state, 'addr'), isDefault: true }],
    createdAt: state.clock,
    updatedAt: state.clock,
  };
  state.clients.push(client);
  audit(state, { entityType: 'CLIENT', entityId: client.id, eventType: 'PROSPECT_CREATED', previousState: null, newState: 'PROSPECT', actor });
  return client;
}

/** A salesman sees allocated clients only. Who maintains that allocation is open (OD-15). */
function visibleTo(actor: UserRecord, client: Client): boolean {
  return seesOwnRecordsOnly(actor) ? client.allocatedSalesmanId === actor.id : true;
}

export const clientsMock: ClientService = {
  async getClients(actorId, params = {}) {
    await request();
    const state = loadState();
    const actor = getActor(state, actorId);
    const q = params.q?.trim().toLowerCase();
    return state.clients
      .filter((c) => visibleTo(actor, c))
      .filter((c) => !params.lifecycleStatus || params.lifecycleStatus === 'ALL' || c.lifecycleStatus === params.lifecycleStatus)
      .filter(
        (c) =>
          !q ||
          [c.name, c.accountNumber ?? '', c.externalIdentifier ?? '', c.contactName, ...c.addresses.map((a) => a.postcode)].some((v) =>
            v.toLowerCase().includes(q),
          ),
      )
      .sort((a, b) => a.name.localeCompare(b.name));
  },

  async getClientById(actorId, clientId) {
    await request();
    const state = loadState();
    const actor = getActor(state, actorId);
    const client = state.clients.find((c) => c.id === clientId);
    return client && visibleTo(actor, client) ? client : null;
  },

  async createProspectClient(actorId, input) {
    await request();
    const state = loadState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'order:create');

    // Warn about possible duplicates, never merge. The matching rule itself is open (OD-14).
    const possibleDuplicates = state.clients.filter(
      (c) =>
        c.normalisedName === input.name.trim().toLowerCase() ||
        c.addresses.some((a) => compact(a.postcode) === compact(input.address.postcode)) ||
        Boolean(input.externalIdentifier?.trim() && c.externalIdentifier && compact(c.externalIdentifier) === compact(input.externalIdentifier)),
    );
    tick(state);
    const client = addProspect(state, actor, actor.id, input, input.address);
    saveState(state);
    return { client, possibleDuplicates };
  },

  async getProducts(params = {}) {
    await request();
    const q = params.q?.trim().toLowerCase();
    const state = loadState();
    return state.products
      .filter((p) => !params.activeOnly || p.active)
      .filter((p) => !q || p.name.toLowerCase().includes(q) || p.code.toLowerCase().includes(q))
      .map((p) => toProductView(state, p));
  },

  async updateClient(actorId, clientId, input) {
    await request();
    const state = loadState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'client:update');
    const client = state.clients.find((c) => c.id === clientId);
    if (!client || !visibleTo(actor, client)) throw problem(404, 'NOT_FOUND', 'Client not found', 'This client does not exist, or is not yours.');
    if (seesOwnRecordsOnly(actor) && client.lifecycleStatus !== 'PROSPECT') {
      throw problem(403, 'FORBIDDEN', 'Ask the office to change this', 'Once a client has an account, Sales Administration or Sales Ledger makes changes.');
    }
    const name = requireText(input.name, 'name', 'Enter the pharmacy name.');
    const line1 = requireText(input.address.line1, 'line1', 'Enter the first line of the address.');
    const postcode = requireText(input.address.postcode, 'postcode', 'Enter the postcode.').toUpperCase();
    const previousState = client.name;
    const updatedAt = tick(state);
    Object.assign(client, {
      name,
      normalisedName: name.toLowerCase(),
      externalIdentifier: input.externalIdentifier?.trim() || null,
      contactName: input.contactName.trim(),
      phone: input.phone.trim(),
      email: input.email.trim(),
      updatedAt,
    } satisfies Partial<Client>);
    const main = client.addresses.find((a) => a.isDefault) ?? client.addresses[0];
    const address = { ...input.address, line1, postcode };
    if (main) Object.assign(main, address);
    else client.addresses.push({ ...address, id: nextId(state, 'addr'), isDefault: true });
    audit(state, { entityType: 'CLIENT', entityId: clientId, eventType: 'CLIENT_DETAILS_CHANGED', previousState, newState: name, actor });
    saveState(state);
    return client;
  },

  /** Who maintains allocations is open (OD-15). */
  async assignClients(actorId, clientIds, salesmanId) {
    await request();
    const state = loadState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'client:assign');
    const salesman = state.users.find((u) => u.id === salesmanId && u.status === 'ACTIVE' && u.roles.includes('SALESMAN'));
    if (!salesman) throw problem(422, 'VALIDATION_FAILED', 'Choose a salesman', 'Clients can be assigned only to an active salesman.');
    // Finds every client first, so that one bad id moves nobody.
    const clients = clientIds.map((id) => {
      const client = state.clients.find((c) => c.id === id);
      if (!client) throw problem(404, 'NOT_FOUND', 'Client not found', 'One of these clients no longer exists.');
      return client;
    });
    const updatedAt = tick(state);
    for (const client of clients) {
      if (client.allocatedSalesmanId === salesman.id) continue;
      const previousState = state.users.find((u) => u.id === client.allocatedSalesmanId)?.displayName ?? 'Nobody';
      client.allocatedSalesmanId = salesman.id;
      client.updatedAt = updatedAt;
      audit(state, { entityType: 'CLIENT', entityId: client.id, eventType: 'CLIENT_ASSIGNED', previousState, newState: salesman.displayName, actor });
    }
    saveState(state);
    return clients;
  },

  async saveProduct(actorId, input) {
    await request();
    const state = loadState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'product:manage');
    const details = {
      code: requireText(input.code, 'code', 'Enter a product code.').toUpperCase(),
      name: requireText(input.name, 'name', 'Enter the product name.'),
      packSize: requireText(input.packSize, 'packSize', 'Enter the pack size.'),
      unitOfMeasure: requireText(input.unitOfMeasure, 'unitOfMeasure', 'Enter the unit.'),
      listPrice: input.listPrice,
      active: input.active,
    };
    if (details.listPrice !== null && !/^\d+(\.\d{1,2})?$/.test(details.listPrice)) throw problem(422, 'VALIDATION_FAILED', 'Check the price', 'Enter a price such as 4.25.');
    if (state.products.some((p) => p.code === details.code && p.id !== input.id)) throw problem(409, 'DUPLICATE_RESOURCE', 'Code already used', 'Another product already has this code.');
    const existing = state.products.find((p) => p.id === input.id);
    if (input.id && !existing) throw problem(404, 'NOT_FOUND', 'Product not found', 'This product does not exist.');
    const updatedAt = tick(state);
    const product: Product = existing ?? { id: nextId(state, 'p'), ...details, stockOnHand: 0, updatedAt };
    if (existing) Object.assign(existing, details, { updatedAt });
    else state.products.push(product);
    audit(state, { entityType: 'PRODUCT', entityId: product.code, eventType: existing ? 'PRODUCT_CHANGED' : 'PRODUCT_ADDED', previousState: null, newState: product.name, actor });
    saveState(state);
    return toProductView(state, product);
  },

  async adjustStock(actorId, productId, { kind, quantity, note }) {
    await request();
    const state = loadState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'stock:manage');
    const product = state.products.find((p) => p.id === productId);
    if (!product) throw problem(404, 'NOT_FOUND', 'Product not found', 'This product does not exist.');
    if (!Number.isInteger(quantity) || quantity < (kind === 'RECEIVE' ? 1 : 0)) throw problem(422, 'VALIDATION_FAILED', 'Check the quantity', 'Enter a whole number.');
    if (kind === 'COUNT') requireText(note, 'note', 'Say why the count is different.');
    const previous = product.stockOnHand;
    product.updatedAt = tick(state);
    product.stockOnHand = kind === 'RECEIVE' ? previous + quantity : quantity;
    audit(state, {
      entityType: 'PRODUCT',
      entityId: product.code,
      eventType: kind === 'RECEIVE' ? 'STOCK_RECEIVED' : 'STOCK_COUNTED',
      previousState: `${previous} units`,
      newState: `${product.stockOnHand} units`,
      actor,
      metadata: { note: note.trim() },
    });
    // Oldest first. Each release claims its units, so the next order is judged on what is left.
    const released: string[] = [];
    const waiting = state.orders.filter((o) => o.holdState === 'AWAITING_STOCK' && !o.deletedAt).sort((a, b) => (a.submittedAt ?? '').localeCompare(b.submittedAt ?? ''));
    for (const order of waiting) {
      if (!order.lines.some((l) => l.productId === productId) || !isInStock(state, order)) continue;
      releaseToWarehouse(state, order, { command: 'STOCK_RELEASE', actor: 'system', note: 'Stock arrived, so the back order was released.', pickListReference: nextReference(state, 'pickList') });
      notify(state, order, { userId: salesmanFor(state, order) }, 'BACK_ORDER', `Back order released: ${order.reference}`, 'The stock has arrived and the warehouse can pick it.');
      if (order.reference) released.push(order.reference);
    }
    saveState(state);
    return { product: toProductView(state, product), releasedReferences: released };
  },
};
