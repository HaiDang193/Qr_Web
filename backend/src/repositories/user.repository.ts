import { eq, sql } from 'drizzle-orm';
import { LOCKOUT_DURATION_MS, MAX_FAILED_LOGINS } from '../config/auth.js';
import { db, type DbExecutor } from '../db/client.js';
import { customerProfiles, users, type User } from '../db/schema.js';

export function findUserById(id: string, dbx: DbExecutor = db): User | undefined {
  const user = dbx.select().from(users).where(eq(users.id, id)).get();
  return user;
}

export function findUserByEmail(email: string): User | undefined {
  const user = db.select().from(users).where(eq(users.email, email)).get();
  return user;
}

export function findUserByPhone(phone: string): User | undefined {
  const user = db.select().from(users).where(eq(users.phone, phone)).get();
  return user;
}

/** Name shown in the app header: the customer's full name, or the account email/phone. */
export function findDisplayName(user: User): string {
  if (user.role === 'CUSTOMER') {
    const profile = db
      .select({ fullName: customerProfiles.fullName })
      .from(customerProfiles)
      .where(eq(customerProfiles.userId, user.id))
      .get();
    if (profile) return profile.fullName;
  }
  return user.email ?? user.phone ?? '';
}

/**
 * Atomically counts a failed login. On reaching the limit the account is locked for a while
 * and the counter restarts, so each lockout needs a fresh series of failures.
 */
export function registerFailedLogin(id: string, now: Date): void {
  const lockUntil = new Date(now.getTime() + LOCKOUT_DURATION_MS);
  db.update(users)
    .set({
      failedLoginCount: sql`CASE WHEN ${users.failedLoginCount} + 1 >= ${MAX_FAILED_LOGINS}
        THEN 0 ELSE ${users.failedLoginCount} + 1 END`,
      lockedUntil: sql`CASE WHEN ${users.failedLoginCount} + 1 >= ${MAX_FAILED_LOGINS}
        THEN ${lockUntil.getTime()} ELSE ${users.lockedUntil} END`,
    })
    .where(eq(users.id, id))
    .run();
}

export function recordSuccessfulLogin(id: string, now: Date): void {
  db.update(users)
    .set({ failedLoginCount: 0, lockedUntil: null, lastLoginAt: now })
    .where(eq(users.id, id))
    .run();
}

export function updatePassword(
  id: string,
  passwordHash: string,
  options: { mustChangePassword: boolean; now: Date },
  dbx: DbExecutor = db,
): void {
  dbx
    .update(users)
    .set({
      passwordHash,
      mustChangePassword: options.mustChangePassword,
      passwordChangedAt: options.now,
      failedLoginCount: 0,
      lockedUntil: null,
    })
    .where(eq(users.id, id))
    .run();
}
