import { createContext, useContext, useState } from 'react';
import { Navigate, useLocation } from 'react-router';
import api from '../api/axios';

const AuthContext = createContext(null);

function readUser() {
  try { return JSON.parse(localStorage.getItem('rz_user')); } catch { return null; }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(readUser);
  const [token, setToken] = useState(() => localStorage.getItem('rz_token'));

  const login = async (email, password) => {
    const { data } = await api.post('/auth/login', { email, password });
    localStorage.setItem('rz_token', data.accessToken);
    localStorage.setItem('rz_user', JSON.stringify(data.user));
    setToken(data.accessToken);
    setUser(data.user);
    return data.user;
  };

  const logout = () => {
    localStorage.removeItem('rz_token');
    localStorage.removeItem('rz_user');
    setToken(null);
    setUser(null);
  };

  /** ADMIN may do everything */
  const can = (...roles) => !!user && (user.role === 'ADMIN' || roles.includes(user.role));

  return <AuthContext.Provider value={{ user, token, login, logout, can }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);

/** Wraps a staff page: sends to sign-in if needed, blocks roles that may not see it. */
export function RequireStaff({ roles = [], children }) {
  const { user, can } = useAuth();
  const loc = useLocation();
  if (!user) return <Navigate to={`/staff/login?next=${encodeURIComponent(loc.pathname)}`} replace />;
  if (roles.length && !can(...roles)) return <Navigate to={homeFor(user.role)} replace />;
  return children;
}

export const homeFor = (role) => (role === 'KITCHEN' ? '/kitchen' : '/staff');
