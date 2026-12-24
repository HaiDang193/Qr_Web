import type { DailyCount, ScanEventKind, ScanEventView } from '@qrcare/shared';
import { and, desc, eq, gte, lt, sql } from 'drizzle-orm';
import { db } from '../db/client.js';
import { qrScanEvents } from '../db/schema.js';

// Calendar days and months are counted in Vietnam time, where every customer lives.
const TIME_ZONE = 'Asia/Ho_Chi_Minh';
// Inlined as a constant (not a bind parameter) so GROUP BY matches the selected expression.
const VN_ZONE_SQL = sql.raw(`'${TIME_ZONE}'`);

/**
 * Records one scan event unless the same kind was already recorded for this owner in the
 * last `dedupeMinutes`: reloading the page or tapping twice should not look like several
 * separate scans in the owner's history.
 */
export async function recordScanEvent(
  event: { userId: string; qrCodeId: string; kind: ScanEventKind },
  dedupeMinutes = 10,
): Promise<boolean> {
  const result = await db.execute(sql`
    INSERT INTO ${qrScanEvents} (user_id, qr_code_id, kind)
    SELECT ${event.userId}, ${event.qrCodeId}, ${event.kind}
    WHERE NOT EXISTS (
      SELECT 1 FROM ${qrScanEvents}
      WHERE ${qrScanEvents.userId} = ${event.userId}
        AND ${qrScanEvents.kind} = ${event.kind}
        AND ${qrScanEvents.createdAt} > now() - make_interval(mins => ${dedupeMinutes})
    )
  `);
  return (result.rowCount ?? 0) > 0;
}

export async function countScansSince(userId: string, since: Date): Promise<number> {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(qrScanEvents)
    .where(
      and(
        eq(qrScanEvents.userId, userId),
        eq(qrScanEvents.kind, 'VIEW'),
        gte(qrScanEvents.createdAt, since),
      ),
    );
  return row?.count ?? 0;
}

export async function recentScanEvents(userId: string, limit: number): Promise<ScanEventView[]> {
  const rows = await db
    .select({ kind: qrScanEvents.kind, createdAt: qrScanEvents.createdAt })
    .from(qrScanEvents)
    .where(eq(qrScanEvents.userId, userId))
    .orderBy(desc(qrScanEvents.createdAt), desc(qrScanEvents.id))
    .limit(limit);
  return rows.map((row) => ({ kind: row.kind, at: row.createdAt.toISOString() }));
}

/** Page views per Vietnam calendar day since `since`; days without views are absent. */
export async function dailyScanCounts(since: Date): Promise<DailyCount[]> {
  const day = sql<string>`to_char(${qrScanEvents.createdAt} AT TIME ZONE ${VN_ZONE_SQL}, 'YYYY-MM-DD')`;
  const rows = await db
    .select({ date: day, count: sql<number>`count(*)::int` })
    .from(qrScanEvents)
    .where(and(eq(qrScanEvents.kind, 'VIEW'), gte(qrScanEvents.createdAt, since)))
    .groupBy(day);
  return rows;
}

export async function deleteScanEventsBefore(cutoff: Date): Promise<number> {
  const removed = await db
    .delete(qrScanEvents)
    .where(lt(qrScanEvents.createdAt, cutoff))
    .returning({ id: qrScanEvents.id });
  return removed.length;
}
