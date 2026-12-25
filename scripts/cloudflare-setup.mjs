// One-off operator tasks for QR Care on Cloudflare. See docs/cloudflare.md.
//
//   npm run setup -- secrets                    generate and upload the secrets (once)
//   npm run setup -- export                     copy the data of the laptop stack (Docker) to a file
//   npm run setup -- import <site>              load that file into an empty installation
//   npm run setup -- admin <email> <site>       create an admin, or reset that admin's password
//   npm run setup -- lock                       remove the setup token again when finished
//
// <site> is e.g. https://qrcare.<name>.workers.dev or http://localhost:4000.
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
// Holds personal data and a secret: ignored by git, delete it when the move is finished.
const DATA_DIR = join(ROOT, 'cloudflare-data');
const EXPORT_FILE = join(DATA_DIR, 'export.json');
const TOKEN_FILE = join(DATA_DIR, 'setup-token.txt');
const WRANGLER = join(ROOT, 'node_modules', 'wrangler', 'bin', 'wrangler.js');
const DB_CONTAINER = process.env.QRCARE_DB_CONTAINER ?? 'qrcare-prod-db-1';
const APP_CONTAINER = process.env.QRCARE_APP_CONTAINER ?? 'qrcare-prod-app-1';

class UsageError extends Error {}

function wrangler(args, input) {
  execFileSync(process.execPath, [WRANGLER, ...args], {
    cwd: ROOT,
    input,
    stdio: [input === undefined ? 'inherit' : 'pipe', 'inherit', 'inherit'],
  });
}

function secrets() {
  if (existsSync(TOKEN_FILE)) {
    throw new UsageError(
      `${TOKEN_FILE} already exists: the secrets were created before. Creating new ones would sign everyone out.`,
    );
  }
  const secret = () => randomBytes(48).toString('base64url');
  const setupToken = secret();
  const values = { JWT_ACCESS_SECRET: secret(), OTP_SECRET: secret(), SETUP_TOKEN: setupToken };
  wrangler(['secret', 'bulk'], JSON.stringify(values));
  mkdirSync(DATA_DIR, { recursive: true });
  writeFileSync(TOKEN_FILE, setupToken, { mode: 0o600 });
  console.log('Secrets uploaded.');
}

function lock() {
  wrangler(['secret', 'delete', 'SETUP_TOKEN']);
  rmSync(TOKEN_FILE, { force: true });
  console.log('The setup endpoint is off.');
}

// ------------------------------------------------------------------------------ export

const camel = (name) => name.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());

function queryRows(table) {
  const sql = `SELECT CASE WHEN to_regclass('${table}') IS NULL THEN 0 ELSE 1 END`;
  const psql = (statement) =>
    execFileSync(
      'docker',
      [
        'exec',
        DB_CONTAINER,
        'psql',
        '-U',
        'qrcare',
        '-d',
        'qrcare',
        '-X',
        '-At',
        '-v',
        'ON_ERROR_STOP=1',
        '-c',
        statement,
      ],
      { encoding: 'utf8', maxBuffer: 512 * 1024 * 1024 },
    );
  if (psql(sql).trim() !== '1') return [];
  const rows = JSON.parse(psql(`SELECT coalesce(json_agg(t), '[]'::json) FROM ${table} t`));
  return rows.map((row) =>
    Object.fromEntries(Object.entries(row).map(([key, value]) => [camel(key), value])),
  );
}

function readAvatars(keys) {
  if (keys.length === 0) return [];
  const folder = join(DATA_DIR, 'avatars');
  rmSync(folder, { recursive: true, force: true });
  try {
    execFileSync('docker', ['cp', `${APP_CONTAINER}:/data/storage/avatars`, folder], {
      stdio: ['ignore', 'ignore', 'inherit'],
    });
    return keys.map((key) => {
      const file = join(folder, key.replace(/^avatars\//, ''));
      if (!existsSync(file)) throw new UsageError(`Missing photo ${key}; nothing was exported.`);
      return { key, contentType: 'image/webp', data: readFileSync(file).toString('base64') };
    });
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

function exportData() {
  mkdirSync(DATA_DIR, { recursive: true });
  const customerProfiles = queryRows('customer_profiles');
  // Sessions and one-time codes are left behind on purpose: everyone signs in once more.
  const data = {
    users: queryRows('users'),
    customerProfiles,
    qrCodes: queryRows('qr_codes'),
    qrScanEvents: queryRows('qr_scan_events'),
    auditLogs: queryRows('audit_logs'),
    medicalContent: queryRows('app_storage.medical_content'),
    storedObjects: readAvatars(customerProfiles.map((p) => p.avatarKey).filter(Boolean)),
  };
  writeFileSync(EXPORT_FILE, JSON.stringify(data), { mode: 0o600 });
  for (const [name, rows] of Object.entries(data)) console.log(`${name}: ${rows.length}`);
  console.log(`Saved to ${EXPORT_FILE}. It contains personal data: never share or commit it.`);
}

// ------------------------------------------------------------------------ setup endpoint

async function callSetup(site, path, body) {
  const url = new URL(`/api/setup/${path}`, site);
  if (url.protocol !== 'https:' && url.hostname !== 'localhost') {
    throw new UsageError('Use an https:// address: the data must not travel unencrypted.');
  }
  const token =
    process.env.SETUP_TOKEN ??
    (existsSync(TOKEN_FILE) ? readFileSync(TOKEN_FILE, 'utf8').trim() : undefined);
  if (!token) throw new UsageError('No setup token: run "npm run setup -- secrets" first.');
  const response = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body,
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.success) {
    throw new UsageError(`The site answered ${response.status}: ${result.message ?? 'no details'}`);
  }
  return result.data;
}

async function importData(site) {
  if (!existsSync(EXPORT_FILE)) throw new UsageError('Run "npm run setup -- export" first.');
  const counts = await callSetup(site, 'import', readFileSync(EXPORT_FILE));
  for (const [name, count] of Object.entries(counts)) console.log(`${name}: ${count}`);
  console.log('Import finished.');
}

async function admin(email, site) {
  const { created, temporaryPassword } = await callSetup(site, 'admin', JSON.stringify({ email }));
  console.log(created ? `Admin ${email} created.` : `Password of admin ${email} reset.`);
  console.log(`Temporary password (shown once): ${temporaryPassword}`);
}

const [command, ...args] = process.argv.slice(2);
const commands = {
  secrets: [secrets, 0],
  export: [exportData, 0],
  import: [importData, 1],
  admin: [admin, 2],
  lock: [lock, 0],
};
try {
  const [run, arity] = commands[command] ?? [];
  if (!run || args.length !== arity) {
    throw new UsageError(
      'Usage: npm run setup -- secrets | export | import <site> | admin <email> <site> | lock',
    );
  }
  await run(...args);
} catch (err) {
  // Details of a failed docker/wrangler command were already printed by the command itself.
  console.error(err instanceof UsageError ? err.message : `Failed: ${err.message.split('\n')[0]}`);
  process.exitCode = 1;
}
