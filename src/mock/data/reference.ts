import type { ReasonCode, SystemConfigSettings } from '@/src/types/domain';

/** Provisional reasons. Raglan has not supplied its own. */
export const seedReasonCodes: ReasonCode[] = [
  { id: 'rc-1', category: 'CREDIT_DECISION', outcome: 'APPROVED', code: 'CR-01', label: 'Approved', active: true },
  { id: 'rc-2', category: 'CREDIT_DECISION', outcome: 'REJECTED', code: 'CR-02', label: 'Declined', active: true },
  { id: 'rc-3', category: 'CREDIT_DECISION', outcome: 'REJECTED', code: 'CR-03', label: 'Application details unclear', active: true },
  { id: 'rc-4', category: 'ACCOUNT_REVIEW', outcome: 'HOLD', code: 'AR-01', label: 'More information needed', active: true },
  { id: 'rc-5', category: 'ACCOUNT_REVIEW', outcome: 'RELEASE', code: 'AR-02', label: 'Cleared after review', active: true },
  { id: 'rc-6', category: 'CHECK_DISCREPANCY', code: 'DC-01', label: 'Quantity below ordered', active: true },
  { id: 'rc-7', category: 'CHECK_DISCREPANCY', code: 'DC-02', label: 'Damaged packaging', active: true },
  { id: 'rc-8', category: 'CHECK_DISCREPANCY', code: 'DC-03', label: 'Wrong product or strength', active: true },
  { id: 'rc-9', category: 'CHECK_DISCREPANCY', code: 'SHORTAGE', label: 'Stock shortage', active: true },
  { id: 'rc-10', category: 'ORDER_CANCELLATION', code: 'OC-01', label: 'Client no longer needs it', active: true },
  { id: 'rc-11', category: 'ORDER_CANCELLATION', code: 'OC-02', label: 'Entered by mistake', active: true },
  { id: 'rc-12', category: 'ORDER_CANCELLATION', code: 'OC-03', label: 'Cannot be supplied', active: true },
];

/**
 * Starting settings. The architecture document defaults the account check to off and the
 * currency to unset; both are switched on here only so the screens can be shown. The escalation
 * threshold stays unset because Raglan has not decided it (OD-05).
 */
export const seedConfig: SystemConfigSettings = {
  'workflow.accountCheck.enabled': true,
  'warehouse.failedCheckAlertThreshold': null,
  'warehouse.segregationPickCheck': true,
  'warehouse.barcodeScanning': false,
  'invoice.deliveryMode': 'NONE',
  'pricing.currency': 'GBP',
  'workflow.rejectionNotice.owner': 'SALES_ADMIN',
};
