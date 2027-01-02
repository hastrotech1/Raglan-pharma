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
import { seedUsers } from '@/src/mock/data/users';
import { asRemote } from '@/src/mock/store/network';
import { createAppwriteServices } from '@/src/services/appwrite';
import { appwriteConfig } from '@/src/services/appwrite/config';
import type {
  AdminService,
  ClientFileService,
  ClientService,
  CreditService,
  EmailLinks,
  SessionService,
  InvoiceService,
  NotificationService,
  OrderService,
  ReportService,
  SalesAdminService,
  WarehouseService,
} from '@/src/services/contracts';
import type { UserRecord } from '@/src/types/domain';

interface Services {
  /** Null where no email is sent. */
  emailLinks: EmailLinks | null;
  session: SessionService;
  orders: OrderService;
  clients: ClientService;
  salesAdmin: SalesAdminService;
  credit: CreditService;
  clientFiles: ClientFileService;
  warehouse: WarehouseService;
  invoices: InvoiceService;
  admin: AdminService;
  notifications: NotificationService;
  reports: ReportService;
}

const createBuiltInServices = (): Services => ({
  emailLinks: null,
  session: {
    ...asRemote(authMock),
    // Not a request: it must return its stop function at once, not a promise.
    onChangedElsewhere: authMock.onChangedElsewhere,
  },
  orders: asRemote(ordersMock),
  clients: asRemote(clientsMock),
  salesAdmin: asRemote(salesAdminMock),
  credit: asRemote(creditMock),
  clientFiles: asRemote(clientFilesMock),
  warehouse: asRemote(warehouseMock),
  invoices: asRemote(invoicesMock),
  admin: asRemote(adminMock),
  notifications: asRemote(notificationsMock),
  reports: asRemote(reportsMock),
});

/** True when people sign in for real and share their data through Appwrite. */
export const isShared = appwriteConfig !== null;

/** The fictional accounts that setup creates, so that a reviewer can pick an email and type only the password. */
export const startingAccounts: UserRecord[] = seedUsers;

/** The one place that chooses an implementation. Feature code is the same for both. */
const services: Services = appwriteConfig ? createAppwriteServices(appwriteConfig) : createBuiltInServices();

export const emailLinks = services.emailLinks;
export const sessionService = services.session;
export const orderService = services.orders;
export const clientService = services.clients;
export const salesAdminService = services.salesAdmin;
export const creditService = services.credit;
export const clientFileService = services.clientFiles;
export const warehouseService = services.warehouse;
export const invoiceService = services.invoices;
export const adminService = services.admin;
export const notificationService = services.notifications;
export const reportService = services.reports;
