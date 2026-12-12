import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Dev and preview forward /api to the Fastify process, which reads the same
// PORT variable, so the two sides cannot drift apart. In production the same
// server serves dist and the proxy is not used at all.
const apiProxy = {
  '/api': `http://localhost:${process.env.PORT ?? '8080'}`,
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
