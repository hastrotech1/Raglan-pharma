import { FUNCTION_ID, SIGNAL_CHANNEL, SIGNAL_PATH, type AppwriteConfig } from '@/src/services/appwrite/config';
import { ApiProblemError } from '@/src/services/errors';
import type { ProblemDetailsError } from '@/src/types/domain';

interface PendingCall {
  action: string;
  args: unknown[];
  resolve: (value: unknown) => void;
  reject: (error: unknown) => void;
}

type Answer = { ok: true; value: unknown } | { ok: false; problem: ProblemDetailsError };

const MAX_CALLS = 20;
const HEARTBEAT_MS = 20_000;

function failure(status: number, code: string, title: string, detail: string): ApiProblemError {
  return new ApiProblemError({ type: 'about:blank', title, status, code, detail, correlationId: 'browser' });
}

const unreachable = () => failure(503, 'SERVICE_UNAVAILABLE', 'Service unavailable', 'The system did not respond. Check your connection, then try again.');

/** What to say when Appwrite itself refuses, before the order system is asked anything. */
function refused(status: number, type: string): ApiProblemError {
  if (type === 'user_invalid_credentials') return failure(401, 'SIGN_IN_FAILED', 'Not signed in', 'That email and password do not match an account.');
  if (type === 'user_invalid_token') return failure(410, 'LINK_EXPIRED', 'Link no longer works', 'This link has expired or was already used. Use Forgot password to get a new one.');
  if (type === 'user_already_exists' || type === 'user_email_already_exists') return failure(409, 'ACCOUNT_EXISTS', 'Account exists', 'This email already has an account. Sign in, or use Forgot password.');
  if (type.startsWith('user_password_')) return failure(422, 'WEAK_PASSWORD', 'Choose another password', 'This password is too easy to guess, or has leaked from another site. Choose another.');
  if (type === 'user_blocked') return failure(403, 'ACCOUNT_DISABLED', 'Not signed in', 'This account is disabled.');
  if (status === 401) return failure(401, 'UNAUTHENTICATED', 'Sign in again', 'Your session has ended. Sign in again to continue.');
  if (status === 429) return failure(429, 'TOO_MANY_ATTEMPTS', 'Too many attempts', 'Too many attempts. Wait a minute, then try again.');
  if (status === 408) return failure(504, 'TIMED_OUT', 'No answer in time', 'The system took too long. Check whether your change was saved before you try again.');
  return failure(status, 'SERVER_ERROR', 'Something went wrong', 'The system could not answer. Try again in a moment.');
}

/**
 * Talks to Appwrite over its web API: sign-in, the one server function, and live updates.
 *
 * It does not use Appwrite's browser SDK, because that keeps the session token in localStorage
 * whenever the app and Appwrite are on different domains, and this project never stores tokens
 * there. Here the token lives in a cookie that scripts cannot read, or only in memory where the
 * browser blocks that cookie. In the second case, reloading the page means signing in again.
 */
export class AppwriteClient {
  private sessionInMemory: string | null = null;
  private waiting: PendingCall[] = [];
  private listeners = new Set<() => void>();
  private socket: WebSocket | null = null;
  private reconnects = 0;
  private live = false;
  private knownRevision = 0;

  constructor(private config: AppwriteConfig) {}

  /** The signed-in user's ID, or null. */
  async currentUserId(): Promise<string | null> {
    try {
      const account = await this.request<{ $id: string }>('GET', '/account');
      this.startLiveUpdates();
      return account.$id;
    } catch (error) {
      if (error instanceof ApiProblemError && (error.problem.status === 401 || error.problem.status === 403)) return null;
      throw error;
    }
  }

  async signIn(email: string, password: string): Promise<void> {
    // Appwrite refuses a second session while one is open, such as one left from another visit.
    await this.signOut();
    await this.request('POST', '/account/sessions/email', { email, password });
    this.startLiveUpdates();
  }

  async signOut(): Promise<void> {
    this.stopLiveUpdates();
    try {
      await this.request('DELETE', '/account/sessions/current');
    } catch (error) {
      // Nobody was signed in, so there is nothing to end.
      if (!(error instanceof ApiProblemError) || error.problem.status !== 401) throw error;
    } finally {
      this.sessionInMemory = null;
    }
  }

  async changePassword(oldPassword: string, password: string): Promise<void> {
    try {
      await this.request('PATCH', '/account/password', { password, oldPassword });
    } catch (error) {
      if (error instanceof ApiProblemError && error.problem.code === 'SIGN_IN_FAILED') {
        throw failure(422, 'WRONG_PASSWORD', 'Password not changed', 'Your current password is not right.');
      }
      throw error;
    }
  }

  /** Whether administrators may sign up. Anyone may ask. */
  async isAdminSignUpOpen(): Promise<boolean> {
    return (await this.request<{ adminSignUpOpen?: boolean }>('GET', SIGNAL_PATH)).adminSignUpOpen === true;
  }

  async register({ displayName: name, email, password }: { displayName: string; email: string; password: string }): Promise<void> {
    await this.signOut();
    await this.request('POST', '/account', { userId: 'unique()', email, password, name });
  }

  /** Emails the signed-in person a link that proves the address is theirs. */
  async sendConfirmation(url: string): Promise<void> {
    await this.request('POST', '/account/verifications/email', { url });
  }

  async confirmEmail(userId: string, secret: string): Promise<void> {
    await this.request('PUT', '/account/verifications/email', { userId, secret });
  }

  /** Appwrite answers the same whether or not the address has an account. */
  async sendPasswordLink(email: string, url: string): Promise<void> {
    await this.request('POST', '/account/recovery', { email, url });
  }

  async setPassword(userId: string, secret: string, password: string): Promise<void> {
    await this.request('PUT', '/account/recovery', { userId, secret, password });
  }

  /** Asks the server function to do something. Questions asked together travel together. */
  call(action: string, args: unknown[]): Promise<unknown> {
    return new Promise((resolve, reject) => {
      const call = { action, args, resolve, reject };
      const isQuestion = action.split('.')[1]?.startsWith('get');
      if (!isQuestion) return void this.send([call]);
      this.waiting.push(call);
      if (this.waiting.length === 1) setTimeout(() => this.sendWaiting(), 0);
    });
  }

  /** Calls back when somebody else changes the data. Returns a function that stops listening. */
  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private sendWaiting(): void {
    const calls = this.waiting;
    this.waiting = [];
    for (let i = 0; i < calls.length; i += MAX_CALLS) void this.send(calls.slice(i, i + MAX_CALLS));
  }

  private async send(calls: PendingCall[]): Promise<void> {
    try {
      const body = JSON.stringify({ calls: calls.map(({ action, args }) => ({ action, args })) });
      const execution = await this.request<{ responseBody: string; responseStatusCode: number }>('POST', `/functions/${FUNCTION_ID}/executions`, { body, async: false });
      const answer = readAnswer(execution.responseBody);
      if (!answer.results) throw answer.problem ? new ApiProblemError(answer.problem) : refused(execution.responseStatusCode || 500, '');
      // This browser has just seen this revision, so its own changes need no second refresh.
      this.knownRevision = Math.max(this.knownRevision, answer.revision ?? 0);
      calls.forEach((call, index) => {
        const result = answer.results?.[index];
        if (result?.ok) call.resolve(result.value);
        else call.reject(result ? new ApiProblemError(result.problem) : refused(500, ''));
      });
    } catch (error) {
      for (const call of calls) call.reject(error);
    }
  }

  private async request<T>(method: string, path: string, body?: object): Promise<T> {
    let response: Response;
    try {
      response = await fetch(`${this.config.endpoint}${path}`, {
        method,
        credentials: 'include',
        headers: {
          'X-Appwrite-Project': this.config.projectId,
          ...(body && { 'Content-Type': 'application/json' }),
          ...(this.sessionInMemory && { 'X-Fallback-Cookies': this.sessionInMemory }),
        },
        body: body && JSON.stringify(body),
      });
    } catch {
      throw unreachable();
    }
    const fallback = response.headers.get('X-Fallback-Cookies');
    if (fallback) this.sessionInMemory = fallback;
    const text = await response.text();
    if (!response.ok) throw refused(response.status, errorType(text));
    return (text ? JSON.parse(text) : undefined) as T;
  }

  // ---------------------------------------------------------------- live updates

  private startLiveUpdates(): void {
    if (this.live) return;
    this.live = true;
    this.connect();
  }

  private stopLiveUpdates(): void {
    this.live = false;
    this.socket?.close();
    this.socket = null;
  }

  private connect(): void {
    if (!this.live) return;
    const socket = new WebSocket(`${this.config.endpoint.replace(/^http/, 'ws')}/realtime?project=${encodeURIComponent(this.config.projectId)}`);
    this.socket = socket;
    const heartbeat = setInterval(() => socket.readyState === WebSocket.OPEN && socket.send(JSON.stringify({ type: 'ping' })), HEARTBEAT_MS);

    const subscribe = () => socket.send(JSON.stringify({ type: 'subscribe', data: [{ channels: [SIGNAL_CHANNEL], queries: [] }] }));
    socket.addEventListener('message', (event) => {
      const message = JSON.parse(String(event.data)) as { type: string; data?: { user?: unknown; to?: string; payload?: { revision?: number } } };
      if (message.type === 'connected') {
        // Without the cookie, the socket has to be told who this is.
        if (!message.data?.user && this.sessionInMemory) {
          const session = Object.values(JSON.parse(this.sessionInMemory) as Record<string, string>)[0];
          socket.send(JSON.stringify({ type: 'authentication', data: { session } }));
        } else subscribe();
        // Something may have changed while the connection was down.
        if (this.reconnects > 0) this.announce();
        this.reconnects = 0;
      }
      if (message.type === 'response' && message.data?.to === 'authentication') subscribe();
      if (message.type === 'event') {
        const revision = message.data?.payload?.revision ?? Infinity;
        if (revision <= this.knownRevision) return;
        if (Number.isFinite(revision)) this.knownRevision = revision;
        this.announce();
      }
    });
    socket.addEventListener('close', () => {
      clearInterval(heartbeat);
      if (this.socket !== socket || !this.live) return;
      this.reconnects += 1;
      setTimeout(() => this.connect(), Math.min(30_000, 1000 * 2 ** Math.min(this.reconnects, 5)));
    });
  }

  private announce(): void {
    for (const listener of this.listeners) listener();
  }
}

function errorType(text: string): string {
  try {
    return String((JSON.parse(text) as { type?: string }).type ?? '');
  } catch {
    return '';
  }
}

function readAnswer(text: string): { results?: Answer[]; revision?: number; problem?: ProblemDetailsError } {
  try {
    return JSON.parse(text) as { results?: Answer[] };
  } catch {
    return {};
  }
}
