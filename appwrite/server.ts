import { randomUUID } from 'node:crypto';
import { runAction } from './actions';
import { admitAdministrator, syncAccount, syncAccounts, type Accounts } from './accounts';
import { RequestFiles, type Files } from './documents';
import { ConflictError, Store, type Database } from './store';
import { setStateHost } from '@/src/mock/store/database';
import { setFileHost } from '@/src/mock/store/files';
import { problem, setMockLatency } from '@/src/mock/store/network';
import type { MockDatabaseState } from '@/src/mock/types/database';
import { ApiProblemError } from '@/src/services/errors';
import type { ProblemDetailsError } from '@/src/types/domain';

export interface Backend {
  database: Database;
  accounts: Accounts;
  files: Files;
}

export interface Call {
  action: string;
  args: unknown[];
}

export type Result = { ok: true; value: unknown } | { ok: false; problem: ProblemDetailsError };

const ATTEMPTS = 6;
/** Appwrite gives up on a request after 30 seconds. Stopping first keeps one stuck request from holding up the rest. */
const TIME_LIMIT = 25_000;
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Runs requests against the shared dataset, one at a time in each server process. */
export class Server {
  private store: Store | null = null;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private report: (message: string) => void = () => undefined) {
    setMockLatency(0);
  }

  /** Answers every call in order. One that fails does not stop the rest. */
  handle(backend: Backend, actorId: string, calls: Call[]): Promise<{ results: Result[]; revision: number }> {
    // The services find the dataset through one shared hook, so two requests must not overlap.
    const answer = this.queue.then(async () => {
      if (this.store) this.store.connect(backend.database);
      else this.store = new Store(backend.database);
      const results: Result[] = [];
      for (const call of calls) results.push(await this.run(this.store, backend, actorId, call));
      return { results, revision: this.store.currentRevision };
    });
    let timer: NodeJS.Timeout | undefined;
    const inTime = Promise.race([
      answer,
      new Promise<never>((_resolve, reject) => {
        // Counted from when this request's turn comes, not from when it joined the queue.
        void this.queue.then(() => {
          timer = setTimeout(() => {
            this.store = null;
            reject(problem(504, 'TIMED_OUT', 'No answer in time', 'The database did not answer. Check whether your change was saved before you try again.'));
          }, TIME_LIMIT);
        });
      }),
    ]).finally(() => clearTimeout(timer));
    this.queue = inTime.catch(() => undefined);
    return inTime;
  }

  private async run(store: Store, backend: Backend, actorId: string, call: Call): Promise<Result> {
    try {
      for (let attempt = 1; ; attempt += 1) {
        try {
          return { ok: true, value: (await this.attempt(store, backend, actorId, call)) ?? null };
        } catch (error) {
          if (!(error instanceof ConflictError)) throw error;
          if (attempt === ATTEMPTS) throw problem(409, 'BUSY', 'Try again', 'Other people are saving at the same moment. Nothing was changed, so try again.');
          await pause(Math.random() * 60 * attempt);
        }
      }
    } catch (error) {
      if (error instanceof ApiProblemError) return { ok: false, problem: error.problem };
      const reference = randomUUID().slice(0, 8);
      this.report(`${reference} ${call.action}: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`);
      const unexpected = problem(500, 'SERVER_ERROR', 'Something went wrong', `The server could not finish this. Check whether it worked before you try again. Reference ${reference}.`);
      return { ok: false, problem: { ...unexpected.problem, correlationId: reference } };
    }
  }

  private async attempt(store: Store, backend: Backend, actorId: string, call: Call): Promise<unknown> {
    await store.refresh();
    const state = store.read(new Date().toISOString());
    if (call.action === 'session.startSession' && !state.users.some((u) => u.id === actorId)) await admitAdministrator(backend.accounts, state, actorId);
    const usersBefore = structuredClone(state.users);
    const files = new RequestFiles(backend.files);
    let saved: MockDatabaseState | null = null;
    let outcome: { value: unknown } | { error: unknown };

    setStateHost({ load: () => state, save: (next) => (saved = next), now: () => new Date().toISOString() });
    setFileHost(files);
    try {
      outcome = { value: await runAction(call.action, call.args, actorId) };
    } catch (error) {
      outcome = { error };
    } finally {
      setStateHost(null);
      setFileHost(null);
    }

    // A service can save and then refuse: a failed invoice is recorded, and reported as a failure.
    if (saved) {
      await files.beforeSave();
      try {
        await store.save(saved, { action: call.action, actorId });
      } catch (error) {
        // After any other failure the save may still have landed, and its documents must stay.
        if (error instanceof ConflictError) await files.undo().catch(() => undefined);
        throw error;
      }
      await files.afterSave();
      await this.updateAccounts(backend.accounts, usersBefore, state, call, outcome);
    }
    if ('error' in outcome) throw outcome.error;
    return outcome.value;
  }

  private async updateAccounts(accounts: Accounts, before: MockDatabaseState['users'], { users }: MockDatabaseState, call: Call, outcome: object): Promise<void> {
    try {
      await syncAccounts(accounts, before, users);
      if (call.action !== 'admin.issueTemporaryPassword' || !('value' in outcome)) return;
      const user = users.find((u) => u.id === call.args[0]);
      if (user) await syncAccount(accounts, user, (outcome.value as { password: string }).password);
    } catch (error) {
      this.report(`Sign-in account not updated after ${call.action}: ${error instanceof Error ? error.message : String(error)}`);
      throw problem(502, 'ACCOUNT_NOT_UPDATED', 'Saved, but sign-in was not updated', 'The user record was saved, but their sign-in account was not. Give them a temporary password to put it right.');
    }
  }
}
