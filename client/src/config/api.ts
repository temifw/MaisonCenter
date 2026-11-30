// The API is served from the same site under /api — by Vercel in
// production and by the Vite dev proxy locally (vite.config.ts). Set
// VITE_API_URL only to point at an API on a different host.
export const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';
