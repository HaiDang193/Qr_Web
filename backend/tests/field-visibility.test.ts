import { HIDEABLE_FIELDS } from '@qrcare/shared';
import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { db } from '../src/db/client.js';
import { auditLogs, users } from '../src/db/schema.js';
import { createAdmin, createClient, loggedInClient, type TestClient } from './helpers/auth.js';
import { resetDatabase } from './helpers/db.js';

const app = createApp();
const OWNER_PASSWORD = 'SecretPass123';
const ENDPOINT = '/api/me/field-visibility';

let admin: TestClient;
let owner: TestClient;
let customerId: string;
let token: string;

const scan = () => request(app).get(`/api/qr/${token}`);
const setHidden = (field: string, hidden: boolean) => owner.put(ENDPOINT, { field, hidden });

beforeEach(async () => {
  await resetDatabase();
  await createAdmin({ email: 'admin@example.com' });
  admin = await loggedInClient(app, 'admin@example.com');
  const created = await admin.post('/api/admin/users', {
    fullName: 'Nguyễn Văn A',
    dateOfBirth: '1958-03-12',
    gender: 'MALE',
    address: '12 Lê Lợi, Quận 1',
    familyPhone: '0987654321',
    publicConditionId: 'asthma',
    bloodGroup: 'O+',
    weightKg: 61.5,
    heightCm: 173,
    email: 'owner@example.com',
    password: OWNER_PASSWORD,
    publicConsent: true,
  });
  customerId = created.body.data.customer.id;
  token = (created.body.data.customer.qr.url as string).split('/qr/')[1]!;
  await db.update(users).set({ mustChangePassword: false }).where(eq(users.id, customerId));
  owner = await createClient(app);
  expect((await owner.login('owner@example.com', OWNER_PASSWORD)).status).toBe(200);
});

describe('hiding single fields of the public profile', () => {
  it('never exposes address on QR scan, while showing other fields until hidden', async () => {
    expect((await owner.get('/api/me/profile')).body.data.hiddenFields).toEqual([]);
    const initialScan = (await scan()).body.data.profile;
    expect(initialScan.address).toBeNull();
    expect(initialScan.gender).toBe('MALE');
  });

  it('never sends a hidden value to the scanner, and restores it when shown again', async () => {
    for (const field of HIDEABLE_FIELDS) {
      expect((await setHidden(field, true)).status).toBe(200);
    }
    const res = await scan();
    expect(res.body.data).toEqual({
      paused: false,
      profile: {
        fullName: 'Nguyễn Văn A',
        familyPhone: '+84987654321',
        dateOfBirth: null,
        age: null,
        gender: null,
        address: null,
        bloodGroup: null,
        weightKg: null,
        heightCm: null,
        avatarUrl: null,
      },
    });
    // The owner and the admin still see the values, and which ones are hidden.
    const own = (await owner.get('/api/me/profile')).body.data;
    expect(own.profile.address).toBe('12 Lê Lợi, Quận 1');
    expect(own.hiddenFields).toEqual([...HIDEABLE_FIELDS]);
    const detail = (await admin.get(`/api/admin/users/${customerId}`)).body.data.customer;
    expect(detail.hiddenFields).toEqual([...HIDEABLE_FIELDS]);

    const shown = await setHidden('gender', false);
    expect(shown.body.data.hiddenFields).not.toContain('gender');
    const { profile } = (await scan()).body.data;
    expect(profile.gender).toBe('MALE');
    expect(profile.address).toBeNull();
    expect(profile.bloodGroup).toBeNull();
  });

  it('hides the birth date with the age, but can show the age alone', async () => {
    await setHidden('age', true);
    expect((await scan()).body.data.profile).toMatchObject({ age: null, dateOfBirth: null });
    await setHidden('age', false);
    expect((await scan()).body.data.profile.dateOfBirth).toBe('1958-03-12');
    await setHidden('dateOfBirth', true);
    const { profile } = (await scan()).body.data;
    expect(profile.dateOfBirth).toBeNull();
    expect(profile.age).toBeGreaterThan(60);
  });

  it('also refuses the photo itself when it is hidden', async () => {
    const image = await sharp({
      create: { width: 200, height: 200, channels: 3, background: '#0f766e' },
    })
      .png()
      .toBuffer();
    const upload = await admin.agent
      .put(`/api/admin/users/${customerId}/avatar`)
      .set('X-CSRF-Token', admin.csrfToken)
      .attach('avatar', image, 'a.png');
    expect(upload.status).toBe(200);
    const url = (await scan()).body.data.profile.avatarUrl as string;
    expect((await request(app).get(url)).status).toBe(200);
    await setHidden('avatar', true);
    expect((await request(app).get(url)).status).toBe(404);
  });

  it('keeps both of two simultaneous changes and stores a repeated one once', async () => {
    await Promise.all([setHidden('address', true), setHidden('weightKg', true)]);
    const res = await setHidden('address', true);
    expect([...res.body.data.hiddenFields].sort()).toEqual(['address', 'weightKg']);
  });

  it('stays as chosen when the profile is edited or sharing is paused and resumed', async () => {
    await setHidden('address', true);
    await owner.put('/api/me/sharing', { paused: true });
    await owner.put('/api/me/sharing', { paused: false });
    const edited = await owner.put('/api/me/profile', {
      fullName: 'Nguyễn Văn A',
      dateOfBirth: '1958-03-12',
      gender: 'MALE',
      address: 'Địa chỉ mới',
      familyPhone: '0987654321',
    });
    expect(edited.body.data.hiddenFields).toEqual(['address']);
    expect((await scan()).body.data.profile.address).toBeNull();
  });

  it('audits the field name only', async () => {
    await setHidden('address', true);
    await setHidden('address', false);
    const rows = await db
      .select({ action: auditLogs.action, metadata: auditLogs.metadata })
      .from(auditLogs)
      .where(eq(auditLogs.actorUserId, customerId));
    expect(rows).toEqual(
      expect.arrayContaining([
        { action: 'PUBLIC_FIELD_HIDDEN', metadata: { field: 'address' } },
        { action: 'PUBLIC_FIELD_SHOWN', metadata: { field: 'address' } },
      ]),
    );
  });

  it('lets an admin change the same setting, recording who did it', async () => {
    const url = `/api/admin/users/${customerId}/field-visibility`;
    const res = await admin.put(url, { field: 'address', hidden: true });
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ hiddenFields: ['address'] });
    expect((await scan()).body.data.profile.address).toBeNull();
    expect((await owner.get('/api/me/profile')).body.data.hiddenFields).toEqual(['address']);
    const [entry] = await db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.action, 'PUBLIC_FIELD_HIDDEN'));
    expect(entry?.targetUserId).toBe(customerId);
    expect(entry?.actorUserId).not.toBe(customerId);
    // The owner can show it again.
    expect((await setHidden('address', false)).body.data.hiddenFields).toEqual([]);

    for (const field of ['fullName', 'familyPhone']) {
      expect((await admin.put(url, { field, hidden: true })).status).toBe(400);
    }
    const body = { field: 'address', hidden: true };
    expect((await owner.put(url, body)).status).toBe(403);
    expect((await (await createClient(app)).put(url, body)).status).toBe(401);
    const unknown = '/api/admin/users/00000000-0000-4000-8000-000000000000/field-visibility';
    expect((await admin.put(unknown, body)).status).toBe(404);
  });

  it('accepts only known fields and only from the owner', async () => {
    for (const field of ['fullName', 'familyPhone', 'email', '']) {
      expect((await setHidden(field, true)).status).toBe(400);
    }
    expect((await owner.put(ENDPOINT, { field: 'address', hidden: 'yes' })).status).toBe(400);
    const body = { field: 'address', hidden: true };
    expect((await owner.put(ENDPOINT, { ...body, userId: 'x' })).status).toBe(400);
    expect((await (await createClient(app)).put(ENDPOINT, body)).status).toBe(401);
    expect((await admin.put(ENDPOINT, body)).status).toBe(403);
  });
});
