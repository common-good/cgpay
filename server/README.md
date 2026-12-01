# server/

Files installed on the production pair (members = main + beta, and standby) by the
runbook "Production and Standby VPS setup". The runbook says where each one goes
and which server it belongs on; the files themselves live here so they are versioned
with the app. The test-server environments use `config/deploy.rb` and the ENV runbook.

The files contain `{{NAME}}` placeholders (domain, alert addresses, the ssh alias for lsyncd). Copy `site.env.example` to `site.env` (gitignored) and fill it in, then install each file with `sudo server/install MODE server/<path> <destination>`, which fills the placeholders in and installs the result owned by root. `server/render FILE` prints the filled-in file without installing it.

The scripts and the lsyncd conf need the ssh client settings (port, and the alias named by `SYNC_HOST`) from the private runbook in `/etc/ssh/ssh_config.d/` first. Hardening files and server-specific checks are kept in the private runbook, not here, because this repo is public.

| File | Destination | Mode | Server |
|---|---|---|---|
| `bin/userpw2`, `bin/dbpw2`, `bin/cgpaypw2` | `/usr/local/bin/` | 755 | members, standby (password rotation) |
| `bin/standby-guard` | `/usr/local/bin/` | 755 | members, standby (wraps cron jobs so they do not run on standby) |
| `bin/standby-web` | `/usr/local/bin/` | 755 | standby (opens or closes the web gate) |
| `bin/cronic-on-error`, `bin/mysql-backup.sh` | `/usr/local/bin/` | 755, 700 | standby (backups; needs `/etc/mysql-backup/{credentials.sh,backup.cnf}`) |
| `bin/check-cert-expiry.sh` | `/usr/local/bin/` | 700 | members (needs `/etc/cert-monitor/credentials.sh`) |
| `bin/fix-pay-env`, `systemd/fix-pay-env.{service,path}` | `/usr/local/bin/`, `/etc/systemd/system/` | 755, 644 | standby (re-owns the synced pay `.env` files) |
| `bin/make-superadmin` | run in place: `server/bin/make-superadmin <env> <uid or email>` | - | test server (makes an account a superAdmin and saves its scan-QR PNG; refuses main and beta; needs cgmembers-frame `admin/makeSuperAdmin.php`) |
| `bin/bootstrap-lock` | run in place: `server/bin/bootstrap-lock on or off <env>` | - | main and beta first-time setup (locks an env to your IP and sets a one-time admin password while the temporary admin account exists; see the superadmin bootstrap runbook section) |
| `bin/ws-cert-sync` | `/usr/local/bin/`, plus a symlink in `/etc/cron.daily/` | 755 | members, standby (copies the cert where the legacy app's websocket expects it; on standby set `L=/etc/letsencrypt-synced`) |
| `lsyncd/lsyncd.conf.lua` | `/etc/lsyncd/` | 644 | members |
| `nginx/{main,new,pay.main,pay.members,beta,pay.beta,pay.redirect,cgpay}.conf` | `/etc/nginx/sites-available/` | 644 | members as is; standby with the cert path rewritten (below) |
| `nginx/rc2.conf`, `nginx/rc4.conf` | `/etc/nginx/sites-available/` | 644 | promo (rc2: real cards to pay, rc4: demo cards to pay.demo); camera-app card scans, card code dropped |

## Legacy-app websocket

The legacy app hears about payments and requests from other devices through a websocket switchboard (cgmembers-frame
`rcron/app-socket.php`). Each environment runs its own: one map of connected apps per environment, because the
standard test accounts have the same ids everywhere and the switchboard trusts only its own environment's notices.
For each environment (never beta, which shares main's config):

- `config.json`: `appSocketLocalPort`, a port on `127.0.0.1` unique on that server; `appSocketPort`, the TLS port
  that installed legacy apps reach directly (main keeps it until those apps are replaced; elsewhere `0`).
- The env user's crontab: `* * * * * flock -n /tmp/<env>-app-socket.lock php /home/<env>/cg/current/cgmembers/rcredits/rcron/app-socket.php > /dev/null 2>&1`
- In the env's cg server block (`new.conf` here; the test server's own confs there), the `location = /app-socket`
  block from `new.conf` with that env's port.

The server's own notices (`tellApp`) go to `ws://127.0.0.1:<appSocketLocalPort>` when it is set. A legacy build
chooses its switchboard with `VITE_TEST_SOCKET_URL` / `VITE_REAL_SOCKET_URL` (see `.env.example` at the repo root).

Standby nginx confs differ only in the TLS cert path:

    server/render server/nginx/main.conf | sed -e "s|/etc/letsencrypt/live/$DOMAIN/|/etc/letsencrypt-synced/|g"

The scripts and confs mirror what runs on members and standby (after filling in the placeholders). If you change a file on a
server, change it here too (and the other way around).
