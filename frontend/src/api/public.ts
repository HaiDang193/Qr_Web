import type { PublicQrResult } from '@qrcare/shared';
import { api, unwrap } from './client';

export async function fetchPublicQr(token: string): Promise<PublicQrResult> {
  const data = await unwrap<Partial<PublicQrResult>>(
    api.get(`/qr/${encodeURIComponent(token)}`, { skipAuthRefresh: true }),
  );
  return { paused: data.paused === true, profile: data.profile ?? null };
}

/**
 * Tells the owner's scan history that the visitor tapped "call family". Fire and forget:
 * the phone call must never wait for, or fail because of, this request.
 */
export function recordFamilyCall(token: string): void {
  void api
    .post(
      `/qr/${encodeURIComponent(token)}/events`,
      { kind: 'CALL_FAMILY' },
      { skipAuthRefresh: true },
    )
    .catch(() => undefined);
}
