import type { MockDatabaseState } from '@/src/mock/types/database';

export const DATABASE_ID = 'raglan-oms';
export const FUNCTION_ID = 'oms-api';
export const BUCKET_ID = 'client-documents';
/** One row per committed action. Its unique ID is what stops two people's changes overwriting each other. */
export const REVISIONS_TABLE = 'revisions';
/** One row that anyone may read: the latest revision number, and whether administrators may sign up. */
export const SIGNAL_TABLE = 'signal';
export const SIGNAL_ROW = 'latest';

/** The parts of the dataset that are lists of records. Passwords are left out: Appwrite Auth keeps those. */
type Lists = { [K in keyof MockDatabaseState as MockDatabaseState[K] extends unknown[] ? K : never]: MockDatabaseState[K] };
export type ListKey = Exclude<keyof Lists, 'passwordResets'>;
type Item = Record<string, unknown>;

export interface TableSpec {
  /** Also the table's ID in Appwrite. */
  key: ListKey;
  name: string;
  /** The app keeps this list newest first. */
  newestFirst?: boolean;
  /** Fields copied out of the record into their own indexed columns, to search and read in the console. */
  columns: string[];
}

export const TABLES: TableSpec[] = [
  { key: 'users', name: 'Users', columns: ['email', 'displayName', 'status'] },
  { key: 'clients', name: 'Clients', columns: ['name', 'accountNumber', 'lifecycleStatus', 'allocatedSalesmanId'] },
  { key: 'products', name: 'Products', columns: ['code', 'name'] },
  { key: 'orders', name: 'Orders', newestFirst: true, columns: ['reference', 'status', 'holdState', 'clientId', 'salesmanId'] },
  { key: 'statusHistory', name: 'Order status history', columns: ['orderId', 'toStatus', 'actorId'] },
  { key: 'tasks', name: 'Tasks', columns: ['orderId', 'type', 'status'] },
  { key: 'creditAssessments', name: 'Credit decisions', columns: ['orderId', 'decision'] },
  { key: 'rejectionNotices', name: 'Rejection notices', columns: ['orderId'] },
  { key: 'accountReviews', name: 'Account reviews', columns: ['orderId', 'status'] },
  { key: 'clientFiles', name: 'Client files', columns: ['clientId', 'status'] },
  { key: 'pickLists', name: 'Pick lists', columns: ['orderId', 'reference'] },
  { key: 'picks', name: 'Picks', columns: ['orderId', 'pickedByUserId'] },
  { key: 'checks', name: 'Supervisor checks', columns: ['orderId', 'result'] },
  { key: 'dispatches', name: 'Dispatches', columns: ['orderId', 'dispatchReference'] },
  { key: 'invoices', name: 'Invoices', columns: ['orderId', 'invoiceNumber'] },
  { key: 'invoiceAttempts', name: 'Invoice attempts', columns: ['orderId', 'outcome'] },
  { key: 'notifications', name: 'Notifications', newestFirst: true, columns: ['orderId', 'recipientRole', 'recipientUserId', 'type'] },
  { key: 'auditLogs', name: 'Audit log', newestFirst: true, columns: ['entityType', 'entityId', 'eventType', 'actorId'] },
  { key: 'reasonCodes', name: 'Reasons', columns: ['category', 'code'] },
];

/** Settings and number sequences: one row each. */
export const SETTINGS_TABLE = 'settings';
export const SETTINGS = ['config', 'sequences', 'onboarding'] as const;

export const rowIdOf = (key: ListKey, item: Item): string => String(key === 'auditLogs' ? item.eventId : item.id);

const COLUMN_SIZE = 255;
const text = (key: string, required = false) => ({ key, type: 'varchar', size: COLUMN_SIZE, required });
const index = (key: string, type = 'key') => ({ key: `by_${key}`, type, attributes: [key] });

export interface TableDefinition {
  id: string;
  name: string;
  columns: object[];
  indexes: object[];
  /** Anyone may read it. No other table can be read or written from a browser. */
  isPublic?: boolean;
}

/** Every table that setup creates. */
export const TABLE_DEFINITIONS: TableDefinition[] = [
  ...TABLES.map(({ key, name, columns }) => ({
    id: key,
    name,
    columns: [{ key: 'seq', type: 'integer', required: true }, { key: 'data', type: 'longtext', required: true }, ...columns.map((c) => text(c))],
    indexes: [index('seq'), ...columns.map((c) => index(c))],
  })),
  { id: SETTINGS_TABLE, name: 'Settings', columns: [{ key: 'data', type: 'longtext', required: true }], indexes: [] },
  {
    id: REVISIONS_TABLE,
    name: 'Revisions',
    columns: [{ key: 'number', type: 'integer', required: true }, text('action', true), text('actorId'), { key: 'changed', type: 'longtext', required: true }],
    indexes: [index('number', 'unique')],
  },
  { id: SIGNAL_TABLE, name: 'Live update signal', columns: [{ key: 'revision', type: 'integer', required: true }, { key: 'adminSignUpOpen', type: 'boolean', required: true }], indexes: [], isPublic: true },
];

/** The copied-out columns for one record. */
export function columnValues(spec: TableSpec, item: Item): Record<string, string | null> {
  return Object.fromEntries(
    spec.columns.map((c) => {
      const value = item[c];
      return [c, value === null || value === undefined ? null : String(value).slice(0, COLUMN_SIZE)];
    }),
  );
}
