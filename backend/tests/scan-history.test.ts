import { and, eq, sql } from 'drizzle-orm';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { db } from '../src/db/client.js';
import { auditLogs, customerProfiles, qrScanEvents, users } from '../src/db/schema.js';
import { lastDays, lastMonths } from '../src/services/dashboard.service.js';
import { purgeOldScanEvents } from '../src/services/maintenance.service.js';
import { createAdmin, createClient, loggedInClient, type TestClient } from './helpers/auth.js';
import { resetDatabase } from './helpers/db.js';

const app = createApp();
const OWNER_PASSWORD = 'SecretPass123';

let admin: TestClient;
let owner: TestClient;
let customerId: string;
let token: string;

const scan = (value = token) => request(app).get(`/api/qr/${encodeURIComponent(value)}`);

async function events() {
  return db
    .select({ kind: qrScanEvents.kind })
    .from(qrScanEvents)
    .where(eq(qrScanEvents.userId, customerId));
}

beforeEach(async () => {
  await resetDatabase();
  await createAdmin({ email: 'admin@example.com' });
  admin = await loggedInClient(app, 'admin@example.com');
  const created = await admin.post('/api/admin/users', {
    fullName: 'Nguyễn Văn A',
    dateOfBirth: '1958-03-12',
    gender: 'MALE',
    familyPhone: '0987654321',
    email: 'owner@example.com',
    password: OWNER_PASSWORD,
    publicConsent: true,
  });
  customerId = created.body.data.customer.id;
  token = (created.body.data.customer.qr.url as string).split('/qr/')[1]!;
  // Skip the forced password change so the owner can use /api/me directly.
  await db.update(users).set({ mustChangePassword: false }).where(eq(users.id, customerId));
  owner = await createClient(app);
  expect((await owner.login('owner@example.com', OWNER_PASSWORD)).status).toBe(200);
});

describe('pausing the public profile', () => {
  it('hides every personal field until the owner turns sharing back on', async () => {
    expect((await owner.get('/api/me/profile')).body.data.sharing).toEqual({
      paused: false,
      pausedUntil: null,
    });

    const paused = await owner.put('/api/me/sharing', { paused: true });
    expect(paused.status).toBe(200);
    expect(paused.body.data).toEqual({ paused: true, pausedUntil: null });

    const res = await scan();
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ paused: true, profile: null });
    for (const value of ['Nguyễn Văn A', '+84987654321', '1958-03-12']) {
      expect(JSON.stringify(res.body)).not.toContain(value);
    }
    expect((await request(app).get(`/api/qr/${token}/avatar`)).status).toBe(404);
    expect((await owner.get('/api/me/profile')).body.data.sharing.paused).toBe(true);

    expect((await owner.put('/api/me/sharing', { paused: false })).body.data).toEqual({
      paused: false,
      pausedUntil: null,
    });
    expect((await scan()).body.data.profile.fullName).toBe('Nguyễn Văn A');
  });

  it('turns sharing back on by itself after the chosen time', async () => {
    const before = Date.now();
    const res = await owner.put('/api/me/sharing', { paused: true, resumeAfterHours: 24 });
    const until = new Date(res.body.data.pausedUntil).getTime();
    expect(until - before).toBeGreaterThanOrEqual(24 * 3600_000 - 1000);
    expect(until - before).toBeLessThanOrEqual(24 * 3600_000 + 5000);
    expect((await scan()).body.data.paused).toBe(true);

    await db
      .update(customerProfiles)
      .set({ publicPausedUntil: new Date(Date.now() - 1000) })
      .where(eq(customerProfiles.userId, customerId));
    expect((await scan()).body.data.paused).toBe(false);
    expect((await owner.get('/api/me/profile')).body.data.sharing).toEqual({
      paused: false,
      pausedUntil: null,
    });
  });

  it('audits each change without storing personal data', async () => {
    await owner.put('/api/me/sharing', { paused: true, resumeAfterHours: 168 });
    await owner.put('/api/me/sharing', { paused: false });
    const rows = await db
      .select({ action: auditLogs.action, metadata: auditLogs.metadata })
      .from(auditLogs)
      .where(eq(auditLogs.targetUserId, customerId));
    expect(rows.map((r) => r.action)).toEqual(
      expect.arrayContaining(['PUBLIC_SHARING_PAUSED', 'PUBLIC_SHARING_RESUMED']),
    );
    expect(rows.find((r) => r.action === 'PUBLIC_SHARING_PAUSED')?.metadata).toEqual({
      wasPaused: false,
      resumeAfterHours: 168,
    });
  });

  it('accepts only the offered durations and only from the owner', async () => {
    expect((await owner.put('/api/me/sharing', { paused: true, resumeAfterHours: 5 })).status).toBe(
      400,
    );
    expect((await owner.put('/api/me/sharing', { paused: 'yes' })).status).toBe(400);
    expect((await owner.put('/api/me/sharing', { paused: true, userId: 'x' })).status).toBe(400);
    expect((await (await createClient(app)).put('/api/me/sharing', { paused: true })).status).toBe(
      401,
    );
    expect((await admin.put('/api/me/sharing', { paused: true })).status).toBe(403);
  });
});

describe('scan history', () => {
  it('records views and family calls, counting a quick reload once', async () => {
    await scan();
    await scan();
    const anonymous = await createClient(app);
    expect((await anonymous.post(`/api/qr/${token}/events`, { kind: 'CALL_FAMILY' })).status).toBe(
      204,
    );
    expect((await events()).map((e) => e.kind).sort()).toEqual(['CALL_FAMILY', 'VIEW']);

    const history = await owner.get('/api/me/scans');
    expect(history.status).toBe(200);
    expect(history.body.data.last7Days).toBe(1);
    expect(history.body.data.recent.map((e: { kind: string }) => e.kind)).toEqual([
      'CALL_FAMILY',
      'VIEW',
    ]);
    expect(Object.keys(history.body.data.recent[0]).sort()).toEqual(['at', 'kind']);
  });

  it('stores nothing about the person who scanned', async () => {
    const columns = await db.execute<{ column_name: string }>(sql`
      SELECT column_name FROM information_schema.columns WHERE table_name = 'qr_scan_events'
    `);
    expect(columns.rows.map((c) => c.column_name).sort()).toEqual(
      ['created_at', 'id', 'kind', 'qr_code_id', 'user_id'].sort(),
    );
  });

  it('validates events and ignores calls while the profile is hidden', async () => {
    const anonymous = await createClient(app);
    expect((await anonymous.post(`/api/qr/${token}/events`, { kind: 'VIEW' })).status).toBe(400);
    expect(
      (await anonymous.post('/api/qr/AAAAAAAAAAAAAAAAAAAAAA/events', { kind: 'CALL_FAMILY' }))
        .status,
    ).toBe(404);
    // No CSRF token: refused like every other state-changing request.
    expect(
      (await request(app).post(`/api/qr/${token}/events`).send({ kind: 'CALL_FAMILY' })).status,
    ).toBe(403);

    await owner.put('/api/me/sharing', { paused: true });
    await anonymous.post(`/api/qr/${token}/events`, { kind: 'CALL_FAMILY' });
    const calls = await db
      .select()
      .from(qrScanEvents)
      .where(and(eq(qrScanEvents.userId, customerId), eq(qrScanEvents.kind, 'CALL_FAMILY')));
    expect(calls).toHaveLength(0);
  });

  it('is only readable by its owner', async () => {
    expect((await request(app).get('/api/me/scans')).status).toBe(401);
    expect((await admin.get('/api/me/scans')).status).toBe(403);
  });

  it('is deleted after 90 days', async () => {
    await scan();
    const [qr] = await db
      .execute<{ id: string }>(sql`SELECT id FROM qr_codes WHERE user_id = ${customerId}`)
      .then((r) => r.rows);
    await db.insert(qrScanEvents).values({
      userId: customerId,
      qrCodeId: qr!.id,
      kind: 'VIEW',
      createdAt: new Date(Date.now() - 91 * 24 * 3600_000),
    });
    expect(await events()).toHaveLength(2);
    expect(await purgeOldScanEvents()).toBe(1);
    expect(await events()).toHaveLength(1);
  });
});

describe('dashboard trends', () => {
  it('returns 30 days of scans and 12 months of new customers, gaps filled with zero', async () => {
    await scan();
    const res = await admin.get('/api/admin/dashboard');
    expect(res.status).toBe(200);
    const { scansByDay, newCustomersByMonth } = res.body.data.trends;
    expect(scansByDay).toHaveLength(30);
    expect(scansByDay.at(-1).count).toBe(1);
    expect(scansByDay.slice(0, -1).every((d: { count: number }) => d.count === 0)).toBe(true);
    expect(newCustomersByMonth).toHaveLength(12);
    expect(newCustomersByMonth.at(-1).count).toBe(1);
  });

  it('counts calendar days and months in Vietnam time', () => {
    // 18:00 UTC on 1 March is already 2 March in Vietnam.
    expect(lastDays(new Date('2026-03-01T18:00:00Z'), 3)).toEqual([
      '2026-02-28',
      '2026-03-01',
      '2026-03-02',
    ]);
    expect(lastMonths(new Date('2026-01-15T00:00:00Z'), 3)).toEqual([
      '2025-11',
      '2025-12',
      '2026-01',
    ]);
  });
});
