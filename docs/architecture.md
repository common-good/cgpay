# cgpay architecture

Where the code lives and how identity flows between the SvelteKit app and PHP. The rules about them are in `CLAUDE.md`.

## Directory map (`web/src/`)

```
routes/
  +layout.svelte           app-wide navigation, header
  +layout.server.ts        SSR identity load - calls PHP /cgpay/whoami on every nav
  +page.svelte             dashboard
  login/                   sign-in page
  grants/                  fiscal-sponsorship grant intake + list
  api/                     server endpoints (JSON)
    app/                   store app token sign-in: signin, card, mfa (node's, app-signin.ts), device, account, enter, unlock, revoke (proxies to PHP /cgpay/*); CORS for the app's origins only
    login/                 POST /api/login - the sign-in (signin.ts), hands off to PHP SSO; login/confirm - the emailed passcode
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
    app-signin.ts          the store app's sign-in (password, card, passcode) on signin.ts, with the token from PHP /cgpay/issue
    app-cors.ts            the store app's origins: CORS for /api/app/*, and where /app-signout may send it back
    php-login.ts           server-to-server clients for /cgpay/lookup, /cgpay/rehash and /cgpay/sso (login, reset, /app-enter)
    signin.ts              the sign-in core (website and store app): flood control, password, account rules, rehash, emailed passcode, trusted devices
  components/              shared Svelte components (Brand, etc.)
    AcctMenu.svelte        the account picture and its menu (change account, settings, sign out); live header and the store app's screens
  assets/                  static assets bundled at build time
```

## Auth model

**PHP is the single source of truth for identity.** The two apps share a session via the `SSESS...` cookie scoped to the PHP host (e.g. `.test.commongood.earth`, derived from `PUBLIC_PHP_BASE_URL`; see `lib/server/env.ts`), so each environment is its own cookie scope. The pay host must be a subdomain of the PHP host (`pay.<env>` under `<env>`).

- **Login flow:** `/api/login` (`signin.ts`) checks flood control in Drupal's `flood` table (the same events and limits as PHP's remaining password checks, so the counts are shared), the password against `users.pass` (`password.ts`; an older hash is rehashed through PHP `/cgpay/rehash`) and the account rules from PHP `/cgpay/lookup` (no companies; a production admin needs a strong password). If the account uses MFA and the browser is not trusted for it (`cgDevice` cookie, the same one PHP uses, hashed in `device_trust`), PHP `/cgpay/send-code` emails a passcode (only hashes kept in `signin_codes`) and `/api/login/confirm` takes it. Then PHP `/cgpay/sso` creates a session and the SSO cookie goes on the browser, scoped to the PHP host.
- **Identity on every request:** `+layout.server.ts` reads the SSO cookie and calls PHP `/cgpay/whoami` to get `{uid, name, sponsored, menu}`. This runs on every full page load (SSR), but client-side navigation reuses the cached layout data unless something invalidates it (see Common gotchas in `CLAUDE.md`), so a PHP account switch shows up on the next full load.
- **Sign out:** `/api/logout` clears the SSO cookie.
- **Store app:** the bundled screens sign in with a revocable token through `/api/app/*` (node checks the password, the passcode and flood control with the website's sign-in core, `signin.ts` (but refuses an account not yet ok, and trusts an installation by its `deviceKey` in `app_tokens`); then PHP `/cgpay/issue` makes the token and keeps only its hash in `app_tokens`; the app keeps the token in Keychain/Keystore). No cookie between the app and the server. A live page opened from the app gets its cookie session from the token through a one-time link (`/app-enter`).

### Stale SSO cookies

- **Stale cookies from the old shared scope:** login used to set the SSO cookie on `.commongood.earth`. A browser holding one of those next to the new `.<env>.commongood.earth` cookie sends both, and PHP may pick the stale one (the user looks signed out). Clear the `SSESS...` cookies for `commongood.earth` and sign in again.
- **Stale same-named SSO cookies shadow the right one.** A browser can hold `SSESS...` cookies at older scopes (`.commongood.earth`, host-only); it sends all of them and the server reads the wrong one, so sign-in looks broken until cookies are cleared. node expires stale copies of its own env's cookie in `hooks.server.ts`; PHP does the same for the host-only copy. Expire only this env's cookie name, since other `SSESS` names may belong to another site.
