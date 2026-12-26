import { defineConfig } from 'vitest/config'

// vite.config.ts（root が src/web）を読まないよう、別に置く
export default defineConfig({
  test: {
    include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.ts'],
  },
})
