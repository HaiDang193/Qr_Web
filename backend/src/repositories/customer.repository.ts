import type { HideableField, ListCustomersQuery } from '@qrcare/shared';
import { and, count, desc, eq, exists, or, sql, type AnyColumn, type SQL } from 'drizzle-orm';
import { db, type DbExecutor } from '../db/client.js';
import {
  customerProfiles,
  qrCodes,
  users,
  type CustomerProfile,
  type NewCustomerProfile,
  type NewUser,
  type User,
} from '../db/schema.js';
import { normalizeSearch } from '../utils/search.js';

export interface CustomerRecord {
  user: User;
  profile: CustomerProfile;
}

const hasActiveQr = () =>
  exists(
    db
      .select({ one: sql`1` })
      .from(qrCodes)
      .where(and(eq(qrCodes.userId, users.id), eq(qrCodes.status, 'ACTIVE'))),
  );

/** Literal substring match. LIKE is avoided: Cloudflare limits its patterns to 50 bytes. */
const contains = (column: AnyColumn, value: string): SQL => sql`instr(${column}, ${value}) > 0`;

/**
 * Matches name (accent-insensitive), email, or phone. A phone typed in local form
 * ("0912 345") is converted to the stored E.164 prefix ("+84912345").
 */
function searchCondition(search: string): SQL | undefined {
  // Emails are stored in lower case.
  const conditions = [
    contains(customerProfiles.fullNameSearch, normalizeSearch(search)),
    contains(users.email, search.toLowerCase()),
  ];

  const digits = search.replace(/[\s.\-()]/g, '');
  if (/^\+?\d{3,}$/.test(digits)) {
    const phonePart = digits.startsWith('0') ? `+84${digits.slice(1)}` : digits;
    conditions.push(contains(users.phone, phonePart));
  }
  return or(...conditions);
}

export function listCustomers(query: ListCustomersQuery) {
  const where = and(
    eq(users.role, 'CUSTOMER'),
    query.status ? eq(users.status, query.status) : undefined,
    query.search ? searchCondition(query.search) : undefined,
  );

  const rows = db
    .select({
      id: users.id,
      email: users.email,
      phone: users.phone,
      status: users.status,
      createdAt: users.createdAt,
      fullName: customerProfiles.fullName,
      dateOfBirth: customerProfiles.dateOfBirth,
      hasActiveQr: sql<number>`${hasActiveQr()}`.mapWith(Boolean),
    })
    .from(users)
    .innerJoin(customerProfiles, eq(customerProfiles.userId, users.id))
    .where(where)
    // rowid breaks ties between rows created within the same millisecond.
    .orderBy(desc(users.createdAt), desc(sql`${users}.rowid`))
    .limit(query.pageSize)
    .offset((query.page - 1) * query.pageSize)
    .all();
  const totals = db
    .select({ total: count() })
    .from(users)
    .innerJoin(customerProfiles, eq(customerProfiles.userId, users.id))
    .where(where)
    .get();

  return { rows, total: totals?.total ?? 0 };
}

export type CustomerListRow = ReturnType<typeof listCustomers>['rows'][number];

export function findCustomerById(id: string, dbx: DbExecutor = db): CustomerRecord | undefined {
  const row = dbx
    .select({ user: users, profile: customerProfiles })
    .from(users)
    .innerJoin(customerProfiles, eq(customerProfiles.userId, users.id))
    .where(and(eq(users.id, id), eq(users.role, 'CUSTOMER')))
    .get();
  return row;
}

export function insertCustomer(
  user: Omit<NewUser, 'role'>,
  profile: Omit<NewCustomerProfile, 'userId'>,
  dbx: DbExecutor,
): CustomerRecord {
  const createdUser = dbx
    .insert(users)
    .values({ ...user, role: 'CUSTOMER' })
    .returning()
    .get();
  if (!createdUser) throw new Error('Failed to insert customer user');
  const createdProfile = dbx
    .insert(customerProfiles)
    .values({ ...profile, userId: createdUser.id })
    .returning()
    .get();
  if (!createdProfile) throw new Error('Failed to insert customer profile');
  return { user: createdUser, profile: createdProfile };
}

export function updateCustomerUser(
  id: string,
  values: Partial<Pick<NewUser, 'email' | 'phone' | 'status'>>,
  dbx: DbExecutor = db,
): void {
  dbx.update(users).set(values).where(eq(users.id, id)).run();
}

export function updateCustomerProfile(
  userId: string,
  values: Partial<Omit<NewCustomerProfile, 'userId'>>,
  dbx: DbExecutor = db,
): void {
  dbx.update(customerProfiles).set(values).where(eq(customerProfiles.userId, userId)).run();
}

/** Must run inside a transaction, so changes from two open tabs can never undo each other. */
export function setFieldHidden(
  userId: string,
  field: HideableField,
  hidden: boolean,
  tx: DbExecutor,
): HideableField[] {
  const current = tx
    .select({ hiddenFields: customerProfiles.publicHiddenFields })
    .from(customerProfiles)
    .where(eq(customerProfiles.userId, userId))
    .get();
  if (!current) throw new Error('Customer profile not found');
  const without = current.hiddenFields.filter((name) => name !== field);
  const next = hidden ? [...without, field] : without;
  tx.update(customerProfiles)
    .set({ publicHiddenFields: next })
    .where(eq(customerProfiles.userId, userId))
    .run();
  return next;
}
