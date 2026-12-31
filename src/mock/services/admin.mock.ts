import { ROLE_PERMISSION_MATRIX } from '@/src/app/config/permissions';
import { loadState, saveState, tick } from '@/src/mock/store/database';
import { problem, request } from '@/src/mock/store/network';
import { audit, getActor, requirePermission, requireText } from '@/src/mock/services/rules';
import type { MockDatabaseState } from '@/src/mock/types/database';
import type { AdminService } from '@/src/services/contracts';
import type { UserRecord } from '@/src/types/domain';

function targetUser(state: MockDatabaseState, actor: UserRecord, userId: string): UserRecord {
  if (userId === actor.id) throw problem(422, 'SELF_CHANGE', 'Ask another administrator', 'You cannot change your own access.');
  const user = state.users.find((u) => u.id === userId);
  if (!user) throw problem(404, 'NOT_FOUND', 'User not found', 'This demo user does not exist.');
  return user;
}

export const adminMock: AdminService = {
  async getUsers(actorId) {
    await request();
    const state = loadState();
    requirePermission(getActor(state, actorId), 'user:manage');
    return state.users;
  },

  async updateUserStatus(actorId, userId, status) {
    await request();
    const state = loadState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'user:manage');
    const user = targetUser(state, actor, userId);
    const previousState = user.status;
    tick(state);
    user.status = status;
    audit(state, { entityType: 'USER', entityId: userId, eventType: 'USER_STATUS_CHANGED', previousState, newState: status, actor });
    saveState(state);
    return user;
  },

  async assignUserRoles(actorId, userId, roles) {
    await request();
    const state = loadState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'user-role:assign');
    if (roles.length === 0) throw problem(422, 'VALIDATION_FAILED', 'Role needed', 'A user must have at least one role.');
    const user = targetUser(state, actor, userId);
    const previousState = user.roles.join(', ');
    tick(state);
    user.roles = [...roles];
    audit(state, { entityType: 'USER', entityId: userId, eventType: 'USER_ROLES_ASSIGNED', previousState, newState: roles.join(', '), actor });
    saveState(state);
    return user;
  },

  async getRolePermissionsMatrix() {
    await request();
    return ROLE_PERMISSION_MATRIX;
  },

  async getConfig() {
    await request();
    return loadState().config;
  },

  async updateConfig(actorId, key, value) {
    await request();
    const state = loadState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'config:manage');
    const previousState = String(state.config[key]);
    tick(state);
    state.config[key] = value;
    audit(state, { entityType: 'CONFIG', entityId: key, eventType: 'CONFIG_UPDATED', previousState, newState: String(value), actor });
    saveState(state);
    return state.config;
  },

  async getReasonCodes() {
    await request();
    return loadState().reasonCodes.filter((r) => r.active);
  },

  async getAuditLogs(actorId, filters = {}) {
    await request();
    const state = loadState();
    requirePermission(getActor(state, actorId), 'audit:read');
    return state.auditLogs.filter(
      (a) => (!filters.entityId || a.entityId === filters.entityId) && (!filters.entityType || a.entityType === filters.entityType),
    );
  },

  async updateOwnProfile(actorId, patch) {
    await request();
    const state = loadState();
    const actor = getActor(state, actorId);
    const displayName = requireText(patch.displayName, 'displayName', 'Enter a name.');
    const previousState = actor.displayName;
    tick(state);
    actor.displayName = displayName;
    for (const key of ['phone', 'jobTitle', 'department', 'branch'] as const) {
      if (patch[key] !== undefined) actor[key] = patch[key].trim();
    }
    audit(state, { entityType: 'USER', entityId: actor.id, eventType: 'USER_PROFILE_UPDATED', previousState, newState: displayName, actor });
    saveState(state);
    return actor;
  },
};
