import { DEMO_PASSWORD } from '@/src/app/config/demo-access';
import { loadState, onSavedElsewhere, resetState, saveState } from '@/src/mock/store/database';
import { problem, request, setSimulatedOutage } from '@/src/mock/store/network';
import { getActor } from '@/src/mock/services/rules';
import type { DemoSessionService } from '@/src/services/contracts';

/**
 * Simulated sign-in. Every demo account shares one published password, no token is issued, and the
 * role selector needs no password at all, so nothing here is security. A real adapter will replace
 * it with the API's session endpoints.
 */
export const authMock: DemoSessionService = {
  async getDemoUsers() {
    return loadState().users;
  },
  async signIn(email, password) {
    await request();
    const user = loadState().users.find((u) => u.email === email.trim().toLowerCase());
    if (!user || password !== DEMO_PASSWORD) {
      throw problem(401, 'SIGN_IN_FAILED', 'Not signed in', 'That email and password do not match a demo account.');
    }
    if (user.status !== 'ACTIVE') throw problem(403, 'ACCOUNT_DISABLED', 'Not signed in', 'This demo account is disabled.');
    return authMock.startSession(user.id);
  },
  async startSession(userId) {
    const state = loadState();
    const user = getActor(state, userId);
    user.lastLoginAt = state.clock;
    saveState(state);
    return user;
  },
  async resetDemoData() {
    setSimulatedOutage(false);
    resetState();
  },
  async setOutage(on) {
    setSimulatedOutage(on);
  },
  onChangedElsewhere: onSavedElsewhere,
};
