# cgpay deploy and environment

How the SvelteKit app is configured and deployed. Branch rules are in `CLAUDE.md`; servers and layout are in the private infrastructure document (see `docs/infrastructure.md` for how to get it).

## Capistrano

- Deploys happen from the top-level repo (not `web/`): `cap test deploy` (also `dev`, `staging`, `demo`, `beta`, `main`)
- Releases: `cap3.cmd` (double-click on Windows) or `./cap3.sh` deploys main of cg and cgpay to main, main-standby, beta, beta-standby and demo. It makes and updates its own clones in `cap3/` in your home folder, and installs their Ruby gems. `-n` does that without deploying: run it first on a new computer. Arguments are in the header of `cap3.sh`.
- Ruby 4.0+ needed for Capistrano bundler (system Ruby 2.6 doesn't work - use `/usr/local/Cellar/ruby/4.0.3/bin/ruby`)

## Env vars

Set per environment in `.env` on the deploy target (see [PR #155](https://github.com/common-good/cgpay/pull/155) - loaded via `node --env-file`):

- `PORT` - pm2 port (per environment)
- `DB_HOST` / `DB_USER` / `DB_PASSWORD` / `DB_NAME` - MySQL (the `<DB_NAME>_cgpay` user: SELECT on the whole DB, write grants only on the tables allowlisted in `data.ts`)
- `PHP_SSO_SECRET` - shared secret with PHP (matches `cgpaySsoSecret` in cgmembers config.json)
- `PHP_SSO_COOKIE_NAME` - the `SSESS...` cookie name PHP sets
- `PUBLIC_PHP_BASE_URL` - PHP host base URL (exposed to browser). The `/cgpay/sso` and `/cgpay/grants` URLs and the cookie domain (the PHP host, e.g. `.test.commongood.earth`) are derived from it
