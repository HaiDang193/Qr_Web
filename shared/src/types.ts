import type {
  AccountStatus,
  BloodGroup,
  Gender,
  HideableField,
  QrStatus,
  ScanEventKind,
  UserRole,
} from './constants.js';

/** The signed-in account as returned by the auth endpoints. Never contains credentials. */
export interface AuthUser {
  id: string;
  role: UserRole;
  email: string | null;
  phone: string | null;
  displayName: string;
  mustChangePassword: boolean;
}

export interface DashboardStats {
  totalCustomers: number;
  activeCustomers: number;
  inactiveCustomers: number;
  activeQrCodes: number;
  revokedQrCodes: number;
}

/** Profile data as stored. `age` is always derived from `dateOfBirth` by the server. */
export interface CustomerProfileView {
  publicConditionId: string | null;
  fullName: string;
  dateOfBirth: string;
  age: number;
  gender: Gender;
  address: string | null;
  familyPhone: string;
  bloodGroup: BloodGroup;
  weightKg: number | null;
  heightCm: number | null;
  hasAvatar: boolean;
  /** Changes whenever the avatar changes; append to the image URL to bypass stale images. */
  avatarVersion: string | null;
}

/**
 * Everything a person scanning a QR code may see — an explicit whitelist (spec §20).
 * No ids, login email/phone, account status or anything else ever leaves through this type.
 * A field the owner hid is null (or absent), exactly like one that was never filled in.
 */
export interface PublicProfile {
  /** Only present when explicitly selected for this profile. */
  publicConditionId?: string;
  fullName: string;
  dateOfBirth: string | null;
  age: number | null;
  gender: Gender | null;
  address: string | null;
  familyPhone: string;
  bloodGroup: BloodGroup | null;
  weightKg: number | null;
  heightCm: number | null;
  avatarUrl: string | null;
}

/** One row of the admin customer list. */
export interface CustomerSummary {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  status: AccountStatus;
  age: number;
  hasActiveQr: boolean;
  createdAt: string;
}

export interface CustomerAccountView {
  email: string | null;
  phone: string | null;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
  lockedUntil: string | null;
}

export interface QrCodeView {
  id: string;
  status: QrStatus;
  /** The public link encoded in the QR. Only present for the active code. */
  url: string | null;
  /** Last characters of the token, enough to tell codes apart in the history. */
  tokenHint: string;
  createdAt: string;
  revokedAt: string | null;
}

export interface CustomerQrInfo {
  current: QrCodeView | null;
  /** All codes, newest first, including the current one. */
  history: QrCodeView[];
}

/** Admin view of one customer, split into the sections shown on the detail page. */
export interface CustomerDetail {
  id: string;
  status: AccountStatus;
  createdAt: string;
  updatedAt: string;
  publicConsentAt: string | null;
  account: CustomerAccountView;
  profile: CustomerProfileView;
  qr: QrCodeView | null;
  /** The owner may hide their public page; admins see it to explain an "empty" scan. */
  sharing: SharingState;
  hiddenFields: HideableField[];
}

/** Whether the public QR page currently shows the profile. */
export interface SharingState {
  /** True while the owner has hidden their public profile. */
  paused: boolean;
  /** When a pause ends by itself; null while sharing or for a pause without an end. */
  pausedUntil: string | null;
}

/** What a customer sees about themselves. */
export interface OwnProfile {
  account: { email: string | null; phone: string | null };
  profile: CustomerProfileView;
  sharing: SharingState;
  /** Fields the owner chose not to show on the public page. */
  hiddenFields: HideableField[];
}

export interface ScanEventView {
  at: string;
  kind: ScanEventKind;
}

/** The owner's own scan history: counts and the most recent events, newest first. */
export interface ScanHistory {
  last7Days: number;
  recent: ScanEventView[];
}

/**
 * Result of opening a public QR link. `paused` means the code is valid but its owner has
 * temporarily hidden the profile; `profile` is then null.
 */
export interface PublicQrResult {
  paused: boolean;
  profile: PublicProfile | null;
}

/** A count for one calendar day (YYYY-MM-DD, Vietnam time). */
export interface DailyCount {
  date: string;
  count: number;
}

/** A count for one calendar month (YYYY-MM, Vietnam time). */
export interface MonthlyCount {
  month: string;
  count: number;
}

export interface DashboardTrends {
  /** The last 30 days, oldest first, days without scans included as 0. */
  scansByDay: DailyCount[];
  /** The last 12 months including the current one, oldest first. */
  newCustomersByMonth: MonthlyCount[];
}

export interface Paginated<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

export interface DashboardData {
  stats: DashboardStats;
  recentCustomers: CustomerSummary[];
  trends: DashboardTrends;
}

export interface ApiSuccess<T> {
  success: true;
  data: T;
}

export interface ApiErrorBody {
  success: false;
  code: string;
  message: string;
  details?: unknown;
}

export interface ValidationIssue {
  path: string;
  message: string;
}
