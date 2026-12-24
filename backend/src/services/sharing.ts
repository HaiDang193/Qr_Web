import type { SharingState } from '@qrcare/shared';

interface PauseColumns {
  publicPausedAt: Date | null;
  publicPausedUntil: Date | null;
}

/** A pause with an end time stops applying by itself once that time has passed. */
export function isSharingPaused(profile: PauseColumns, now = new Date()): boolean {
  if (!profile.publicPausedAt) return false;
  return profile.publicPausedUntil === null || profile.publicPausedUntil > now;
}

export function toSharingState(profile: PauseColumns, now = new Date()): SharingState {
  const paused = isSharingPaused(profile, now);
  return {
    paused,
    pausedUntil:
      paused && profile.publicPausedUntil ? profile.publicPausedUntil.toISOString() : null,
  };
}
