import type { AccountReview, ClientFile, CreditAssessment } from '@/src/types/domain';

export const seedCreditAssessments: CreditAssessment[] = [
  {
    id: 'ca-124',
    orderId: 'ord-124',
    clientId: 'c-201',
    decision: 'APPROVED',
    reasonCode: 'CR-01',
    reasonText: 'Illustrative reason: application approved in this demonstration.',
    decidedByUserId: 'u-credit-1',
    decidedByName: 'Marcus Patel',
    decidedAt: '2026-12-13T16:00:00Z',
  },
  {
    id: 'ca-126',
    orderId: 'ord-126',
    clientId: 'c-203',
    decision: 'REJECTED',
    reasonCode: 'CR-02',
    reasonText: 'Illustrative reason: application declined in this demonstration.',
    decidedByUserId: 'u-credit-1',
    decidedByName: 'Marcus Patel',
    decidedAt: '2026-12-13T11:20:00Z',
  },
];

export const seedAccountReviews: AccountReview[] = [
  {
    id: 'ar-127',
    orderId: 'ord-127',
    flagReason: 'Illustrative account flag on this demo client (OD-04).',
    status: 'OPEN',
    openedAt: '2026-12-14T08:18:00Z',
    decisions: [],
  },
  {
    id: 'ar-128',
    orderId: 'ord-128',
    flagReason: 'Illustrative account flag on this demo client (OD-04).',
    status: 'HELD',
    openedAt: '2026-12-10T10:05:00Z',
    decisions: [
      {
        id: 'ard-128-1',
        decision: 'HOLD',
        reasonCode: 'AR-01',
        reasonText: 'Illustrative reason: held while Sales Administration asks for more information.',
        decidedByUserId: 'u-admin-1',
        decidedByName: 'Claire Hughes',
        decidedAt: '2026-12-10T11:30:00Z',
      },
    ],
  },
];

export const seedClientFiles: ClientFile[] = [
  {
    id: 'cf-201',
    clientId: 'c-201',
    status: 'IN_PROGRESS',
    prepopulatedFromOrderId: 'ord-124',
    data: {
      tradingName: 'Wrenhollow Clinic Pharmacy (Demo)',
      premisesRegRef: 'DEMO-REF-20901',
      primaryContactName: 'Sarah Specimen',
      primaryContactEmail: 'orders@wrenhollow.example',
      primaryContactPhone: '01632 960190',
      billingAddressLine1: '3 Specimen Court',
      billingCity: 'Demoham',
      billingPostcode: 'ZZ20 4AB',
      accountReferenceNotes: 'Pre-populated from DEMO-0024. Awaiting Sales Ledger verification.',
      verifiedChecklistConfirmed: false,
    },
    completedByUserId: null,
    completedByName: null,
    completedAt: null,
    updatedAt: '2026-12-13T16:00:00Z',
  },
];
