import {
  ACCOUNT_STATUSES,
  BLOOD_GROUPS,
  GENDERS,
  OTP_CHANNELS,
  QR_STATUSES,
  SCAN_EVENT_KINDS,
  USER_ROLES,
  type HideableField,
} from '@qrcare/shared';
import { sql, type SQL } from 'drizzle-orm';
import {
  blob,
  check,
  index,
  integer,
  real,
  sqliteTable,
  text,
  uniqueIndex,
  type AnySQLiteColumn,
} from 'drizzle-orm/sqlite-core';
import { randomUUID } from 'node:crypto';
import { normalizeSearch } from '../utils/search.js';

const OTP_PURPOSES = ['PASSWORD_RESET'] as const;

const uuid = (name: string) => text(name);
/** UTC instant stored as integer milliseconds, read and written as a Date. */
const instant = (name: string) => integer(name, { mode: 'timestamp_ms' });
const flag = (name: string) => integer(name, { mode: 'boolean' });
const NOW = sql`(CAST(unixepoch('subsec') * 1000 AS INTEGER))`;

const timestamps = {
  createdAt: instant('created_at').notNull().default(NOW),
  updatedAt: instant('updated_at')
    .notNull()
    .default(NOW)
    .$onUpdate(() => new Date()),
};

/** SQLite has no enum types: the allowed values are enforced with a CHECK instead. */
const oneOf = (column: AnySQLiteColumn, values: readonly string[]): SQL =>
  sql`${column} IN (${sql.raw(values.map((v) => `'${v}'`).join(', '))})`;

/** E.164, e.g. +84912345678 (SQLite has no regular expressions). Normalised by the app. */
const isE164 = (column: AnySQLiteColumn): SQL =>
  sql`${column} GLOB '+[1-9]*' AND substr(${column}, 2) NOT GLOB '*[^0-9]*' AND length(${column}) BETWEEN 9 AND 16`;

/** Account-level data: identity, credentials and access state. Never exposed publicly. */
export const users = sqliteTable(
  'users',
  {
    id: uuid('id')
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    role: text('role', { enum: USER_ROLES }).notNull(),
    status: text('status', { enum: ACCOUNT_STATUSES }).notNull().default('ACTIVE'),
    email: text('email'),
    phone: text('phone'),
    passwordHash: text('password_hash').notNull(),
    mustChangePassword: flag('must_change_password').notNull().default(true),
    failedLoginCount: integer('failed_login_count').notNull().default(0),
    lockedUntil: instant('locked_until'),
    passwordChangedAt: instant('password_changed_at').notNull().default(NOW),
    lastLoginAt: instant('last_login_at'),
    ...timestamps,
  },
  (t) => [
    uniqueIndex('users_email_key').on(t.email),
    uniqueIndex('users_phone_key').on(t.phone),
    index('users_role_status_idx').on(t.role, t.status),
    check('users_email_or_phone_required', sql`${t.email} IS NOT NULL OR ${t.phone} IS NOT NULL`),
    // Emails are stored lowercase so the unique index is effectively case-insensitive.
    check('users_email_lowercase', sql`${t.email} = lower(${t.email})`),
    check('users_phone_e164', isE164(t.phone)),
    check('users_role_known', oneOf(t.role, USER_ROLES)),
    check('users_status_known', oneOf(t.status, ACCOUNT_STATUSES)),
    check('users_failed_login_count_non_negative', sql`${t.failedLoginCount} >= 0`),
  ],
);

/**
 * Profile data shown on the public QR page. Age is intentionally absent: it is always derived
 * from date_of_birth so it can never drift or be set manually.
 */
export const customerProfiles = sqliteTable(
  'customer_profiles',
  {
    userId: uuid('user_id')
      .primaryKey()
      .references(() => users.id, { onDelete: 'restrict' }),
    fullName: text('full_name').notNull(),
    // Accent-free lowercase copy of full_name for admin search; always set via profileName().
    fullNameSearch: text('full_name_search').notNull(),
    dateOfBirth: text('date_of_birth').notNull(),
    gender: text('gender', { enum: GENDERS }).notNull(),
    address: text('address'),
    familyPhone: text('family_phone').notNull(),
    publicConditionId: text('public_condition_id'),
    bloodGroup: text('blood_group', { enum: BLOOD_GROUPS }).notNull().default('UNKNOWN'),
    weightKg: real('weight_kg'),
    heightCm: real('height_cm'),
    // Storage object key, not a URL: avatars are served through the API so that revoking
    // a QR also revokes public access to the photo.
    avatarKey: text('avatar_key'),
    publicConsentAt: instant('public_consent_at'),
    // Set by the owner to hide the public page temporarily (e.g. a lost shirt). While paused
    // a scan only shows emergency numbers. `publicPausedUntil` null = paused until turned on.
    publicPausedAt: instant('public_paused_at'),
    publicPausedUntil: instant('public_paused_until'),
    // Fields the owner chose not to show on the public page.
    publicHiddenFields: text('public_hidden_fields', { mode: 'json' })
      .$type<HideableField[]>()
      .notNull()
      .default([]),
    ...timestamps,
  },
  (t) => [
    check('customer_profiles_full_name_length', sql`length(trim(${t.fullName})) BETWEEN 1 AND 100`),
    check(
      'customer_profiles_dob_min',
      sql`${t.dateOfBirth} GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]' AND ${t.dateOfBirth} >= '1900-01-01'`,
    ),
    check('customer_profiles_address_length', sql`length(${t.address}) <= 255`),
    check('customer_profiles_family_phone_e164', isE164(t.familyPhone)),
    check('customer_profiles_weight_range', sql`${t.weightKg} BETWEEN 1 AND 400`),
    check('customer_profiles_height_range', sql`${t.heightCm} BETWEEN 30 AND 260`),
    check(
      'customer_profiles_pause_consistency',
      sql`${t.publicPausedUntil} IS NULL OR ${t.publicPausedAt} IS NOT NULL`,
    ),
    check(
      'customer_profiles_hidden_fields_json',
      sql`json_type(${t.publicHiddenFields}) = 'array'`,
    ),
    check('customer_profiles_gender_known', oneOf(t.gender, GENDERS)),
    check('customer_profiles_blood_group_known', oneOf(t.bloodGroup, BLOOD_GROUPS)),
  ],
);

/**
 * QR codes, including revoked ones for audit history. The partial unique index guarantees at
 * most one ACTIVE code per customer at the database level, even under concurrent requests.
 */
export const qrCodes = sqliteTable(
  'qr_codes',
  {
    id: uuid('id')
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    token: text('token').notNull(),
    status: text('status', { enum: QR_STATUSES }).notNull().default('ACTIVE'),
    createdById: uuid('created_by_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: instant('created_at').notNull().default(NOW),
    revokedById: uuid('revoked_by_id').references(() => users.id, { onDelete: 'set null' }),
    revokedAt: instant('revoked_at'),
  },
  (t) => [
    uniqueIndex('qr_codes_token_key').on(t.token),
    uniqueIndex('qr_codes_one_active_per_user')
      .on(t.userId)
      .where(sql`${t.status} = 'ACTIVE'`),
    index('qr_codes_user_id_idx').on(t.userId, t.createdAt),
    check('qr_codes_status_known', oneOf(t.status, QR_STATUSES)),
    check(
      'qr_codes_revoked_consistency',
      sql`(${t.status} = 'REVOKED') = (${t.revokedAt} IS NOT NULL)`,
    ),
  ],
);

/**
 * Public QR visits, shown to the owner as scan history and to admins as daily totals.
 * Deliberately minimal: no IP address, location, user agent or anything else about the
 * person who scanned. Rows are deleted after SCAN_RETENTION_DAYS.
 */
export const qrScanEvents = sqliteTable(
  'qr_scan_events',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    qrCodeId: uuid('qr_code_id')
      .notNull()
      .references(() => qrCodes.id, { onDelete: 'cascade' }),
    kind: text('kind', { enum: SCAN_EVENT_KINDS }).notNull(),
    createdAt: instant('created_at').notNull().default(NOW),
  },
  (t) => [
    index('qr_scan_events_user_created_idx').on(t.userId, t.createdAt),
    check('qr_scan_events_kind_known', oneOf(t.kind, SCAN_EVENT_KINDS)),
    index('qr_scan_events_created_at_idx').on(t.createdAt),
  ],
);

/** Refresh tokens are stored hashed. `familyId` links rotations so reuse revokes the chain. */
export const refreshTokens = sqliteTable(
  'refresh_tokens',
  {
    id: uuid('id')
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    familyId: uuid('family_id').notNull(),
    tokenHash: text('token_hash').notNull(),
    expiresAt: instant('expires_at').notNull(),
    revokedAt: instant('revoked_at'),
    replacedById: uuid('replaced_by_id').references((): AnySQLiteColumn => refreshTokens.id, {
      onDelete: 'set null',
    }),
    createdAt: instant('created_at').notNull().default(NOW),
  },
  (t) => [
    uniqueIndex('refresh_tokens_token_hash_key').on(t.tokenHash),
    index('refresh_tokens_user_id_idx').on(t.userId),
    index('refresh_tokens_family_id_idx').on(t.familyId),
  ],
);

/** OTPs and the short-lived reset token issued after a successful OTP check; both hashed. */
export const otpVerifications = sqliteTable(
  'otp_verifications',
  {
    id: uuid('id')
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    channel: text('channel', { enum: OTP_CHANNELS }).notNull(),
    purpose: text('purpose', { enum: OTP_PURPOSES }).notNull(),
    otpHash: text('otp_hash').notNull(),
    expiresAt: instant('expires_at').notNull(),
    attemptCount: integer('attempt_count').notNull().default(0),
    verifiedAt: instant('verified_at'),
    resetTokenHash: text('reset_token_hash'),
    resetTokenExpiresAt: instant('reset_token_expires_at'),
    consumedAt: instant('consumed_at'),
    createdAt: instant('created_at').notNull().default(NOW),
  },
  (t) => [
    index('otp_verifications_user_purpose_idx').on(t.userId, t.purpose, t.createdAt),
    uniqueIndex('otp_verifications_reset_token_hash_key').on(t.resetTokenHash),
    check('otp_verifications_channel_known', oneOf(t.channel, OTP_CHANNELS)),
    check('otp_verifications_attempt_count_non_negative', sql`${t.attemptCount} >= 0`),
  ],
);

/**
 * Admin/security events. `metadata` must only hold non-personal values (field names, status
 * transitions, QR ids) — never profile contents, credentials, OTPs or QR tokens.
 */
export const auditLogs = sqliteTable(
  'audit_logs',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    action: text('action').notNull(),
    targetUserId: uuid('target_user_id').references(() => users.id, { onDelete: 'set null' }),
    metadata: text('metadata', { mode: 'json' }).$type<Record<string, unknown>>(),
    createdAt: instant('created_at').notNull().default(NOW),
  },
  (t) => [
    index('audit_logs_target_user_idx').on(t.targetUserId, t.createdAt),
    index('audit_logs_created_at_idx').on(t.createdAt),
  ],
);

/** Admin-edited medical catalog, one JSON document per key. */
export const medicalContent = sqliteTable('medical_content', {
  key: text('key').primaryKey(),
  data: text('data', { mode: 'json' }).$type<unknown>().notNull(),
  updatedAt: instant('updated_at').notNull().default(NOW),
});

/** Uploaded files (re-encoded avatars, tens of KB each), kept next to the data they belong to. */
export const storedObjects = sqliteTable('stored_objects', {
  key: text('key').primaryKey(),
  contentType: text('content_type').notNull(),
  data: blob('data', { mode: 'buffer' }).notNull(),
  createdAt: instant('created_at').notNull().default(NOW),
});

/** Both name columns; use it for every write so the search copy can never go stale. */
export function profileName(fullName: string) {
  return { fullName, fullNameSearch: normalizeSearch(fullName) };
}

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type CustomerProfile = typeof customerProfiles.$inferSelect;
export type NewCustomerProfile = typeof customerProfiles.$inferInsert;
export type QrCode = typeof qrCodes.$inferSelect;
export type RefreshToken = typeof refreshTokens.$inferSelect;
export type OtpVerification = typeof otpVerifications.$inferSelect;
export type AuditLog = typeof auditLogs.$inferSelect;
export type QrScanEvent = typeof qrScanEvents.$inferSelect;
