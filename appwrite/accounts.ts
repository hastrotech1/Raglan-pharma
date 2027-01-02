import { randomBytes } from 'node:crypto';
import type { Users } from 'node-appwrite';
import { isAllowedAddress } from '@/src/app/config/access';
import { audit } from '@/src/mock/services/rules';
import { problem } from '@/src/mock/store/network';
import type { MockDatabaseState } from '@/src/mock/types/database';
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

/**
 * Someone signed in who has no user record. While sign-up is open, anyone who has confirmed their email
 * becomes an administrator. That is for demonstrations, and has to be closed before real data goes in.
 */
export async function admitAdministrator(accounts: Accounts, state: MockDatabaseState, userId: string): Promise<void> {
  if (!state.onboarding.adminSignUpOpen) throw problem(403, 'NO_ACCESS', 'No access yet', 'You are not set up in this system. Ask a System Administrator to add you.');
  const account = await accounts.get({ userId });
  const { emailDomain } = state.onboarding;
  if (!isAllowedAddress(account.email, emailDomain)) throw problem(403, 'ADDRESS_NOT_ALLOWED', 'Use your company address', `Only addresses ending in @${emailDomain} can sign up.`);
  if (!account.emailVerification) throw problem(403, 'EMAIL_NOT_CONFIRMED', 'Confirm your email first', 'Confirm your email first. Open the link that we sent you.');
  const user: UserRecord = {
    id: userId,
    email: account.email.toLowerCase(),
    displayName: account.name.trim().slice(0, 300) || account.email,
    status: 'ACTIVE',
    roles: ['SYSTEM_ADMIN'],
    lastLoginAt: null,
    jobTitle: 'System Administrator',
    department: '',
    branch: 'Head office',
    phone: '',
  };
  state.users.push(user);
  audit(state, { entityType: 'USER', entityId: userId, eventType: 'ADMIN_SIGNED_UP', previousState: null, newState: 'SYSTEM_ADMIN', actor: user });
}
