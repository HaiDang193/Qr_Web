import { db } from '../../src/db/client.js';
import {
  auditLogs,
  customerProfiles,
  medicalContent,
  otpVerifications,
  profileName,
  qrCodes,
  qrScanEvents,
  refreshTokens,
  storedObjects,
  users,
  type NewCustomerProfile,
  type NewUser,
} from '../../src/db/schema.js';

export async function resetDatabase(): Promise<void> {
  // Children first, because of the foreign keys.
  for (const table of [
    qrScanEvents,
    auditLogs,
    otpVerifications,
    refreshTokens,
    qrCodes,
    customerProfiles,
    users,
    medicalContent,
    storedObjects,
  ]) {
    db.delete(table).run();
  }
}

let counter = 0;

export async function insertUser(overrides: Partial<NewUser> = {}) {
  counter += 1;
  const [user] = await db
    .insert(users)
    .values({
      role: 'CUSTOMER',
      email: `user${counter}@example.com`,
      passwordHash: 'not-a-real-hash',
      ...overrides,
    })
    .returning();
  return user!;
}

export async function insertCustomerProfile(
  userId: string,
  overrides: Partial<NewCustomerProfile> = {},
) {
  const [profile] = await db
    .insert(customerProfiles)
    .values({
      userId,
      dateOfBirth: '2006-03-19',
      gender: 'MALE',
      familyPhone: '+84912345678',
      ...overrides,
      ...profileName(overrides.fullName ?? 'Nguyễn Văn A'),
    })
    .returning();
  return profile!;
}
