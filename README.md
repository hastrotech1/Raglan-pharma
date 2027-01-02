# Raglan OMS

The proposed Raglan order management system, built frontend first. Every client, order and price is fictional, and nothing is sent. It runs in one of two ways:

- **Built-in data**, the default: no server, and each browser has its own copy. The sections below describe this.
- **Shared data on Appwrite**: people sign in with a password and see each other's changes live. See [Shared data on Appwrite](docs/APPWRITE.md).

## Run it

You need Node.js 22.12 or later.

```bash
npm install
npm run dev
```

Open http://localhost:3000. To run the production build instead: `npm run build`, then `npm run preview`, then open http://localhost:4173.

## Sign in

The login page has ten accounts, at least one for each role. Open **Browse directory** and choose one, or type its email with the password `RaglanOMS`. Nobody should enter a real password. **Forgot password?** resets one account's password, and **Profile** changes it.

To change role without signing out, use the **Role** button at the top right.

The login and roles only show what each person would see. With built-in data they protect nothing. With Appwrite, the server checks every permission itself.

Changes stay in this browser. To put everything back to the start, open **Preferences** and choose **Reset data**.

## Guides

Each dashboard has a **My guide** menu with tasks for that role. Choose one and a bar at the top shows each step. Guides work on the live records, and never switch role or reset anything. Edit them in `src/app/config/guides.ts`.

[The review guide](docs/CLIENT_REVIEW.md) has the current limits and the questions for Raglan. [The decision register](docs/DECISION_REGISTER.md) lists the 25 open decisions.

## Check it

```bash
npm run typecheck
npm test                          # rules, forms, navigation, error states
npm run test:live                 # order journeys on Appwrite, see docs/APPWRITE.md
npm run test:e2e                  # the ten journeys, accessibility, phone and tablet
npm run screenshots -- <folder>   # needs "npm run preview" running
```

The browser tests need Chromium once: `npx playwright install chromium`.

## Where things are

| Folder | Contents |
| --- | --- |
| `src/app` | Routes, layout, session, menus, roles, guides and the decision register |
| `src/features` | One folder for each business area. Every page loads on demand |
| `src/components` | Shared interface parts |
| `src/services` | The contracts that pages call, and the one place that picks an implementation |
| `src/mock` | Built-in data and the services that stand in for the API |
| `appwrite` | The server function, the tables and the setup script for shared data |
| `src/types` | The proposed domain model |

Pages never import mock data, only `src/services`. For Stage 5, write adapters for the contracts in `src/services/contracts.ts` that call `/api/v1`, and swap them in `src/services/index.ts`. `src/services/appwrite` is one such set of adapters. Mock services take the acting user as an argument; a server must take that user from the session instead, as `appwrite/server.ts` does.
