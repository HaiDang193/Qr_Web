# QR Care — notes for Claude

Shirts carry a unique QR code; a stranger who scans it sees the wearer's permitted public profile
(no login). Admins create customers (avatar, login, QR); customers log in with email or phone,
must change the temporary password, edit their profile and recover passwords by OTP.

## Working with the owner

- The owner speaks Vietnamese: **reply in Vietnamese**, write code, comments and commit messages in English.
- The owner is new to deployment and operations: explain in plain words, give exact commands to copy.
- **Do not run `git add`/`commit`/`push` yourself** (blocked in this environment). After each verified
  piece of work, give the owner the commands; commit messages end with
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Ask before: architectural changes, changing the approved stack, adding a major dependency,
  significant new features, anything that costs money (domains, servers, paid services).
- Never claim something works without running it. Never commit secrets (`.env`, `deploy/production.env`).
- Priorities: security → correctness → privacy → maintainability → usability → visual quality.

## Status

- Milestones 1–12 of the original spec are done (auth, customers, avatars, QR, public page, OTP
  recovery, UI polish, security review, tests + CI, production packaging). Milestone 13: new
  brand UI (navy/teal/cream, Nunito, motion), sharing pause, scan history, VI/EN public page,
  dashboard charts (see docs/architecture.md). Milestone 14: redesign with navy title fields,
  white background, wheel motif, CPR metronome and a live preview on the profile page. CI on GitHub
  (`HaiDang193/Qr_Web`, public) runs quality and e2e, then deploys from `main` when `CLOUDFLARE_DEPLOY` is `true`.
- Branch `cloudflare` moves everything to Cloudflare (docs/cloudflare.md): a Worker serves the
  frontend, one SQLite Durable Object runs the Express API. Not deployed yet: the owner still has to
  log in, import the data and switch the domain. Until then the live site is the laptop stack from
  `main` (PostgreSQL in Docker project `qrcare-prod`, root `start.ps1`/`stop.ps1`). Never run
  `start.ps1 -Build` on this branch; keep the laptop data until the move is confirmed.
- `Dockerfile`, `docker-compose.yml`, `deploy/`, root `*.ps1`, `render.yaml` and
  `backend/migrations` belong to the old PostgreSQL version.
- Open ideas, not started (ask first): SMTP email for OTP,
  SMS provider, S3/R2 avatar storage, admin 2FA, privacy-policy page.

## Stack and layout

npm workspaces: `shared` (zod schemas, built to `shared/dist`), `backend` (Express 5 on Cloudflare
Workers, TypeScript, Drizzle ORM, SQLite), `frontend` (React 19, Vite, Tailwind 4, React Router, TanStack Query),
`e2e` (Playwright). TypeScript is pinned to ~6.0 (typescript-eslint limit); jsdom pinned to 29.

## Commands

```bash
npm run dev                   # shared watch + wrangler dev :4000 + web :5173 (needs .dev.vars)
npm run lint && npm run typecheck && npm run format:check
npm test                      # backend (in-memory SQLite) + frontend
npm run test:e2e              # Playwright on wrangler dev, the real runtime (Edge locally)
npm run build
```

Run the full set (format, lint, typecheck, test, build, e2e) before reporting work as done.

## Docs

`docs/cloudflare.md` (setup, data move, auto-deploy), `docs/architecture.md` (decisions per milestone), `docs/api.md`, `docs/security-checklist.md`,
`docs/testing.md`. `docs/deployment.md`, `docs/operations.md`, `docs/oracle.md` describe the old version. Keep them updated with changes.
