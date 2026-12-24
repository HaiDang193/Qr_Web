import {
  calculateAge,
  isFieldHidden,
  QR_TOKEN_PATTERN,
  type HideableField,
  type PublicQrResult,
} from '@qrcare/shared';
import { storage, type StoredObject } from '../providers/storage/index.js';
import { findPublicProfileByToken } from '../repositories/public.repository.js';
import { recordScanEvent } from '../repositories/scan.repository.js';
import { AppError } from '../utils/app-error.js';
import { sha256 } from '../utils/crypto.js';
import { logger } from '../utils/logger.js';
import { isSharingPaused } from './sharing.js';

// One response for unknown, malformed, revoked and deactivated alike, so a scanner learns
// nothing about which codes exist or why a code stopped working.
const unavailable = () =>
  new AppError(404, 'QR_NOT_FOUND', 'QR code is invalid or has been revoked');

async function requireDisplayableProfile(token: string) {
  if (!QR_TOKEN_PATTERN.test(token)) throw unavailable();
  const row = await findPublicProfileByToken(token);
  if (!row) throw unavailable();
  return row;
}

/** Scan history is a convenience: failing to record it must never break the public page. */
async function recordSafely(...args: Parameters<typeof recordScanEvent>) {
  try {
    await recordScanEvent(...args);
  } catch (err) {
    logger.warn({ err }, 'scan_event.record_failed');
  }
}

export async function getPublicProfile(token: string): Promise<PublicQrResult> {
  const row = await requireDisplayableProfile(token);
  await recordSafely({ userId: row.userId, qrCodeId: row.qrCodeId, kind: 'VIEW' });

  // The owner hid their information (e.g. a lost shirt): only say so, nothing else.
  if (isSharingPaused(row)) return { paused: true, profile: null };

  const shows = (field: HideableField) => !isFieldHidden(row.publicHiddenFields, field);

  // Explicit whitelist: each public field is copied by name. Hidden fields are left out here,
  // on the server, and look the same as fields that were never filled in.
  return {
    paused: false,
    profile: {
      ...(row.publicConditionId && shows('publicConditionId')
        ? { publicConditionId: row.publicConditionId }
        : {}),
      fullName: row.fullName,
      dateOfBirth: shows('dateOfBirth') ? row.dateOfBirth : null,
      age: shows('age') ? calculateAge(row.dateOfBirth) : null,
      gender: shows('gender') ? row.gender : null,
      // Always hide address from public QR scans; owner and admin views still keep it.
      address: null,
      familyPhone: row.familyPhone,
      bloodGroup: shows('bloodGroup') ? row.bloodGroup : null,
      weightKg: shows('weightKg') ? row.weightKg : null,
      heightCm: shows('heightCm') ? row.heightCm : null,
      avatarUrl:
        row.avatarKey && shows('avatar')
          ? `/api/qr/${token}/avatar?v=${sha256(row.avatarKey).slice(0, 12)}`
          : null,
    },
  };
}

/** The visitor tapped the family call button. Ignored while the profile is hidden. */
export async function recordFamilyCall(token: string): Promise<void> {
  const row = await requireDisplayableProfile(token);
  if (isSharingPaused(row)) return;
  await recordSafely({ userId: row.userId, qrCodeId: row.qrCodeId, kind: 'CALL_FAMILY' });
}

export async function loadPublicAvatar(token: string): Promise<StoredObject> {
  const row = await requireDisplayableProfile(token);
  const visible = !isSharingPaused(row) && !isFieldHidden(row.publicHiddenFields, 'avatar');
  const image = row.avatarKey && visible ? await storage.get(row.avatarKey) : null;
  if (!image) throw new AppError(404, 'AVATAR_NOT_FOUND', 'Avatar not found');
  return image;
}
