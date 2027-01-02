import { EMAIL_DOMAIN } from '@/src/app/config/access';
import { permissionsFor, permissionsForRoles } from '@/src/app/config/permissions';
import { isHosted, loadState, nextId, saveState, tick } from '@/src/mock/store/database';
import { problem, request } from '@/src/mock/store/network';
import { audit, getActor, requirePermission, requireText } from '@/src/mock/services/rules';
import { hashSecret, randomHex } from '@/src/mock/store/passwords';
import type { MockDatabaseState } from '@/src/mock/types/database';
import type { AdminService, UserInput } from '@/src/services/contracts';
import type { ReasonCode, UserRecord } from '@/src/types/domain';

function targetUser(state: MockDatabaseState, actor: UserRecord, userId: string): UserRecord {
  if (userId === actor.id) throw problem(422, 'SELF_CHANGE', 'Ask another administrator', 'You cannot change your own access.');
  const user = state.users.find((u) => u.id === userId);
  if (!user) throw problem(404, 'NOT_FOUND', 'User not found', 'This user does not exist.');
  return user;
}

/** Checks the details and returns them tidied. `userId` is the user being edited, if any. */
function userDetails(state: MockDatabaseState, input: UserInput, userId?: string) {
  const displayName = requireText(input.displayName, 'displayName', 'Enter a name.');
  const email = requireText(input.email, 'email', 'Enter an email address.').toLowerCase();
  const phone = requireText(input.phone, 'phone', 'Enter a phone number.');
  const invalid = (field: string, message: string) => problem(422, 'VALIDATION_FAILED', 'Check the details', message, { errors: [{ field, code: 'INVALID', message }] });
  // An address that someone already has stays valid when the allowed domain changes.
  const kept = userId !== undefined && state.users.some((u) => u.id === userId && u.email === email);
  const ending = isHosted() ? state.onboarding.emailDomain && `@${state.onboarding.emailDomain}` : EMAIL_DOMAIN;
  if (ending && !kept && !email.endsWith(ending)) throw invalid('email', `Use a company address ending in ${ending}.`);
  if (state.users.some((u) => u.email === email && u.id !== userId)) throw invalid('email', 'Another user already has this email address.');
  return { displayName, email, phone, jobTitle: input.jobTitle.trim(), department: input.department.trim(), branch: input.branch };
}

/** True once any record names this user, so that deleting them would leave a gap in the history. */
function hasRecords(state: MockDatabaseState, userId: string): boolean {
  const { users: _users, credentials: _credentials, passwordResets: _resets, auditLogs, ...records } = state;
  return auditLogs.some((entry) => entry.actorId === userId) || JSON.stringify(records).includes(`"${userId}"`);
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

  async createUser(actorId, input) {
    await request();
    const state = loadState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'user:manage');
    requirePermission(actor, 'user-role:assign');
    const details = userDetails(state, input);
    tick(state);
    const user: UserRecord = { id: nextId(state, 'u'), ...details, status: 'ACTIVE', roles: [input.role], lastLoginAt: null };
    state.users.push(user);
    audit(state, { entityType: 'USER', entityId: user.id, eventType: 'USER_CREATED', previousState: null, newState: input.role, actor });
    saveState(state);
    return user;
  },

  async updateUser(actorId, userId, input) {
    await request();
    const state = loadState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'user:manage');
    const user = targetUser(state, actor, userId);
    const details = userDetails(state, input, userId);
    const previousRole = user.roles[0];
    if (input.role !== previousRole) requirePermission(actor, 'user-role:assign');
    tick(state);
    Object.assign(user, details);
    audit(state, { entityType: 'USER', entityId: userId, eventType: 'USER_DETAILS_CHANGED', previousState: null, newState: null, actor });
    if (input.role !== previousRole) {
      user.roles = [input.role];
      delete user.permissionChanges;
      audit(state, { entityType: 'USER', entityId: userId, eventType: 'USER_ROLES_ASSIGNED', previousState: previousRole, newState: input.role, actor });
    }
    saveState(state);
    return user;
  },

  async deleteUser(actorId, userId) {
    await request();
    const state = loadState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'user:manage');
    const user = targetUser(state, actor, userId);
    if (hasRecords(state, userId)) {
      throw problem(409, 'USER_HAS_RECORDS', 'User cannot be deleted', `${user.displayName} appears on existing records. Disable the account instead, so the history stays complete.`);
    }
    tick(state);
    state.users = state.users.filter((u) => u.id !== userId);
    delete state.credentials[userId];
    state.passwordResets = state.passwordResets.filter((r) => r.userId !== userId);
    audit(state, { entityType: 'USER', entityId: userId, eventType: 'USER_DELETED', previousState: user.roles[0], newState: null, actor, metadata: { displayName: user.displayName } });
    saveState(state);
  },

  async issueTemporaryPassword(actorId, userId) {
    await request();
    requirePermission(getActor(loadState(), actorId), 'user:manage');
    const password = randomHex(6);
    const salt = randomHex(16);
    const hash = await hashSecret(password, salt);
    // Read again: hashing takes time, and another tab may have saved meanwhile.
    const state = loadState();
    const actor = getActor(state, actorId);
    const user = targetUser(state, actor, userId);
    tick(state);
    state.credentials[user.id] = { salt, hash };
    audit(state, { entityType: 'USER', entityId: user.id, eventType: 'PASSWORD_RESET', previousState: null, newState: null, actor });
    saveState(state);
    return { password };
  },

  async changePermissions(actorId, userIds, { add = [], remove = [] }) {
    await request();
    const state = loadState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'user-role:assign');
    // Finds every user first, so that one bad id changes nobody.
    const users = userIds.map((id) => targetUser(state, actor, id));
    tick(state);
    for (const user of users) {
      const before = permissionsFor(user);
      const after = new Set([...before, ...add].filter((p) => !remove.includes(p)));
      const changed = [...[...after].filter((p) => !before.has(p)).map((p) => `+${p}`), ...[...before].filter((p) => !after.has(p)).map((p) => `-${p}`)];
      if (changed.length === 0) continue;
      const usual = permissionsForRoles(user.roles);
      const added = [...after].filter((p) => !usual.has(p));
      const removed = [...usual].filter((p) => !after.has(p));
      if (added.length + removed.length > 0) user.permissionChanges = { added, removed };
      else delete user.permissionChanges;
      audit(state, { entityType: 'USER', entityId: user.id, eventType: 'USER_PERMISSIONS_CHANGED', previousState: null, newState: changed.join(', '), actor });
    }
    saveState(state);
    return users;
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

  async getAllReasonCodes(actorId) {
    await request();
    const state = loadState();
    requirePermission(getActor(state, actorId), 'reference:manage');
    return state.reasonCodes;
  },

  async saveReasonCode(actorId, input) {
    await request();
    const state = loadState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'reference:manage');
    const label = requireText(input.label, 'label', 'Enter the reason.');
    const sameList = (r: ReasonCode) => r.category === input.category && r.outcome === input.outcome && r.id !== input.id;
    if (state.reasonCodes.some((r) => sameList(r) && r.label.toLowerCase() === label.toLowerCase())) {
      throw problem(409, 'DUPLICATE_RESOURCE', 'Reason already exists', 'This list already has that reason.');
    }
    if (!input.active && !state.reasonCodes.some((r) => sameList(r) && r.active)) {
      throw problem(409, 'LAST_REASON', 'Reason still needed', 'This is the last reason in use here. Add another before you retire it.');
    }
    const existing = state.reasonCodes.find((r) => r.id === input.id);
    if (input.id && !existing) throw problem(404, 'NOT_FOUND', 'Reason not found', 'This reason does not exist.');
    tick(state);
    const id = existing?.id ?? nextId(state, 'rc');
    // The code stays fixed, so that records which already use it keep their meaning.
    const reason: ReasonCode = existing ?? { id, category: input.category, outcome: input.outcome, code: id.toUpperCase(), label, active: input.active };
    if (!existing) state.reasonCodes.push(reason);
    const previousState = existing?.label ?? null;
    reason.label = label;
    reason.active = input.active;
    audit(state, { entityType: 'REFERENCE', entityId: reason.code, eventType: existing ? 'REASON_CHANGED' : 'REASON_ADDED', previousState, newState: `${label}${input.active ? '' : ' (retired)'}`, actor });
    saveState(state);
    return reason;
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
