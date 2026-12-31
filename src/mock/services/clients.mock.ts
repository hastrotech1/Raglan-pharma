import { loadState, nextId, saveState, tick } from '@/src/mock/store/database';
import { request } from '@/src/mock/store/network';
import { audit, can, getActor, requirePermission, requireText } from '@/src/mock/services/rules';
import type { MockDatabaseState } from '@/src/mock/types/database';
import type { ClientService, NewClientInput } from '@/src/services/contracts';
import type { Client, DeliveryDetails, UserRecord } from '@/src/types/domain';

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
  return can(actor, 'order:read:own') ? client.allocatedSalesmanId === actor.id : true;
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
    return loadState()
      .products.filter((p) => !params.activeOnly || p.active)
      .filter((p) => !q || p.name.toLowerCase().includes(q) || p.code.toLowerCase().includes(q));
  },
};
