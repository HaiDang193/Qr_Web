import { eq, sql } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../../src/db/client.js';
import { customerProfiles, qrCodes } from '../../src/db/schema.js';
import { insertCustomerProfile, insertUser, resetDatabase } from '../helpers/db.js';

const UNIQUE_VIOLATION = /UNIQUE constraint failed/;
const CHECK_VIOLATION = /CHECK constraint failed/;
const FOREIGN_KEY_VIOLATION = /FOREIGN KEY constraint failed/;

/** The message of the innermost error (Drizzle wraps driver errors). */
function rootMessage(err: unknown): string {
  let current = err as Error;
  while (current.cause instanceof Error) current = current.cause;
  return current.message;
}

async function expectDbError(promise: PromiseLike<unknown>, expected: RegExp) {
  const err: unknown = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(err, `expected ${expected}`).not.toBeNull();
  expect(rootMessage(err)).toMatch(expected);
}

describe('database schema', () => {
  beforeEach(resetDatabase);

  it('has all expected tables after migrations', async () => {
    const tables = db.all<{ name: string }>(
      sql`SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name`,
    );
    // Leaves out the internal tables of SQLite and of the migration tool.
    expect(tables.map((t) => t.name).filter((name) => !/^(sqlite_|__)/.test(name))).toEqual([
      'audit_logs',
      'customer_profiles',
      'medical_content',
      'otp_verifications',
      'qr_codes',
      'qr_scan_events',
      'refresh_tokens',
      'stored_objects',
      'users',
    ]);
  });

  describe('users', () => {
    it('requires an email or a phone', async () => {
      await expectDbError(insertUser({ email: null, phone: null }), CHECK_VIOLATION);
    });

    it('accepts phone-only accounts', async () => {
      const user = await insertUser({ email: null, phone: '+84912345678' });
      expect(user.phone).toBe('+84912345678');
    });

    it('enforces unique email and phone', async () => {
      await insertUser({ email: 'dup@example.com', phone: '+84900000001' });
      await expectDbError(insertUser({ email: 'dup@example.com' }), UNIQUE_VIOLATION);
      await expectDbError(
        insertUser({ email: 'other@example.com', phone: '+84900000001' }),
        UNIQUE_VIOLATION,
      );
    });

    it('rejects non-normalised email and phone values', async () => {
      await expectDbError(insertUser({ email: 'Upper@Example.com' }), CHECK_VIOLATION);
      await expectDbError(insertUser({ phone: '0912345678' }), CHECK_VIOLATION);
    });

    it('defaults to an active account that must change its password', async () => {
      const user = await insertUser();
      expect(user.status).toBe('ACTIVE');
      expect(user.mustChangePassword).toBe(true);
      expect(user.failedLoginCount).toBe(0);
    });
  });

  describe('customer_profiles', () => {
    it('stores date of birth as a plain date without timezone shift', async () => {
      const user = await insertUser();
      await insertCustomerProfile(user.id, { dateOfBirth: '2006-03-19' });
      const [profile] = await db
        .select()
        .from(customerProfiles)
        .where(eq(customerProfiles.userId, user.id));
      expect(profile?.dateOfBirth).toBe('2006-03-19');
    });

    it('stores weight and height as numbers', async () => {
      const user = await insertUser();
      const profile = await insertCustomerProfile(user.id, { weightKg: 60.5, heightCm: 170 });
      expect(profile.weightKg).toBe(60.5);
      expect(profile.heightCm).toBe(170);
      expect(profile.bloodGroup).toBe('UNKNOWN');
    });

    it('rejects unreasonable body measurements and empty names', async () => {
      const user = await insertUser();
      await expectDbError(insertCustomerProfile(user.id, { weightKg: 0 }), CHECK_VIOLATION);
      await expectDbError(insertCustomerProfile(user.id, { heightCm: 400 }), CHECK_VIOLATION);
      await expectDbError(insertCustomerProfile(user.id, { fullName: '   ' }), CHECK_VIOLATION);
    });

    it('requires an existing user', async () => {
      await expectDbError(
        insertCustomerProfile('00000000-0000-4000-8000-000000000000'),
        FOREIGN_KEY_VIOLATION,
      );
    });
  });

  describe('qr_codes', () => {
    it('allows only one active QR per customer', async () => {
      const user = await insertUser();
      await db.insert(qrCodes).values({ userId: user.id, token: 'token-a' });
      await expectDbError(
        db.insert(qrCodes).values({ userId: user.id, token: 'token-b' }),
        UNIQUE_VIOLATION,
      );
    });

    it('allows a new active QR once the previous one is revoked', async () => {
      const user = await insertUser();
      const [first] = await db
        .insert(qrCodes)
        .values({ userId: user.id, token: 'token-a' })
        .returning();
      await db
        .update(qrCodes)
        .set({ status: 'REVOKED', revokedAt: new Date() })
        .where(eq(qrCodes.id, first!.id));
      await db.insert(qrCodes).values({ userId: user.id, token: 'token-b' });

      const rows = await db.select().from(qrCodes).where(eq(qrCodes.userId, user.id));
      expect(rows.map((r) => r.status).sort()).toEqual(['ACTIVE', 'REVOKED']);
    });

    it('keeps tokens globally unique', async () => {
      const a = await insertUser();
      const b = await insertUser();
      await db.insert(qrCodes).values({ userId: a.id, token: 'same-token' });
      await expectDbError(
        db.insert(qrCodes).values({ userId: b.id, token: 'same-token' }),
        UNIQUE_VIOLATION,
      );
    });

    it('requires revoked_at exactly when status is REVOKED', async () => {
      const user = await insertUser();
      await expectDbError(
        db.insert(qrCodes).values({ userId: user.id, token: 't1', status: 'REVOKED' }),
        CHECK_VIOLATION,
      );
      await expectDbError(
        db.insert(qrCodes).values({ userId: user.id, token: 't2', revokedAt: new Date() }),
        CHECK_VIOLATION,
      );
    });
  });
});
