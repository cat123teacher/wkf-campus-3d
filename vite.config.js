import { defineConfig } from 'vite';

export default defineConfig({
  // Root '/' for Firebase Hosting (https://campus-3d.web.app) & local dev;
  // automatically switches to '/wkf-campus-3d/' during GitHub Pages CI builds.
  base: process.env.GITHUB_ACTIONS ? '/wkf-campus-3d/' : '/',
  server: {
    port: 5173,
    open: false,
  },
  build: {
    outDir: 'dist',
    chunkSizeWarningLimit: 1200,
  },
});
