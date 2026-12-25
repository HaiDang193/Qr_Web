import simdModule from 'argon2id/dist/simd.wasm';
import plainModule from 'argon2id/dist/no-simd.wasm';
import setupArgon2id from 'argon2id/lib/setup.js';
import { handleAsNodeRequest } from 'cloudflare:node';
import { drizzle } from 'drizzle-orm/durable-sqlite';
import { migrate } from 'drizzle-orm/durable-sqlite/migrator';
import type { Server } from 'node:http';
import migrations from '../../drizzle/migrations.js';
import { createApp } from '../app.js';
import { setDatabase } from '../db/client.js';
import * as schema from '../db/schema.js';
import { setImageCodec } from '../providers/images.js';
import { purgeOldScanEvents, purgeStaleAuthRecords } from '../services/maintenance.service.js';
import { logger } from '../utils/logger.js';
import { setPasswordHasher } from '../utils/password.js';
import { cloudflareImageCodec } from './images.js';

// Cloudflare unloads the Durable Object when it is idle and may later start it again in the
// same isolate, where this module's state is still alive. Each start therefore closes the
// previous server and listens under a new key. The "port" is only that key, not a real port.
let server: Server | undefined;
let serverKey = 8080;

const instantiate = (module: WebAssembly.Module) => async (imports: WebAssembly.Imports) => ({
  instance: await WebAssembly.instantiate(module, imports),
});

export async function startApi(storage: DurableObjectStorage, images: ImagesBinding) {
  const database = drizzle(storage, { schema });
  await migrate(database, migrations);
  setDatabase(database);
  setImageCodec(cloudflareImageCodec(images));
  setPasswordHasher(await setupArgon2id(instantiate(simdModule), instantiate(plainModule)));
  server?.close();
  serverKey += 1;
  server = createApp().listen(serverKey);
}

export function handleApiRequest(request: Request): Promise<Response> {
  return handleAsNodeRequest(serverKey, request);
}

export async function runMaintenance(): Promise<void> {
  const removed = await purgeStaleAuthRecords();
  const scanEvents = await purgeOldScanEvents();
  logger.info({ removed, scanEvents }, 'maintenance.purged');
}
