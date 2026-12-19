import { defineConfig } from 'vite'

/** Demo site (GitHub Pages). It imports the library straight from `src`. */
export default defineConfig({
  root: 'site',
  base: './',
  // `shuku` is mapped to `src/index.ts` by the paths in tsconfig.json.
  resolve: { tsconfigPaths: true },
  build: {
    target: 'es2020',
    outDir: '../site-dist',
    emptyOutDir: true,
  },
})
