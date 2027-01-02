# Shared data on Appwrite

Without this, each browser has its own built-in data. With it, everyone signs in with an email and password, works on the same orders, and sees each other's changes within a second or so, without reloading.

It is for demonstrations with fictional data. Do not enter real customers, patients, prices or passwords that anyone uses elsewhere.

## Set it up

You need Node.js 22.12 or later, and an Appwrite Cloud project.

1. In the Appwrite console, open the project, choose **API keys**, and create one. If it offers an expiry, choose the shortest. Give it these permissions and no others:

   | Group | Permissions |
   | --- | --- |
   | Auth | `users.read`, `users.write` |
   | Database | `databases.read`, `databases.write`, `tables.read`, `tables.write`, `rows.read`, `rows.write` |
   | Storage | `buckets.read`, `buckets.write`, `files.read`, `files.write` |
   | Functions | `functions.read`, `functions.write` |
   | Project | `platforms.write`. If it is not listed, go on without it: setup then says which websites to add by hand |

2. Copy `.env.example` to `.env.appwrite` and fill it in. Git ignores that file. Never put the key in a chat, a commit or Vercel: it can read and change everything in the project.
3. Run `npm install`, then `npm run appwrite:setup`. It ends by asking one question as a manager, and says what it found.
4. Delete the key in the console. The app does not use it.
5. In Vercel, open the project, then **Settings**, **Environment Variables**. Add `VITE_APPWRITE_ENDPOINT` and `VITE_APPWRITE_PROJECT_ID`, then redeploy. Without them the site keeps its built-in data, so removing them takes you back.

To try it on your own machine first, run `npm run dev:shared` and open http://localhost:3000.

Setup is safe to run again, with a new key. It updates the server function to the current code, and keeps the data, the accounts and their passwords. To give the ten starting accounts the password in `.env.appwrite` again, run `npm run appwrite:setup -- --passwords`.

## During a demonstration

- **Sign in** with an email from **Browse directory** and the shared password. To act as two people at once, use two browsers, or a normal and a private window.
- **New people** are added in **Administration**. Then use **Give temporary password** in their **Actions** menu, and hand it over yourself. No email is sent.
- **Reset data** is in **Preferences**, for the System Administrator only. It clears everyone's orders and client changes, and keeps the users.

## How it works

```text
browser ── sign in ──────────────► Appwrite Auth
browser ── action ───────────────► oms-api function ── transaction ──► tables
browser ◄─ "something changed" ─── Appwrite Realtime ◄── signal table
```

- Browsers cannot read or write any table, except one that holds the latest revision number. Everything goes through the `oms-api` function.
- The function takes the person from their Appwrite session, never from the request, and checks their permissions itself. It runs the same rules as the built-in services in `src/mock/services`.
- Each save is one transaction that also claims the next revision number. If two people save at once, the second runs again on the new data, and may then be refused, such as when both pick the same order.
- Each record is stored whole as JSON, with a few fields copied out to search by. That suits a demonstration. It is not a design for the real system, which the decision register leaves open.

`appwrite/` holds the server code. `src/services/appwrite/` holds the browser's side.

## Limits

- **Reloading can sign you out.** The session is in a cookie from Appwrite's domain. Safari and private windows usually block such cookies, and the session then lasts only until the page reloads. The app never keeps it in browser storage. To fix this, give Appwrite a custom domain under the same domain as the app.
- **Free projects pause after a week without use.** Open the project in the console the day before a demonstration.
- **The first request after a quiet spell is slower,** by a second or two, while Appwrite starts the function.
- **Everyone shares one password** until they change it, so anyone who has it can sign in as anyone.
- Appwrite lets anyone who finds the project ID register an account. Without a user record in the app, that account can see and do nothing.
- Password reset by email is off. There are no backups.

## When something is wrong

| What you see | What to do |
| --- | --- |
| "The system did not respond" on every sign-in | Appwrite does not know this website. Add its address to `APP_HOSTS` and run setup again, or add it in the console as a web platform |
| The same, and it worked last week | The project may be paused. Restore it in the console |
| Setup says a permission is missing | Create a new key with every permission above |
| "Reference" and eight characters in an error | In the console, open **Functions**, **oms-api**, **Executions**, and search the error logs for it |
| Changes appear only after a reload | The network blocks WebSockets. Try another network |

## Check it

`npm test` covers the server rules with a stand-in database. To run the order journeys against a real project, set `LIVE_URL` to the app's address and `DEMO_PASSWORD`, then run `npm run test:live`. It creates orders, so reset the data afterwards.
