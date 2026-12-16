import { defineConfig } from 'vite';

export default defineConfig({
  base: '/wkf-campus-3d/',
  server: {
    port: 5173,
    open: false,
  },
  build: {
    outDir: 'dist',
    chunkSizeWarningLimit: 1200,
  },
});
