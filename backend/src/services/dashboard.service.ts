import type { DailyCount, DashboardStats, DashboardTrends, MonthlyCount } from '@qrcare/shared';
import { and, eq, gte, sql } from 'drizzle-orm';
import { db } from '../db/client.js';
import { qrCodes, users } from '../db/schema.js';
import { dailyScanCounts } from '../repositories/scan.repository.js';

export async function getDashboardStats(): Promise<DashboardStats> {
  const [[customers], [qr]] = await Promise.all([
    db
      .select({
        total: sql<number>`count(*)::int`,
        active: sql<number>`(count(*) FILTER (WHERE ${users.status} = 'ACTIVE'))::int`,
        inactive: sql<number>`(count(*) FILTER (WHERE ${users.status} = 'INACTIVE'))::int`,
      })
      .from(users)
      .where(eq(users.role, 'CUSTOMER')),
    db
      .select({
        active: sql<number>`(count(*) FILTER (WHERE ${qrCodes.status} = 'ACTIVE'))::int`,
        revoked: sql<number>`(count(*) FILTER (WHERE ${qrCodes.status} = 'REVOKED'))::int`,
      })
      .from(qrCodes),
  ]);

  return {
    totalCustomers: customers?.total ?? 0,
    activeCustomers: customers?.active ?? 0,
    inactiveCustomers: customers?.inactive ?? 0,
    activeQrCodes: qr?.active ?? 0,
    revokedQrCodes: qr?.revoked ?? 0,
  };
}

const TIME_ZONE = 'Asia/Ho_Chi_Minh';
// Inlined as a constant (not a bind parameter) so GROUP BY matches the selected expression.
const VN_ZONE_SQL = sql.raw(`'${TIME_ZONE}'`);
const DAY_MS = 24 * 60 * 60 * 1000;
const TREND_DAYS = 30;
const TREND_MONTHS = 12;

/** Calendar date parts of `date` in Vietnam time. */
function vietnamParts(date: Date): { year: number; month: number; day: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return { year: get('year'), month: get('month'), day: get('day') };
}

const pad = (n: number) => String(n).padStart(2, '0');

/** The last `days` Vietnam calendar days, oldest first, as YYYY-MM-DD. */
export function lastDays(now: Date, days: number): string[] {
  const { year, month, day } = vietnamParts(now);
  const today = Date.UTC(year, month - 1, day);
  return Array.from({ length: days }, (_, i) => {
    const d = new Date(today - (days - 1 - i) * DAY_MS);
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  });
}

/** The last `months` Vietnam calendar months including the current one, as YYYY-MM. */
export function lastMonths(now: Date, months: number): string[] {
  const { year, month } = vietnamParts(now);
  return Array.from({ length: months }, (_, i) => {
    const d = new Date(Date.UTC(year, month - 1 - (months - 1 - i), 1));
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
  });
}

/** Midnight in Vietnam (UTC+7, no daylight saving) at the start of a YYYY-MM-DD day. */
function vietnamMidnight(date: string): Date {
  return new Date(`${date}T00:00:00+07:00`);
}

export async function getDashboardTrends(now = new Date()): Promise<DashboardTrends> {
  const days = lastDays(now, TREND_DAYS);
  const months = lastMonths(now, TREND_MONTHS);
  const month = sql<string>`to_char(${users.createdAt} AT TIME ZONE ${VN_ZONE_SQL}, 'YYYY-MM')`;

  const [scanRows, customerRows] = await Promise.all([
    dailyScanCounts(vietnamMidnight(days[0] ?? '1970-01-01')),
    db
      .select({ month, count: sql<number>`count(*)::int` })
      .from(users)
      .where(
        and(
          eq(users.role, 'CUSTOMER'),
          gte(users.createdAt, vietnamMidnight(`${months[0] ?? '1970-01'}-01`)),
        ),
      )
      .groupBy(month),
  ]);

  const scans = new Map(scanRows.map((r) => [r.date, r.count]));
  const customers = new Map(customerRows.map((r) => [r.month, r.count]));
  const scansByDay: DailyCount[] = days.map((date) => ({ date, count: scans.get(date) ?? 0 }));
  const newCustomersByMonth: MonthlyCount[] = months.map((m) => ({
    month: m,
    count: customers.get(m) ?? 0,
  }));
  return { scansByDay, newCustomersByMonth };
}
