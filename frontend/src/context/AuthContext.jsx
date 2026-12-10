import React, { createContext, useContext, useEffect, useState } from 'react';
import { authService } from '../services';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('flowpicsart_user');
    return saved ? JSON.parse(saved) : null;
  });
  const [token, setToken] = useState(() => localStorage.getItem('flowpicsart_token'));
  const [loading, setLoading] = useState(Boolean(localStorage.getItem('flowpicsart_token')));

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

  const login = async (username, password) => {
    const res = await authService.login(username, password);
    localStorage.setItem('flowpicsart_token', res.access_token);
    localStorage.setItem('flowpicsart_user', JSON.stringify(res.user));
    setToken(res.access_token);
    setUser(res.user);
    return res;
  };

  const logout = async () => {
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

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
