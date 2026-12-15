import {
  mockAdminService,
  mockClientFileService,
  mockClientService,
  mockCreditService,
  mockInvoiceService,
  mockNotificationService,
  mockOrderService,
  mockSalesAdminService,
  mockWarehouseService,
  resetDemoDatabase,
} from '@/src/mock/services/mockApi';

// Future Stage 5 integration: swap these mock adapters for NestJS /api/v1 HTTP clients
// without changing feature components.
export const orderService = mockOrderService;
export const clientService = mockClientService;
export const salesAdminService = mockSalesAdminService;
export const creditService = mockCreditService;
export const clientFileService = mockClientFileService;
export const warehouseService = mockWarehouseService;
export const invoiceService = mockInvoiceService;
export const adminService = mockAdminService;
export const notificationService = mockNotificationService;
export { resetDemoDatabase };
