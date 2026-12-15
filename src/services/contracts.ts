import type {
  AccountReview,
  AppNotification,
  AuditLogEntry,
  Client,
  ClientFile,
  CreditAssessment,
  DeliveryDetails,
  DispatchRecord,
  Invoice,
  InvoiceAttempt,
  OrderDetailBundle,
  OrderStatus,
  OrderStatusDetail,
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
} from '@/src/types/domain';

export interface PaginatedResult<T> {
  data: T[];
  page: {
    number: number;
    size: number;
    totalItems: number;
    totalPages: number;
  };
}

export interface OrderFilterParams {
  q?: string;
  status?: OrderStatus | 'ALL';
  statusDetail?: OrderStatusDetail | 'ALL';
  clientId?: string;
  page?: number;
  pageSize?: number;
  sort?: 'updatedAt_desc' | 'submittedAt_desc' | 'reference_asc' | 'reference_desc';
}

export interface CreateOrderInput {
  clientRequestId: string;
  clientId: string | null;
  newClient?: {
    name: string;
    externalIdentifier?: string;
    contactName: string;
    phone: string;
    email: string;
  };
  onBehalfOfSalesmanId?: string;
  source?: 'DIRECT' | 'MANUAL_FALLBACK';
  paperFormNumber?: string;
  delivery: DeliveryDetails;
  deliveryInstructions: string;
  notes: string;
  lines: Array<{ productId: string; quantity: number }>;
  capturedAt: string;
}

export interface UpdateOrderDraftInput {
  expectedVersion: number;
  clientId: string | null;
  delivery: DeliveryDetails;
  deliveryInstructions: string;
  notes: string;
  lines: Array<{ productId: string; quantity: number }>;
}

export interface CreateClientInput {
  name: string;
  externalIdentifier?: string;
  contactName: string;
  phone: string;
  email: string;
  address: {
    line1: string;
    line2?: string;
    city: string;
    postcode: string;
    country: string;
  };
}

export interface CreateClientResponse {
  client: Client;
  possibleDuplicates: Client[];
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
    input: { decision: 'RELEASE' | 'HOLD'; reasonCode: string; reasonText: string },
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
    input: { decision: 'APPROVED' | 'REJECTED'; reasonCode: string; reasonText: string },
  ): Promise<OrderSummaryView>;
}

export interface ClientFileService {
  getPendingClientFiles(actorId: string): Promise<Array<{ order: OrderSummaryView; client: Client; clientFile: ClientFile; creditAssessment: CreditAssessment }>>;
  getAllClientFiles(actorId: string): Promise<Array<{ client: Client; clientFile: ClientFile }>>;
  saveClientFileProgress(actorId: string, orderId: string, data: ClientFile['data']): Promise<ClientFile>;
  completeClientFile(actorId: string, orderId: string, data: ClientFile['data']): Promise<OrderSummaryView>;
}

export interface WarehouseService {
  getPickQueue(actorId: string): Promise<Array<{ order: OrderSummaryView; pickList: PickList | null; isRepick: boolean; latestCheck: WarehouseCheck | null }>>;
  confirmPick(
    actorId: string,
    orderId: string,
    lines: Array<{ orderItemId: string; quantityPicked: number; batchNo?: string | null; expiryDate?: string | null }>,
  ): Promise<WarehousePick>;
  getCheckQueue(actorId: string): Promise<Array<{ order: OrderSummaryView; latestPick: WarehousePick; previousChecks: WarehouseCheck[] }>>;
  getCheckHistory(actorId: string): Promise<Array<{ order: OrderSummaryView; check: WarehouseCheck }>>;
  submitCheck(
    actorId: string,
    orderId: string,
    input: {
      result: 'PASS' | 'FAIL';
      reasonCode?: string;
      reasonText?: string;
      lines: Array<{ orderItemId: string; expectedQty: number; actualQty: number; reasonCode?: string }>;
    },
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
  awaitingWarehouse: number;
  dispatchedCount: number;
  invoicedCount: number;
  openTasksCount: number;
  heldOrdersCount: number;
  failedChecksTotal: number;
  avgSubmitToReleaseMinutes: number | null;
  avgReleaseToDispatchMinutes: number | null;
  checkFailureReasons: Array<{ code: string; label: string; count: number }>;
}

export interface AdminService {
  getUsers(): Promise<UserRecord[]>;
  updateOwnProfile(
    actorId: string,
    patch: Partial<Pick<UserRecord, 'displayName' | 'phone' | 'jobTitle' | 'department' | 'branch'>>,
  ): Promise<UserRecord>;
  recordLogin(userId: string): Promise<UserRecord>;
  updateUserStatus(actorId: string, userId: string, status: UserStatus): Promise<UserRecord>;
  assignUserRoles(actorId: string, userId: string, roles: RoleCode[]): Promise<UserRecord>;
  getRolePermissionsMatrix(): Promise<Record<RoleCode, PermissionCode[]>>;
  getConfig(): Promise<SystemConfigSettings>;
  updateConfig<K extends keyof SystemConfigSettings>(actorId: string, key: K, value: SystemConfigSettings[K]): Promise<SystemConfigSettings>;
  getReasonCodes(): Promise<ReasonCode[]>;
  addReasonCode(actorId: string, input: Omit<ReasonCode, 'id' | 'active'>): Promise<ReasonCode>;
  getAuditLogs(orderId?: string): Promise<AuditLogEntry[]>;
}

export interface NotificationService {
  getTasksForRole(actorId: string): Promise<WorkflowTask[]>;
  getNotifications(actorId: string): Promise<AppNotification[]>;
  markNotificationRead(actorId: string, notificationId: string): Promise<void>;
  markAllRead(actorId: string): Promise<void>;
  getReportSummary(actorId: string): Promise<ReportSummary>;
}
