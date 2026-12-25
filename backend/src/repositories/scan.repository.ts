import type { DailyCount, ScanEventKind, ScanEventView } from '@qrcare/shared';
import { and, desc, eq, gt, gte, lt, sql, type AnyColumn } from 'drizzle-orm';
import { db, inTransaction } from '../db/client.js';
import { qrScanEvents } from '../db/schema.js';

/**
 * Calendar day or month of a stored instant in Vietnam time, where every customer lives.
 * Vietnam is UTC+7 all year. Constants are inlined so GROUP BY matches the selected expression.
 */
export function vietnamDate(column: AnyColumn, format: '%Y-%m-%d' | '%Y-%m') {
  return sql<string>`strftime(${sql.raw(`'${format}'`)}, ${column} / 1000 + 25200, 'unixepoch')`;
}

/**
 * Records one scan event unless the same kind was already recorded for this owner in the
 * last `dedupeMinutes`: reloading the page or tapping twice should not look like several
 * separate scans in the owner's history.
 */
export function recordScanEvent(
  event: { userId: string; qrCodeId: string; kind: ScanEventKind },
  dedupeMinutes = 10,
): boolean {
  const since = new Date(Date.now() - dedupeMinutes * 60 * 1000);
  return inTransaction<boolean>((tx) => {
    const recent = tx
      .select({ id: qrScanEvents.id })
      .from(qrScanEvents)
      .where(
        and(
          eq(qrScanEvents.userId, event.userId),
          eq(qrScanEvents.kind, event.kind),
          gt(qrScanEvents.createdAt, since),
        ),
      )
      .limit(1)
      .get();
    if (recent) return false;
    tx.insert(qrScanEvents).values(event).run();
    return true;
  });
}

export function countScansSince(userId: string, since: Date): number {
  const row = db
    .select({ count: sql<number>`count(*)` })
    .from(qrScanEvents)
    .where(
      and(
        eq(qrScanEvents.userId, userId),
        eq(qrScanEvents.kind, 'VIEW'),
        gte(qrScanEvents.createdAt, since),
      ),
    )
    .get();
  return row?.count ?? 0;
}

export function recentScanEvents(userId: string, limit: number): ScanEventView[] {
  const rows = db
    .select({ kind: qrScanEvents.kind, createdAt: qrScanEvents.createdAt })
    .from(qrScanEvents)
    .where(eq(qrScanEvents.userId, userId))
    .orderBy(desc(qrScanEvents.createdAt), desc(qrScanEvents.id))
    .limit(limit)
    .all();
  return rows.map((row) => ({ kind: row.kind, at: row.createdAt.toISOString() }));
}

/** Page views per Vietnam calendar day since `since`; days without views are absent. */
export function dailyScanCounts(since: Date): DailyCount[] {
  const day = vietnamDate(qrScanEvents.createdAt, '%Y-%m-%d');
  const rows = db
    .select({ date: day, count: sql<number>`count(*)` })
    .from(qrScanEvents)
    .where(and(eq(qrScanEvents.kind, 'VIEW'), gte(qrScanEvents.createdAt, since)))
    .groupBy(day)
    .all();
  return rows;
}

export function deleteScanEventsBefore(cutoff: Date): number {
  const removed = db
    .delete(qrScanEvents)
    .where(lt(qrScanEvents.createdAt, cutoff))
    .returning({ id: qrScanEvents.id })
    .all();
  return removed.length;
}
