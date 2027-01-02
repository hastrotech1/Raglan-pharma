/**
 * Open business decisions (architecture document section 14, plus OD-24 and OD-25 from the v0.2
 * directive). `currentBehaviour` says what the system does meanwhile. None of these is a rule.
 */
interface Decision {
  topic: string;
  /** The question for Raglan. */
  question: string;
  currentBehaviour: string;
  owner: string;
}

export const DECISION_BY_ID = {
  'OD-01': {
    topic: 'Measures and baselines',
    question: 'What are the definitions and baseline values of the performance measures?',
    currentBehaviour: 'Reports show values measured from the orders in the system, with no targets.',
    owner: 'Operations',
  },
  'OD-02': {
    topic: 'Mandatory order fields',
    question: 'Which details must every order have before it can be submitted?',
    currentBehaviour: 'Client, first address line, postcode and at least one product.',
    owner: 'Sales Administration',
  },
  'OD-03': {
    topic: 'Rejected-client communication',
    question: 'Who tells a rejected client, how, and in what words?',
    currentBehaviour: 'Sales Administration records a notice and the salesman is told in the app. Nothing is sent.',
    owner: 'Sales, Credit Control',
  },
  'OD-04': {
    topic: 'Existing-account checks',
    question: 'Which checks apply to existing clients, and what should stop an order?',
    currentBehaviour: 'A flag on a client sends its orders to review. No criteria are set.',
    owner: 'Credit Control',
  },
  'OD-05': {
    topic: 'Failed-check escalation threshold',
    question: 'How many failed checks should alert a manager?',
    currentBehaviour: 'No threshold is set, so no alert is raised. Failed checks are only counted.',
    owner: 'Warehouse manager',
  },
  'OD-06': {
    topic: 'Barcode scanning',
    question: 'Is barcode scanning needed in the first release?',
    currentBehaviour: 'Off. Quantities are typed.',
    owner: 'Warehouse manager, sponsor',
  },
  'OD-07': {
    topic: 'Electronic invoice delivery',
    question: 'Do clients accept electronic invoices, and what is the paper fallback?',
    currentBehaviour: 'Invoices can be viewed and printed. None is delivered.',
    owner: 'Sales Ledger',
  },
  'OD-08': {
    topic: 'Records and retention',
    question: 'What must be kept, for how long, and how must tampering be shown?',
    currentBehaviour: 'Nothing is purged. Data lives in Appwrite, or only in the browser when that is not connected.',
    owner: 'Compliance',
  },
  'OD-09': {
    topic: 'Pricing, currency and tax',
    question: 'Where do prices come from, in which currency, and how is tax treated?',
    currentBehaviour: 'Prices and the pound sign are provisional. No tax or payable total is worked out.',
    owner: 'Finance',
  },
  'OD-10': {
    topic: 'Held-order exit rules',
    question: 'How does a held order leave hold, and may Sales Administration reject it?',
    currentBehaviour: 'A held order stays held until someone releases it. It cannot be rejected here.',
    owner: 'Sales Administration, Credit Control',
  },
  'OD-11': {
    topic: 'Status after a failed check',
    question: 'Does a failed check return the order to Released, or keep it at Picked?',
    currentBehaviour: 'The order returns to Released with a re-pick task.',
    owner: 'Warehouse manager',
  },
  'OD-12': {
    topic: 'Shortage handling',
    question: 'What happens when stock cannot fill an order?',
    currentBehaviour: 'The picker can send what there is. The rest becomes a back order, released when stock is recorded.',
    owner: 'Warehouse manager',
  },
  'OD-13': {
    topic: 'Repeat and rejected applicants',
    question: 'Can a rejected client reapply, and what becomes of their second order?',
    currentBehaviour: 'Each order is assessed on its own. A rejected client stays a prospect.',
    owner: 'Credit Control',
  },
  'OD-14': {
    topic: 'Client identification',
    question: 'Which identifier proves that two records are the same client?',
    currentBehaviour: 'Staff choose the client. Similar names and postcodes raise a warning.',
    owner: 'Sales Ledger',
  },
  'OD-15': {
    topic: 'Salesman allocations',
    question: 'Who decides and maintains which salesman looks after which client?',
    currentBehaviour: 'Sales Administration or a Manager assigns clients. The new salesman also sees their submitted orders.',
    owner: 'Sales manager',
  },
  'OD-16': {
    topic: 'Batch and expiry tracking',
    question: 'Must batch numbers and expiry dates be captured at picking?',
    currentBehaviour: 'Picking does not ask for batch numbers or expiry dates.',
    owner: 'Compliance, Warehouse',
  },
  'OD-17': {
    topic: 'Amendments and cancellations',
    question: 'Can a submitted order be changed or cancelled, by whom, and until when?',
    currentBehaviour: 'The salesman or Sales Administration can change or cancel an order until picking starts. A Manager can cancel.',
    owner: 'Sales Administration',
  },
  'OD-18': {
    topic: 'Picker and checker separation',
    question: 'Must the person who checks an order differ from the person who picked it?',
    currentBehaviour: 'Nobody can check their own pick.',
    owner: 'Warehouse manager, Compliance',
  },
  'OD-19': {
    topic: 'Sessions, devices and outages',
    question: 'What are the timeout, device and outage procedures?',
    currentBehaviour: 'Not shown. Sales Administration can enter a paper order for a salesman.',
    owner: 'IT, Compliance',
  },
  'OD-20': {
    topic: 'Number formats',
    question: 'What format should order, pick list and invoice numbers have, and may gaps occur?',
    currentBehaviour: 'Provisional numbers that start with ORD, PL, DSP, INV and ACC.',
    owner: 'Finance',
  },
  'OD-21': {
    topic: 'Escalation recipients',
    question: 'Who should receive a warehouse escalation?',
    currentBehaviour: 'The Manager role, if a threshold is ever set.',
    owner: 'Warehouse manager',
  },
  'OD-22': {
    topic: 'Hosting and recovery',
    question: 'Where will the system run, and how fast must it recover?',
    currentBehaviour: 'This version runs on Appwrite Cloud in Frankfurt, or only in the browser when that is not connected. There is no recovery plan.',
    owner: 'IT',
  },
  'OD-23': {
    topic: 'Master-data sources',
    question: 'Which system owns product and client records, and how do they get here?',
    currentBehaviour: 'Products and clients are built in.',
    owner: 'Sales Ledger, IT',
  },
  'OD-24': {
    topic: 'Client-file documents',
    question: 'Which documents make a client file complete, and must they be uploaded?',
    currentBehaviour: 'Documents can be added, but none is required. One confirmation box marks the file complete.',
    owner: 'Sales Ledger, Compliance',
  },
  'OD-25': {
    topic: 'Offline order capture',
    question: 'Must salesmen be able to capture orders with no connection in the first release?',
    currentBehaviour: 'Not built. A connection is assumed.',
    owner: 'Sales, IT',
  },
} satisfies Record<string, Decision>;

export type DecisionId = keyof typeof DECISION_BY_ID;

export const DECISIONS: Array<Decision & { id: DecisionId }> = (Object.keys(DECISION_BY_ID) as DecisionId[]).map((id) => ({
  id,
  ...DECISION_BY_ID[id],
}));
