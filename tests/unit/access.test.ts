import { canOpen, navForRole, navForUser } from '@/src/app/config/navigation';
import { PERMISSION_GROUPS, permissionsFor } from '@/src/app/config/permissions';
import { PERMISSION_LABELS, permissionChangeText } from '@/src/features/administration/labels';
import { seedUsers } from '@/src/mock/data/users';
import { adminService, clientService, creditService, invoiceService, orderService, sessionService } from '@/src/services';
import type { ApiProblemError } from '@/src/services/errors';
import type { PermissionCode } from '@/src/types/domain';

const SYSTEM = 'u-sys-1';
const SALES = 'u-sales-1';
const CREDIT = 'u-credit-1';
const PICKER = 'u-wh-1';

const details = { displayName: 'Nia Cole', email: 'Nia.Cole@raglan.example', phone: '01632 960777', role: 'CREDIT_CONTROL', jobTitle: '', department: '', branch: 'Head office' } as const;
const refusal = (attempt: Promise<unknown>) => attempt.then(() => { throw new Error('It was allowed.'); }, (error: ApiProblemError) => error.problem);
const find = async (id: string) => {
  const user = (await adminService.getUsers(SYSTEM)).find((u) => u.id === id);
  if (!user) throw new Error(`No user ${id}`);
  return user;
};

describe('users', () => {
  it('can be added, sign in, be edited and be deleted', async () => {
    const user = await adminService.createUser(SYSTEM, details);
    expect(user).toMatchObject({ email: 'nia.cole@raglan.example', roles: ['CREDIT_CONTROL'], status: 'ACTIVE' });
    expect((await sessionService.signIn(details.email, 'RaglanOMS')).id).toBe(user.id);
    await adminService.updateUser(SYSTEM, user.id, { ...details, displayName: 'Nia Cole-Hart' });
    expect((await find(user.id)).displayName).toBe('Nia Cole-Hart');
    await adminService.deleteUser(SYSTEM, user.id);
    await expect(find(user.id)).rejects.toThrow('No user');
  });

  it('need a company address that nobody else has', async () => {
    expect((await refusal(adminService.createUser(SYSTEM, { ...details, email: 'nia@elsewhere.example' }))).errors?.[0].field).toBe('email');
    expect((await refusal(adminService.createUser(SYSTEM, { ...details, email: 'ALICE.bennett@raglan.example' }))).detail).toContain('already');
    expect((await refusal(adminService.createUser(SYSTEM, { ...details, phone: ' ' }))).status).toBe(422);
  });

  it('cannot be deleted once they appear on a record', async () => {
    expect((await refusal(adminService.deleteUser(SYSTEM, SALES))).code).toBe('USER_HAS_RECORDS');
    expect((await find(SALES)).displayName).toBe('Alice Bennett');
  });

  it('can be managed only with permission, and never by themselves', async () => {
    expect((await refusal(adminService.createUser(SALES, details))).status).toBe(403);
    expect((await refusal(adminService.deleteUser(CREDIT, PICKER))).status).toBe(403);
    expect((await refusal(adminService.changePermissions(SYSTEM, [SYSTEM], { remove: ['audit:read'] }))).code).toBe('SELF_CHANGE');
    expect((await refusal(adminService.updateUser(SYSTEM, SYSTEM, details))).code).toBe('SELF_CHANGE');
  });
});

describe('permissions', () => {
  it('open and close pages and actions for one person, not for their role', async () => {
    expect((await refusal(invoiceService.getInvoices(CREDIT))).status).toBe(403);
    await adminService.changePermissions(SYSTEM, [CREDIT], { add: ['invoice:read'], remove: ['credit:decide'] });
    const marcus = await find(CREDIT);
    expect(marcus.permissionChanges).toEqual({ added: ['invoice:read'], removed: ['credit:decide'] });
    expect(canOpen(marcus, '/invoices?tab=all')).toBe(true);
    expect((await invoiceService.getInvoices(CREDIT)).length).toBeGreaterThan(0);
    expect((await refusal(creditService.submitCreditDecision(CREDIT, 'ord-125', { decision: 'APPROVED', reasonCode: 'CR-01', reasonText: 'Fine' }))).status).toBe(403);
    expect((await creditService.getCreditQueue(CREDIT)).every((o) => o.allowedActions.length === 0)).toBe(true);
    expect(navForRole('CREDIT_CONTROL').some((i) => i.path === '/invoices')).toBe(false);
  });

  it('leave no trace once put back to the role default', async () => {
    await adminService.changePermissions(SYSTEM, [CREDIT], { add: ['invoice:read'] });
    await adminService.changePermissions(SYSTEM, [CREDIT], { remove: ['invoice:read'] });
    expect((await find(CREDIT)).permissionChanges).toBeUndefined();
  });

  it('change for several people together, or for nobody', async () => {
    await adminService.changePermissions(SYSTEM, [CREDIT, PICKER], { add: ['report:read'] });
    for (const id of [CREDIT, PICKER]) expect(permissionsFor(await find(id)).has('report:read')).toBe(true);
    expect((await refusal(adminService.changePermissions(SYSTEM, [SALES, 'nobody'], { add: ['report:read'] }))).status).toBe(404);
    expect(permissionsFor(await find(SALES)).has('report:read')).toBe(false);
  });

  it('start again when the role changes', async () => {
    const user = await adminService.createUser(SYSTEM, details);
    await adminService.changePermissions(SYSTEM, [user.id], { add: ['invoice:read'] });
    const edited = await adminService.updateUser(SYSTEM, user.id, { ...details, role: 'MANAGER' });
    expect(edited.permissionChanges).toBeUndefined();
    expect([...permissionsFor(edited)]).toContain('report:read');
  });

  it('are recorded in the audit log in words', async () => {
    await adminService.changePermissions(SYSTEM, [CREDIT], { add: ['invoice:read'], remove: ['credit:decide'] });
    const [entry] = await adminService.getAuditLogs(SYSTEM, { entityId: CREDIT });
    expect(entry.eventType).toBe('USER_PERMISSIONS_CHANGED');
    expect(permissionChangeText(entry.newState)).toBe('Added: See invoices. Removed: Record credit decisions.');
  });

  it('never narrow what someone sees when one is added', async () => {
    const before = (await clientService.getClients(CREDIT)).length;
    await adminService.changePermissions(SYSTEM, [CREDIT], { add: ['order:read:own', 'order:read:released'] });
    expect((await clientService.getClients(CREDIT)).length).toBe(before);
    expect((await orderService.getOrderById(CREDIT, 'ord-126'))?.creditAssessment).not.toBeNull();
  });

  it('each appear in exactly one group', () => {
    const grouped = PERMISSION_GROUPS.flatMap((g) => g.permissions).sort();
    expect(grouped).toEqual((Object.keys(PERMISSION_LABELS) as PermissionCode[]).sort());
  });

  it('give every starting user the menu of their role', () => {
    for (const user of seedUsers) expect(navForUser(user)).toEqual(navForRole(user.roles[0]));
  });
});
