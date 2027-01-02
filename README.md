# Raglan OMS prototype

An interactive demonstration of the proposed Raglan order management system. Every client, order, price and decision in it is made up. It has no backend, only a simulated sign-in and sends nothing.

## Run it

You need Node.js 22.12 or later.

```bash
npm install
npm run dev
```

Open http://localhost:3000. To run the production build instead: `npm run build`, then `npm run preview`, then open http://localhost:4173.

## Sign in

The login page lists ten demo accounts, at least one for each role. Choose one, or type its email with the password `RaglanDemo`. Nobody should enter a real password.

To change role without signing out, use the **Demo role** button at the top right.

The login and roles only show what each person would see. They protect nothing: the future API must check every permission itself.

**Demo controls**, in the black bar at the top, can reset the data, simulate an outage or open the guided scenarios. Your changes stay in this browser until you reset them.

## Show it to someone

Start with a guided scenario. It resets the data, switches roles and says what to do at each step.

| Scenario | What it shows |
| --- | --- |
| Existing client, start to finish | Order, pick, check, dispatch and mock invoice |
| New client, approved | Simulated approval, client file, then release |
| New client, rejected | Rejection reason and internal notices |
| Failed check and re-pick | A short pick goes back, then passes |
| Flagged account and hold | Sales Administration holds an order, then releases it |

[The review guide](docs/CLIENT_REVIEW.md) has the limits of the prototype and the questions for Raglan. [The decision register](docs/DECISION_REGISTER.md) lists the 25 open decisions.

## Check it

```bash
npm run typecheck
npm test                          # rules, forms, navigation, error states
npm run test:e2e                  # the ten journeys, accessibility, phone and tablet
npm run screenshots -- <folder>   # needs "npm run preview" running
```

The browser tests need Chromium once: `npx playwright install chromium`.

## Where things are

| Folder | Contents |
| --- | --- |
| `src/app` | Routes, layout, session, menus, roles and the decision register |
| `src/features` | One folder for each business area. Every page loads on demand |
| `src/components` | Shared interface parts |
| `src/services` | The contracts that pages call, and the one place that picks an implementation |
| `src/mock` | Demo data, mock services and guided scenarios |
| `src/types` | The proposed domain model |

Pages never import mock data, only `src/services`. For Stage 5, write adapters for the contracts in `src/services/contracts.ts` that call `/api/v1`, and swap them in `src/services/index.ts`. Mock services take the acting user as an argument; the real API must take that user from the session instead.
