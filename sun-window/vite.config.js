import { defineConfig } from 'vite';

// relative base: the built folder works from any path
export default defineConfig({
  base: './',
  esbuild: { charset: 'ascii' },
  build: { target: 'esnext', chunkSizeWarningLimit: 4000 },
});
