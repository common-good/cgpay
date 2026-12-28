# cgpay deploy and environment

How the SvelteKit app is configured and deployed. Branch rules are in `CLAUDE.md`; servers and layout are in the private infrastructure document (see `docs/infrastructure.md` for how to get it).

## Capistrano

- Deploys happen from the top-level repo (not `web/`): `cap test deploy` (also `dev`, `staging`, `demo`, `beta`, `main`)
- Ruby 4.0+ needed for Capistrano bundler (system Ruby 2.6 doesn't work - use `/usr/local/Cellar/ruby/4.0.3/bin/ruby`)

## Env vars

Set per environment in `.env` on the deploy target (see [PR #155](https://github.com/common-good/cgpay/pull/155) - loaded via `node --env-file`):

- `PORT` - pm2 port (per environment)
- `DB_HOST` / `DB_USER` / `DB_PASSWORD` / `DB_NAME` - MySQL (the `<DB_NAME>_cgpay` user: SELECT on the whole DB, write grants only on the tables allowlisted in `data.ts`)
- `PHP_SSO_SECRET` - shared secret with PHP (matches `cgpaySsoSecret` in cgmembers config.json)
- `PHP_SSO_COOKIE_NAME` - the `SSESS...` cookie name PHP sets
- `VOTE_SECRET` - encrypts the ballots of community votes; its own random value per environment, kept safe and never changed while a vote is open
- `PUBLIC_PHP_BASE_URL` - PHP host base URL (exposed to browser). The `/cgpay/sso` and `/cgpay/grants` URLs and the cookie domain (the PHP host, e.g. `.test.commongood.earth`) are derived from it
