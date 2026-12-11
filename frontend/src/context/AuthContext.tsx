import React, { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { authService } from '../services';
import type { AdminUser, LoginResponse } from '../types';

export interface AuthContextValue {
  user: AdminUser | null;
  token: string | null;
  loading: boolean;
  isAuthenticated: boolean;
  login: (username: string, password: string) => Promise<LoginResponse>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AdminUser | null>(() => {
    const saved = localStorage.getItem('flowpicsart_user');
    return saved ? (JSON.parse(saved) as AdminUser) : null;
  });
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('flowpicsart_token'));
  const [loading, setLoading] = useState<boolean>(Boolean(localStorage.getItem('flowpicsart_token')));

  useEffect(() => {
    if (!token) {
      setLoading(false);
      return;
    }
    authService
      .me()
      .then((profile) => {
        setUser(profile);
        localStorage.setItem('flowpicsart_user', JSON.stringify(profile));
      })
      .catch(() => {
        localStorage.removeItem('flowpicsart_token');
        localStorage.removeItem('flowpicsart_user');
        setToken(null);
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, [token]);

  const login = async (username: string, password: string): Promise<LoginResponse> => {
    const res = await authService.login(username, password);
    localStorage.setItem('flowpicsart_token', res.access_token);
    localStorage.setItem('flowpicsart_user', JSON.stringify(res.user));
    setToken(res.access_token);
    setUser(res.user);
    return res;
  };

  const logout = async (): Promise<void> => {
    try {
      if (token) await authService.logout();
    } catch {
      // Ignore network errors on logout
    } finally {
      localStorage.removeItem('flowpicsart_token');
      localStorage.removeItem('flowpicsart_user');
      setToken(null);
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider value={{ user, token, loading, isAuthenticated: Boolean(token && user), login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
