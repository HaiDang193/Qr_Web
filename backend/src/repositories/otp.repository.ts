import type { OtpChannel } from '@qrcare/shared';
import { and, count, desc, eq, gt, isNotNull, isNull, lt, sql } from 'drizzle-orm';
import { db, type DbExecutor } from '../db/client.js';
import { otpVerifications, type OtpVerification } from '../db/schema.js';

const PURPOSE = 'PASSWORD_RESET';

export function latestOtpCreatedAt(userId: string): Date | undefined {
  const row = db
    .select({ createdAt: otpVerifications.createdAt })
    .from(otpVerifications)
    .where(and(eq(otpVerifications.userId, userId), eq(otpVerifications.purpose, PURPOSE)))
    .orderBy(desc(otpVerifications.createdAt))
    .limit(1)
    .get();
  return row?.createdAt;
}

export function countOtpsSince(userId: string, since: Date): number {
  const row = db
    .select({ total: count() })
    .from(otpVerifications)
    .where(
      and(
        eq(otpVerifications.userId, userId),
        eq(otpVerifications.purpose, PURPOSE),
        gt(otpVerifications.createdAt, since),
      ),
    )
    .get();
  return row?.total ?? 0;
}

/** Closes every still-open OTP/reset for the user so only the newest one can be used. */
export function invalidateOpenOtps(userId: string, now: Date, dbx: DbExecutor = db) {
  dbx
    .update(otpVerifications)
    .set({ consumedAt: now })
    .where(and(eq(otpVerifications.userId, userId), isNull(otpVerifications.consumedAt)))
    .run();
}

export function deleteOtpsBefore(userId: string, before: Date, dbx: DbExecutor = db) {
  dbx
    .delete(otpVerifications)
    .where(and(eq(otpVerifications.userId, userId), lt(otpVerifications.createdAt, before)))
    .run();
}

export function insertOtp(
  values: { userId: string; channel: OtpChannel; otpHash: string; expiresAt: Date },
  dbx: DbExecutor,
): void {
  dbx
    .insert(otpVerifications)
    .values({ ...values, purpose: PURPOSE })
    .run();
}

/** The newest OTP for this user and channel that could still be verified. */
export function findOpenOtp(
  userId: string,
  channel: OtpChannel,
  now: Date,
): OtpVerification | undefined {
  const row = db
    .select()
    .from(otpVerifications)
    .where(
      and(
        eq(otpVerifications.userId, userId),
        eq(otpVerifications.purpose, PURPOSE),
        eq(otpVerifications.channel, channel),
        isNull(otpVerifications.consumedAt),
        isNull(otpVerifications.verifiedAt),
        gt(otpVerifications.expiresAt, now),
      ),
    )
    .orderBy(desc(otpVerifications.createdAt))
    .limit(1)
    .get();
  return row;
}

/**
 * Atomically uses up one attempt, but only while attempts remain and the OTP is still open.
 * Spending the attempt *before* comparing means parallel guesses cannot exceed the limit.
 */
export function spendOtpAttempt(id: string, maxAttempts: number, now: Date) {
  const row = db
    .update(otpVerifications)
    .set({ attemptCount: sql`${otpVerifications.attemptCount} + 1` })
    .where(
      and(
        eq(otpVerifications.id, id),
        lt(otpVerifications.attemptCount, maxAttempts),
        isNull(otpVerifications.consumedAt),
        isNull(otpVerifications.verifiedAt),
        gt(otpVerifications.expiresAt, now),
      ),
    )
    .returning({ id: otpVerifications.id })
    .get();
  return row !== undefined;
}

export function markOtpVerified(
  id: string,
  resetTokenHash: string,
  resetTokenExpiresAt: Date,
  now: Date,
): boolean {
  const updated = db
    .update(otpVerifications)
    .set({ verifiedAt: now, resetTokenHash, resetTokenExpiresAt })
    .where(and(eq(otpVerifications.id, id), isNull(otpVerifications.verifiedAt)))
    .returning({ id: otpVerifications.id })
    .all();
  return updated.length > 0;
}

/** Consumes a valid reset token exactly once; returns the owning user id, or undefined. */
export function consumeResetToken(
  resetTokenHash: string,
  now: Date,
  dbx: DbExecutor,
): string | undefined {
  const row = dbx
    .update(otpVerifications)
    .set({ consumedAt: now })
    .where(
      and(
        eq(otpVerifications.resetTokenHash, resetTokenHash),
        isNotNull(otpVerifications.verifiedAt),
        isNull(otpVerifications.consumedAt),
        gt(otpVerifications.resetTokenExpiresAt, now),
      ),
    )
    .returning({ userId: otpVerifications.userId })
    .get();
  return row?.userId;
}
