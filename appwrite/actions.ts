import { z } from 'zod';
import { DOMAIN } from '@/src/app/config/access';
import { permissionsFor } from '@/src/app/config/permissions';
import { createSeedState } from '@/src/mock/data';
import { adminMock } from '@/src/mock/services/admin.mock';
import { authMock } from '@/src/mock/services/auth.mock';
import { clientFilesMock } from '@/src/mock/services/client-files.mock';
import { clientsMock } from '@/src/mock/services/clients.mock';
import { creditMock } from '@/src/mock/services/credit.mock';
import { invoicesMock } from '@/src/mock/services/invoices.mock';
import { notificationsMock } from '@/src/mock/services/notifications.mock';
import { ordersMock } from '@/src/mock/services/orders.mock';
import { reportsMock } from '@/src/mock/services/reports.mock';
import { audit, getActor, requirePermission } from '@/src/mock/services/rules';
import { salesAdminMock } from '@/src/mock/services/sales-admin.mock';
import { warehouseMock } from '@/src/mock/services/warehouse.mock';
import { loadState, saveState } from '@/src/mock/store/database';
import { clearFiles } from '@/src/mock/store/files';
import { problem } from '@/src/mock/store/network';
import { ROLE_DEFINITIONS } from '@/src/app/config/roles';
import { ORDER_STATUSES, type OnboardingSettings, type PermissionCode, type RoleCode, type UserRecord } from '@/src/types/domain';

/**
 * Everything a browser can ask the server to do.
 *
 * `args` checks what was sent, because a browser can send anything. The acting user never comes
 * from the request: it is the signed-in Appwrite user, and `run` receives it first.
 */
export interface Action {
  args: z.ZodType<unknown[]>;
  run: (actorId: string, args: unknown[]) => Promise<unknown>;
  /** Any one of these is enough. For actions whose service leaves the check to the screens. */
  needs?: PermissionCode[];
}

type Schemas = readonly [] | readonly [z.ZodType, ...z.ZodType[]];
type Values<T extends Schemas> = { -readonly [K in keyof T]: T[K] extends z.ZodType ? z.output<T[K]> : never };

function action<const T extends Schemas>(
  args: T,
  run: (actorId: string, ...args: Values<T>) => Promise<unknown>,
  needs?: PermissionCode[],
): Action {
  return {
    args: z.tuple(args as unknown as [z.ZodType, ...z.ZodType[]]),
    // The schema above has just produced these values, in this order.
    run: (actorId, values) => run(actorId, ...(values as unknown as Values<T>)),
    needs,
  };
}

const id = z.string().min(1).max(64);
const line = z.string().max(300);
const note = z.string().max(4000);
const quantity = z.number().int().min(0).max(1_000_000);

const delivery = z.object({ line1: line, line2: line.optional(), city: line, postcode: line, country: line });
const orderLines = z.array(z.object({ productId: id, quantity })).max(200);
const newClient = z.object({ name: line, externalIdentifier: line.optional(), contactName: line, phone: line, email: line });
const clientDetails = newClient.extend({ address: delivery });
const draft = z.object({ expectedVersion: z.number().int(), clientId: id.nullable(), delivery, deliveryInstructions: note, notes: note, lines: orderLines });
const clientFile = z.object({
  tradingName: line,
  premisesRegRef: line,
  primaryContactName: line,
  primaryContactEmail: line,
  primaryContactPhone: line,
  billingAddressLine1: line,
  billingCity: line,
  billingPostcode: line,
  accountReferenceNotes: note,
  verifiedChecklistConfirmed: z.boolean(),
});
const onboarding = z.object({ adminSignUpOpen: z.boolean(), emailDomain: z.string().toLowerCase().regex(DOMAIN).nullable() });
const roles = ROLE_DEFINITIONS.map((r) => r.code) as [RoleCode, ...RoleCode[]];
const user = z.object({ displayName: line, email: line, phone: line, role: z.enum(roles), jobTitle: line, department: line, branch: line });
const allPermissions = new Set<string>();
for (const role of roles) for (const p of permissionsFor({ roles: [role] })) allPermissions.add(p);
const permissions = z.array(z.custom<PermissionCode>((value) => typeof value === 'string' && allPermissions.has(value))).max(100);
/** A setting, with the kind of value it takes. */
const setting = z.union([
  z.tuple([z.enum(['workflow.accountCheck.enabled', 'warehouse.segregationPickCheck']), z.boolean()]),
  z.tuple([z.literal('warehouse.failedCheckAlertThreshold'), z.number().int().min(1).max(100).nullable()]),
  z.tuple([z.literal('pricing.currency'), z.string().regex(/^[A-Z]{3}$/).nullable()]),
]);
/** Document contents travel as base64. The 5 MB limit on the file itself is checked by the service. */
const upload = z.object({ name: line.min(1), type: line, data: z.string().max(7_500_000).transform((text) => new Uint8Array(Buffer.from(text, 'base64')).buffer) });

const READS_CLIENTS: PermissionCode[] = ['order:read:own', 'order:read:all', 'credit:read', 'client-file:read', 'client:update', 'client:assign', 'order:create', 'order:create:on-behalf'];

/** Colleagues see who works here, not each other's phone numbers, permissions or sign-in times. */
function directoryEntry(person: UserRecord, reader: UserRecord): UserRecord {
  if (person.id === reader.id) return person;
  const { id: personId, email, displayName, status, roles: held } = person;
  return { id: personId, email, displayName, status, roles: held, lastLoginAt: null };
}

export const ACTIONS: Record<string, Action> = {
  'session.getAccounts': action([], async (actorId) => {
    const { users } = loadState();
    const reader = users.find((u) => u.id === actorId);
    return reader?.status === 'ACTIVE' ? users.map((u) => directoryEntry(u, reader)) : [];
  }),
  'session.startSession': action([], (actorId) => authMock.startSession(actorId)),
  'session.getOnboarding': action([], async (actorId) => {
    const state = loadState();
    requirePermission(getActor(state, actorId), 'user-role:assign');
    return state.onboarding;
  }),
  'session.setOnboarding': action([onboarding], async (actorId, next) => {
    const state = loadState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'user-role:assign');
    const words = ({ adminSignUpOpen, emailDomain }: OnboardingSettings) => `${adminSignUpOpen ? 'open' : 'closed'}, ${emailDomain ?? 'any address'}`;
    audit(state, { entityType: 'CONFIG', entityId: 'administrator sign-up', eventType: 'CONFIG_UPDATED', previousState: words(state.onboarding), newState: words(next), actor });
    state.onboarding = next;
    saveState(state);
  }),
  /** Users stay, so that nobody in a review loses their account. */
  'session.resetData': action([], async (actorId) => {
    const state = loadState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'config:manage');
    const { users: _users, clock: _clock, onboarding: _onboarding, sequences, ...seed } = createSeedState();
    // Record numbers carry on, because the users who stay already hold some of them.
    Object.assign(state, seed, { sequences: { ...sequences, record: state.sequences.record, audit: state.sequences.audit } });
    audit(state, { entityType: 'CONFIG', entityId: 'data', eventType: 'DATA_RESET', previousState: null, newState: null, actor });
    saveState(state);
    await clearFiles();
  }),

  'orders.getOrders': action(
    [
      z
        .object({
          q: line.optional(),
          status: z.enum([...ORDER_STATUSES, 'ALL']).optional(),
          clientId: id.optional(),
          page: z.number().int().optional(),
          pageSize: z.number().int().min(1).max(500).optional(),
          sort: z.enum(['updatedAt_desc', 'submittedAt_desc', 'reference_asc', 'reference_desc', 'clientName_asc']).optional(),
        })
        .optional(),
    ],
    ordersMock.getOrders,
  ),
  'orders.getOrderById': action([id], ordersMock.getOrderById),
  'orders.createOrder': action(
    [
      draft.omit({ expectedVersion: true }).extend({
        clientRequestId: id,
        newClient: newClient.optional(),
        onBehalfOfSalesmanId: id.optional(),
        paperFormNumber: line.optional(),
      }),
    ],
    ordersMock.createOrder,
  ),
  'orders.updateDraft': action([id, draft], ordersMock.updateDraft),
  'orders.deleteDraft': action([id], ordersMock.deleteDraft),
  'orders.submitOrder': action([id, z.number().int()], ordersMock.submitOrder),
  'orders.amendOrder': action([id, draft.omit({ clientId: true })], ordersMock.amendOrder),
  'orders.cancelOrder': action([id, z.object({ reasonCode: line, reasonText: note })], ordersMock.cancelOrder),

  'clients.getClients': action([z.object({ q: line.optional(), lifecycleStatus: line.optional() }).optional()], clientsMock.getClients, READS_CLIENTS),
  'clients.getClientById': action([id], clientsMock.getClientById, READS_CLIENTS),
  'clients.createProspectClient': action([clientDetails], clientsMock.createProspectClient),
  'clients.updateClient': action([id, clientDetails], clientsMock.updateClient),
  'clients.assignClients': action([z.array(id).max(500), id], clientsMock.assignClients),
  'clients.getProducts': action([z.object({ q: line.optional(), activeOnly: z.boolean().optional() }).optional()], (_actorId, params) => clientsMock.getProducts(params)),
  'clients.saveProduct': action(
    [z.object({ id: id.optional(), code: line, name: line, packSize: line, unitOfMeasure: line, listPrice: line.nullable(), active: z.boolean() })],
    clientsMock.saveProduct,
  ),
  'clients.adjustStock': action([id, z.object({ kind: z.enum(['RECEIVE', 'COUNT']), quantity, note })], clientsMock.adjustStock),

  'salesAdmin.getAccountReviews': action([], salesAdminMock.getAccountReviews),
  'salesAdmin.decideAccountReview': action([id, z.object({ decision: z.enum(['RELEASE', 'HOLD']), reasonCode: line, reasonText: note })], salesAdminMock.decideAccountReview),
  'salesAdmin.getPendingRejections': action([], salesAdminMock.getPendingRejections),
  'salesAdmin.issueRejectionNotice': action([id, note.optional()], salesAdminMock.issueRejectionNotice),
  'salesAdmin.getBackOrders': action([], salesAdminMock.getBackOrders),
  'salesAdmin.releaseBackOrder': action([id], salesAdminMock.releaseBackOrder),

  'credit.getCreditQueue': action([], creditMock.getCreditQueue),
  'credit.getCreditHistory': action([], creditMock.getCreditHistory),
  'credit.submitCreditDecision': action([id, z.object({ decision: z.enum(['APPROVED', 'REJECTED']), reasonCode: line, reasonText: note })], creditMock.submitCreditDecision),

  'clientFiles.getPendingClientFiles': action([], clientFilesMock.getPendingClientFiles),
  'clientFiles.getAllClientFiles': action([], clientFilesMock.getAllClientFiles),
  'clientFiles.saveClientFileProgress': action([id, clientFile], clientFilesMock.saveClientFileProgress),
  'clientFiles.completeClientFile': action([id, clientFile], clientFilesMock.completeClientFile),
  'clientFiles.addDocument': action([id, upload], clientFilesMock.addDocument),
  'clientFiles.getDocument': action([id, id], async (actorId, clientId, documentId) => {
    const { data, ...details } = await clientFilesMock.getDocument(actorId, clientId, documentId);
    return { ...details, data: Buffer.from(data).toString('base64') };
  }),
  'clientFiles.removeDocument': action([id, id], clientFilesMock.removeDocument),

  'warehouse.getPickQueue': action([], warehouseMock.getPickQueue),
  'warehouse.confirmPick': action([id, z.array(z.object({ orderItemId: id, quantityPicked: quantity })).max(200), z.boolean().optional()], warehouseMock.confirmPick),
  'warehouse.getCheckQueue': action([], warehouseMock.getCheckQueue),
  'warehouse.getCheckHistory': action([], warehouseMock.getCheckHistory),
  'warehouse.submitCheck': action(
    [id, z.object({ result: z.enum(['PASS', 'FAIL']), reasonCode: line.optional(), reasonText: note.optional(), lines: z.array(z.object({ orderItemId: id, actualQty: quantity })).max(200) })],
    warehouseMock.submitCheck,
  ),
  'warehouse.getDispatchQueue': action([], warehouseMock.getDispatchQueue),
  'warehouse.confirmDispatch': action([id], warehouseMock.confirmDispatch),

  'invoices.getInvoices': action([], invoicesMock.getInvoices),
  'invoices.getDispatchAwaitingInvoice': action([], invoicesMock.getDispatchAwaitingInvoice),
  'invoices.generateInvoice': action([id, z.boolean().optional()], invoicesMock.generateInvoice),

  'admin.getUsers': action([], adminMock.getUsers),
  'admin.updateOwnProfile': action(
    [z.object({ displayName: line.optional(), phone: line.optional(), jobTitle: line.optional(), department: line.optional(), branch: line.optional() })],
    adminMock.updateOwnProfile,
  ),
  'admin.updateUserStatus': action([id, z.enum(['ACTIVE', 'DISABLED'])], adminMock.updateUserStatus),
  'admin.createUser': action([user], adminMock.createUser),
  'admin.updateUser': action([id, user], adminMock.updateUser),
  'admin.deleteUser': action([id], adminMock.deleteUser),
  'admin.issueTemporaryPassword': action([id], adminMock.issueTemporaryPassword),
  'admin.changePermissions': action([z.array(id).max(500), z.object({ add: permissions.optional(), remove: permissions.optional() })], adminMock.changePermissions),
  'admin.getConfig': action([], () => adminMock.getConfig()),
  'admin.updateConfig': {
    args: setting as unknown as z.ZodType<unknown[]>,
    run: (actorId, args) => {
      const [key, value] = args as z.output<typeof setting>;
      return adminMock.updateConfig(actorId, key, value);
    },
  },
  'admin.getReasonCodes': action([], () => adminMock.getReasonCodes()),
  'admin.getAllReasonCodes': action([], adminMock.getAllReasonCodes),
  'admin.saveReasonCode': action(
    [
      z.object({
        id: id.optional(),
        category: z.enum(['CREDIT_DECISION', 'ACCOUNT_REVIEW', 'CHECK_DISCREPANCY', 'ORDER_CANCELLATION']),
        outcome: z.enum(['APPROVED', 'REJECTED', 'RELEASE', 'HOLD']).optional(),
        label: line,
        active: z.boolean(),
      }),
    ],
    adminMock.saveReasonCode,
  ),
  'admin.getAuditLogs': action(
    [z.object({ entityId: line.optional(), entityType: z.enum(['ORDER', 'CLIENT', 'USER', 'CONFIG', 'PRODUCT', 'REFERENCE']).optional() }).optional()],
    adminMock.getAuditLogs,
  ),

  'notifications.getTasksForRole': action([], notificationsMock.getTasksForRole),
  'notifications.getNotifications': action([], notificationsMock.getNotifications),
  'notifications.markNotificationRead': action([id], notificationsMock.markNotificationRead),
  'notifications.markAllRead': action([], notificationsMock.markAllRead),

  'reports.getReportSummary': action([], reportsMock.getReportSummary),
};

/** Runs one action as this user, after checking what was sent. */
export async function runAction(name: string, args: unknown[], actorId: string): Promise<unknown> {
  const found = Object.hasOwn(ACTIONS, name) ? ACTIONS[name] : undefined;
  if (!found) throw problem(404, 'NOT_FOUND', 'Unknown action', 'The server does not know this request. Reload the page to get the latest version.');
  const state = loadState();
  // Who is asking comes before everything else. Only the account list answers for a user with no record.
  if (name !== 'session.getAccounts') {
    const actor = getActor(state, actorId);
    const held = permissionsFor(actor);
    if (found.needs && !found.needs.some((p) => held.has(p))) {
      throw problem(403, 'FORBIDDEN', 'Not available to this role', 'This role cannot see these records.');
    }
  }
  const checked = found.args.safeParse(args);
  if (!checked.success) {
    throw problem(422, 'VALIDATION_FAILED', 'Check the details', 'Something in this form is missing, too long or not allowed. Check it, then try again.');
  }
  return found.run(actorId, checked.data);
}
