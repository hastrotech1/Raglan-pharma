# Client review guide

For the person showing the system to Raglan. The [README](../README.md) says how to run it.

## Before the session

- Decide whether to show it on built-in data, or on [shared data](APPWRITE.md) so that several people can work on the same orders at once.
- Reset the data from **Preferences**. On shared data, sign in as the System Administrator first.
- Say at the start that nothing is real and that no rule on screen is agreed unless Raglan confirms it.
- Look for "Subject to Raglan approval". It marks each place where the system stands in for an open decision.

## Known limitations

**Not in this stage**

- On built-in data there is no server or real sign-in. Data lives in one browser, and anyone can switch to any role.
- On shared data, sign-in and permissions are real, but everyone starts with the same password. It is a demonstration on Appwrite Cloud, not the agreed production system.
- No email, courier, accounting or stock connection.
- No offline order capture (OD-25), barcode scanning (OD-06), or batch and expiry capture (OD-16).

**Simplified**

- Invoices are produced by hand so that the step can be seen. The proposed system would do it at dispatch.
- Invoices show a subtotal of placeholder prices, with no tax or total (OD-09).
- A flag on one client stands in for all existing-account checks (OD-04).
- Stock is a single count for each product. Ordering more than is free gives a warning, and the picker can back-order the shortage (OD-12).
- No client document is required (OD-24). On built-in data they are kept only in the browser where they were added.
- Submitted orders can be changed or cancelled until picking starts (OD-17). A cancelled order is stored as Rejected, because the BRD fixes nine statuses.
- No email is sent. On built-in data, password reset codes appear on screen. On shared data, an administrator gives out a temporary password.
- On built-in data the clock starts on 14 December 2026 and moves forward with each action, so every run looks the same. Shared data uses the real time.

**Not yet tested**

- Automated accessibility checks pass, but nobody has used it with a screen reader. They cannot prove WCAG 2.2 AA.
- Tests run in Chromium only. Try Safari on an iPhone before showing it on one.

## Questions for Raglan

Ask the person who does the job, while they look at their own screen. Every open decision is in the [register](DECISION_REGISTER.md). These matter most, because the answers change the workflow or the database.

**Salesmen and Sales Administration**

1. What must every order have before you can submit it? (OD-02)
2. After submitting, how often do you need to change or cancel an order, and who agrees to it? (OD-17)
3. How often do you have no signal at a client? What do you do then? (OD-25)
4. When an order is on hold, what ends the hold? Can it be rejected from there? (OD-10)

**Credit Control and Sales Ledger**

5. What makes you stop an order from an existing client today? (OD-04)
6. If a new client sends a second order while the first waits, what happens to it? (OD-13)
7. What must be in a client file before you call it complete? (OD-24)
8. How do you tell that two records are the same pharmacy? (OD-14)
9. Where do prices come from, and how is tax worked out? (OD-09)

**Warehouse**

10. After a failed check, does the order go back to Released, or stay at Picked? (OD-11)
11. What do you do when there is not enough stock? (OD-12)
12. Do you record batch numbers and expiry dates? At which step? (OD-16)
13. Can a supervisor ever check their own pick, such as on a short shift? (OD-18)
14. After how many failed checks should someone be told, and who? (OD-05, OD-21)

**Managers and compliance**

15. Which three numbers would you look at every morning? (OD-01)
16. Who tells a rejected client, and in what words? (OD-03)
17. What records must you keep, and for how long? (OD-08)

**Everyone**

18. What did you expect to find on your screen that is not there?
19. Which step here is slower than what you do now?

## Recording answers

Write down who answered, the date and their exact words beside the decision's ID. An answer from one person is feedback. It becomes a rule only when Raglan's owner for that decision confirms it.
