import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

/** Demo site (GitHub Pages). It imports the library straight from `src`. */
export default defineConfig({
  root: 'site',
  base: './',
  resolve: {
    alias: { shuku: fileURLToPath(new URL('./src/index.ts', import.meta.url)) },
  },
  build: {
    target: 'es2020',
    outDir: '../site-dist',
    emptyOutDir: true,
  },
})
