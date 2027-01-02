import { loadState, onSavedElsewhere, resetState, saveState } from '@/src/mock/store/database';
import { setSimulatedOutage } from '@/src/mock/store/network';
import { getActor } from '@/src/mock/services/rules';
import type { DemoSessionService } from '@/src/services/contracts';

/**
 * Simulated sign-in: picking a role picks a demo user. There is no password, no token and no
 * security here. A real adapter will replace this with the API's session endpoints.
 */
export const authMock: DemoSessionService = {
  async getDemoUsers() {
    return loadState().users;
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
