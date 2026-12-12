import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The API address lives here and only here: dev and preview forward /api to
// the Fastify process. In production the same server serves dist, so the
// proxy is a dev-only concern.
const apiProxy = {
  '/api': 'http://localhost:8080',
};

export default defineConfig({
  root: 'client',
  plugins: [react()],
  build: {
    outDir: '../dist',
    emptyOutDir: true,
  },
  server: {
    proxy: apiProxy,
  },
  preview: {
    proxy: apiProxy,
  },
});
