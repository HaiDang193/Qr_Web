import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { db } from '../src/db/client.js';
import { customerProfiles, users } from '../src/db/schema.js';
import { hashPassword } from '../src/utils/password.js';
import { createAdmin, createCustomer, loggedInClient } from './helpers/auth.js';
import { resetDatabase } from './helpers/db.js';

const app = createApp();
const TOKEN = 'test-only-setup-token-not-used-anywhere-else-000';
const setup = (path: string, body: object, token = TOKEN) =>
  request(app).post(`/api/setup/${path}`).set('Authorization', `Bearer ${token}`).send(body);

const ADMIN_ID = '11111111-1111-4111-8111-111111111111';
const CUSTOMER_ID = '22222222-2222-4222-8222-222222222222';
const QR_ID = '33333333-3333-4333-8333-333333333333';
const TOKEN_ON_SHIRT = 'AbCdEfGhIjKlMnOpQrStUv';
const AVATAR = Buffer.from('fake webp bytes');

/** What scripts/cloudflare-setup.mjs exports from the old PostgreSQL installation. */
async function exported() {
  const passwordHash = await hashPassword('Password123');
  const at = '2026-10-01T02:03:04.567+00:00';
  const account = { status: 'ACTIVE', passwordHash, mustChangePassword: false, createdAt: at };
  return {
    users: [
      { ...account, id: ADMIN_ID, role: 'ADMIN', email: 'admin@example.com', phone: null },
      { ...account, id: CUSTOMER_ID, role: 'CUSTOMER', email: null, phone: '+84912345678' },
    ],
    customerProfiles: [
      {
        userId: CUSTOMER_ID,
        fullName: 'Đỗ Thị Hồng',
        dateOfBirth: '1950-06-15',
        gender: 'FEMALE',
        familyPhone: '+84987654321',
        weightKg: 50.5,
        avatarKey: 'avatars/abc.webp',
        publicConsentAt: at,
        publicHiddenFields: ['weightKg'],
      },
    ],
    qrCodes: [
      {
        id: QR_ID,
        userId: CUSTOMER_ID,
        token: TOKEN_ON_SHIRT,
        status: 'ACTIVE',
        createdById: ADMIN_ID,
        createdAt: at,
      },
    ],
    qrScanEvents: [{ userId: CUSTOMER_ID, qrCodeId: QR_ID, kind: 'VIEW', createdAt: at }],
    auditLogs: [{ actorUserId: ADMIN_ID, action: 'CUSTOMER_CREATED', targetUserId: CUSTOMER_ID }],
    medicalContent: [{ key: 'disclaimer', data: { vi: 'Lưu ý' } }],
    storedObjects: [
      { key: 'avatars/abc.webp', contentType: 'image/webp', data: AVATAR.toString('base64') },
    ],
  };
}

describe('setup endpoint', () => {
  beforeEach(resetDatabase);

  it('does not exist for anyone without the token', async () => {
    for (const res of [
      await setup('admin', { email: 'evil@example.com' }, 'wrong'),
      await request(app).post('/api/setup/admin').send({ email: 'evil@example.com' }),
    ]) {
      expect(res.status).toBeGreaterThanOrEqual(400);
      expect(res.body.data).toBeUndefined();
    }
    expect(db.select().from(users).all()).toHaveLength(0);
  });

  it('imports an old installation: printed QR codes, photos and logins keep working', async () => {
    const res = await setup('import', await exported());
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(res.body.data).toMatchObject({ users: 2, qrCodes: 1, storedObjects: 1 });

    const scan = await request(app).get(`/api/qr/${TOKEN_ON_SHIRT}`);
    expect(scan.status).toBe(200);
    expect(scan.body.data.profile).toMatchObject({ fullName: 'Đỗ Thị Hồng', weightKg: null });
    const photo = await request(app).get(scan.body.data.profile.avatarUrl);
    expect(photo.body).toEqual(AVATAR);

    await loggedInClient(app, '0912345678');
    const admin = await loggedInClient(app, 'admin@example.com');
    const found = await admin.get('/api/admin/users?search=do%20thi%20hong');
    expect(found.body.data.total).toBe(1);
    expect(found.body.data.items[0].createdAt).toBe('2026-10-01T02:03:04.567Z');
  });

  it('refuses to import over existing data', async () => {
    await createAdmin({ email: 'first@example.com' });
    const res = await setup('import', await exported());
    expect(res.status).toBe(409);
    expect(db.select().from(users).all()).toHaveLength(1);
  });

  it('imports everything or nothing', async () => {
    const data = await exported();
    data.qrCodes.push({ ...data.qrCodes[0]!, userId: ADMIN_ID });
    expect((await setup('import', data)).status).toBe(500);
    expect(db.select().from(users).all()).toHaveLength(0);
    expect(db.select().from(customerProfiles).all()).toHaveLength(0);
  });

  it('creates an admin, then resets that admin and ends the old sessions', async () => {
    const first = await setup('admin', { email: 'Boss@Example.com' });
    expect(first.body.data.created).toBe(true);
    const session = await loggedInClient(
      app,
      'boss@example.com',
      first.body.data.temporaryPassword as string,
    );
    expect((await session.get('/api/auth/me')).body.data.user.mustChangePassword).toBe(true);

    const again = await setup('admin', { email: 'boss@example.com' });
    expect(again.body.data.created).toBe(false);
    expect((await session.get('/api/auth/me')).status).toBe(401);
  });

  it('never turns a customer into an admin', async () => {
    await createCustomer({ email: 'c@example.com' });
    expect((await setup('admin', { email: 'c@example.com' })).status).toBe(409);
  });
});
