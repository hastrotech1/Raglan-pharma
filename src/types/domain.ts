// Canonical 9 Order Statuses — strictly fixed per BRD & Software Architecture Document
export type OrderStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'PENDING_CREDIT_APPROVAL'
  | 'REJECTED'
  | 'RELEASED'
  | 'PICKED'
  | 'CHECKED'
  | 'DISPATCHED'
  | 'INVOICED';

export const ORDER_STATUSES: readonly OrderStatus[] = [
  'DRAFT',
  'SUBMITTED',
  'PENDING_CREDIT_APPROVAL',
  'REJECTED',
  'RELEASED',
  'PICKED',
  'CHECKED',
  'DISPATCHED',
  'INVOICED',
] as const;

// Read-only derived progress detail (BR-13) — NOT a 10th business status
export type OrderStatusDetail =
  | 'DRAFT'
  | 'AWAITING_ACCOUNT_REVIEW'
  | 'ON_HOLD'
  | 'AWAITING_CREDIT_DECISION'
  | 'AWAITING_CLIENT_FILE'
  | 'REJECTED_NOTICE_PENDING'
  | 'REJECTED'
  | 'AWAITING_PICK'
  | 'AWAITING_REPICK'
  | 'AWAITING_CHECK'
  | 'AWAITING_DISPATCH'
  | 'INVOICE_EXCEPTION'
  | 'AWAITING_INVOICE'
  | 'COMPLETE';

export type RoleCode =
  | 'SALESMAN'
  | 'SALES_ADMIN'
  | 'CREDIT_CONTROL'
  | 'SALES_LEDGER'
  | 'WAREHOUSE_TEAM'
  | 'WAREHOUSE_SUPERVISOR'
  | 'MANAGER'
  | 'SYSTEM_ADMIN';

export type PermissionCode =
  | 'order:create'
  | 'order:update:own'
  | 'order:submit'
  | 'order:create:on-behalf'
  | 'order:read:own'
  | 'order:read:all'
  | 'order:read:released'
  | 'credit:read'
  | 'credit:decide'
  | 'account-review:read'
  | 'account-review:decide'
  | 'rejection-notice:issue'
  | 'client-file:read'
  | 'client-file:complete'
  | 'warehouse:picklist:read'
  | 'warehouse:pick'
  | 'warehouse:check:read'
  | 'warehouse:check'
  | 'warehouse:dispatch'
  | 'invoice:read'
  | 'invoice:generate'
  | 'invoice-exception:manage'
  | 'alert:warehouse-escalation'
  | 'report:read'
  | 'user:manage'
  | 'user-role:assign'
  | 'config:manage'
  | 'reference:manage'
  | 'audit:read';

export type UserStatus = 'ACTIVE' | 'DISABLED';

export interface UserRecord {
  id: string;
  email: string;
  displayName: string;
  status: UserStatus;
  roles: RoleCode[];
  lastLoginAt: string | null;
  jobTitle?: string;
  department?: string;
  branch?: string;
  phone?: string;
}

export interface UserPreferences {
  tableDensity: 'comfortable' | 'compact';
  defaultOrderPageSize: 8 | 15 | 25;
  defaultLandingRoute: '/' | '/orders' | '/clients' | '/notifications';
  confirmBeforeSubmit: boolean;
}

export type ClientLifecycleStatus = 'PROSPECT' | 'ACTIVE' | 'REJECTED';
export type ClientAccountStatus = 'GOOD_STANDING' | 'ON_HOLD';

export interface ClientAddress {
  id: string;
  line1: string;
  line2?: string;
  city: string;
  postcode: string;
  country: string;
  isDefault: boolean;
}

export interface Client {
  id: string;
  accountNumber: string | null;
  name: string;
  normalisedName: string;
  /** Which identifier Raglan will rely on is undecided (OD-14). */
  externalIdentifier: string | null;
  contactName: string;
  phone: string;
  email: string;
  lifecycleStatus: ClientLifecycleStatus;
  accountStatus: ClientAccountStatus;
  allocatedSalesmanId: string | null;
  addresses: ClientAddress[];
  createdAt: string;
  updatedAt: string;
}

export interface Product {
  id: string;
  code: string;
  name: string;
  unitOfMeasure: string;
  packSize: string;
  /** Placeholder price for the demonstration (OD-09). */
  listPrice: string | null;
  active: boolean;
  updatedAt: string;
}

export type ClientTypeAtSubmission = 'NEW' | 'EXISTING';
export type HoldState = 'NONE' | 'AWAITING_ACCOUNT_REVIEW' | 'HELD';
export type OrderSource = 'DIRECT' | 'MANUAL_FALLBACK';

export interface DeliveryDetails {
  line1: string;
  line2?: string;
  city: string;
  postcode: string;
  country: string;
}

export interface OrderItem {
  id: string;
  lineNo: number;
  productId: string;
  productCodeSnapshot: string;
  productNameSnapshot: string;
  unitOfMeasureSnapshot: string;
  quantity: number;
  unitPriceSnapshot: string | null;
}

export type OrderAllowedAction =
  | 'edit'
  | 'submit'
  | 'delete'
  | 'account-review'
  | 'credit-decision'
  | 'issue-rejection-notice'
  | 'complete-client-file'
  | 'pick'
  | 're-pick'
  | 'check'
  | 'dispatch'
  | 'generate-invoice';

export interface Order {
  id: string;
  reference: string | null; // Placeholder format, OD-20
  clientRequestId: string;
  createdByUserId: string;
  salesmanId: string;
  clientId: string | null;
  clientTypeAtSubmission: ClientTypeAtSubmission | null;
  status: OrderStatus;
  holdState: HoldState;
  holdReason: string | null;
  source: OrderSource;
  paperFormNumber?: string | null;
  delivery: DeliveryDetails;
  deliveryInstructions: string;
  notes: string;
  lines: OrderItem[];
  capturedAt: string;
  submittedAt: string | null;
  releasedAt: string | null;
  pickAttempt: number;
  failedCheckCount: number;
  version: number;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OrderSummaryView extends Order {
  statusDetail: OrderStatusDetail;
  clientName: string;
  clientLifecycleStatus: ClientLifecycleStatus | null;
  clientAccountNumber: string | null;
  salesmanName: string;
  allowedActions: OrderAllowedAction[];
  hasOpenInvoiceException: boolean;
  hasOpenRejectionNotice: boolean;
}

export interface OrderStatusHistoryEntry {
  id: string;
  orderId: string;
  fromStatus: OrderStatus | null;
  toStatus: OrderStatus;
  command: string;
  actorId: string;
  actorDisplayName: string;
  actorType: 'USER' | 'SYSTEM';
  occurredAt: string;
  correlationId: string;
  note?: string;
}

export type WorkflowTaskType =
  | 'ACCOUNT_REVIEW'
  | 'CREDIT_REVIEW'
  | 'CLIENT_FILE'
  | 'REJECTION_NOTICE'
  | 'PICK'
  | 'REPICK'
  | 'CHECK'
  | 'DISPATCH'
  | 'INVOICE_EXCEPTION';

export type WorkflowTaskStatus = 'OPEN' | 'IN_PROGRESS' | 'DONE' | 'CANCELLED';

export interface WorkflowTask {
  id: string;
  orderId: string;
  orderReference: string | null;
  type: WorkflowTaskType;
  status: WorkflowTaskStatus;
  requiredPermission: PermissionCode;
  createdAt: string;
  completedBy: string | null;
  completedAt: string | null;
  summary: string;
}

export type ReasonCodeCategory =
  | 'CREDIT_DECISION'
  | 'ACCOUNT_REVIEW'
  | 'CHECK_DISCREPANCY';

export interface ReasonCode {
  id: string;
  category: ReasonCodeCategory;
  code: string;
  label: string;
  active: boolean;
}

export interface CreditAssessment {
  id: string;
  orderId: string;
  clientId: string;
  decision: 'APPROVED' | 'REJECTED';
  reasonCode: string;
  reasonText: string;
  decidedByUserId: string;
  decidedByName: string;
  decidedAt: string;
}

export interface RejectionNoticeRecord {
  id: string;
  orderId: string;
  issuedByUserId: string;
  issuedByName: string;
  issuedAt: string;
  recipientSummary: string;
  standardText: string;
}

export interface AccountReviewDecision {
  id: string;
  decision: 'RELEASE' | 'HOLD';
  reasonCode: string;
  reasonText: string;
  decidedByUserId: string;
  decidedByName: string;
  decidedAt: string;
}

export interface AccountReview {
  id: string;
  orderId: string;
  flagReason: string;
  status: 'OPEN' | 'RELEASED' | 'HELD';
  openedAt: string;
  decisions: AccountReviewDecision[];
}

export interface ClientFileData {
  tradingName: string;
  premisesRegRef: string;
  primaryContactName: string;
  primaryContactEmail: string;
  primaryContactPhone: string;
  billingAddressLine1: string;
  billingCity: string;
  billingPostcode: string;
  accountReferenceNotes: string;
  verifiedChecklistConfirmed: boolean;
}

export interface ClientFile {
  id: string;
  clientId: string;
  status: 'IN_PROGRESS' | 'COMPLETE';
  prepopulatedFromOrderId: string;
  data: ClientFileData;
  completedByUserId: string | null;
  completedByName: string | null;
  completedAt: string | null;
  updatedAt: string;
}

export interface PickList {
  id: string;
  orderId: string;
  reference: string;
  generatedAt: string;
}

export interface WarehousePickLine {
  orderItemId: string;
  productCode: string;
  productName: string;
  orderedQty: number;
  quantityPicked: number;
  batchNo: string | null;
  expiryDate: string | null;
}

export interface WarehousePick {
  id: string;
  orderId: string;
  attempt: number;
  pickedByUserId: string;
  pickedByName: string;
  pickedAt: string;
  lines: WarehousePickLine[];
}

export interface WarehouseCheckLine {
  orderItemId: string;
  productCode: string;
  productName: string;
  expectedQty: number;
  actualQty: number;
  reasonCode?: string;
}

export interface WarehouseCheck {
  id: string;
  orderId: string;
  pickId: string;
  result: 'PASS' | 'FAIL';
  checkedByUserId: string;
  checkedByName: string;
  checkedAt: string;
  reasonCode?: string;
  reasonText?: string;
  lines: WarehouseCheckLine[];
}

export interface DispatchRecord {
  id: string;
  orderId: string;
  checkId: string;
  dispatchReference: string;
  dispatchedByUserId: string;
  dispatchedByName: string;
  dispatchedAt: string;
}

export type InvoiceDeliveryStatus = 'NOT_SENT' | 'PENDING' | 'SENT' | 'FAILED';

export interface InvoiceLine {
  orderItemId: string;
  productCode: string;
  description: string;
  quantity: number;
  unitPrice: string;
  lineNet: string;
}

export interface Invoice {
  id: string;
  orderId: string;
  orderReference: string;
  dispatchId: string;
  dispatchReference: string;
  invoiceNumber: string;
  generatedAt: string;
  currency: string;
  /** Sum of placeholder prices. */
  subtotal: string;
  /** Null until Raglan decides the tax treatment (OD-09). */
  taxTotal: string | null;
  total: string | null;
  billTo: {
    clientName: string;
    accountNumber: string | null;
    line1: string;
    city: string;
    postcode: string;
    country: string;
  };
  deliveryStatus: InvoiceDeliveryStatus;
  lines: InvoiceLine[];
}

export interface InvoiceAttempt {
  id: string;
  orderId: string;
  attemptNo: number;
  outcome: 'SUCCESS' | 'FAILURE';
  errorCode?: string;
  errorDetail?: string;
  attemptedByName: string;
  attemptedAt: string;
}

export interface AppNotification {
  id: string;
  orderId: string;
  orderReference: string | null;
  recipientRole: RoleCode | null;
  recipientUserId: string | null;
  type:
    | 'CREDIT_DECISION'
    | 'REJECTION_NOTICE'
    | 'CLIENT_FILE_REQUIRED'
    | 'WAREHOUSE_ESCALATION'
    | 'ACCOUNT_FLAGGED'
    | 'INVOICE_EXCEPTION'
    | 'ORDER_RELEASED'
    | 'ORDER_HELD'
    | 'CHECK_REQUIRED'
    | 'REPICK_REQUIRED'
    | 'DISPATCH_READY'
    | 'ORDER_DISPATCHED';
  title: string;
  message: string;
  createdAt: string;
  readAt: string | null;
}

export interface AuditLogEntry {
  id: number;
  eventId: string;
  entityType: 'ORDER' | 'CLIENT' | 'USER' | 'CONFIG';
  entityId: string;
  eventType: string;
  actorId: string;
  actorDisplayName: string;
  actorType: 'USER' | 'SYSTEM';
  previousState: string | null;
  newState: string | null;
  correlationId: string;
  metadata: Record<string, string | number | boolean | null>;
  occurredAt: string;
}

export interface SystemConfigSettings {
  'workflow.accountCheck.enabled': boolean;
  'warehouse.failedCheckAlertThreshold': number | null;
  'warehouse.segregationPickCheck': boolean;
  'warehouse.barcodeScanning': boolean;
  'invoice.deliveryMode': 'NONE' | 'EMAIL_PORT_NOT_CONFIGURED';
  'pricing.currency': string | null;
  'workflow.rejectionNotice.owner': 'SALES_ADMIN' | 'SALESMAN';
}

export interface ProblemDetailsError {
  type: string;
  title: string;
  status: number;
  code: string;
  detail: string;
  rule?: string;
  correlationId: string;
  errors?: Array<{ field: string; code: string; message: string }>;
}

export interface OrderDetailBundle {
  order: OrderSummaryView;
  client: Client | null;
  statusHistory: OrderStatusHistoryEntry[];
  tasks: WorkflowTask[];
  creditAssessment: CreditAssessment | null;
  rejectionNotice: RejectionNoticeRecord | null;
  accountReview: AccountReview | null;
  clientFile: ClientFile | null;
  pickList: PickList | null;
  picks: WarehousePick[];
  checks: WarehouseCheck[];
  dispatch: DispatchRecord | null;
  invoice: Invoice | null;
  invoiceAttempts: InvoiceAttempt[];
}
