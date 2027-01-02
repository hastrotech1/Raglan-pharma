import { adminMock } from '@/src/mock/services/admin.mock';
import { authMock } from '@/src/mock/services/auth.mock';
import { clientFilesMock } from '@/src/mock/services/client-files.mock';
import { clientsMock } from '@/src/mock/services/clients.mock';
import { creditMock } from '@/src/mock/services/credit.mock';
import { invoicesMock } from '@/src/mock/services/invoices.mock';
import { notificationsMock } from '@/src/mock/services/notifications.mock';
import { ordersMock } from '@/src/mock/services/orders.mock';
import { reportsMock } from '@/src/mock/services/reports.mock';
import { salesAdminMock } from '@/src/mock/services/sales-admin.mock';
import { warehouseMock } from '@/src/mock/services/warehouse.mock';
import { asRemote } from '@/src/mock/store/network';
import type {
  AdminService,
  ClientFileService,
  ClientService,
  CreditService,
  DemoSessionService,
  InvoiceService,
  NotificationService,
  OrderService,
  ReportService,
  SalesAdminService,
  WarehouseService,
} from '@/src/services/contracts';

/**
 * The one place that chooses an implementation. For Stage 5, write HTTP adapters for the same
 * contracts (calling /api/v1) and swap them in here. Feature code stays as it is.
 */
export const sessionService: DemoSessionService = {
  ...asRemote(authMock),
  // Not a request: it must return its stop function at once, not a promise.
  onChangedElsewhere: authMock.onChangedElsewhere,
};
export const orderService: OrderService = asRemote(ordersMock);
export const clientService: ClientService = asRemote(clientsMock);
export const salesAdminService: SalesAdminService = asRemote(salesAdminMock);
export const creditService: CreditService = asRemote(creditMock);
export const clientFileService: ClientFileService = asRemote(clientFilesMock);
export const warehouseService: WarehouseService = asRemote(warehouseMock);
export const invoiceService: InvoiceService = asRemote(invoicesMock);
export const adminService: AdminService = asRemote(adminMock);
export const notificationService: NotificationService = asRemote(notificationsMock);
export const reportService: ReportService = asRemote(reportsMock);
