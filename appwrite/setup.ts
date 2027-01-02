import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Account, Client, Functions, Permission, Project, ProjectKeyScopes, Role, Runtime, Storage, TablesDB, Users } from 'node-appwrite';
import { InputFile } from 'node-appwrite/file';
import { createSeedState } from '@/src/mock/data';
import { syncAccount } from './accounts';
import { BUCKET_ID, DATABASE_ID, FUNCTION_ID, TABLE_DEFINITIONS } from './schema';
import { Store } from './store';

/**
 * Prepares an Appwrite project: tables, document storage, the server function, allowed websites,
 * sign-in accounts and starting data. Safe to run again: it keeps existing data, and only replaces
 * the function with the current code.
 */

const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;
const FUNCTION_SCOPES = [ProjectKeyScopes.RowsRead, ProjectKeyScopes.RowsWrite, ProjectKeyScopes.UsersRead, ProjectKeyScopes.UsersWrite, ProjectKeyScopes.FilesRead, ProjectKeyScopes.FilesWrite];

function setting(name: string, help: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is not set. Add it to .env.appwrite. ${help}`);
  return value;
}

const endpoint = setting('VITE_APPWRITE_ENDPOINT', 'Copy it from your project\'s Settings page in the Appwrite console.');
const projectId = setting('VITE_APPWRITE_PROJECT_ID', 'Copy it from your project\'s Settings page in the Appwrite console.');
const key = setting('APPWRITE_API_KEY', 'Create one in the Appwrite console. See docs/APPWRITE.md.');
const password = setting('DEMO_PASSWORD', 'Choose the password that the ten starting accounts will share, 8 characters or more.');
if (password.length < 8) throw new Error('DEMO_PASSWORD needs 8 characters or more.');
const resetPasswords = process.argv.includes('--passwords');

const client = new Client().setEndpoint(endpoint).setProject(projectId).setKey(key);
const tables = new TablesDB(client);
const storage = new Storage(client);
const functions = new Functions(client);
const users = new Users(client);
const project = new Project(client);

const step = (text: string) => console.log(`  ${text}`);
const codeOf = (error: unknown) => (typeof error === 'object' && error !== null && 'code' in error ? error.code : undefined);

/** True if it exists. */
async function exists(find: Promise<unknown>): Promise<boolean> {
  try {
    await find;
    return true;
  } catch (error) {
    if (codeOf(error) === 404) return false;
    throw error;
  }
}

async function createTables(): Promise<void> {
  if (!(await exists(tables.get({ databaseId: DATABASE_ID })))) await tables.create({ databaseId: DATABASE_ID, name: 'Raglan OMS' });
  let created = 0;
  for (const table of TABLE_DEFINITIONS) {
    if (await exists(tables.getTable({ databaseId: DATABASE_ID, tableId: table.id }))) continue;
    await tables.createTable({
      databaseId: DATABASE_ID,
      tableId: table.id,
      name: table.name,
      permissions: table.isPublic ? [Permission.read(Role.any())] : [],
      columns: table.columns,
      indexes: table.indexes,
    });
    created += 1;
  }
  step(`Tables ready (${created} created, ${TABLE_DEFINITIONS.length - created} already there)`);
}

async function createBucket(): Promise<void> {
  if (await exists(storage.getBucket({ bucketId: BUCKET_ID }))) return step('Document storage ready');
  await storage.createBucket({ bucketId: BUCKET_ID, name: 'Client documents', permissions: [], maximumFileSize: MAX_DOCUMENT_BYTES, allowedFileExtensions: [] });
  step('Document storage created');
}

/** Appwrite refuses browsers on websites it has not been told about. */
async function allowWebsites(): Promise<void> {
  const hosts = new Set(['localhost', ...(process.env.APP_HOSTS ?? '').split(',').map((h) => h.trim().replace(/^https?:\/\//, '').replace(/[:/].*$/, '')).filter(Boolean)]);
  for (const host of hosts) {
    const platformId = `web-${host.replace(/[^a-zA-Z0-9]+/g, '-')}`.slice(0, 36);
    try {
      await project.createWebPlatform({ platformId, name: host, hostname: host });
    } catch (error) {
      // Not every console offers this permission for keys, and adding a website by hand takes a minute.
      if (codeOf(error) === 401) return step(`Websites NOT allowed yet. In the console, add a web platform for each of: ${[...hosts].join(', ')}`);
      if (codeOf(error) !== 409) throw error;
    }
  }
  step(`Websites allowed: ${[...hosts].join(', ')}`);
}

async function deployFunction(): Promise<void> {
  const settings = {
    functionId: FUNCTION_ID,
    name: 'OMS API',
    runtime: Runtime.Node22,
    execute: [Role.users()],
    timeout: 30,
    entrypoint: 'main.mjs',
    commands: '',
    scopes: FUNCTION_SCOPES,
  };
  if (await exists(functions.get({ functionId: FUNCTION_ID }))) await functions.update(settings);
  else await functions.create(settings);

  const folder = mkdtempSync(path.join(tmpdir(), 'raglan-oms-'));
  try {
    const archive = path.join(folder, 'code.tar.gz');
    execFileSync('tar', ['-czf', archive, '-C', path.join(import.meta.dirname, 'function'), '.']);
    const { $id: deploymentId } = await functions.createDeployment({
      functionId: FUNCTION_ID,
      code: InputFile.fromBuffer(readFileSync(archive), 'code.tar.gz'),
      activate: true,
      entrypoint: settings.entrypoint,
    });
    step('Server function uploaded. Appwrite is building it, which can take a few minutes');
    for (let waited = 0; waited < 600; waited += 3) {
      const { status, buildLogs } = await functions.getDeployment({ functionId: FUNCTION_ID, deploymentId });
      if (status === 'ready') return step('Server function ready');
      if (status === 'failed') throw new Error(`Appwrite could not build the function:\n${buildLogs}`);
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }
    throw new Error('The build is taking longer than 10 minutes. Look at it in the Appwrite console, under Functions.');
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

async function addStartingData(): Promise<void> {
  const store = new Store(tables);
  await store.refresh();
  const seed = createSeedState();
  const isFirstRun = store.currentRevision === 0;

  let created = 0;
  for (const user of seed.users) {
    const known = await exists(users.get({ userId: user.id }));
    // On the first run an account that is already there is a stranger's, so it gets the new password too.
    if (known && !resetPasswords && !isFirstRun) continue;
    await syncAccount(users, user, password);
    created += 1;
  }
  step(created > 0 ? `${created} accounts can sign in with DEMO_PASSWORD` : 'Accounts already there, passwords left as they are');

  if (isFirstRun) {
    await store.save(seed, { action: 'setup', actorId: null });
    step('Starting data added');
  } else step('Data already there, left as it is');
}

/** Asks the function one question as a real user would, so that a broken setup shows here and not in a demonstration. */
async function checkIt(): Promise<void> {
  const { secret } = await users.createSession({ userId: 'u-mgr-1' });
  const asManager = new Client().setEndpoint(endpoint).setProject(projectId).setSession(secret);
  try {
    const answer = await new Functions(asManager).createExecution({ functionId: FUNCTION_ID, body: JSON.stringify({ calls: [{ action: 'reports.getReportSummary', args: [] }] }) });
    const result = (JSON.parse(answer.responseBody || '{}') as { results?: Array<{ ok: boolean; value?: { totalOrders: number } }> }).results?.[0];
    if (!result?.ok) throw new Error(`The function did not answer as expected (${answer.responseStatusCode}): ${answer.responseBody || answer.errors}`);
    step(`Checked: a signed-in manager sees ${result.value?.totalOrders} orders`);
  } finally {
    await new Account(asManager).deleteSession({ sessionId: 'current' });
  }
}

try {
  console.log(`Setting up Appwrite project ${projectId}`);
  await createTables();
  await createBucket();
  await allowWebsites();
  await addStartingData();
  await deployFunction();
  if (!process.argv.includes('--no-check')) await checkIt();
  console.log('Done. Now open /admin-sign-up on the app and create your own administrator account. Anyone can, until an administrator closes sign-up in Preferences.');
} catch (error) {
  console.error(`\nSetup stopped: ${error instanceof Error ? error.message : String(error)}`);
  if (codeOf(error) === 401) console.error('The API key is missing a permission, or belongs to another project. docs/APPWRITE.md lists the permissions.');
  process.exitCode = 1;
}
