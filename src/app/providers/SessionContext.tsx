import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import { permissionsFor } from '@/src/app/config/permissions';
import { ROLE_BY_CODE } from '@/src/app/config/roles';
import { readStored, writeStored } from '@/src/lib/storage';
import { sessionService } from '@/src/services';
import type { PermissionCode, RoleCode, UserPreferences, UserRecord } from '@/src/types/domain';

/** Which user is signed in. A user id, not a credential, and gone when the tab closes. */
const USER_KEY = 'raglan-oms-user';
const PREFERENCES_KEY = 'raglan-oms-preferences';

export const DEFAULT_PREFERENCES: UserPreferences = {
  tableDensity: 'comfortable',
  defaultOrderPageSize: 15,
  defaultLandingRoute: '/',
  confirmBeforeSubmit: true,
};

interface Session {
  usersQuery: UseQueryResult<UserRecord[]>;
  activeUser: UserRecord | null;
  preferences: UserPreferences;
  updatePreferences: (patch: Partial<UserPreferences>) => void;
  signIn: (email: string, password: string) => Promise<UserRecord>;
  switchUser: (userId: string) => Promise<UserRecord>;
  /** Becomes the first active user who holds this role. */
  switchRole: (role: RoleCode) => Promise<UserRecord>;
  endSession: () => Promise<void>;
  resetData: () => Promise<void>;
}

const SessionContext = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [userId, setUserId] = useState<string | null>(() => readStored<string | null>(USER_KEY, null, 'visit'));
  const [preferences, setPreferences] = useState<UserPreferences>(() => ({
    ...DEFAULT_PREFERENCES,
    ...readStored<Partial<UserPreferences>>(PREFERENCES_KEY, {}),
  }));

  const chooseUser = useCallback((id: string | null) => {
    setUserId(id);
    writeStored(USER_KEY, id, 'visit');
  }, []);

  const usersQuery = useQuery({
    queryKey: ['accounts'],
    queryFn: async () => {
      const signedIn = await sessionService.signedInUserId();
      // A real session decides who this is, and ends here too when it has run out.
      if (signedIn !== undefined) chooseUser(signedIn);
      return sessionService.getAccounts();
    },
  });
  const activeUser = usersQuery.data?.find((u) => u.id === userId && u.status === 'ACTIVE') ?? null;

  const enter = useCallback(
    async (user: UserRecord) => {
      await queryClient.invalidateQueries({ queryKey: ['accounts'] });
      chooseUser(user.id);
      return user;
    },
    [chooseUser, queryClient],
  );

  const signIn = useCallback(async (email: string, password: string) => enter(await sessionService.signIn(email, password)), [enter]);

  const switchUser = useCallback(async (id: string) => enter(await sessionService.startSession(id)), [enter]);

  const switchRole = useCallback(
    async (role: RoleCode) => {
      const candidates = (await sessionService.getAccounts()).filter((u) => u.status === 'ACTIVE' && u.roles[0] === role);
      const user = candidates.find((u) => u.id === ROLE_BY_CODE[role].defaultUserId) ?? candidates[0];
      if (!user) throw new Error(`No active user has the ${ROLE_BY_CODE[role].label} role. Reset the data to bring one back.`);
      return switchUser(user.id);
    },
    [switchUser],
  );

  const endSession = useCallback(async () => {
    // Signed out on this screen whatever happens, even with no connection.
    await sessionService.signOut().catch(() => undefined);
    chooseUser(null);
    // The next person here must not see what this one had open.
    queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== 'accounts' });
  }, [chooseUser, queryClient]);

  const resetData = useCallback(async () => {
    await sessionService.resetData();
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
    () => ({ usersQuery, activeUser, preferences, updatePreferences, signIn, switchUser, switchRole, endSession, resetData }),
    [usersQuery, activeUser, preferences, updatePreferences, signIn, switchUser, switchRole, endSession, resetData],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

/** For the login page and the route guard, where no user may be chosen yet. */
export function useOptionalSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error('useOptionalSession must be used inside SessionProvider.');
  return session;
}

/** For pages behind the route guard, where there is always a user. */
export function useSession() {
  const { activeUser, ...session } = useOptionalSession();
  if (!activeUser) throw new Error('useSession must be used behind the route guard.');
  const permissions = useMemo(() => permissionsFor(activeUser), [activeUser]);
  return {
    ...session,
    activeUser,
    activeRole: activeUser.roles[0],
    /** Decides what to show. It protects nothing: the real API must check every request itself. */
    hasPermission: (permission: PermissionCode) => permissions.has(permission),
  };
}
