import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const api = { '/api': 'http://127.0.0.1:3105' };

export default defineConfig({
  plugins: [react()],
  server: { proxy: api },
  preview: { proxy: api },
  test: { environment: 'jsdom', setupFiles: ['./tests/setup.js'], include: ['tests/*.test.{js,jsx}'] }
});
