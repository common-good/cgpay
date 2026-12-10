# cgpay - Common Good SvelteKit app

The modernized member-facing app for Common Good. Runs behind pm2 alongside the PHP `cgmembers-frame` site; the two share a browser session and coordinate via server-to-server internal endpoints.

## Shared guidance (cgpay and cgmembers-frame)

cgpay and cgmembers-frame are one application in two parts: this SvelteKit app (the master part) and the PHP app. Guidance that applies to both lives in this section; cgmembers-frame's CLAUDE.md points here.

- **Never coddle anyone on the team; always be completely truthful and forthcoming.** Report failures, gaps, skipped steps, uncertainty and your own mistakes plainly and up front, and volunteer relevant facts nobody asked about. Softened or omitted bad news leads to wrong decisions.
- **Public repos: no security gaps, no server specifics.** Never put known weaknesses or concerns, server IPs, ports, account names or hardening state in either repo, its PRs, issues or commit messages. They live in a root-only private directory on the test server (ask William for the path); fix the weakness, then record it there.
- **When someone with technical access leaves,** follow the `offboarding` skill in cgpay (`.claude/skills/offboarding/SKILL.md`): its order makes the cut complete, quiet when needed, and reversible. The specifics stay in the private runbook it points to.
- **No multi-byte characters** (em-dashes, curly quotes, arrows, ellipsis characters, accents and the like; plain ASCII only) in code, PRs, commit messages, or comments. Anything that reads the text with the wrong encoding (some terminals, Windows tools, logs, mail clients, browsers without a charset header) shows them as garbage such as `?` or a run of odd characters. Use `-`, `"`, `'`, `->` and `...` instead.
- **Commit messages: title only, no body.** Details go in PR descriptions.
- **No `Co-Authored-By: Claude` trailers** on commits.
- **Comments:** default to none. Only add for non-obvious *why* - a hidden constraint, a subtle invariant, a workaround. Never explain *what* the code does. Exception, function headers: short functions get none; longer ones get a header that says informally what the function does and what it is good for. Existing `@param`-style headers stay as they are.
- **Code style:** aim at minimal visual clutter. Keep code as short as possible without losing clarity and minimize non-blank lines; a block should be understandable with a few seconds of study, and so should a single line. Make small low-level tool functions instead of repeating code patterns, even if the tool is more complex inside; allow flexible argument number and type when that is convenient for callers (many simple calls beat a simple callee). Prefer conventional short names (`k` key, `v` value, `i` index, `a` account, `tx` transaction, `q` query) to long ones. Match the surrounding file.
- **Writing CLAUDE.md:** state each rule and its reason, not who decided it or when.

## What this repo is

- **`web/`** - the current SvelteKit + adapter-node app. All active engineering happens here.
- **top-level `src/`, `public/`, `dist/`, `vite.config.js`, `constants.js`, `utils0.js`** - legacy PWA (last touched Jan 2025 apart from one 2026-05 circular-import fix). Do not add new code here; do not delete without asking William - it still ships in some capacity.
- **`config/deploy.rb`, `config/deploy/*.rb`, `Capfile`, `Gemfile`** - Capistrano deploy config for the SvelteKit app (see Deploy below).
- **`server/`** - scripts, nginx confs, lsyncd conf and systemd units for the production pair (members + standby); the production runbook installs them from here, and they mirror what runs on the servers (see `server/README.md`).

## Tech stack

- SvelteKit 2 with Svelte 5 runes (`$state`, `$derived`, `$props`, `$effect`)
- TypeScript throughout (`web/src/**/*.ts`, `<script lang="ts">`)
- Node 20+ via `@sveltejs/adapter-node`, run under pm2
- MySQL 5.7+ (`<DB_NAME>_cgpay` user against the cgmembers DB: SELECT on the whole DB plus INSERT/UPDATE/DELETE on the tables allowlisted in `web/src/lib/server/data.ts` - see `web/src/lib/server/db.ts`)
- Vitest for unit tests, Playwright for E2E
- Capistrano (Ruby) for deploys

## Directory map (`web/src/`)

```
routes/
  +layout.svelte           app-wide navigation, header
  +layout.server.ts        SSR identity load - calls PHP /cgpay/whoami on every nav
  +page.svelte             dashboard
  login/                   sign-in page
  grants/                  fiscal-sponsorship grant intake + list
  api/                     server endpoints (JSON)
    app/                   store app token sign-in: signin, mfa, device, account, enter, unlock, revoke (proxies to PHP /cgpay/*; CORS for the app's origins only)
    login/                 POST /api/login - verifies password, hands off to PHP SSO
    logout/                POST /api/logout - clears the PHP session cookie
    me/                    /api/me/info, /api/me/balance
    grants/                grants CRUD (proxies to PHP)
    people-autocomplete/   grantor typeahead (proxies to PHP)
  preview/                 design previews for review (isolated from real auth)
  app-enter/               one-time link from the store app: PHP session cookie, then the page
  app-signout/             store app sign-out: clears the live site's cookie, then back to the app
  forgot/                  redirect to the password reset page (link on the store app's sign-in screen)
lib/
  server/                  server-only code
    db.ts                  MySQL pool (`<DB_NAME>_cgpay` user: SELECT everywhere; writes only to allowlisted tables via data.ts, all other writes go via PHP)
    data.ts                allowlisted insert/update/remove for tables node owns; read the comment above ALLOWLIST before adding a table
    password.ts            verifies password hashes: argon2id (what PHP and node make) or the older Drupal kind
    drupal-password.ts     the older Drupal 7 kind ($S$), for password.ts
    auth.ts                cookie auth: reads the SSO cookie and asks PHP who owns it (currentUser, requireUser)
    php-whoami.ts          server-to-server client for /cgpay/whoami
    php-grants.ts          server-to-server client for /cgpay/grants
    php-people.ts          server-to-server client for /cgpay/people-autocomplete
    drive.ts               Google Drive upload for grant agreement PDFs
    rate-limit.ts          in-memory rate limiter for auth endpoints
    app-api.ts             the /api/app/* proxies (fields passed on, error codes, per-IP limit)
    app-cors.ts            the store app's origins: CORS for /api/app/*, and where /app-signout may send it back
    php-login.ts           server-to-server clients for /cgpay/lookup and /cgpay/sso (login, reset, /app-enter)
  components/              shared Svelte components (Brand, etc.)
    AcctMenu.svelte        the account picture and its menu (change account, settings, sign out); live header and the store app's screens
  assets/                  static assets bundled at build time
```

## Auth model

**PHP is the single source of truth for identity.** The two apps share a session via the `SSESS...` cookie scoped to the PHP host (e.g. `.test.commongood.earth`, derived from `PUBLIC_PHP_BASE_URL`; see `lib/server/env.ts`), so each environment is its own cookie scope. The pay host must be a subdomain of the PHP host (`pay.<env>` under `<env>`).

- **Login flow:** `/api/login` verifies password against `users.pass` (via `password.ts`), calls PHP `/cgpay/sso` to create a session, sets the SSO cookie on the browser scoped to the PHP host.
- **Identity on every request:** `+layout.server.ts` reads the SSO cookie and calls PHP `/cgpay/whoami` to get `{uid, name, sponsored, menu}`. This runs on every full page load (SSR), but client-side navigation reuses the cached layout data unless something invalidates it (see Common gotchas), so a PHP account switch shows up on the next full load.
- **Sign out:** `/api/logout` clears the SSO cookie.
- **Store app:** the bundled screens sign in with a revocable token through `/api/app/*` (PHP checks the password, MFA and flood control, and keeps only a hash of the token in `app_tokens`; the app keeps the token in Keychain/Keystore). No cookie between the app and the server. A live page opened from the app gets its cookie session from the token through a one-time link (`/app-enter`). This path does not have the known login gap below.

**No JWT:** endpoints authenticate with the SSO cookie. Use `requireUser(cookies)` (401 when signed out) or `currentUser(cookies)` (null when signed out) from `lib/server/auth.ts`.

**Password hashes:** `users.pass` holds argon2id (with the settings in `password.ts`, the same as PHP's `PASS_ARGON`) or the older Drupal `$S$` kind, which PHP rehashes at the member's next good sign-in there. node verifies both and makes only argon2id. For any other format `checkPassword` returns false - intentional, fail-closed. Do not add other Drupal hash formats.

Known gap: `/api/login` verifies the password in node, then `/cgpay/sso` creates the PHP session after checking only that the account is `ok`. So PHP's MFA step and its DB-backed flood control are bypassed (node's rate limiter is in memory and resets on restart). The intended fix is a PHP endpoint that verifies the password and returns a session or "MFA required", leaving node a thin proxy.

## Working with the PHP side

Server-to-server endpoints on cgmembers-frame are all POST with `X-CG-Internal-Token: <PHP_SSO_SECRET>`. Load the `cgpay-php-endpoint` skill to list them or add one.

## Env vars

Set per environment in `.env` on the deploy target (see [PR #155](https://github.com/common-good/cgpay/pull/155) - loaded via `node --env-file`):

- `PORT` - pm2 port (per environment, e.g. 3001 for test)
- `DB_HOST` / `DB_USER` / `DB_PASSWORD` / `DB_NAME` - MySQL (the `<DB_NAME>_cgpay` user: SELECT on the whole DB, write grants only on the tables allowlisted in `data.ts`)
- `PHP_SSO_SECRET` - shared secret with PHP (matches `cgpaySsoSecret` in cgmembers config.json)
- `PHP_SSO_COOKIE_NAME` - the `SSESS...` cookie name PHP sets
- `PUBLIC_PHP_BASE_URL` - PHP host base URL (exposed to browser). The `/cgpay/sso` and `/cgpay/grants` URLs and the cookie domain (the PHP host, e.g. `.test.commongood.earth`) are derived from it

## Branch / deploy flow

- Feature branches -> PR into `develop` (default base)
- `develop` -> deployed to `test` and other pre-prod stages via Capistrano
- Never push directly to `develop`, never target `main` for feature work
- Deploys happen from the top-level repo (not `web/`): `cap test deploy` (also `dev`, `staging`, `demo`, `beta`, `main`)
- Ruby 4.0+ needed for Capistrano bundler (system Ruby 2.6 doesn't work - use `/usr/local/Cellar/ruby/4.0.3/bin/ruby`)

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
- **Stale cookies from the old shared scope:** login used to set the SSO cookie on `.commongood.earth`. A browser holding one of those next to the new `.<env>.commongood.earth` cookie sends both, and PHP may pick the stale one (the user looks signed out). Clear the `SSESS...` cookies for `commongood.earth` and sign in again.
- **`+layout.server.ts` load does NOT rerun when cookies change.** SvelteKit doesn't track `cookies.get()` as a dependency; a server load reruns only on URL/param changes it uses, `depends()` keys, or an explicit `invalidate`/`invalidateAll`. So anything that sets or clears the SSO cookie client-side must then navigate with `goto(path, { invalidateAll: true })` (login) or call `invalidateAll()` (sign out), or the header keeps showing the old user.
- **Stale same-named SSO cookies shadow the right one.** A browser can hold `SSESS...` cookies at older scopes (`.commongood.earth`, host-only); it sends all of them and the server reads the wrong one, so sign-in looks broken until cookies are cleared. node expires stale copies of its own env's cookie in `hooks.server.ts`; PHP does the same for the host-only copy. Expire only this env's cookie name, since other `SSESS` names may belong to another site.

## Cross-repo

Companion repo: `cgmembers-frame` (Drupal-7-derived PHP - member site, admin, tx engine). See its `CLAUDE.md` for the PHP-side conventions.

Servers, sites, DNS, DB users and deploy layout are in the private infrastructure document; `docs/infrastructure.md` says how to get it, and a cached copy is conventionally `~/docs/infrastructure.md`. Read it before touching deploy, nginx, DNS or env config.

When you learn durable infra facts (not secret values), propose the edit to the private document and wait for approval. When you edit it, also re-check one or two existing claims against what you've seen, picked at random, so over time every claim gets rechecked.

### Local setup (varies by developer; clone the repos wherever suits you)

- **Windows:** work in WSL mode. Keep both repos in WSL (e.g. `~/cgpay` and `~/cg`) and open them in VS Code through the Remote - WSL extension (the lower left corner should read "WSL: Ubuntu-22.04"), so node, npm, git, PHP and Claude Code all run natively in Ubuntu and files keep LF line endings. Serve cgmembers-frame from WSL with nginx, PHP 8.2-FPM and MariaDB 10.11 (the test server's versions), so the PHP side is reachable at a local URL such as `http://localhost/cg/cgmembers`.
- **Mac:** keep both repos side by side (e.g. `~/cg` and `~/cgpay`). PHP 8.5 from Homebrew works out of the box; the custom bootstrap in `rcredits/boot.inc` suppresses PHP 8.4+ deprecations. MariaDB 10.11+ from Homebrew with default unix-socket auth. Serve cgmembers-frame with PHP's built-in server from inside `cgmembers/` so `DRUPAL_ROOT = getcwd()` resolves correctly:
  ```bash
  cd /path/to/cgmembers-frame/cgmembers
  php -S localhost:8000 -t . index.php
  ```
  First-time DB (matches `config/config.json`'s `cg_user:pass`): create the `cg` database + the user and grant, then from the cgmembers-frame root run `./importdb.sh startup` and `vendor/robmorgan/phinx/bin/phinx migrate -e development -c config/phinx.json`. Known gotcha: `cgmembers/gherkin/test.php` strips the port when it HTTP-fetches the compile endpoint, so a PHP server on port 8000 ends up hitting port 80 (where a Docker container or another dev server often lives) and the recompile step fails. Workaround: CLI-compile the module first, then hit the test endpoint with `compile=0`:
  ```bash
  cd cgmembers/gherkin
  TZ=America/New_York php -d date.timezone=America/New_York compile.php PHP /path/to/cgmembers-frame/cgmembers/rcredits/<module>
  # Then in a browser: http://localhost:8000/tests?module=rcredits/<module>&feature=<name>&restart=1&compile=0
  ```
- Run the dev server from `web/` (`cd web && npm run dev`). Running it from the repo root starts the legacy PWA.

## People

- **Jose** - CEO, product owner
- **William Spademan** - founder, tech lead
