export const USER_ROLES = ['ADMIN', 'CUSTOMER'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const ACCOUNT_STATUSES = ['ACTIVE', 'INACTIVE'] as const;
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];

export const GENDERS = ['MALE', 'FEMALE', 'OTHER'] as const;
export type Gender = (typeof GENDERS)[number];

export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'UNKNOWN'] as const;
export type BloodGroup = (typeof BLOOD_GROUPS)[number];

export const QR_STATUSES = ['ACTIVE', 'REVOKED'] as const;
export type QrStatus = (typeof QR_STATUSES)[number];

/** 16 random bytes, base64url-encoded. */
export const QR_TOKEN_PATTERN = /^[A-Za-z0-9_-]{22}$/;

export const AVATAR_MAX_BYTES = 5 * 1024 * 1024;
export const AVATAR_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
/** Smallest accepted source image side; smaller photos look blurry on the QR page. */
export const AVATAR_MIN_DIMENSION = 64;

export const OTP_CHANNELS = ['EMAIL', 'SMS'] as const;
export type OtpChannel = (typeof OTP_CHANNELS)[number];

/** What a public QR visit can record. Only the time and the kind are stored, never who scanned. */
export const SCAN_EVENT_KINDS = ['VIEW', 'CALL_FAMILY'] as const;
export type ScanEventKind = (typeof SCAN_EVENT_KINDS)[number];

/** Scan history is deleted after this many days. */
export const SCAN_RETENTION_DAYS = 90;

/** Hours after which a paused public profile turns itself back on; null = stays paused. */
export const SHARING_RESUME_OPTIONS = [24, 168] as const;
export type SharingResumeHours = (typeof SHARING_RESUME_OPTIONS)[number];

/**
 * Public fields the owner may hide one by one. The name and the family phone are not in the
 * list: without them a scan cannot help the wearer (hiding everything is the sharing pause).
 */
export const HIDEABLE_FIELDS = [
  'avatar',
  'publicConditionId',
  'bloodGroup',
  'age',
  'dateOfBirth',
  'gender',
  'weightKg',
  'heightCm',
  'address',
] as const;
export type HideableField = (typeof HIDEABLE_FIELDS)[number];

/** The birth date reveals the age, so hiding the age always hides the birth date too. */
export function isFieldHidden(hidden: readonly HideableField[], field: HideableField): boolean {
  return hidden.includes(field) || (field === 'dateOfBirth' && hidden.includes('age'));
}
