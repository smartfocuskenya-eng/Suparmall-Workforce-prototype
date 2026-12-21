import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The frontend talks to the Express API under /api/v1. In development Vite proxies
// /api to the backend on :4000; in production serve the built dist/ behind the same origin.
export default defineConfig({
  base: process.env.BASE_PATH || '/',
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:4000', changeOrigin: true },
    },
  },
  // `vite preview` serves the production build on :4173 and proxies /api to the
  // same backend, so the built app works even when the dev server is unavailable.
  preview: {
    port: 4173,
    proxy: {
      '/api': { target: 'http://localhost:4000', changeOrigin: true },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    chunkSizeWarningLimit: 1600,
  },
});
