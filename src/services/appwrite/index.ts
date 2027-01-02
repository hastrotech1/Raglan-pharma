import { AppwriteClient } from '@/src/services/appwrite/client';
import type { AppwriteConfig } from '@/src/services/appwrite/config';
import type {
  AdminService,
  ClientFileService,
  ClientService,
  CreditService,
  InvoiceService,
  NotificationService,
  OrderService,
  ReportService,
  SalesAdminService,
  SessionService,
  WarehouseService,
} from '@/src/services/contracts';
import { ApiProblemError } from '@/src/services/errors';
import type { ClientDocument, UserRecord } from '@/src/types/domain';

/** Methods whose first argument is not the acting user. */
const WITHOUT_ACTOR = new Set(['clients.getProducts', 'admin.getConfig', 'admin.getReasonCodes']);

/**
 * A service whose every method runs on the server under the same name. The acting user is left out:
 * the server takes that from the session, so a browser cannot claim to be someone else.
 */
function remote<T extends object>(client: AppwriteClient, name: string): T {
  return new Proxy({} as T, {
    get: (_target, method) => {
      if (typeof method !== 'string') return undefined;
      const action = `${name}.${method}`;
      return (...args: unknown[]) => {
        const sent = WITHOUT_ACTOR.has(action) ? args : args.slice(1);
        // JSON would turn a missing last argument into null.
        while (sent.length > 0 && sent[sent.length - 1] === undefined) sent.pop();
        return client.call(action, sent);
      };
    },
  });
}

/** Documents travel as text, so their contents are converted at each end. */
function toBase64(data: ArrayBuffer): string {
  const bytes = new Uint8Array(data);
  let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
}
const fromBase64 = (text: string): ArrayBuffer => Uint8Array.from(atob(text), (c) => c.charCodeAt(0)).buffer;

const noEmail = async (): Promise<never> => {
  throw new ApiProblemError({
    type: 'about:blank',
    title: 'Ask an administrator',
    status: 501,
    code: 'NOT_AVAILABLE',
    detail: 'Passwords cannot be reset by email yet. Ask a System Administrator for a temporary one.',
    correlationId: 'browser',
  });
};

export function createAppwriteServices(config: AppwriteConfig) {
  const client = new AppwriteClient(config);

  const session: SessionService = {
    signedInUserId: () => client.currentUserId(),
    async getAccounts() {
      try {
        return (await client.call('session.getAccounts', [])) as UserRecord[];
      } catch (error) {
        // Nobody is listed to a visitor who has not signed in.
        if (error instanceof ApiProblemError && error.problem.status === 401) return [];
        throw error;
      }
    },
    async signIn(email, password) {
      await client.signIn(email.trim(), password);
      try {
        return await session.startSession('');
      } catch (error) {
        await client.signOut();
        throw error;
      }
    },
    /** Records the sign-in for whoever the session belongs to, whatever ID is given. */
    startSession: async () => (await client.call('session.startSession', [])) as UserRecord,
    signOut: () => client.signOut(),
    resetData: async () => void (await client.call('session.resetData', [])),
    requestPasswordReset: noEmail,
    verifyResetCode: noEmail,
    resetPassword: noEmail,
    async changePassword(_actorId, current, next) {
      await client.changePassword(current, next);
    },
    onChangedElsewhere: (listener) => client.onChange(listener),
  };

  const files = remote<ClientFileService>(client, 'clientFiles');
  const clientFiles: ClientFileService = {
    getPendingClientFiles: files.getPendingClientFiles,
    getAllClientFiles: files.getAllClientFiles,
    saveClientFileProgress: files.saveClientFileProgress,
    completeClientFile: files.completeClientFile,
    removeDocument: files.removeDocument,
    addDocument: async (_actorId, clientId, { data, ...details }) =>
      (await client.call('clientFiles.addDocument', [clientId, { ...details, data: toBase64(data) }])) as ClientDocument,
    async getDocument(_actorId, clientId, documentId) {
      const { data, ...details } = (await client.call('clientFiles.getDocument', [clientId, documentId])) as { name: string; type: string; data: string };
      return { ...details, data: fromBase64(data) };
    },
  };

  return {
    session,
    clientFiles,
    orders: remote<OrderService>(client, 'orders'),
    clients: remote<ClientService>(client, 'clients'),
    salesAdmin: remote<SalesAdminService>(client, 'salesAdmin'),
    credit: remote<CreditService>(client, 'credit'),
    warehouse: remote<WarehouseService>(client, 'warehouse'),
    invoices: remote<InvoiceService>(client, 'invoices'),
    admin: remote<AdminService>(client, 'admin'),
    notifications: remote<NotificationService>(client, 'notifications'),
    reports: remote<ReportService>(client, 'reports'),
  };
}
