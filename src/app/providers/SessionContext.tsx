import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import { permissionsForRoles } from '@/src/app/config/permissions';
import { ROLE_BY_CODE } from '@/src/app/config/roles';
import { readStored, writeStored } from '@/src/lib/storage';
import { sessionService } from '@/src/services';
import type { PermissionCode, RoleCode, UserPreferences, UserRecord } from '@/src/types/domain';

/** Which demo user is signed in. A user id, not a credential, and gone when the tab closes. */
const USER_KEY = 'raglan-oms-demo-user';
const PREFERENCES_KEY = 'raglan-oms-demo-preferences';

export const DEFAULT_PREFERENCES: UserPreferences = {
  tableDensity: 'comfortable',
  defaultOrderPageSize: 15,
  defaultLandingRoute: '/',
  confirmBeforeSubmit: true,
};

interface DemoSession {
  usersQuery: UseQueryResult<UserRecord[]>;
  activeUser: UserRecord | null;
  preferences: UserPreferences;
  updatePreferences: (patch: Partial<UserPreferences>) => void;
  signIn: (email: string, password: string) => Promise<UserRecord>;
  switchUser: (userId: string) => Promise<UserRecord>;
  /** Becomes the first active demo user who holds this role. */
  switchRole: (role: RoleCode) => Promise<UserRecord>;
  endSession: () => void;
  resetDemoData: () => Promise<void>;
}

const SessionContext = createContext<DemoSession | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const usersQuery = useQuery({ queryKey: ['demo-users'], queryFn: () => sessionService.getDemoUsers() });
  const [userId, setUserId] = useState<string | null>(() => readStored<string | null>(USER_KEY, null, 'visit'));
  const [preferences, setPreferences] = useState<UserPreferences>(() => ({
    ...DEFAULT_PREFERENCES,
    ...readStored<Partial<UserPreferences>>(PREFERENCES_KEY, {}),
  }));

  const activeUser = usersQuery.data?.find((u) => u.id === userId && u.status === 'ACTIVE') ?? null;

  const chooseUser = useCallback((id: string | null) => {
    setUserId(id);
    writeStored(USER_KEY, id, 'visit');
  }, []);

  const enter = useCallback(
    async (user: UserRecord) => {
      await queryClient.invalidateQueries({ queryKey: ['demo-users'] });
      chooseUser(user.id);
      return user;
    },
    [chooseUser, queryClient],
  );

  const signIn = useCallback(async (email: string, password: string) => enter(await sessionService.signIn(email, password)), [enter]);

  const switchUser = useCallback(async (id: string) => enter(await sessionService.startSession(id)), [enter]);

  const switchRole = useCallback(
    async (role: RoleCode) => {
      const candidates = (await sessionService.getDemoUsers()).filter((u) => u.status === 'ACTIVE' && u.roles[0] === role);
      const user = candidates.find((u) => u.id === ROLE_BY_CODE[role].defaultUserId) ?? candidates[0];
      if (!user) throw new Error(`No active demo user has the ${ROLE_BY_CODE[role].label} role. Reset the demo data to bring one back.`);
      return switchUser(user.id);
    },
    [switchUser],
  );

  const endSession = useCallback(() => chooseUser(null), [chooseUser]);

  const resetDemoData = useCallback(async () => {
    await sessionService.resetDemoData();
    await queryClient.resetQueries();
  }, [queryClient]);

  const updatePreferences = useCallback((patch: Partial<UserPreferences>) => {
    setPreferences((previous) => {
      const next = { ...previous, ...patch };
      writeStored(PREFERENCES_KEY, next);
      return next;
    });
  }, []);

  const value = useMemo(
    () => ({ usersQuery, activeUser, preferences, updatePreferences, signIn, switchUser, switchRole, endSession, resetDemoData }),
    [usersQuery, activeUser, preferences, updatePreferences, signIn, switchUser, switchRole, endSession, resetDemoData],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

/** For the login page and the route guard, where no demo user may be chosen yet. */
export function useDemoSession(): DemoSession {
  const session = useContext(SessionContext);
  if (!session) throw new Error('useDemoSession must be used inside SessionProvider.');
  return session;
}

/** For pages behind the route guard, where there is always a demo user. */
export function useSession() {
  const { activeUser, ...session } = useDemoSession();
  if (!activeUser) throw new Error('useSession must be used behind the route guard.');
  const permissions = useMemo(() => permissionsForRoles(activeUser.roles), [activeUser.roles]);
  return {
    ...session,
    activeUser,
    activeRole: activeUser.roles[0],
    /** Decides what to show. It protects nothing: the real API must check every request itself. */
    hasPermission: (permission: PermissionCode) => permissions.has(permission),
  };
}
