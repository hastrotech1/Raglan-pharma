import type {
  AccountReview,
  AppNotification,
  AuditLogEntry,
  Client,
  ClientFile,
  CreditAssessment,
  DispatchRecord,
  Invoice,
  InvoiceAttempt,
  OnboardingSettings,
  Order,
  OrderStatusHistoryEntry,
  PickList,
  Product,
  ReasonCode,
  RejectionNoticeRecord,
  SystemConfigSettings,
  UserRecord,
  WarehouseCheck,
  WarehousePick,
  WorkflowTask,
} from '@/src/types/domain';

/** The whole mock dataset, as kept in browser storage. */
export interface MockDatabaseState {
  /** The app's clock. Starts at the same moment after every reset, so runs repeat exactly. */
  clock: string;
  users: UserRecord[];
  clients: Client[];
  products: Product[];
  orders: Order[];
  statusHistory: OrderStatusHistoryEntry[];
  tasks: WorkflowTask[];
  creditAssessments: CreditAssessment[];
  rejectionNotices: RejectionNoticeRecord[];
  accountReviews: AccountReview[];
  clientFiles: ClientFile[];
  pickLists: PickList[];
  picks: WarehousePick[];
  checks: WarehouseCheck[];
  dispatches: DispatchRecord[];
  invoices: Invoice[];
  invoiceAttempts: InvoiceAttempt[];
  notifications: AppNotification[];
  auditLogs: AuditLogEntry[];
  reasonCodes: ReasonCode[];
  config: SystemConfigSettings;
  /** Salted hashes, by user id. Someone without one still uses the shared password. */
  credentials: Record<string, { salt: string; hash: string }>;
  passwordResets: Array<{ userId: string; salt: string; codeHash: string; expiresAt: number; attempts: number; token: string | null }>;
  /** Used only with Appwrite. */
  onboarding: OnboardingSettings;
  sequences: {
    order: number;
    pickList: number;
    dispatch: number;
    invoice: number;
    account: number;
    audit: number;
    record: number;
  };
}
