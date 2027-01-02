import type {
  AccountReview,
  AppNotification,
  AuditLogEntry,
  Client,
  ClientFile,
  ClientDocument,
  ClientFileData,
  CreditAssessment,
  DeliveryDetails,
  DispatchRecord,
  Invoice,
  InvoiceAttempt,
  OnboardingSettings,
  OrderDetailBundle,
  OrderStatus,
  OrderSummaryView,
  PermissionCode,
  PickList,
  ProductView,
  ReasonCode,
  ReasonCodeCategory,
  ReasonOutcome,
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

export interface ProductInput {
  id?: string;
  code: string;
  name: string;
  packSize: string;
  unitOfMeasure: string;
  listPrice: string | null;
  active: boolean;
}

export interface StockAdjustment {
  /** RECEIVE adds to the stock. COUNT replaces it. */
  kind: 'RECEIVE' | 'COUNT';
  quantity: number;
  note: string;
}

export interface ReasonCodeInput {
  id?: string;
  category: ReasonCodeCategory;
  outcome?: ReasonOutcome;
  label: string;
  active: boolean;
}

export interface DocumentContent {
  name: string;
  type: string;
  data: ArrayBuffer;
}

export interface OrderService {
  getOrders(actorId: string, filters?: OrderFilterParams): Promise<PaginatedResult<OrderSummaryView>>;
  getOrderById(actorId: string, orderId: string): Promise<OrderDetailBundle | null>;
  createOrder(actorId: string, input: CreateOrderInput): Promise<OrderSummaryView>;
  updateDraft(actorId: string, orderId: string, input: UpdateOrderDraftInput): Promise<OrderSummaryView>;
  deleteDraft(actorId: string, orderId: string): Promise<void>;
  submitOrder(actorId: string, orderId: string, expectedVersion: number): Promise<OrderSummaryView>;
  /** Changes a submitted order, until picking starts or credit is decided. */
  amendOrder(actorId: string, orderId: string, input: Omit<UpdateOrderDraftInput, 'clientId'>): Promise<OrderSummaryView>;
  /** Stops a submitted order, until picking starts. */
  cancelOrder(actorId: string, orderId: string, input: { reasonCode: string; reasonText: string }): Promise<OrderSummaryView>;
}

export interface ClientService {
  getClients(actorId: string, params?: { q?: string; lifecycleStatus?: string }): Promise<Client[]>;
  getClientById(actorId: string, clientId: string): Promise<Client | null>;
  createProspectClient(actorId: string, input: CreateClientInput): Promise<CreateClientResponse>;
  updateClient(actorId: string, clientId: string, input: CreateClientInput): Promise<Client>;
  /** Moves every listed client to one salesman, who then also sees their orders. */
  assignClients(actorId: string, clientIds: string[], salesmanId: string): Promise<Client[]>;
  getProducts(params?: { q?: string; activeOnly?: boolean }): Promise<ProductView[]>;
  /** Adds a product, or edits the one named by `id`. */
  saveProduct(actorId: string, input: ProductInput): Promise<ProductView>;
  /** Also releases back orders that the new stock covers. */
  adjustStock(actorId: string, productId: string, input: StockAdjustment): Promise<{ product: ProductView; releasedReferences: string[] }>;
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
  getBackOrders(actorId: string): Promise<Array<{ order: OrderSummaryView; originalReference: string | null; inStock: boolean }>>;
  releaseBackOrder(actorId: string, orderId: string): Promise<OrderSummaryView>;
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
  addDocument(actorId: string, clientId: string, document: DocumentContent): Promise<ClientDocument>;
  getDocument(actorId: string, clientId: string, documentId: string): Promise<DocumentContent>;
  /** Only while the file is in progress. */
  removeDocument(actorId: string, clientId: string, documentId: string): Promise<void>;
}

export interface WarehouseService {
  getPickQueue(actorId: string): Promise<Array<{ order: OrderSummaryView; pickList: PickList | null; isRepick: boolean; latestCheck: WarehouseCheck | null }>>;
  confirmPick(
    actorId: string,
    orderId: string,
    lines: PickLineInput[],
    /** Sends what was picked, and puts the shortage on a back order. */
    backOrderShortage?: boolean,
  ): Promise<{ pick: WarehousePick; backOrderReference: string | null }>;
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
  cancelledCount: number;
  failedChecksTotal: number;
  checksTotal: number;
  /** Only orders that a person had to release. Automatic releases take no time. */
  avgSubmitToReleaseMinutes: number | null;
  avgReleaseToDispatchMinutes: number | null;
  checkFailureReasons: Array<{ code: string; label: string; count: number }>;
  dailyVolume: Array<{ label: string; value: number; secondaryValue: number }>;
}

export interface UserInput {
  displayName: string;
  email: string;
  phone: string;
  role: RoleCode;
  jobTitle: string;
  department: string;
  branch: string;
}

export interface PermissionChange {
  add?: PermissionCode[];
  remove?: PermissionCode[];
}

export interface AdminService {
  getUsers(actorId: string): Promise<UserRecord[]>;
  updateOwnProfile(
    actorId: string,
    patch: Partial<Pick<UserRecord, 'displayName' | 'phone' | 'jobTitle' | 'department' | 'branch'>>,
  ): Promise<UserRecord>;
  updateUserStatus(actorId: string, userId: string, status: UserStatus): Promise<UserRecord>;
  createUser(actorId: string, input: UserInput): Promise<UserRecord>;
  /** A new role starts from that role's permissions, so the person's own changes are dropped. */
  updateUser(actorId: string, userId: string, input: UserInput): Promise<UserRecord>;
  /** Refused once the user appears on any record. Disable them instead. */
  deleteUser(actorId: string, userId: string): Promise<void>;
  /** A new password to hand over in person. It replaces the old one, and is shown once. */
  issueTemporaryPassword(actorId: string, userId: string): Promise<{ password: string }>;
  /** Applies to every listed user, or to none of them. */
  changePermissions(actorId: string, userIds: string[], change: PermissionChange): Promise<UserRecord[]>;
  getConfig(): Promise<SystemConfigSettings>;
  updateConfig<K extends keyof SystemConfigSettings>(actorId: string, key: K, value: SystemConfigSettings[K]): Promise<SystemConfigSettings>;
  /** Reasons in use. */
  getReasonCodes(): Promise<ReasonCode[]>;
  getAllReasonCodes(actorId: string): Promise<ReasonCode[]>;
  saveReasonCode(actorId: string, input: ReasonCodeInput): Promise<ReasonCode>;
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

/** What an emailed link carries. It works once, for an hour. */
export interface EmailedLink {
  userId: string;
  secret: string;
}

/** Everything that needs email. Only for accounts: no order, credit or invoice email is ever sent. */
export interface EmailLinks {
  /** While it is open, anyone who confirms their email becomes an administrator. */
  isAdminSignUpOpen(): Promise<boolean>;
  getSettings(): Promise<OnboardingSettings>;
  saveSettings(settings: OnboardingSettings): Promise<void>;
  signUpAdmin(input: { displayName: string; email: string; password: string }): Promise<void>;
  confirmEmail(link: EmailedLink): Promise<void>;
  /** For a new person and for a forgotten password. Answers the same whether or not the address has an account. */
  sendPasswordLink(email: string): Promise<void>;
  setPassword(link: EmailedLink, password: string): Promise<void>;
}

/**
 * Authentication boundary. With built-in data it picks a user. With Appwrite it signs in for real:
 * the server takes the acting user from the session, and ignores the one named in an argument.
 */
export interface SessionService {
  /** Who the session belongs to, or null. Undefined where there are no sessions, and the page keeps track. */
  signedInUserId(): Promise<string | null | undefined>;
  /** Everyone, or nobody until someone has signed in with Appwrite. */
  getAccounts(): Promise<UserRecord[]>;
  signOut(): Promise<void>;
  signIn(email: string, password: string): Promise<UserRecord>;
  startSession(userId: string): Promise<UserRecord>;
  resetData(): Promise<void>;
  /** No email is sent yet, so the code comes back here. The real API must send it, and answer the same for every address. */
  requestPasswordReset(email: string): Promise<{ code: string; minutes: number }>;
  verifyResetCode(email: string, code: string): Promise<{ token: string }>;
  resetPassword(token: string, password: string): Promise<void>;
  changePassword(actorId: string, current: string, next: string): Promise<void>;
  /** Calls back when another tab changes the data. Returns a function that stops listening. */
  onChangedElsewhere(listener: () => void): () => void;
}
