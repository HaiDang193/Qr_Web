import sharp from 'sharp';
import { AVATAR_OUTPUT_SIZE, AVATAR_QUALITY, type ImageCodec } from '../../src/providers/images.js';

/** Stand-in for Cloudflare Images. */
export const sharpImageCodec: ImageCodec = {
  async inspect(input) {
    const { format, width, height } = await sharp(input).metadata();
    const known = format === 'jpeg' || format === 'png' || format === 'webp';
    return { format: known ? format : 'other', width, height };
  },
  toAvatar: (input) =>
    sharp(input, { failOn: 'error' })
      .rotate()
      .resize(AVATAR_OUTPUT_SIZE, AVATAR_OUTPUT_SIZE, { fit: 'cover' })
      .webp({ quality: AVATAR_QUALITY })
      .toBuffer(),
};
