import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { INITIAL_STATE } from '../data/seed';
import { ApiSession, apiService, logAudit } from '../services/api';
import { HospitalState, PageKey, ROLE_PAGES, Role } from '../types';

const STORAGE_KEY = 'health_sphere_demo_v2';
const DARK_KEY = 'health_sphere_dark_v1';

const PAGE_TO_MODULE: Partial<Record<PageKey, string>> = {
  home: 'overview',
  patients: 'patients',
  appointments: 'opd',
  schedules: 'opd',
  consultations: 'opd',
  vitals: 'nursing',
  questionnaires: 'opd',
  beds: 'ipd',
  inpatient_care: 'nursing',
  emergency: 'emergency',
  operations: 'ot',
  rehab: 'rehab',
  lab: 'diagnostics',
  pharmacy: 'pharmacy',
  billing: 'billing',
  insurance: 'insurance',
  admin_masters: 'security',
  reports: 'analytics',
};

interface StoreContextValue {
  state: HospitalState;
  setState: React.Dispatch<React.SetStateAction<HospitalState>>;
  role: Role;
  setRole: (role: Role) => void;
  dark: boolean;
  toggleDark: () => void;
  resetDemo: () => void;
  session: ApiSession | null;
  isFrappeMode: boolean;
  sessionLoading: boolean;
  loginFrappe: (usr: string, pwd: string) => Promise<ApiSession>;
  logoutFrappe: () => Promise<void>;
  refreshSession: () => Promise<void>;
  canAccessPage: (pageKey: PageKey) => boolean;
}

const StoreContext = createContext<StoreContextValue | null>(null);

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [role, setRole] = useState<Role>('Admin');
  const [session, setSession] = useState<ApiSession | null>(null);
  const [sessionLoading, setSessionLoading] = useState<boolean>(true);
  const [dark, setDark] = useState<boolean>(() => localStorage.getItem(DARK_KEY) === '1');
  const [state, setState] = useState<HospitalState>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw) as HospitalState;
    } catch {
      // ignore storage errors
    }
    return INITIAL_STATE;
  });

  const refreshSession = useCallback(async () => {
    setSessionLoading(true);
    try {
      const s = await apiService.checkSession();
      setSession(s);
      if (s) {
        setRole(s.mappedRole);
      }
    } finally {
      setSessionLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem(DARK_KEY, dark ? '1' : '0');
  }, [dark]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage errors
    }
  }, [state]);

  const toggleDark = () => setDark((d) => !d);

  const resetDemo = () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(INITIAL_STATE));
    setState(INITIAL_STATE);
  };

  const loginFrappe = async (usr: string, pwd: string) => {
    const s = await apiService.loginFrappe(usr, pwd);
    setSession(s);
    setRole(s.mappedRole);
    logAudit(s.user, 'Login', 'Session', s.user);
    return s;
  };

  const logoutFrappe = async () => {
    await apiService.logoutFrappe().catch(() => {});
    setSession(null);
  };

  const canAccessPage = (pageKey: PageKey): boolean => {
    if (!ROLE_PAGES[role].includes(pageKey)) return false;
    if (session?.mode === 'frappe') {
      if (session.isAdmin) return true;
      const mod = PAGE_TO_MODULE[pageKey];
      if (mod && !session.allowedModules.includes(mod)) return false;
    }
    return true;
  };

  return (
    <StoreContext.Provider
      value={{
        state,
        setState,
        role,
        setRole,
        dark,
        toggleDark,
        resetDemo,
        session,
        isFrappeMode: session?.mode === 'frappe',
        sessionLoading,
        loginFrappe,
        logoutFrappe,
        refreshSession,
        canAccessPage,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
};

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
