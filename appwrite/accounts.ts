import { randomBytes } from 'node:crypto';
import type { Users } from 'node-appwrite';
import type { UserRecord } from '@/src/types/domain';

/** The parts of Appwrite Auth that the server needs, so tests can stand in for it. */
export type Accounts = Pick<Users, 'get' | 'create' | 'updateStatus' | 'updateEmail' | 'updateName' | 'updatePassword' | 'deleteSessions' | 'delete'>;

const isMissing = (error: unknown) => typeof error === 'object' && error !== null && 'code' in error && error.code === 404;

/**
 * Makes one sign-in account match its user record, creating it if needed. Without a password, a new
 * account gets one that nobody knows, so it cannot be used until an administrator issues one.
 */
export async function syncAccount(accounts: Accounts, user: UserRecord, password?: string): Promise<void> {
  const { id: userId, email, displayName: name } = user;
  const active = user.status === 'ACTIVE';
  const existing = await accounts.get({ userId }).catch((error: unknown) => {
    if (isMissing(error)) return null;
    throw error;
  });
  if (!existing) await accounts.create({ userId, email, name, password: password ?? randomBytes(32).toString('base64url') });
  else {
    if (existing.email !== email) await accounts.updateEmail({ userId, email });
    if (existing.name !== name) await accounts.updateName({ userId, name });
    if (password) await accounts.updatePassword({ userId, password });
  }
  if ((existing?.status ?? true) !== active) await accounts.updateStatus({ userId, status: active });
  // Whoever was signed in with the old password, or to a disabled account, is signed out.
  if (existing && (password || !active)) await accounts.deleteSessions({ userId });
}

async function removeAccount(accounts: Accounts, userId: string): Promise<void> {
  await accounts.delete({ userId }).catch((error: unknown) => {
    if (!isMissing(error)) throw error;
  });
}

/** Carries changes in the user list over to the sign-in accounts. */
export async function syncAccounts(accounts: Accounts, before: UserRecord[], after: UserRecord[]): Promise<void> {
  const old = new Map(before.map((u) => [u.id, u]));
  for (const user of after) {
    const was = old.get(user.id);
    // Appwrite lets anyone register, with any ID. An account that was here before its user record is not theirs.
    if (!was) await removeAccount(accounts, user.id);
    if (!was || was.email !== user.email || was.displayName !== user.displayName || was.status !== user.status) await syncAccount(accounts, user);
  }
  const kept = new Set(after.map((u) => u.id));
  for (const { id: userId } of before) {
    if (!kept.has(userId)) await removeAccount(accounts, userId);
  }
}
