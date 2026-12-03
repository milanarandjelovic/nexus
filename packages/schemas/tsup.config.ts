import { defineConfig, type Options } from 'tsup'

export default defineConfig((options: Options) => ({
  entry: ['src/index.ts'],
  format: ['esm', 'cjs'],
  outExtension({ format }) {
    return format === 'cjs' ? { js: '.js' } : { js: '.mjs' }
  },
  dts: false,
  minify: true,
  external: ['zod'],
  ...options,
}))
