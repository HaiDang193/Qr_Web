import { randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

// Argon2id with OWASP's recommended minimum parameters (19 MiB memory, 2 iterations).
const MEMORY_KIB = 19_456;
const PASSES = 2;
const PARALLELISM = 1;
const SALT_BYTES = 16;
const TAG_BYTES = 32;

export type Argon2idFunction = (params: {
  password: Uint8Array;
  salt: Uint8Array;
  parallelism: number;
  passes: number;
  /** In KiB. */
  memorySize: number;
  tagLength: number;
}) => Uint8Array;

let argon2id: Argon2idFunction;

/** The WebAssembly module is loaded by the runtime: Workers cannot compile it from bytes. */
export function setPasswordHasher(implementation: Argon2idFunction): void {
  argon2id = implementation;
}

const encode = (bytes: Uint8Array) => Buffer.from(bytes).toString('base64').replace(/=+$/, '');

/** Returns the standard PHC string, the same format every other Argon2 library reads. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES);
  const tag = argon2id({
    password: new TextEncoder().encode(password),
    salt,
    memorySize: MEMORY_KIB,
    passes: PASSES,
    parallelism: PARALLELISM,
    tagLength: TAG_BYTES,
  });
  return `$argon2id$v=19$m=${MEMORY_KIB},t=${PASSES},p=${PARALLELISM}$${encode(salt)}$${encode(tag)}`;
}

const PHC_PATTERN =
  /^\$argon2id\$v=19\$m=(\d{1,6}),t=(\d{1,2}),p=(\d)\$([A-Za-z0-9+/]+)\$([A-Za-z0-9+/]+)$/;

export async function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
  try {
    const match = PHC_PATTERN.exec(passwordHash);
    if (!match) return false;
    const [, memorySize, passes, parallelism, salt, tag] = match as unknown as string[];
    const expected = Buffer.from(tag!, 'base64');
    const actual = argon2id({
      password: new TextEncoder().encode(password),
      salt: Buffer.from(salt!, 'base64'),
      memorySize: Number(memorySize),
      passes: Number(passes),
      parallelism: Number(parallelism),
      tagLength: expected.length,
    });
    return timingSafeEqual(actual, expected);
  } catch {
    // A malformed stored hash must fail closed, never throw into the login flow.
    return false;
  }
}

// Excludes look-alike characters (0/O, 1/l/I) because temporary passwords are printed on
// paper and typed by hand.
const LOWER = 'abcdefghijkmnpqrstuvwxyz';
const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const DIGITS = '23456789';
const ALPHABET = LOWER + UPPER + DIGITS;

function pick(chars: string): string {
  return chars[randomInt(chars.length)] as string;
}

/**
 * Generates a readable temporary password such as `hT4k-9mQx-Rw2p` (~70 bits of entropy),
 * guaranteed to contain lower case, upper case and digits.
 */
export function generateTemporaryPassword(): string {
  const chars = [pick(LOWER), pick(UPPER), pick(DIGITS)];
  while (chars.length < 12) chars.push(pick(ALPHABET));
  // Fisher–Yates shuffle so the guaranteed characters are not always first.
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j] as string, chars[i] as string];
  }
  const raw = chars.join('');
  return `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
}
