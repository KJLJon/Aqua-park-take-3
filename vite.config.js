import { defineConfig } from 'vite';

export default defineConfig({
  base: '/Aqua-park-take-3/',
  build: {
    outDir: 'dist',
    assetsInlineLimit: 0,
  },
  server: {
    host: true,
  },
});
