import type { ReasonCode, SystemConfigSettings } from '@/src/types/domain';

/** Placeholder reasons. Raglan has not supplied real ones, so every label says so. */
export const seedReasonCodes: ReasonCode[] = [
  { id: 'rc-1', category: 'CREDIT_DECISION', code: 'CR-01', label: 'Illustrative: approved', active: true },
  { id: 'rc-2', category: 'CREDIT_DECISION', code: 'CR-02', label: 'Illustrative: declined', active: true },
  { id: 'rc-3', category: 'CREDIT_DECISION', code: 'CR-03', label: 'Illustrative: application details unclear', active: true },
  { id: 'rc-4', category: 'ACCOUNT_REVIEW', code: 'AR-01', label: 'Illustrative: more information needed', active: true },
  { id: 'rc-5', category: 'ACCOUNT_REVIEW', code: 'AR-02', label: 'Illustrative: cleared after review', active: true },
  { id: 'rc-6', category: 'CHECK_DISCREPANCY', code: 'DC-01', label: 'Quantity below ordered', active: true },
  { id: 'rc-7', category: 'CHECK_DISCREPANCY', code: 'DC-02', label: 'Damaged packaging', active: true },
  { id: 'rc-8', category: 'CHECK_DISCREPANCY', code: 'DC-03', label: 'Wrong product or strength', active: true },
  { id: 'rc-9', category: 'CHECK_DISCREPANCY', code: 'SHORTAGE', label: 'Stock shortage (handling undecided, OD-12)', active: true },
];

/**
 * Demonstration settings. The architecture document defaults the account check to off and the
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
