import axios from 'axios';

const BASE = import.meta.env.DEV ? 'http://localhost:3001' : '';

const api = axios.create({
  baseURL: BASE,
  headers: { 'Content-Type': 'application/json' },
  timeout: 30000,
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    const msg = err?.response?.data?.error ?? err.message ?? 'Unknown error';
    return Promise.reject(new Error(msg));
  }
);

export default api;
