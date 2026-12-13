import { resolve } from 'node:path';
import { defineConfig } from 'vite';

// Three pages: the landscape edition at the root, the workshop edition under
// /workshop/ and the city edition under /city/. Asset paths are relative so the
// build works at any URL prefix (GitHub Pages serves it under /<repo-name>/).
export default defineConfig({
  base: './',
  build: {
    chunkSizeWarningLimit: 800,
    rolldownOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        workshop: resolve(import.meta.dirname, 'workshop/index.html'),
        city: resolve(import.meta.dirname, 'city/index.html'),
      },
    },
  },
});
