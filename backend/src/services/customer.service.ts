import {
  calculateAge,
  type AccountStatus,
  type CreateCustomer,
  type CustomerDetail,
  type CustomerProfileView,
  type CustomerSummary,
  type HideableField,
  type ListCustomersQuery,
  type OwnProfile,
  type Paginated,
  type ProfileFields,
  type ScanHistory,
  type SharingState,
  type UpdateCustomer,
  type UpdateFieldVisibility,
  type UpdateSharing,
} from '@qrcare/shared';
import { inTransaction } from '../db/client.js';
import { profileName, type CustomerProfile, type QrCode } from '../db/schema.js';
import {
  findCustomerById,
  insertCustomer,
  listCustomers,
  setFieldHidden,
  updateCustomerProfile,
  updateCustomerUser,
  type CustomerListRow,
  type CustomerRecord,
} from '../repositories/customer.repository.js';
import { findActiveQr } from '../repositories/qr.repository.js';
import { countScansSince, recentScanEvents } from '../repositories/scan.repository.js';
import { revokeAllSessionsForUser } from '../repositories/session.repository.js';
import { updatePassword } from '../repositories/user.repository.js';
import { AppError } from '../utils/app-error.js';
import { sha256 } from '../utils/crypto.js';
import { generateTemporaryPassword, hashPassword } from '../utils/password.js';
import { uniqueViolationColumn } from '../utils/db-errors.js';
import { changedFields, recordAudit } from './audit.service.js';
import { issueQr, toQrView } from './qr.service.js';
import { isSharingPaused, toSharingState } from './sharing.js';

// ---------------------------------------------------------------------------------------
// Mapping: every response is built field by field, so a new database column can never leak
// into the API by accident.

export function toProfileView(profile: CustomerProfile): CustomerProfileView {
  return {
    publicConditionId: profile.publicConditionId,
    fullName: profile.fullName,
    dateOfBirth: profile.dateOfBirth,
    age: calculateAge(profile.dateOfBirth),
    gender: profile.gender,
    address: profile.address,
    familyPhone: profile.familyPhone,
    bloodGroup: profile.bloodGroup,
    weightKg: profile.weightKg,
    heightCm: profile.heightCm,
    hasAvatar: profile.avatarKey !== null,
    // Derived from the storage key so it changes with every upload without revealing the key.
    avatarVersion: profile.avatarKey ? sha256(profile.avatarKey).slice(0, 12) : null,
  };
}

function toSummary(row: CustomerListRow): CustomerSummary {
  return {
    id: row.id,
    fullName: row.fullName,
    email: row.email,
    phone: row.phone,
    status: row.status,
    age: calculateAge(row.dateOfBirth),
    hasActiveQr: row.hasActiveQr,
    createdAt: row.createdAt.toISOString(),
  };
}

function toDetail({ user, profile }: CustomerRecord, qr: QrCode | undefined): CustomerDetail {
  return {
    id: user.id,
    status: user.status,
    createdAt: user.createdAt.toISOString(),
    updatedAt: (profile.updatedAt > user.updatedAt
      ? profile.updatedAt
      : user.updatedAt
    ).toISOString(),
    publicConsentAt: profile.publicConsentAt?.toISOString() ?? null,
    account: {
      email: user.email,
      phone: user.phone,
      mustChangePassword: user.mustChangePassword,
      lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
      lockedUntil:
        user.lockedUntil && user.lockedUntil > new Date() ? user.lockedUntil.toISOString() : null,
    },
    profile: toProfileView(profile),
    qr: qr ? toQrView(qr) : null,
    sharing: toSharingState(profile),
    hiddenFields: profile.publicHiddenFields,
  };
}

function profileColumns(fields: ProfileFields) {
  return {
    ...(fields.publicConditionId !== undefined
      ? { publicConditionId: fields.publicConditionId }
      : {}),
    ...profileName(fields.fullName),
    dateOfBirth: fields.dateOfBirth,
    gender: fields.gender,
    address: fields.address,
    familyPhone: fields.familyPhone,
    bloodGroup: fields.bloodGroup,
    weightKg: fields.weightKg,
    heightCm: fields.heightCm,
  };
}

/** `fullNameSearch` only mirrors `fullName`, so it is not a change of its own. */
function changedProfileFields(before: CustomerProfile, after: Partial<CustomerProfile>) {
  return changedFields(before, after).filter((name) => name !== 'fullNameSearch');
}

/** Converts a duplicate email/phone into a field-level 409 the form can display. */
function rethrowDuplicate(err: unknown): never {
  const column = uniqueViolationColumn(err);
  if (column === 'users.email') {
    throw new AppError(409, 'EMAIL_TAKEN', 'Email is already in use', [
      { path: 'email', message: 'Email này đã được dùng cho tài khoản khác' },
    ]);
  }
  if (column === 'users.phone') {
    throw new AppError(409, 'PHONE_TAKEN', 'Phone number is already in use', [
      { path: 'phone', message: 'Số điện thoại này đã được dùng cho tài khoản khác' },
    ]);
  }
  throw err;
}

async function requireCustomer(id: string): Promise<CustomerRecord> {
  const record = await findCustomerById(id);
  if (!record) throw new AppError(404, 'CUSTOMER_NOT_FOUND', 'Customer not found');
  return record;
}

// ---------------------------------------------------------------------------------------
// Admin operations

export async function listCustomersForAdmin(
  query: ListCustomersQuery,
): Promise<Paginated<CustomerSummary>> {
  const { rows, total } = await listCustomers(query);
  return { items: rows.map(toSummary), page: query.page, pageSize: query.pageSize, total };
}

export async function recentCustomers(limit = 5): Promise<CustomerSummary[]> {
  const { rows } = await listCustomers({
    search: undefined,
    status: undefined,
    page: 1,
    pageSize: limit,
  });
  return rows.map(toSummary);
}

export async function getCustomerForAdmin(id: string): Promise<CustomerDetail> {
  const [record, qr] = await Promise.all([requireCustomer(id), findActiveQr(id)]);
  return toDetail(record, qr);
}

export async function createCustomer(
  adminId: string,
  input: CreateCustomer,
): Promise<{ customer: CustomerDetail; temporaryPassword: string | null }> {
  const generated = input.password === null;
  const password = input.password ?? generateTemporaryPassword();
  const passwordHash = await hashPassword(password);

  try {
    // Account, profile and its first QR code are created together or not at all.
    const { record, qr } = inTransaction((tx) => {
      const created = insertCustomer(
        { email: input.email, phone: input.phone, passwordHash, mustChangePassword: true },
        { ...profileColumns(input), publicConsentAt: new Date() },
        tx,
      );
      recordAudit(
        { actorUserId: adminId, action: 'CUSTOMER_CREATED', targetUserId: created.user.id },
        tx,
      );
      const issued = issueQr(created.user.id, adminId, tx);
      return { record: created, qr: issued };
    });
    // A generated password is returned exactly once so the admin can hand it over with the
    // shirt; it is not stored anywhere in plaintext.
    return { customer: toDetail(record, qr), temporaryPassword: generated ? password : null };
  } catch (err) {
    rethrowDuplicate(err);
  }
}

export async function updateCustomer(
  adminId: string,
  id: string,
  input: UpdateCustomer,
): Promise<CustomerDetail> {
  const before = await requireCustomer(id);
  const profileValues = profileColumns(input);
  const userValues = { email: input.email, phone: input.phone };
  const changed = [
    ...changedFields(before.user, userValues),
    ...changedProfileFields(before.profile, profileValues),
  ];

  try {
    inTransaction((tx) => {
      updateCustomerUser(id, userValues, tx);
      updateCustomerProfile(id, profileValues, tx);
      recordAudit(
        {
          actorUserId: adminId,
          action: 'CUSTOMER_UPDATED',
          targetUserId: id,
          metadata: { fields: changed },
        },
        tx,
      );
    });
  } catch (err) {
    rethrowDuplicate(err);
  }
  return getCustomerForAdmin(id);
}

/**
 * Deactivating also ends every session at once; the public QR stops showing the profile
 * because the public endpoint checks account status.
 */
export async function setCustomerStatus(
  adminId: string,
  id: string,
  status: AccountStatus,
): Promise<CustomerDetail> {
  const before = await requireCustomer(id);
  if (before.user.status !== status) {
    inTransaction((tx) => {
      updateCustomerUser(id, { status }, tx);
      if (status === 'INACTIVE') revokeAllSessionsForUser(id, tx);
      recordAudit(
        {
          actorUserId: adminId,
          action: 'CUSTOMER_STATUS_CHANGED',
          targetUserId: id,
          metadata: { from: before.user.status, to: status },
        },
        tx,
      );
    });
  }
  return getCustomerForAdmin(id);
}

/** Issues a new temporary password (e.g. the customer lost it). Shown to the admin once. */
export async function resetCustomerPassword(
  adminId: string,
  id: string,
): Promise<{ temporaryPassword: string }> {
  await requireCustomer(id);
  const temporaryPassword = generateTemporaryPassword();
  const passwordHash = await hashPassword(temporaryPassword);
  inTransaction((tx) => {
    updatePassword(id, passwordHash, { mustChangePassword: true, now: new Date() }, tx);
    revokeAllSessionsForUser(id, tx);
    recordAudit({ actorUserId: adminId, action: 'CUSTOMER_PASSWORD_RESET', targetUserId: id }, tx);
  });
  return { temporaryPassword };
}

// ---------------------------------------------------------------------------------------
// Customer self-service

export async function getOwnProfile(userId: string): Promise<OwnProfile> {
  const { user, profile } = await requireCustomer(userId);
  return {
    account: { email: user.email, phone: user.phone },
    profile: toProfileView(profile),
    sharing: toSharingState(profile),
    hiddenFields: profile.publicHiddenFields,
  };
}

const HOUR_MS = 60 * 60 * 1000;

/** Hides or shows the owner's public QR page; every change is audited. */
export async function updateSharing(userId: string, input: UpdateSharing): Promise<SharingState> {
  const { profile } = await requireCustomer(userId);
  const now = new Date();
  const values = input.paused
    ? {
        publicPausedAt: now,
        publicPausedUntil: input.resumeAfterHours
          ? new Date(now.getTime() + input.resumeAfterHours * HOUR_MS)
          : null,
      }
    : { publicPausedAt: null, publicPausedUntil: null };

  inTransaction((tx) => {
    updateCustomerProfile(userId, values, tx);
    recordAudit(
      {
        actorUserId: userId,
        action: input.paused ? 'PUBLIC_SHARING_PAUSED' : 'PUBLIC_SHARING_RESUMED',
        targetUserId: userId,
        metadata: {
          wasPaused: isSharingPaused(profile, now),
          ...(input.paused ? { resumeAfterHours: input.resumeAfterHours } : {}),
        },
      },
      tx,
    );
  });
  return toSharingState(values, now);
}

/**
 * Hides or shows one field of a customer's public QR page. The owner and admins share one
 * setting, so the latest change wins; the audit log records who made it.
 */
export async function updateFieldVisibility(
  actorUserId: string,
  userId: string,
  { field, hidden }: UpdateFieldVisibility,
): Promise<{ hiddenFields: HideableField[] }> {
  await requireCustomer(userId);
  const hiddenFields = inTransaction((tx) => {
    const next = setFieldHidden(userId, field, hidden, tx);
    recordAudit(
      {
        actorUserId,
        action: hidden ? 'PUBLIC_FIELD_HIDDEN' : 'PUBLIC_FIELD_SHOWN',
        targetUserId: userId,
        metadata: { field },
      },
      tx,
    );
    return next;
  });
  return { hiddenFields };
}

const DAY_MS = 24 * HOUR_MS;
const SCAN_HISTORY_LIMIT = 20;

export async function getScanHistory(userId: string): Promise<ScanHistory> {
  await requireCustomer(userId);
  const [last7Days, recent] = await Promise.all([
    countScansSince(userId, new Date(Date.now() - 7 * DAY_MS)),
    recentScanEvents(userId, SCAN_HISTORY_LIMIT),
  ]);
  return { last7Days, recent };
}

export async function updateOwnProfile(userId: string, input: ProfileFields): Promise<OwnProfile> {
  const before = await requireCustomer(userId);
  const values = profileColumns(input);
  inTransaction((tx) => {
    updateCustomerProfile(userId, values, tx);
    recordAudit(
      {
        actorUserId: userId,
        action: 'PROFILE_UPDATED_BY_OWNER',
        targetUserId: userId,
        metadata: { fields: changedProfileFields(before.profile, values) },
      },
      tx,
    );
  });
  return getOwnProfile(userId);
}
