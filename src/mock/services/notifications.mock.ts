import { loadState, saveState } from '@/src/mock/store/database';
import { request } from '@/src/mock/store/network';
import { can, getActor } from '@/src/mock/services/rules';
import type { NotificationService } from '@/src/services/contracts';
import type { AppNotification, UserRecord } from '@/src/types/domain';

/** A notice addressed to one person is theirs alone, even when others share the role. */
function isFor(user: UserRecord, notice: AppNotification): boolean {
  if (notice.recipientUserId) return notice.recipientUserId === user.id;
  // An alert about repeated failed checks follows its permission, whatever the role.
  if (notice.type === 'WAREHOUSE_ESCALATION') return can(user, 'alert:warehouse-escalation');
  return notice.recipientRole !== null && user.roles.includes(notice.recipientRole);
}

export const notificationsMock: NotificationService = {
  async getTasksForRole(actorId) {
    await request();
    const state = loadState();
    const actor = getActor(state, actorId);
    return state.tasks.filter((t) => t.status === 'OPEN' && can(actor, t.requiredPermission));
  },

  async getNotifications(actorId) {
    await request();
    const state = loadState();
    const actor = getActor(state, actorId);
    return state.notifications.filter((n) => isFor(actor, n));
  },

  async markNotificationRead(actorId, notificationId) {
    await request();
    const state = loadState();
    const actor = getActor(state, actorId);
    const notice = state.notifications.find((n) => n.id === notificationId && isFor(actor, n));
    if (notice) notice.readAt ??= state.clock;
    saveState(state);
  },

  async markAllRead(actorId) {
    await request();
    const state = loadState();
    const actor = getActor(state, actorId);
    for (const notice of state.notifications) {
      if (isFor(actor, notice)) notice.readAt ??= state.clock;
    }
    saveState(state);
  },
};
