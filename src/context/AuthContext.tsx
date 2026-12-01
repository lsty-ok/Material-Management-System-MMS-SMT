import React, { createContext, useCallback, useContext, useState } from 'react';
import { apiClient, getActiveSessionUser } from '../lib/api/client';
import { hasPermission, ResourceAction } from '../lib/api/rbac';
import { SessionUser } from '../types/mms';

interface AuthContextValue {
  user: SessionUser | null;
  login: (username: string, password: string) => Promise<SessionUser>;
  logout: () => Promise<void>;
  can: (action: ResourceAction) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(() => getActiveSessionUser());

  const login = useCallback(async (username: string, password: string) => {
    const res = await apiClient.auth.login(username, password);
    setUser(res.user);
    return res.user;
  }, []);

  const logout = useCallback(async () => {
    await apiClient.auth.logout();
    setUser(null);
  }, []);

  const can = useCallback(
    (action: ResourceAction) => {
      if (!user) return false;
      return hasPermission(user, action);
    },
    [user]
  );

  return (
    <AuthContext.Provider value={{ user, login, logout, can }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
