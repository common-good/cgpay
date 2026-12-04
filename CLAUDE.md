# cgpay - Common Good SvelteKit app

The modernized member-facing app for Common Good. Runs behind pm2 alongside the PHP `cgmembers-frame` site; the two share a browser session and coordinate via server-to-server internal endpoints.

## Shared guidance (cgpay and cgmembers-frame)

cgpay and cgmembers-frame are one application in two parts: this SvelteKit app (the master part) and the PHP app. Guidance that applies to both lives in this section; cgmembers-frame's CLAUDE.md points here.

- **Never coddle anyone on the team; always be completely truthful and forthcoming.** Report failures, gaps, skipped steps, uncertainty and your own mistakes plainly and up front, and volunteer relevant facts nobody asked about. Softened or omitted bad news leads to wrong decisions.
- **Public repos: no security gaps, no server specifics.** Never put known weaknesses or concerns, server IPs, ports, account names or hardening state in either repo, its PRs, issues or commit messages. They live in a root-only private directory on the test server (ask William for the path); fix the weakness, then record it there.
- **No multi-byte characters** (em-dashes, curly quotes, arrows, ellipsis characters, accents and the like; plain ASCII only) in code, PRs, commit messages, or comments. Anything that reads the text with the wrong encoding (some terminals, Windows tools, logs, mail clients, browsers without a charset header) shows them as garbage such as `?` or a run of odd characters. Use `-`, `"`, `'`, `->` and `...` instead.
- **Commit messages: title only, no body.** Details go in PR descriptions.
- **No `Co-Authored-By: Claude` trailers** on commits.
- **Comments:** default to none. Only add for non-obvious *why* - a hidden constraint, a subtle invariant, a workaround. Never explain *what* the code does. Exception, function headers: short functions get none; longer ones get a header that says informally what the function does and what it is good for. Existing `@param`-style headers stay as they are.
- **Code style:** aim at minimal visual clutter. Keep code as short as possible without losing clarity and minimize non-blank lines; a block should be understandable with a few seconds of study, and so should a single line. Make small low-level tool functions instead of repeating code patterns, even if the tool is more complex inside; allow flexible argument number and type when that is convenient for callers (many simple calls beat a simple callee). Prefer conventional short names (`k` key, `v` value, `i` index, `a` account, `tx` transaction, `q` query) to long ones. Match the surrounding file.
- **Writing CLAUDE.md:** state each rule and its reason, not who decided it or when.

## What this repo is

- **`web/`** - the current SvelteKit + adapter-node app. All active engineering happens here.
- **top-level `src/`, `public/`, `dist/`, `vite.config.js`, `constants.js`, `utils0.js`** - legacy PWA (last touched Jan 2025 apart from one 2026-05 circular-import fix). Do not add new code here; do not delete without asking William - it still ships in some capacity.
- **`config/deploy.rb`, `config/deploy/*.rb`, `Capfile`, `Gemfile`** - Capistrano deploy config for the SvelteKit app (see `docs/deploy.md`).
- **`server/`** - scripts, nginx confs, lsyncd conf and systemd units for the production pair (members + standby); the production runbook installs them from here, and they mirror what runs on the servers (see `server/README.md`).

## Tech stack

- SvelteKit 2 with Svelte 5 runes (`$state`, `$derived`, `$props`, `$effect`)
- TypeScript throughout (`web/src/**/*.ts`, `<script lang="ts">`)
- Node 20+ via `@sveltejs/adapter-node`, run under pm2
- MySQL 5.7+ (`<DB_NAME>_cgpay` user against the cgmembers DB: SELECT on the whole DB plus INSERT/UPDATE/DELETE on the tables allowlisted in `web/src/lib/server/data.ts` - see `web/src/lib/server/db.ts`)
- Vitest for unit tests, Playwright for E2E
- Capistrano (Ruby) for deploys

Directory map, auth flow details and stale-cookie troubleshooting: `docs/architecture.md`.

## Auth model

**PHP is the single source of truth for identity.** The two apps share a session via the `SSESS...` cookie; the login, identity, sign-out and store app flows are in `docs/architecture.md`.

**No JWT:** endpoints authenticate with the SSO cookie. Use `requireUser(cookies)` (401 when signed out) or `currentUser(cookies)` (null when signed out) from `lib/server/auth.ts`.

**Do not extend node-side password checking.** `drupal-password.ts` verifies only `$S$`-prefixed hashes, because that's all cgmembers uses (per William, 2026-07-06). For any other `pass` format `checkPassword` returns false - intentional, fail-closed. Do not add other Drupal hash formats.

Known gap: `/api/login` verifies the password in node, then `/cgpay/sso` creates the PHP session after checking only that the account is `ok`. So PHP's MFA step and its DB-backed flood control are bypassed (node's rate limiter is in memory and resets on restart). The intended fix is a PHP endpoint that verifies the password and returns a session or "MFA required", leaving node a thin proxy. Once PHP no longer owns login, node should use a modern hash (argon2 or bcrypt, rehashed on login) rather than a port of Drupal's scheme.

## Working with the PHP side

Server-to-server endpoints on cgmembers-frame are all POST with `X-CG-Internal-Token: <PHP_SSO_SECRET>`. Load the `cgpay-php-endpoint` skill to list them or add one.

## Branch / deploy flow

- Feature branches -> PR into `develop` (default base)
- `develop` -> deployed to `test` and other pre-prod stages via Capistrano
- Never push directly to `develop`, never target `main` for feature work
- Deploys (Capistrano commands, Ruby version) and env vars: `docs/deploy.md`.

## Testing

- `cd web && npm run check` - `svelte-check` type check
- `cd web && npm run test:unit` - Vitest unit tests
- `cd web && npm run test:e2e` - Playwright E2E: runs `bddgen` (compiles Gherkin features), then the plain specs and the Gherkin features. Builds and previews the app itself.
- `cd web && npm run build` - production build (verifies adapter-node output)
- Test accounts (non-production PHP side): the standard accounts Abe One, Bea Two, Citre, ... Ida Nine (`.ZPA` ... `.ZPI`), made by `makeTestAccounts()` in cgmembers-frame `admin/admin.inc`. The individual ones have password `k`; the companies (Citre, Gisette) have none. Abe is an administrator. Bea manages Citre, its only agent. Gisette is a fiscally sponsored company, managed by Flo.

Always run at least `svelte-check` + `npm run build` before opening a PR.

### E2E: write new tests as Gherkin features

Plain specs (`web/tests/e2e/`) are being replaced gradually by Gherkin features (`web/tests/features/`, steps in `web/tests/steps/`) run with `playwright-bdd`; layout and commands are in `web/tests/README.md`. Load the `cgpay-gherkin-tests` skill before writing or changing one.

- Write a BDD feature test for every new feature, and for existing functionality you touch.
- One worker only (shared test DB, in-memory rate limiter); scenarios must be independent.
- Run `npm run bddgen` after editing a feature or step.

## Conventions

See also Shared guidance above.

- **Server code:** `.claude/rules/server-code.md` loads the endpoint and server-only-import rules when you touch those files.
- **Preview routes** under `routes/preview/` are for design review only - they use isolated data and must not depend on real auth.

## Common gotchas

- **PWA-era files at repo root** (`src/`, `constants.js`, `vite.config.js`) - do not confuse for the SvelteKit app. All new work goes in `web/`.
- **`+layout.server.ts` load does NOT rerun when cookies change.** SvelteKit doesn't track `cookies.get()` as a dependency; a server load reruns only on URL/param changes it uses, `depends()` keys, or an explicit `invalidate`/`invalidateAll`. So anything that sets or clears the SSO cookie client-side must then navigate with `goto(path, { invalidateAll: true })` (login) or call `invalidateAll()` (sign out), or the header keeps showing the old user.
- **Stale SSO cookies** (user looks signed out, sign-in looks broken): see `docs/architecture.md`.

## Cross-repo

Companion repo: `cgmembers-frame` (Drupal-7-derived PHP - member site, admin, tx engine). See its `CLAUDE.md` for the PHP-side conventions.

Servers, sites, DNS, DB users and deploy layout are in the private infrastructure document; `docs/infrastructure.md` says how to get it, and a cached copy is conventionally `~/docs/infrastructure.md`. Read it before touching deploy, nginx, DNS or env config.

When you learn durable infra facts (not secret values), propose the edit to the private document and wait for approval. When you edit it, also re-check one or two existing claims against what you've seen, picked at random, so over time every claim gets rechecked.

Local setup (Windows/WSL and Mac): `docs/local-setup.md`.

## People

- **Jose** - CEO, product owner
- **William Spademan** - founder, outgoing tech lead (still active on the PHP side)
- **Chris Schwab** - incoming lead engineer
