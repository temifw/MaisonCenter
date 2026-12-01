import { useState, useEffect, useCallback } from 'react';
import { authService, type AuthUser } from '../services/authService';
import { AuthContext } from './useAuth';

// The last known staff identity, so a full-page navigation doesn't flash
// a spinner (or bounce to sign-in) while /auth/me is re-checked.
function readCachedUser(): AuthUser | null {
  if (!localStorage.getItem('authToken')) return null;
  try {
    const raw = localStorage.getItem('authUser');
    return raw ? (JSON.parse(raw) as AuthUser) : null;
  } catch {
    localStorage.removeItem('authUser');
    return null;
  }
}

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<AuthUser | null>(readCachedUser);
  // Only "loading" if there's a stored token to validate.
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem('authToken')));

  // On first load (and after full-page navigations) re-validate the
  // session from the token we stored in localStorage.
  useEffect(() => {
    if (!localStorage.getItem('authToken')) return;
    authService
      .getCurrentUser()
      .then((res) => {
        const { user, isStaff, role } = res.data;
        const hydratedUser = { ...user, isStaff, role };
        setUser(hydratedUser);
        if (isStaff) {
          localStorage.setItem('authUser', JSON.stringify(hydratedUser));
        } else {
          localStorage.removeItem('authUser');
        }
      })
      .catch(() => {
        // Keep the cached identity for transient /auth/me failures.
        // A 401 still clears the token in the HTTP interceptor.
      })
      .finally(() => setLoading(false));
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const res = await authService.login(email, password);
    const { token, user } = res.data;
    localStorage.setItem('authToken', token);
    localStorage.setItem('authUser', JSON.stringify(user));
    setUser(user);
    return user as AuthUser;
  }, []);

  const logout = useCallback(() => {
    authService.logout().catch(() => {});
    localStorage.removeItem('authToken');
    localStorage.removeItem('authUser');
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
