import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, proxy: { '/api': 'http://localhost:3305' } },
  test: { environment: 'jsdom', setupFiles: './tests/setup.js' }
});
