import { useState, useEffect, useCallback } from 'react';
import { authService, type AuthUser } from '../services/authService';
import { AuthContext } from './useAuth';

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  // Only "loading" if there's a stored token to validate.
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem('authToken')));

  // On first load (and after full-page navigations) rebuild the session
  // from the token we stored in localStorage.
  useEffect(() => {
    if (!localStorage.getItem('authToken')) return;
    authService
      .getCurrentUser()
      .then((res) => {
        const { user, isStaff, role } = res.data;
        setUser({ ...user, isStaff, role });
      })
      .catch(() => {
        localStorage.removeItem('authToken'); // token invalid/expired
      })
      .finally(() => setLoading(false));
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const res = await authService.login(email, password);
    const { token, user } = res.data;
    localStorage.setItem('authToken', token);
    setUser(user);
    return user as AuthUser;
  }, []);

  const logout = useCallback(() => {
    authService.logout().catch(() => {});
    localStorage.removeItem('authToken');
    setUser(null);
    window.location.href = '/admin/sign-in';
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, loading, isStaff: !!user?.isStaff, login, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
};
