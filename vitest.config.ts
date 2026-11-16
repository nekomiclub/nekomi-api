import { defineConfig } from 'vitest/config';



export default defineConfig({
  resolve: {
    tsconfigPaths: true,
  },
  test: {
    env: {
      API_KEY_SK: '~test'
    },
    setupFiles: [
      './src/services/openapi/setup.ts'
    ],
    exclude: [
      '**/node_modules/**',
      '**/dist/**',
      '**/build/**',
    ]
  }
});