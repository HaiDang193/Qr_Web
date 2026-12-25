import { AVATAR_MIN_DIMENSION } from '@qrcare/shared';
import { AppError } from '../utils/app-error.js';

export const AVATAR_OUTPUT_SIZE = 512;
export const AVATAR_QUALITY = 82;
// Rejects "decompression bomb" images before decoding them fully (~40 megapixels).
const MAX_INPUT_PIXELS = 40_000_000;

export interface ImageInfo {
  /** Detected from the bytes, never from the declared MIME type or file name. */
  format: 'jpeg' | 'png' | 'webp' | 'other';
  width: number;
  height: number;
}

/** Image decoding, provided by the runtime: Cloudflare Images in the Worker, sharp in tests. */
export interface ImageCodec {
  /** Throws when the bytes are not a readable image. */
  inspect(input: Buffer): Promise<ImageInfo>;
  /** Applies the EXIF orientation, crops to a square WebP and drops all metadata. */
  toAvatar(input: Buffer): Promise<Uint8Array>;
}

let codec: ImageCodec;

export function setImageCodec(implementation: ImageCodec): void {
  codec = implementation;
}

const invalidImage = () =>
  new AppError(400, 'INVALID_IMAGE', 'File is not a supported image (JPEG, PNG or WebP)');

/**
 * Validates an uploaded avatar by decoding it and re-encodes it as a 512×512 WebP. Re-encoding
 * drops all metadata — including EXIF GPS coordinates that phone photos often carry — and
 * neutralises crafted files.
 */
export async function processAvatarImage(input: Buffer): Promise<Buffer> {
  const info = await codec.inspect(input).catch(() => {
    throw invalidImage();
  });
  if (info.format === 'other' || info.width * info.height > MAX_INPUT_PIXELS) throw invalidImage();
  if (info.width < AVATAR_MIN_DIMENSION || info.height < AVATAR_MIN_DIMENSION) {
    throw new AppError(
      400,
      'IMAGE_TOO_SMALL',
      `Image must be at least ${AVATAR_MIN_DIMENSION}×${AVATAR_MIN_DIMENSION} pixels`,
    );
  }
  try {
    return Buffer.from(await codec.toAvatar(input));
  } catch {
    throw invalidImage();
  }
}
