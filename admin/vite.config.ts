import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The admin dashboard lives under /admin on the same site as the
// customer pages and the API (see the root vercel.json). In dev it runs
// on its own port and proxies /api to the local Express server.
export default defineConfig({
  base: '/admin/',
  plugins: [react()],
  server: {
    port: 5174,
    strictPort: true,
    proxy: { '/api': 'http://localhost:3000' },
  },
})
