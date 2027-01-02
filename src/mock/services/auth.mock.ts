import { MIN_PASSWORD_LENGTH, SHARED_PASSWORD } from '@/src/app/config/access';
import { loadState, onSavedElsewhere, resetState, saveState } from '@/src/mock/store/database';
import { problem, request, setSimulatedOutage } from '@/src/mock/store/network';
import { audit, getActor } from '@/src/mock/services/rules';
import { clearFiles } from '@/src/mock/store/files';
import { hashSecret, randomCode, randomHex } from '@/src/mock/store/passwords';
import type { MockDatabaseState } from '@/src/mock/types/database';
import type { SessionService } from '@/src/services/contracts';
import type { UserRecord } from '@/src/types/domain';

const CODE_MINUTES = 10;
const MAX_ATTEMPTS = 5;

const userByEmail = (state: MockDatabaseState, email: string) => state.users.find((u) => u.email === email.trim().toLowerCase());

async function passwordMatches(user: UserRecord, password: string): Promise<boolean> {
  const own = loadState().credentials[user.id];
  return own ? (await hashSecret(password, own.salt)) === own.hash : password === SHARED_PASSWORD;
}

function checkNewPassword(password: string): void {
  if (password.length < MIN_PASSWORD_LENGTH) throw problem(422, 'VALIDATION_FAILED', 'Password too short', `Use at least ${MIN_PASSWORD_LENGTH} characters.`);
  if (password === SHARED_PASSWORD) throw problem(422, 'VALIDATION_FAILED', 'Choose another password', 'Everyone knows the shared password. Choose one of your own.');
}

const expired = () => problem(410, 'RESET_EXPIRED', 'Start again', 'This reset has expired or was already used. Ask for a new code.');

/**
 * Simulated sign-in. Accounts start with one published password, no token is issued, and the
 * role selector needs no password at all, so nothing here is security. A real adapter will replace
 * it with the API's session endpoints.
 */
export const authMock: SessionService = {
  async signedInUserId() {
    return undefined;
  },
  async getAccounts() {
    return loadState().users;
  },
  async signOut() {},
  async signIn(email, password) {
    await request();
    const user = userByEmail(loadState(), email);
    if (!user || !(await passwordMatches(user, password))) {
      throw problem(401, 'SIGN_IN_FAILED', 'Not signed in', 'That email and password do not match an account.');
    }
    if (user.status !== 'ACTIVE') throw problem(403, 'ACCOUNT_DISABLED', 'Not signed in', 'This account is disabled.');
    return authMock.startSession(user.id);
  },
  async startSession(userId) {
    const state = loadState();
    const user = getActor(state, userId);
    user.lastLoginAt = state.clock;
    saveState(state);
    return user;
  },
  async resetData() {
    setSimulatedOutage(false);
    resetState();
    // Where the browser blocks file storage there is nothing to clear.
    await clearFiles().catch(() => undefined);
  },
  async requestPasswordReset(email) {
    await request();
    const code = randomCode();
    const salt = randomHex(16);
    const codeHash = await hashSecret(code, salt);
    const state = loadState();
    const user = userByEmail(state, email);
    if (!user || user.status !== 'ACTIVE') throw problem(404, 'NOT_FOUND', 'Account not found', 'No active account uses this email address.');
    // A new code replaces any earlier one.
    state.passwordResets = state.passwordResets.filter((r) => r.userId !== user.id);
    state.passwordResets.push({ userId: user.id, salt, codeHash, expiresAt: Date.now() + CODE_MINUTES * 60_000, attempts: 0, token: null });
    saveState(state);
    return { code, minutes: CODE_MINUTES };
  },

  async verifyResetCode(email, code) {
    await request();
    const find = () => {
      const state = loadState();
      const user = userByEmail(state, email);
      const reset = state.passwordResets.find((r) => r.userId === user?.id);
      if (!reset || reset.token || reset.expiresAt < Date.now() || reset.attempts >= MAX_ATTEMPTS) throw expired();
      return { state, reset };
    };
    const { salt } = find().reset;
    const hash = await hashSecret(code.trim(), salt);
    // Read again: hashing takes time, and another tab may have used the code meanwhile.
    const { state, reset } = find();
    reset.attempts += 1;
    if (hash === reset.codeHash) reset.token = randomHex(24);
    saveState(state);
    if (!reset.token) {
      const left = MAX_ATTEMPTS - reset.attempts;
      throw problem(422, 'WRONG_CODE', 'Code not accepted', left > 0 ? `That code is not right. ${left} ${left === 1 ? 'try' : 'tries'} left.` : 'That code is not right, and there are no tries left. Ask for a new one.');
    }
    return { token: reset.token };
  },

  async resetPassword(token, password) {
    await request();
    checkNewPassword(password);
    const salt = randomHex(16);
    const hash = await hashSecret(password, salt);
    const state = loadState();
    const reset = state.passwordResets.find((r) => r.token !== null && r.token === token && r.expiresAt >= Date.now());
    if (!reset) throw expired();
    const user = getActor(state, reset.userId);
    state.credentials[user.id] = { salt, hash };
    state.passwordResets = state.passwordResets.filter((r) => r !== reset);
    audit(state, { entityType: 'USER', entityId: user.id, eventType: 'PASSWORD_RESET', previousState: null, newState: null, actor: user });
    saveState(state);
  },

  async changePassword(actorId, current, next) {
    await request();
    if (!(await passwordMatches(getActor(loadState(), actorId), current))) {
      throw problem(422, 'WRONG_PASSWORD', 'Password not changed', 'Your current password is not right.');
    }
    checkNewPassword(next);
    const salt = randomHex(16);
    const hash = await hashSecret(next, salt);
    const state = loadState();
    const user = getActor(state, actorId);
    state.credentials[user.id] = { salt, hash };
    audit(state, { entityType: 'USER', entityId: user.id, eventType: 'PASSWORD_CHANGED', previousState: null, newState: null, actor: user });
    saveState(state);
  },

  onChangedElsewhere: onSavedElsewhere,
};
