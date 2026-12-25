import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // Gives every test file its own in-memory database, so files can run in parallel.
    setupFiles: ['./tests/setup.ts'],
    env: {
      NODE_ENV: 'test',
      APP_ORIGIN: 'http://localhost:5173',
      JWT_ACCESS_SECRET: 'test-only-jwt-secret-not-used-anywhere-else-0000',
      OTP_SECRET: 'test-only-otp-secret-not-used-anywhere-else-0000',
      SETUP_TOKEN: 'test-only-setup-token-not-used-anywhere-else-000',
      EMAIL_PROVIDER: 'console',
      SMS_PROVIDER: 'console',
    },
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      // These need the Cloudflare runtime; the end-to-end suite runs them for real.
      exclude: ['src/worker/{index,api,images}.ts', 'src/types/**', '**/*.d.ts'],
      reporter: ['text-summary', 'text', 'html'],
      reportsDirectory: 'coverage',
    },
  },
});
