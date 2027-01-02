import { loadState, nextReference, saveState, tick } from '@/src/mock/store/database';
import { deleteFile, getFile, putFile } from '@/src/mock/store/files';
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
import type { ClientDocument, ClientFile, Order } from '@/src/types/domain';

function fileFor(state: MockDatabaseState, order: Order): ClientFile {
  const file = state.clientFiles.find((f) => f.clientId === order.clientId);
  if (!file) throw problem(404, 'NOT_FOUND', 'Client file not found', 'This order has no client file yet.');
  return file;
}

const DOCUMENT_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];
const MAX_BYTES = 5 * 1024 * 1024;

function fileForClient(state: MockDatabaseState, clientId: string): ClientFile {
  const file = state.clientFiles.find((f) => f.clientId === clientId);
  if (!file) throw problem(404, 'NOT_FOUND', 'Client file not found', 'This client has no file yet. Credit approval creates one.');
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
      throw problem(409, 'ILLEGAL_TRANSITION', 'Credit approval needed first', 'This order cannot be released without a credit approval.', { rule: 'BRL-02' });
    }
    requireText(data.tradingName, 'tradingName', 'Enter the trading name.');
    requireText(data.billingAddressLine1, 'billingAddressLine1', 'Enter the first line of the billing address.');
    requireText(data.billingPostcode, 'billingPostcode', 'Enter the billing postcode.');
    if (!data.verifiedChecklistConfirmed) {
      throw problem(422, 'VALIDATION_FAILED', 'Confirmation needed', 'Tick the box to confirm the client file is complete.', { rule: 'BRL-02' });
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

  async addDocument(actorId, clientId, { name, type, data }) {
    await request();
    const before = loadState();
    requirePermission(getActor(before, actorId), 'client-file:complete');
    fileForClient(before, clientId);
    if (!DOCUMENT_TYPES.includes(type)) throw problem(415, 'UNSUPPORTED_TYPE', 'Document not added', 'Choose a PDF, JPG or PNG file.');
    if (data.byteLength === 0) throw problem(422, 'VALIDATION_FAILED', 'Document not added', 'That file is empty.');
    if (data.byteLength > MAX_BYTES) throw problem(413, 'TOO_LARGE', 'Document not added', 'Choose a file of 5 MB or less.');
    const id = `doc-${crypto.randomUUID()}`;
    await putFile(id, { name, type, data });
    // Read again: storing the file took time, and another tab may have saved meanwhile.
    const state = loadState();
    const actor = getActor(state, actorId);
    const document: ClientDocument = { id, name, type, size: data.byteLength, uploadedByName: actor.displayName, uploadedAt: tick(state) };
    fileForClient(state, clientId).documents.push(document);
    audit(state, { entityType: 'CLIENT', entityId: clientId, eventType: 'DOCUMENT_ADDED', previousState: null, newState: name, actor });
    saveState(state);
    return document;
  },

  async getDocument(actorId, clientId, documentId) {
    await request();
    const state = loadState();
    requirePermission(getActor(state, actorId), 'client-file:read');
    const listed = fileForClient(state, clientId).documents.some((d) => d.id === documentId);
    const content = listed ? await getFile(documentId) : undefined;
    if (!content) throw problem(404, 'NOT_FOUND', 'Document not found', 'This document is no longer stored in this browser.');
    return content;
  },

  async removeDocument(actorId, clientId, documentId) {
    await request();
    const state = loadState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'client-file:complete');
    const file = fileForClient(state, clientId);
    const document = file.documents.find((d) => d.id === documentId);
    if (!document) throw problem(404, 'NOT_FOUND', 'Document not found', 'This document has already been removed.');
    if (file.status === 'COMPLETE') throw problem(409, 'ILLEGAL_TRANSITION', 'File already complete', 'Documents on a completed client file are kept.');
    tick(state);
    file.documents = file.documents.filter((d) => d.id !== documentId);
    audit(state, { entityType: 'CLIENT', entityId: clientId, eventType: 'DOCUMENT_REMOVED', previousState: document.name, newState: null, actor });
    saveState(state);
    await deleteFile(documentId);
  },
};
