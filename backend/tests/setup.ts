import setupArgon2id from 'argon2id/lib/setup.js';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { setDatabase } from '../src/db/client.js';
import * as schema from '../src/db/schema.js';
import { setImageCodec } from '../src/providers/images.js';
import { setPasswordHasher } from '../src/utils/password.js';
import { sharpImageCodec } from './helpers/images.js';

// The same wiring as src/worker/api.ts, with Node stand-ins for the Cloudflare services.
const database = drizzle(new Database(':memory:'), { schema });
migrate(database, { migrationsFolder: fileURLToPath(new URL('../drizzle', import.meta.url)) });
setDatabase(database);
setImageCodec(sharpImageCodec);

const { resolve } = createRequire(import.meta.url);
// Node's type definitions do not include the WebAssembly global.
const wasm = (globalThis as unknown as { WebAssembly: WebAssemblyApi }).WebAssembly;
interface WebAssemblyApi {
  instantiate(bytes: Uint8Array, imports: object): Promise<{ instance: unknown }>;
}
const loadWasm = (file: string) => (imports: never) =>
  wasm.instantiate(readFileSync(resolve(`argon2id/dist/${file}`)), imports);
setPasswordHasher(await setupArgon2id(loadWasm('simd.wasm'), loadWasm('no-simd.wasm')));
