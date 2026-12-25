// Runs the production bundle on the local Cloudflare runtime for the end-to-end suite, with an
// empty database and one admin account. Website and API share one origin, as in production.
import { spawn } from 'node:child_process';
import { appendFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { E2E, ROOT_DIR, workerVars } from '../support/config.js';

rmSync(E2E.workDir, { recursive: true, force: true });
mkdirSync(E2E.workDir, { recursive: true });
writeFileSync(E2E.outboxFile, '');
const varsFile = join(E2E.workDir, 'e2e.vars');
writeFileSync(
  varsFile,
  Object.entries(workerVars())
    .map(([name, value]) => `${name}="${value}"\n`)
    .join(''),
);

const worker = spawn(
  process.execPath,
  [
    join(ROOT_DIR, 'node_modules', 'wrangler', 'bin', 'wrangler.js'),
    'dev',
    ...['--ip', '127.0.0.1', '--port', String(E2E.webPort)],
    ...['--persist-to', join(E2E.workDir, 'state')],
    ...['--env-file', varsFile],
    ...['--show-interactive-dev-session', 'false'],
  ],
  {
    cwd: ROOT_DIR,
    env: { ...process.env, WRANGLER_SEND_METRICS: 'false' },
    stdio: ['ignore', 'pipe', 'inherit'],
  },
);
worker.on('exit', (code) => process.exit(code ?? 1));

// The console providers print each email/SMS as one line; the tests read OTPs from this file.
createInterface({ input: worker.stdout }).on('line', (line) => {
  const message = /DEV_OUTBOX (\{.*\})/.exec(line)?.[1];
  if (message) appendFileSync(E2E.outboxFile, `${message}\n`);
  else console.log(line);
});

const deadline = Date.now() + 60_000;
for (;;) {
  const healthy = await fetch(`${E2E.webUrl}/api/health`).then(
    (res) => res.ok,
    () => false,
  );
  if (healthy) break;
  if (Date.now() > deadline) throw new Error('The Worker did not start within a minute');
  await new Promise((resolve) => setTimeout(resolve, 300));
}

const res = await fetch(`${E2E.webUrl}/api/setup/admin`, {
  method: 'POST',
  headers: {
    Authorization: `Bearer ${workerVars().SETUP_TOKEN}`,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({ email: E2E.admin.email, password: E2E.admin.initialPassword }),
});
if (!res.ok) throw new Error(`Could not create the admin: ${res.status} ${await res.text()}`);
// Playwright starts the tests once this answers.
createServer((_req, reply) => reply.end('ready')).listen(new URL(E2E.readyUrl).port);
