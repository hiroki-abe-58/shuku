import { defineConfig } from 'vitest/config'

/**
 * Library build. `vite build` emits the ES module, `vite build --mode global`
 * adds the `<script>`-tag bundle that exposes `window.shuku`.
 */
export default defineConfig(({ mode }) => {
  const global = mode === 'global'
  return {
    build: {
      target: 'es2020',
      sourcemap: true,
      emptyOutDir: !global,
      lib: global
        ? { entry: 'src/global.ts', name: 'shuku', formats: ['iife'], fileName: () => 'shuku.global.js' }
        : { entry: 'src/index.ts', formats: ['es'], fileName: () => 'shuku.js' },
    },
    test: {
      include: ['test/**/*.test.ts'],
    },
  }
})
