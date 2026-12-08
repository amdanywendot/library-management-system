import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, apiRequest } from '../api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const requestVersion = useRef(0);

  const restoreSession = useCallback(async () => {
    const version = ++requestVersion.current;
    setError('');
    setLoading(true);
    if (!localStorage.getItem('token')) {
      if (version === requestVersion.current) {
        setUser(null);
        setLoading(false);
      }
      return;
    }

    try {
      const profile = await apiRequest('/auth/me');
      if (version === requestVersion.current) setUser(profile);
    } catch (requestError) {
      if (version !== requestVersion.current) return;
      setUser(null);
      if (requestError instanceof ApiError && requestError.status === 401) {
        localStorage.removeItem('token');
      } else {
        setError(requestError.message || 'Could not verify your account.');
      }
    } finally {
      if (version === requestVersion.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    restoreSession();
  }, [restoreSession]);

  const signIn = useCallback(async (path, credentials) => {
    const version = ++requestVersion.current;
    setError('');
    try {
      const result = await apiRequest(path, {
        method: 'POST',
        body: JSON.stringify(credentials),
      });
      if (version === requestVersion.current) {
        localStorage.setItem('token', result.access_token);
        setUser(result.user);
      }
      return result.user;
    } finally {
      if (version === requestVersion.current) setLoading(false);
    }
  }, []);

  const signOut = useCallback(() => {
    requestVersion.current += 1;
    localStorage.removeItem('token');
    setUser(null);
    setError('');
    setLoading(false);
  }, []);

  const value = useMemo(
    () => ({ user, loading, error, signIn, signOut, retrySession: restoreSession }),
    [user, loading, error, signIn, signOut, restoreSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const auth = useContext(AuthContext);
  if (!auth) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return auth;
}
