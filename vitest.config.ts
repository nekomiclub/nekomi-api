import { defineConfig } from 'vitest/config';



export default defineConfig({
  resolve: {
    tsconfigPaths: true,
  },
  test: {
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