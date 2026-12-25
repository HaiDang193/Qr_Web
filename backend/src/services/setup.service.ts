import { getTableColumns, count, eq, type Table } from 'drizzle-orm';
import { z } from 'zod';
import { inTransaction, type DbExecutor } from '../db/client.js';
import {
  auditLogs,
  customerProfiles,
  medicalContent,
  profileName,
  qrCodes,
  qrScanEvents,
  storedObjects,
  users,
} from '../db/schema.js';
import { assertValidKey } from '../providers/storage.js';
import { revokeAllSessionsForUser } from '../repositories/session.repository.js';
import { AppError } from '../utils/app-error.js';
import { generateTemporaryPassword, hashPassword } from '../utils/password.js';

/**
 * One-off operator tasks for a new installation: import the data of an older one, or create
 * (or reset) an admin account. Reachable only with SETUP_TOKEN; see routes/setup.routes.ts.
 */

const row = z.record(z.string(), z.unknown());
export const importSchema = z.strictObject({
  users: z.array(row).min(1),
  customerProfiles: z.array(row),
  qrCodes: z.array(row),
  qrScanEvents: z.array(row),
  auditLogs: z.array(row),
  medicalContent: z.array(row),
  storedObjects: z.array(
    z.strictObject({ key: z.string(), contentType: z.string(), data: z.base64() }),
  ),
});
export type ImportData = z.output<typeof importSchema>;

/** Turns a JSON row into column values, refusing unknown columns and unreadable dates. */
function toColumns(table: Table, source: Record<string, unknown>): Record<string, unknown> {
  const columns = getTableColumns(table);
  return Object.fromEntries(
    Object.entries(source).map(([name, value]) => {
      const column = columns[name];
      if (!column) throw new AppError(400, 'IMPORT_INVALID', `Unknown column "${name}"`);
      if (column.dataType !== 'date' || value === null) return [name, value];
      const date = new Date(value as string);
      if (Number.isNaN(date.getTime())) {
        throw new AppError(400, 'IMPORT_INVALID', `Invalid date in column "${name}"`);
      }
      return [name, date];
    }),
  );
}

/** Imports everything or nothing, and only into an installation without any account. */
export function importData(data: ImportData): Record<string, number> {
  return inTransaction<Record<string, number>>((tx) => {
    if ((tx.select({ total: count() }).from(users).get()?.total ?? 0) > 0) {
      throw new AppError(409, 'NOT_EMPTY', 'This installation already has accounts');
    }
    const insertAll = (
      table: Parameters<DbExecutor['insert']>[0],
      rows: Record<string, unknown>[],
    ) => {
      for (const source of rows) tx.insert(table).values(toColumns(table, source)).run();
      return rows.length;
    };
    const profiles = data.customerProfiles.map((profile) => ({
      ...profile,
      ...profileName(String(profile.fullName)),
    }));
    const counts = {
      users: insertAll(users, data.users),
      customerProfiles: insertAll(customerProfiles, profiles),
      qrCodes: insertAll(qrCodes, data.qrCodes),
      qrScanEvents: insertAll(qrScanEvents, data.qrScanEvents),
      auditLogs: insertAll(auditLogs, data.auditLogs),
      medicalContent: insertAll(medicalContent, data.medicalContent),
      storedObjects: data.storedObjects.length,
    };
    for (const { key, contentType, data: base64 } of data.storedObjects) {
      assertValidKey(key);
      tx.insert(storedObjects)
        .values({ key, contentType, data: Buffer.from(base64, 'base64') })
        .run();
    }
    return counts;
  });
}

export const adminSchema = z.strictObject({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  password: z.string().min(12).max(128).optional(),
});

/** Creates an admin, or resets an existing admin's password and ends their sessions. */
export async function provisionAdmin(input: z.output<typeof adminSchema>) {
  const password = input.password ?? generateTemporaryPassword();
  const passwordHash = await hashPassword(password);
  const created = inTransaction<boolean>((tx) => {
    const existing = tx.select().from(users).where(eq(users.email, input.email)).get();
    if (!existing) {
      tx.insert(users).values({ role: 'ADMIN', email: input.email, passwordHash }).run();
      return true;
    }
    if (existing.role !== 'ADMIN') {
      throw new AppError(409, 'NOT_AN_ADMIN', 'This email belongs to a non-admin account');
    }
    tx.update(users)
      .set({
        passwordHash,
        mustChangePassword: true,
        failedLoginCount: 0,
        lockedUntil: null,
        passwordChangedAt: new Date(),
      })
      .where(eq(users.id, existing.id))
      .run();
    revokeAllSessionsForUser(existing.id, tx);
    return false;
  });
  return { created, temporaryPassword: input.password ? null : password };
}
