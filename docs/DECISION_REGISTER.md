# Decision register

These 25 questions are open. The middle column says what the system does until Raglan answers. **None of it is an agreed rule.**

OD-01 and OD-02 come from section 14 of the architecture document. The v0.2 directive lists OD-03 to OD-25. "Suggested owner" is a proposal too.

The app shows the same register under **Guide**. The source is `src/app/config/decisions.ts`, and a test fails if this page falls behind it.

| ID | Question for Raglan | What the system does meanwhile | Suggested owner |
| --- | --- | --- | --- |
| OD-01 | **Measures and baselines.** What are the definitions and baseline values of the performance measures? | Reports show values measured from the orders in the system, with no targets. | Operations |
| OD-02 | **Mandatory order fields.** Which details must every order have before it can be submitted? | Client, first address line, postcode and at least one product. | Sales Administration |
| OD-03 | **Rejected-client communication.** Who tells a rejected client, how, and in what words? | Sales Administration records a notice and the salesman is told in the app. Nothing is sent. | Sales, Credit Control |
| OD-04 | **Existing-account checks.** Which checks apply to existing clients, and what should stop an order? | A flag on a client sends its orders to review. No criteria are set. | Credit Control |
| OD-05 | **Failed-check escalation threshold.** How many failed checks should alert a manager? | No threshold is set, so no alert is raised. Failed checks are only counted. | Warehouse manager |
| OD-06 | **Barcode scanning.** Is barcode scanning needed in the first release? | Off. Quantities are typed. | Warehouse manager, sponsor |
| OD-07 | **Electronic invoice delivery.** Do clients accept electronic invoices, and what is the paper fallback? | Invoices can be viewed and printed. None is delivered. | Sales Ledger |
| OD-08 | **Records and retention.** What must be kept, for how long, and how must tampering be shown? | Nothing is purged. Data lives in Appwrite, or only in the browser when that is not connected. | Compliance |
| OD-09 | **Pricing, currency and tax.** Where do prices come from, in which currency, and how is tax treated? | Prices and the pound sign are provisional. No tax or payable total is worked out. | Finance |
| OD-10 | **Held-order exit rules.** How does a held order leave hold, and may Sales Administration reject it? | A held order stays held until someone releases it. It cannot be rejected here. | Sales Administration, Credit Control |
| OD-11 | **Status after a failed check.** Does a failed check return the order to Released, or keep it at Picked? | The order returns to Released with a re-pick task. | Warehouse manager |
| OD-12 | **Shortage handling.** What happens when stock cannot fill an order? | The picker can send what there is. The rest becomes a back order, released when stock is recorded. | Warehouse manager |
| OD-13 | **Repeat and rejected applicants.** Can a rejected client reapply, and what becomes of their second order? | Each order is assessed on its own. A rejected client stays a prospect. | Credit Control |
| OD-14 | **Client identification.** Which identifier proves that two records are the same client? | Staff choose the client. Similar names and postcodes raise a warning. | Sales Ledger |
| OD-15 | **Salesman allocations.** Who decides and maintains which salesman looks after which client? | Sales Administration or a Manager assigns clients. The new salesman also sees their submitted orders. | Sales manager |
| OD-16 | **Batch and expiry tracking.** Must batch numbers and expiry dates be captured at picking? | Picking does not ask for batch numbers or expiry dates. | Compliance, Warehouse |
| OD-17 | **Amendments and cancellations.** Can a submitted order be changed or cancelled, by whom, and until when? | The salesman or Sales Administration can change or cancel an order until picking starts. A Manager can cancel. | Sales Administration |
| OD-18 | **Picker and checker separation.** Must the person who checks an order differ from the person who picked it? | Nobody can check their own pick. | Warehouse manager, Compliance |
| OD-19 | **Sessions, devices and outages.** What are the timeout, device and outage procedures? | Not shown. Sales Administration can enter a paper order for a salesman. | IT, Compliance |
| OD-20 | **Number formats.** What format should order, pick list and invoice numbers have, and may gaps occur? | Provisional numbers that start with ORD, PL, DSP, INV and ACC. | Finance |
| OD-21 | **Escalation recipients.** Who should receive a warehouse escalation? | The Manager role, if a threshold is ever set. | Warehouse manager |
| OD-22 | **Hosting and recovery.** Where will the system run, and how fast must it recover? | This version runs on Appwrite Cloud in Frankfurt, or only in the browser when that is not connected. There is no recovery plan. | IT |
| OD-23 | **Master-data sources.** Which system owns product and client records, and how do they get here? | Products and clients are built in. | Sales Ledger, IT |
| OD-24 | **Client-file documents.** Which documents make a client file complete, and must they be uploaded? | Documents can be added, but none is required. One confirmation box marks the file complete. | Sales Ledger, Compliance |
| OD-25 | **Offline order capture.** Must salesmen be able to capture orders with no connection in the first release? | Not built. A connection is assumed. | Sales, IT |
