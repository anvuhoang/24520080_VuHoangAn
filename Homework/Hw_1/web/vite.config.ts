// Homework/Hw_1/web/vite.config.ts
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// The API runs on its own port; the browser only talks to /api on the page's own origin
const api = { '/api': { target: process.env['API_URL'] ?? 'http://localhost:3006', changeOrigin: false } };

export default defineConfig({
  plugins: [react()],
  server: { proxy: api },
  preview: { proxy: api },
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/*.test.{ts,tsx}'],
    restoreMocks: true,
  },
});
