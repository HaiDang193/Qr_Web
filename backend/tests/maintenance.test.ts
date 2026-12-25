import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../src/db/client.js';
import { otpVerifications, refreshTokens } from '../src/db/schema.js';
import { purgeStaleAuthRecords } from '../src/services/maintenance.service.js';
import { createCustomer } from './helpers/auth.js';
import { resetDatabase } from './helpers/db.js';

describe('maintenance', () => {
  beforeEach(resetDatabase);

  it('purges expired sessions, long-revoked tokens and old OTPs, keeping the rest', async () => {
    const user = await createCustomer();
    const day = 24 * 60 * 60 * 1000;
    const now = new Date();
    const family = '00000000-0000-4000-8000-000000000001';
    await db.insert(refreshTokens).values([
      {
        userId: user.id,
        familyId: family,
        tokenHash: 'expired',
        expiresAt: new Date(now.getTime() - day),
      },
      {
        userId: user.id,
        familyId: family,
        tokenHash: 'revoked-long-ago',
        expiresAt: new Date(now.getTime() + day),
        revokedAt: new Date(now.getTime() - 40 * day),
      },
      {
        userId: user.id,
        familyId: family,
        tokenHash: 'recently-revoked',
        expiresAt: new Date(now.getTime() + day),
        revokedAt: new Date(now.getTime() - day),
      },
      {
        userId: user.id,
        familyId: family,
        tokenHash: 'live',
        expiresAt: new Date(now.getTime() + day),
      },
    ]);
    await db.insert(otpVerifications).values([
      {
        userId: user.id,
        channel: 'EMAIL',
        purpose: 'PASSWORD_RESET',
        otpHash: 'old',
        expiresAt: new Date(now.getTime() - 2 * day),
        createdAt: new Date(now.getTime() - 2 * day),
      },
      {
        userId: user.id,
        channel: 'EMAIL',
        purpose: 'PASSWORD_RESET',
        otpHash: 'fresh',
        expiresAt: new Date(now.getTime() + 60_000),
      },
    ]);

    expect(await purgeStaleAuthRecords(now)).toEqual({ refreshTokens: 2, otps: 1 });

    const tokens = (await db.select().from(refreshTokens)).map((t) => t.tokenHash).sort();
    expect(tokens).toEqual(['live', 'recently-revoked']);
    const otps = await db
      .select()
      .from(otpVerifications)
      .where(eq(otpVerifications.userId, user.id));
    expect(otps.map((o) => o.otpHash)).toEqual(['fresh']);
  });
});
