import type {
  AccountReview,
  AppNotification,
  AuditLogEntry,
  Client,
  ClientFile,
  ClientFileData,
  CreditAssessment,
  DeliveryDetails,
  DispatchRecord,
  Invoice,
  InvoiceAttempt,
  OrderDetailBundle,
  OrderStatus,
  OrderSummaryView,
  PermissionCode,
  PickList,
  Product,
  ReasonCode,
  RoleCode,
  SystemConfigSettings,
  UserRecord,
  UserStatus,
  WarehouseCheck,
  WarehousePick,
  WorkflowTask,
  WorkflowTaskType,
} from '@/src/types/domain';

/** Page numbers start at 1. */
export interface PageMeta {
  number: number;
  size: number;
  totalItems: number;
  totalPages: number;
}

export interface PaginatedResult<T> {
  data: T[];
  page: PageMeta;
}

export interface OrderFilterParams {
  q?: string;
  status?: OrderStatus | 'ALL';
  clientId?: string;
  page?: number;
  pageSize?: number;
  sort?: 'updatedAt_desc' | 'submittedAt_desc' | 'reference_asc' | 'reference_desc' | 'clientName_asc';
}

export interface OrderLineInput {
  productId: string;
  quantity: number;
}

export interface NewClientInput {
  name: string;
  externalIdentifier?: string;
  contactName: string;
  phone: string;
  email: string;
}

export interface CreateOrderInput {
  /** Generated once per form, so a repeated send cannot create a second order. */
  clientRequestId: string;
  clientId: string | null;
  newClient?: NewClientInput;
  onBehalfOfSalesmanId?: string;
  paperFormNumber?: string;
  delivery: DeliveryDetails;
  deliveryInstructions: string;
  notes: string;
  lines: OrderLineInput[];
}

export interface UpdateOrderDraftInput {
  expectedVersion: number;
  clientId: string | null;
  delivery: DeliveryDetails;
  deliveryInstructions: string;
  notes: string;
  lines: OrderLineInput[];
}

export interface CreateClientInput extends NewClientInput {
  address: DeliveryDetails;
}

export interface CreateClientResponse {
  client: Client;
  possibleDuplicates: Client[];
}

export interface AccountReviewDecisionInput {
  decision: 'RELEASE' | 'HOLD';
  reasonCode: string;
  reasonText: string;
}

export interface CreditDecisionInput {
  decision: 'APPROVED' | 'REJECTED';
  reasonCode: string;
  reasonText: string;
}

export interface PickLineInput {
  orderItemId: string;
  quantityPicked: number;
}

export interface SubmitCheckInput {
  result: 'PASS' | 'FAIL';
  /** Both required when the result is FAIL. */
  reasonCode?: string;
  reasonText?: string;
  lines: Array<{ orderItemId: string; actualQty: number }>;
}

export interface OrderService {
  getOrders(actorId: string, filters?: OrderFilterParams): Promise<PaginatedResult<OrderSummaryView>>;
  getOrderById(actorId: string, orderId: string): Promise<OrderDetailBundle | null>;
  createOrder(actorId: string, input: CreateOrderInput): Promise<OrderSummaryView>;
  updateDraft(actorId: string, orderId: string, input: UpdateOrderDraftInput): Promise<OrderSummaryView>;
  deleteDraft(actorId: string, orderId: string): Promise<void>;
  submitOrder(actorId: string, orderId: string, expectedVersion: number): Promise<OrderSummaryView>;
}

export interface ClientService {
  getClients(actorId: string, params?: { q?: string; lifecycleStatus?: string }): Promise<Client[]>;
  getClientById(actorId: string, clientId: string): Promise<Client | null>;
  createProspectClient(actorId: string, input: CreateClientInput): Promise<CreateClientResponse>;
  getProducts(params?: { q?: string; activeOnly?: boolean }): Promise<Product[]>;
}

export interface SalesAdminService {
  getAccountReviews(actorId: string): Promise<Array<{ order: OrderSummaryView; review: AccountReview; isStale: boolean }>>;
  decideAccountReview(
    actorId: string,
    orderId: string,
    input: AccountReviewDecisionInput,
  ): Promise<OrderSummaryView>;
  getPendingRejections(actorId: string): Promise<Array<{ order: OrderSummaryView; assessment: CreditAssessment }>>;
  issueRejectionNotice(actorId: string, orderId: string, customNotes?: string): Promise<OrderSummaryView>;
}

export interface CreditService {
  getCreditQueue(actorId: string): Promise<OrderSummaryView[]>;
  getCreditHistory(actorId: string): Promise<Array<{ order: OrderSummaryView; assessment: CreditAssessment }>>;
  submitCreditDecision(
    actorId: string,
    orderId: string,
    input: CreditDecisionInput,
  ): Promise<OrderSummaryView>;
}

export interface ClientFileService {
  getPendingClientFiles(actorId: string): Promise<Array<{ order: OrderSummaryView; client: Client; clientFile: ClientFile; creditAssessment: CreditAssessment }>>;
  getAllClientFiles(actorId: string): Promise<Array<{ client: Client; clientFile: ClientFile }>>;
  saveClientFileProgress(actorId: string, orderId: string, data: ClientFileData): Promise<ClientFile>;
  completeClientFile(actorId: string, orderId: string, data: ClientFileData): Promise<OrderSummaryView>;
}

export interface WarehouseService {
  getPickQueue(actorId: string): Promise<Array<{ order: OrderSummaryView; pickList: PickList | null; isRepick: boolean; latestCheck: WarehouseCheck | null }>>;
  confirmPick(
    actorId: string,
    orderId: string,
    lines: PickLineInput[],
  ): Promise<WarehousePick>;
  getCheckQueue(actorId: string): Promise<Array<{ order: OrderSummaryView; latestPick: WarehousePick; previousChecks: WarehouseCheck[] }>>;
  getCheckHistory(actorId: string): Promise<Array<{ order: OrderSummaryView; check: WarehouseCheck }>>;
  submitCheck(
    actorId: string,
    orderId: string,
    input: SubmitCheckInput,
  ): Promise<{ order: OrderSummaryView; check: WarehouseCheck; escalationRaised: boolean }>;
  getDispatchQueue(actorId: string): Promise<Array<{ order: OrderSummaryView; latestCheck: WarehouseCheck }>>;
  confirmDispatch(actorId: string, orderId: string): Promise<DispatchRecord>;
}

export interface InvoiceService {
  getInvoices(actorId: string): Promise<Invoice[]>;
  getDispatchAwaitingInvoice(actorId: string): Promise<Array<{ order: OrderSummaryView; dispatch: DispatchRecord; attempts: InvoiceAttempt[] }>>;
  generateInvoice(actorId: string, orderId: string, simulateFailure?: boolean): Promise<Invoice>;
}

export interface ReportSummary {
  totalOrders: number;
  byStatus: Record<OrderStatus, number>;
  pendingCredit: number;
  /** The part of pendingCredit that still needs a decision. The rest waits for a client file. */
  awaitingCreditDecision: number;
  awaitingWarehouse: number;
  dispatchedCount: number;
  invoicedCount: number;
  openTasksCount: number;
  openTasksByType: Array<{ type: WorkflowTaskType; count: number }>;
  heldOrdersCount: number;
  failedChecksTotal: number;
  checksTotal: number;
  /** Only orders that a person had to release. Automatic releases take no time. */
  avgSubmitToReleaseMinutes: number | null;
  avgReleaseToDispatchMinutes: number | null;
  checkFailureReasons: Array<{ code: string; label: string; count: number }>;
  dailyVolume: Array<{ label: string; value: number; secondaryValue: number }>;
}

export interface AdminService {
  getUsers(actorId: string): Promise<UserRecord[]>;
  updateOwnProfile(
    actorId: string,
    patch: Partial<Pick<UserRecord, 'displayName' | 'phone' | 'jobTitle' | 'department' | 'branch'>>,
  ): Promise<UserRecord>;
  updateUserStatus(actorId: string, userId: string, status: UserStatus): Promise<UserRecord>;
  assignUserRoles(actorId: string, userId: string, roles: RoleCode[]): Promise<UserRecord>;
  getRolePermissionsMatrix(): Promise<Record<RoleCode, readonly PermissionCode[]>>;
  getConfig(): Promise<SystemConfigSettings>;
  updateConfig<K extends keyof SystemConfigSettings>(actorId: string, key: K, value: SystemConfigSettings[K]): Promise<SystemConfigSettings>;
  getReasonCodes(): Promise<ReasonCode[]>;
  getAuditLogs(
    actorId: string,
    filters?: { entityId?: string; entityType?: AuditLogEntry['entityType'] },
  ): Promise<AuditLogEntry[]>;
}

export interface NotificationService {
  getTasksForRole(actorId: string): Promise<WorkflowTask[]>;
  getNotifications(actorId: string): Promise<AppNotification[]>;
  markNotificationRead(actorId: string, notificationId: string): Promise<void>;
  markAllRead(actorId: string): Promise<void>;
}

export interface ReportService {
  getReportSummary(actorId: string): Promise<ReportSummary>;
}

/**
 * Authentication boundary. The prototype picks a demo user; the real adapter will call the API's
 * session endpoints, and the acting user will then come from the session, not from an argument.
 */
export interface DemoSessionService {
  getDemoUsers(): Promise<UserRecord[]>;
  /** Simulated. The password is compared and dropped, and no token comes back. */
  signIn(email: string, password: string): Promise<UserRecord>;
  startSession(userId: string): Promise<UserRecord>;
  resetDemoData(): Promise<void>;
  setOutage(on: boolean): Promise<void>;
  /** Calls back when another tab changes the demo data. Returns a function that stops listening. */
  onChangedElsewhere(listener: () => void): () => void;
}
