import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { fetchCurrentUserRequest, loginRequest, registerRequest } from '../api/authApi';
import { TOKEN_STORAGE_KEY } from '../api/axiosClient';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_STORAGE_KEY));
  const [initializing, setInitializing] = useState(Boolean(localStorage.getItem(TOKEN_STORAGE_KEY)));

  const persistSession = useCallback((nextUser, nextToken) => {
    localStorage.setItem(TOKEN_STORAGE_KEY, nextToken);
    setToken(nextToken);
    setUser(nextUser);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    setToken(null);
    setUser(null);
  }, []);

  const refreshUser = useCallback(async () => {
    const activeToken = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!activeToken) {
      setUser(null);
      setInitializing(false);
      return null;
    }

    try {
      const currentUser = await fetchCurrentUserRequest();
      setUser(currentUser);
      return currentUser;
    } catch {
      logout();
      return null;
    } finally {
      setInitializing(false);
    }
  }, [logout]);

  useEffect(() => {
    if (token) {
      refreshUser();
    } else {
      setInitializing(false);
    }
  }, [token, refreshUser]);

  useEffect(() => {
    const handleUnauthorized = () => {
      setToken(null);
      setUser(null);
    };
    window.addEventListener('auth:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('auth:unauthorized', handleUnauthorized);
  }, []);

  const login = useCallback(async (credentials) => {
    const data = await loginRequest(credentials);
    persistSession(data.user, data.token);
    return data.user;
  }, [persistSession]);

  const register = useCallback(async (payload) => {
    const data = await registerRequest(payload);
    persistSession(data.user, data.token);
    return data.user;
  }, [persistSession]);

  const value = useMemo(() => ({
    user,
    token,
    initializing,
    isAuthenticated: Boolean(user && token),
    isAdmin: user?.role === 'admin',
    login,
    register,
    logout,
    refreshUser
  }), [user, token, initializing, login, register, logout, refreshUser]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used inside an AuthProvider.');
  }
  return context;
}
