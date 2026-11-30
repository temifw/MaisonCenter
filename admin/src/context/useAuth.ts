import { createContext, useContext } from 'react';
import type { AuthUser } from '../services/authService';

export interface AuthContextType {
  user: AuthUser | null;
  loading: boolean;       // true while we hydrate from a stored token
  isStaff: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  logout: () => void;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
};
