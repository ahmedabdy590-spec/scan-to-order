import axios from 'axios';

export const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:3000').replace(/\/$/, '');

const api = axios.create({ baseURL: API_URL, timeout: 20000 });

// Staff token goes on every request when signed in
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('rz_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Signed out by the server: clear the session and go to the sign-in page
api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401 && localStorage.getItem('rz_token') && !err.config.url.includes('/auth/login')) {
      localStorage.removeItem('rz_token');
      localStorage.removeItem('rz_user');
      if (!location.pathname.startsWith('/staff/login')) location.assign('/staff/login');
    }
    return Promise.reject(err);
  },
);

/** The server's message for a failed request, in plain words. */
export function errorMessage(err) {
  const m = err?.response?.data?.message;
  if (Array.isArray(m)) return m.join('. ');
  if (m) return m;
  if (err?.code === 'ERR_NETWORK') return 'Cannot reach the server. Check your connection.';
  return 'Something went wrong. Please try again.';
}

export default api;
