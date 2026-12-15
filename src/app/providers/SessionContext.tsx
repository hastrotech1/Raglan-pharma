import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { ROLE_BY_CODE } from '@/src/app/config/roles';
import { ROLE_PERMISSION_MATRIX } from '@/src/mock/data/seed';
import { loadMockState } from '@/src/mock/store/mockDb';
import { adminService, resetDemoDatabase } from '@/src/services';
import type { PermissionCode, RoleCode, UserPreferences, UserRecord } from '@/src/types/domain';

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  tableDensity: 'comfortable',
  defaultOrderPageSize: 15,
  defaultLandingRoute: '/',
  dateFormat: 'UK_24H',
  confirmBeforeSubmit: true,
  emailDigest: 'DAILY',
  inAppAlerts: {
    orderStatus: true,
    creditDecisions: true,
    warehouseEscalations: true,
    invoiceExceptions: true,
  },
};

const REMEMBERED_USER_KEY = 'raglan_oms_remembered_user_id';
const USER_PREFS_STORAGE_KEY = 'raglan_oms_user_prefs_v1';
const DEFAULT_DETECTED_USER_ID = 'u-daniel-1';

interface ProfilePatch {
  displayName: string;
  phone?: string;
  jobTitle?: string;
  department?: string;
  branch?: string;
}

interface SessionContextValue {
  isAuthenticated: boolean;
  activeRole: RoleCode;
  activeUser: UserRecord;
  availableUsers: UserRecord[];
  permissions: Set<PermissionCode>;
  userPreferences: UserPreferences;
  hasPermission: (perm: PermissionCode) => boolean;
  signInWithUserId: (userId: string) => Promise<UserRecord>;
  signInWithEmail: (email: string, password: string) => Promise<UserRecord>;
  signOut: () => void;
  switchRole: (role: RoleCode) => void;
  switchAccount: (userId: string) => void;
  updateOwnProfile: (patch: ProfilePatch) => Promise<UserRecord>;
  updateUserPreferences: (patch: Partial<UserPreferences>) => void;
  resetUserPreferences: () => void;
  restoreDefaultDataset: () => void;
  refreshUsers: () => void;
}

const SessionContext = createContext<SessionContextValue | null>(null);

function loadStoredPreferences(): UserPreferences {
  try {
    const raw = window.localStorage.getItem(USER_PREFS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<UserPreferences>;
      return {
        ...DEFAULT_USER_PREFERENCES,
        ...parsed,
        inAppAlerts: {
          ...DEFAULT_USER_PREFERENCES.inAppAlerts,
          ...(typeof parsed.inAppAlerts === 'object' && parsed.inAppAlerts
            ? parsed.inAppAlerts
            : {}),
        },
        emailDigest:
          parsed.emailDigest === 'REALTIME' ||
          parsed.emailDigest === 'DAILY' ||
          parsed.emailDigest === 'OFF'
            ? parsed.emailDigest
            : DEFAULT_USER_PREFERENCES.emailDigest,
      };
    }
  } catch {
    // Ignore storage read errors
  }
  return DEFAULT_USER_PREFERENCES;
}

function getInitialDetectedUserId(users: UserRecord[]): string {
  try {
    const saved = window.localStorage.getItem(REMEMBERED_USER_KEY);
    if (saved && users.some((u) => u.id === saved && u.status === 'ACTIVE')) {
      return saved;
    }
  } catch {
    // Ignore storage read errors
  }
  if (users.some((u) => u.id === DEFAULT_DETECTED_USER_ID && u.status === 'ACTIVE')) {
    return DEFAULT_DETECTED_USER_ID;
  }
  return users.find((u) => u.status === 'ACTIVE')?.id ?? users[0]?.id ?? DEFAULT_DETECTED_USER_ID;
}

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [users, setUsers] = useState<UserRecord[]>(() => [...loadMockState().users]);
  const [activeUserId, setActiveUserId] = useState<string>(() =>
    getInitialDetectedUserId(loadMockState().users),
  );
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [userPreferences, setUserPreferences] = useState<UserPreferences>(loadStoredPreferences);

  const refreshUsers = useCallback(() => {
    setUsers([...loadMockState().users]);
  }, []);

  const activeUser = useMemo(
    () =>
      users.find((u) => u.id === activeUserId && u.status === 'ACTIVE') ??
      users.find((u) => u.status === 'ACTIVE') ??
      users[0],
    [users, activeUserId],
  );

  const activeRole: RoleCode = activeUser?.roles[0] ?? 'SALESMAN';

  const permissions = useMemo(() => {
    const set = new Set<PermissionCode>();
    for (const r of activeUser?.roles ?? []) {
      for (const p of ROLE_PERMISSION_MATRIX[r] ?? []) {
        set.add(p);
      }
    }
    return set;
  }, [activeUser]);

  const hasPermission = useCallback(
    (perm: PermissionCode) => permissions.has(perm),
    [permissions],
  );

  const persistRememberedUser = useCallback((userId: string) => {
    try {
      window.localStorage.setItem(REMEMBERED_USER_KEY, userId);
    } catch {
      // Ignore storage write errors
    }
  }, []);

  const signInWithUserId = useCallback(
    async (userId: string): Promise<UserRecord> => {
      const updated = await adminService.recordLogin(userId);
      setUsers([...loadMockState().users]);
      setActiveUserId(updated.id);
      setIsAuthenticated(true);
      persistRememberedUser(updated.id);
      return updated;
    },
    [persistRememberedUser],
  );

  const signInWithEmail = useCallback(
    async (email: string, password: string): Promise<UserRecord> => {
      const normalised = email.trim().toLowerCase();
      if (!normalised || password.trim().length < 6) {
        throw new Error('Please enter a valid corporate email and password (minimum 6 characters).');
      }
      const currentUsers = loadMockState().users;
      const match = currentUsers.find((u) => u.email.toLowerCase() === normalised);
      if (!match) {
        throw new Error('No corporate account matches that email address.');
      }
      if (match.status !== 'ACTIVE') {
        throw new Error('This account is currently deactivated. Contact your System Administrator.');
      }
      return signInWithUserId(match.id);
    },
    [signInWithUserId],
  );

  const signOut = useCallback(() => {
    setIsAuthenticated(false);
  }, []);

  const switchAccount = useCallback(
    (userId: string) => {
      const state = loadMockState();
      const target = state.users.find((u) => u.id === userId && u.status === 'ACTIVE');
      if (!target) return;
      setActiveUserId(target.id);
      persistRememberedUser(target.id);
      void adminService.recordLogin(target.id).then(() => {
        setUsers([...loadMockState().users]);
      });
    },
    [persistRememberedUser],
  );

  const switchRole = useCallback(
    (role: RoleCode) => {
      const state = loadMockState();
      const def = ROLE_BY_CODE[role];
      const match =
        state.users.find((u) => u.id === def.defaultUserId && u.status === 'ACTIVE') ??
        state.users.find((u) => u.roles.includes(role) && u.status === 'ACTIVE');
      if (match) {
        switchAccount(match.id);
      }
    },
    [switchAccount],
  );

  const updateOwnProfile = useCallback(
    async (patch: ProfilePatch): Promise<UserRecord> => {
      const updated = await adminService.updateOwnProfile(activeUser.id, patch);
      setUsers([...loadMockState().users]);
      return updated;
    },
    [activeUser?.id],
  );

  const updateUserPreferences = useCallback((patch: Partial<UserPreferences>) => {
    setUserPreferences((prev) => {
      const next = { ...prev, ...patch };
      try {
        window.localStorage.setItem(USER_PREFS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage write errors
      }
      return next;
    });
  }, []);

  const resetUserPreferences = useCallback(() => {
    setUserPreferences(DEFAULT_USER_PREFERENCES);
    try {
      window.localStorage.setItem(
        USER_PREFS_STORAGE_KEY,
        JSON.stringify(DEFAULT_USER_PREFERENCES),
      );
    } catch {
      // Ignore storage write errors
    }
  }, []);

  const restoreDefaultDataset = useCallback(() => {
    resetDemoDatabase();
    const freshUsers = [...loadMockState().users];
    setUsers(freshUsers);
    const nextId = freshUsers.some((u) => u.id === activeUserId && u.status === 'ACTIVE')
      ? activeUserId
      : DEFAULT_DETECTED_USER_ID;
    setActiveUserId(nextId);
    persistRememberedUser(nextId);
  }, [activeUserId, persistRememberedUser]);

  useEffect(() => {
    setUsers([...loadMockState().users]);
  }, [activeUserId]);

  return (
    <SessionContext.Provider
      value={{
        isAuthenticated,
        activeRole,
        activeUser,
        availableUsers: users,
        permissions,
        userPreferences,
        hasPermission,
        signInWithUserId,
        signInWithEmail,
        signOut,
        switchRole,
        switchAccount,
        updateOwnProfile,
        updateUserPreferences,
        resetUserPreferences,
        restoreDefaultDataset,
        refreshUsers,
      }}
    >
      {children}
    </SessionContext.Provider>
  );
}

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) {
    throw new Error('useSession must be used inside SessionProvider');
  }
  return ctx;
}
