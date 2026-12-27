import { defineConfig } from 'vitest/config'

// vite.config.ts（root が src/web）を読まないよう、別に置く
export default defineConfig({
  test: {
    include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.ts'],
    // DB が要るテストは npm run test:db で流す
    exclude: ['**/node_modules/**', ...(process.env.TEST_DB ? [] : ['**/*.db.test.ts'])],
  },
})
