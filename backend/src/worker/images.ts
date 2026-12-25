import {
  AVATAR_OUTPUT_SIZE,
  AVATAR_QUALITY,
  type ImageCodec,
  type ImageInfo,
} from '../providers/images.js';

const FORMATS: Record<string, ImageInfo['format']> = {
  'image/jpeg': 'jpeg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const toStream = (input: Buffer) =>
  new Blob([new Uint8Array(input)]).stream() as ReadableStream<Uint8Array>;

/** Decodes and re-encodes images with the Cloudflare Images binding. */
export function cloudflareImageCodec(images: ImagesBinding): ImageCodec {
  return {
    async inspect(input) {
      const info = await images.info(toStream(input));
      // SVG has no pixel size of its own and is never accepted.
      if (!('width' in info)) return { format: 'other', width: 0, height: 0 };
      return { format: FORMATS[info.format] ?? 'other', width: info.width, height: info.height };
    },
    async toAvatar(input) {
      const result = await images
        .input(toStream(input))
        .transform({
          width: AVATAR_OUTPUT_SIZE,
          height: AVATAR_OUTPUT_SIZE,
          fit: 'cover',
          gravity: 'auto',
        })
        .output({ format: 'image/webp', quality: AVATAR_QUALITY, anim: false });
      return new Uint8Array(await result.response().arrayBuffer());
    },
  };
}
