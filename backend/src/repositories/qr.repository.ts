import { and, desc, eq, sql } from 'drizzle-orm';
import { db, type DbExecutor } from '../db/client.js';
import { qrCodes, type QrCode } from '../db/schema.js';

export function findActiveQr(userId: string, dbx: DbExecutor = db): QrCode | undefined {
  const row = dbx
    .select()
    .from(qrCodes)
    .where(and(eq(qrCodes.userId, userId), eq(qrCodes.status, 'ACTIVE')))
    .get();
  return row;
}

export function listQrCodes(userId: string): QrCode[] {
  return db
    .select()
    .from(qrCodes)
    .where(eq(qrCodes.userId, userId))
    .orderBy(desc(qrCodes.createdAt), desc(sql`${qrCodes}.rowid`))
    .all();
}

export function insertQr(
  values: { userId: string; token: string; createdById: string | null },
  dbx: DbExecutor,
): QrCode {
  const row = dbx.insert(qrCodes).values(values).returning().get();
  if (!row) throw new Error('Failed to insert QR code');
  return row;
}

export function revokeQrById(id: string, revokedById: string, now: Date, dbx: DbExecutor): void {
  dbx
    .update(qrCodes)
    .set({ status: 'REVOKED', revokedAt: now, revokedById })
    .where(and(eq(qrCodes.id, id), eq(qrCodes.status, 'ACTIVE')))
    .run();
}
