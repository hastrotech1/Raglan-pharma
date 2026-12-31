import { loadState, nextReference, saveState, tick } from '@/src/mock/store/database';
import { problem, request } from '@/src/mock/store/network';
import {
  audit,
  closeTasks,
  getActor,
  getOrder,
  present,
  releaseToWarehouse,
  requirePermission,
  requireStatus,
  requireText,
  toView,
} from '@/src/mock/services/rules';
import type { MockDatabaseState } from '@/src/mock/types/database';
import type { ClientFileService } from '@/src/services/contracts';
import type { ClientFile, Order } from '@/src/types/domain';

function fileFor(state: MockDatabaseState, order: Order): ClientFile {
  const file = state.clientFiles.find((f) => f.clientId === order.clientId);
  if (!file) throw problem(404, 'NOT_FOUND', 'Client file not found', 'This order has no client file yet.');
  return file;
}

export const clientFilesMock: ClientFileService = {
  async getPendingClientFiles(actorId) {
    await request();
    const state = loadState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'client-file:read');
    return state.tasks
      .filter((t) => t.type === 'CLIENT_FILE' && t.status === 'OPEN')
      .map((t) => {
        const order = getOrder(state, t.orderId);
        const client = state.clients.find((c) => c.id === order.clientId);
        const clientFile = state.clientFiles.find((f) => f.clientId === order.clientId);
        const creditAssessment = state.creditAssessments.find((a) => a.orderId === order.id);
        return client && clientFile && creditAssessment
          ? { order: toView(order, actor, state), client, clientFile, creditAssessment }
          : null;
      })
      .filter(present);
  },

  async getAllClientFiles(actorId) {
    await request();
    const state = loadState();
    requirePermission(getActor(state, actorId), 'client-file:read');
    return state.clientFiles
      .map((clientFile) => {
        const client = state.clients.find((c) => c.id === clientFile.clientId);
        return client ? { client, clientFile } : null;
      })
      .filter(present);
  },

  async saveClientFileProgress(actorId, orderId, data) {
    await request();
    const state = loadState();
    requirePermission(getActor(state, actorId), 'client-file:complete');
    const file = fileFor(state, getOrder(state, orderId));
    if (file.status === 'COMPLETE') throw problem(409, 'ILLEGAL_TRANSITION', 'File already complete', 'A completed client file cannot be changed here.');
    file.data = { ...data };
    file.updatedAt = tick(state);
    saveState(state);
    return file;
  },

  /** BRL-02: a new client's order is released only with an approval and a complete client file. */
  async completeClientFile(actorId, orderId, data) {
    await request();
    const state = loadState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'client-file:complete');
    const order = getOrder(state, orderId);
    requireStatus(order, 'PENDING_CREDIT_APPROVAL', 'Order has moved on', 'This order is no longer waiting for a client file.', 'BRL-02');
    if (!state.creditAssessments.some((a) => a.orderId === orderId && a.decision === 'APPROVED')) {
      throw problem(409, 'ILLEGAL_TRANSITION', 'Credit approval needed first', 'This order cannot be released without a simulated credit approval.', { rule: 'BRL-02' });
    }
    requireText(data.tradingName, 'tradingName', 'Enter the trading name.');
    requireText(data.billingAddressLine1, 'billingAddressLine1', 'Enter the first line of the billing address.');
    requireText(data.billingPostcode, 'billingPostcode', 'Enter the billing postcode.');
    if (!data.verifiedChecklistConfirmed) {
      throw problem(422, 'VALIDATION_FAILED', 'Confirmation needed', 'Tick the box to confirm the simulated file is complete.', { rule: 'BRL-02' });
    }
    const client = state.clients.find((c) => c.id === order.clientId);
    if (!client) throw problem(404, 'NOT_FOUND', 'Client not found', 'The client on this order no longer exists.');

    const now = tick(state);
    Object.assign(fileFor(state, order), {
      data: { ...data },
      status: 'COMPLETE',
      completedByUserId: actor.id,
      completedByName: actor.displayName,
      completedAt: now,
      updatedAt: now,
    } satisfies Partial<ClientFile>);
    client.lifecycleStatus = 'ACTIVE';
    client.accountNumber ??= nextReference(state, 'account');
    client.externalIdentifier = data.premisesRegRef.trim() || client.externalIdentifier;
    client.updatedAt = now;
    closeTasks(state, order, ['CLIENT_FILE'], actor);
    audit(state, { entityType: 'CLIENT', entityId: client.id, eventType: 'CLIENT_FILE_COMPLETED', previousState: 'PROSPECT', newState: 'ACTIVE', actor, metadata: { accountNumber: client.accountNumber } });
    releaseToWarehouse(state, order, {
      command: 'CLIENT_FILE_RELEASE',
      actor,
      note: `Credit approved and client file complete. Account ${client.accountNumber} opened.`,
      pickListReference: nextReference(state, 'pickList'),
    });
    saveState(state);
    return toView(order, actor, state);
  },
};
