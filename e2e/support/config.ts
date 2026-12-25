import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

export const ROOT_DIR = resolve(import.meta.dirname, '..', '..');

const WEB_PORT = 4174;
const WORK_DIR = join(tmpdir(), 'qrcare-e2e');

export const E2E = {
  webUrl: `http://localhost:${WEB_PORT}`,
  webPort: WEB_PORT,
  workDir: WORK_DIR,
  /** Answers once the Worker is up and the admin account exists. */
  readyUrl: `http://127.0.0.1:${WEB_PORT + 1}`,
  outboxFile: join(WORK_DIR, 'outbox.jsonl'),
  adminStorageState: join(ROOT_DIR, 'e2e', '.auth', 'admin.json'),
  admin: {
    email: 'admin@e2e.qrcare.test',
    initialPassword: 'E2eInitial-Pass-2026',
    password: 'E2eAdmin-Pass-2026',
  },
};

/** Variables and secrets for the Worker under test (never used outside end-to-end runs). */
export function workerVars(): Record<string, string> {
  return {
    // "test" disables rate limiting (the suite logs in many times from one address) and
    // keeps the server log quiet. Everything else mirrors a production-like setup.
    NODE_ENV: 'test',
    APP_ORIGIN: E2E.webUrl,
    PUBLIC_QR_BASE_URL: E2E.webUrl,
    JWT_ACCESS_SECRET: 'e2e-only-jwt-secret-not-used-anywhere-else-000000',
    OTP_SECRET: 'e2e-only-otp-secret-not-used-anywhere-else-000000',
    SETUP_TOKEN: 'e2e-only-setup-token-not-used-anywhere-else-0000',
    EMAIL_PROVIDER: 'console',
    SMS_PROVIDER: 'console',
    DEV_OUTBOX_LOG: 'true',
  };
}
