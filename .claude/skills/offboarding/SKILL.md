---
name: offboarding
description: Ordered checklist for when someone with technical access (a developer, admin or contractor, and any AI agent working for them) leaves Common Good - inventory, cutting access, rotating secrets, external services, reviews, records and cleanup. Use when a person with server, repo or admin access leaves or must lose access.
---

# Offboarding someone with technical access

This repo is public. This file is the order and the reasons only. The specifics (which servers and accounts, which secrets live where and how each is rotated, which provider consoles, and the scripts) are in the private infrastructure document, the root-only private directory next to it (`docs/infrastructure.md` says how to get both) and the private offboarding runbook kept there. Read the runbook before step 1, and keep every finding, command and result in a private record there, never in a repo, PR, issue, commit message or public channel.

Treat the person's own AI agents as the person: whatever they could reach, their agent could reach and may have copied.

Anything that changes a server, a production database, a provider console or a shared tool needs explicit approval first. Ask once per batch, with the exact commands and what each server holds.

## 1. Decide the timing and the quiet

Ask whether the departure is known to the person yet and whether the cut must stay invisible to them until a set time. If so, do first only what they cannot see (server and secret changes they would notice only by trying to use them), and leave visible steps (repo org removal, comments on or closing their PRs, chat deactivation, email) for the agreed time. Why: a visible step can prompt a last-minute copy or change while access still exists.

## 2. Inventory, read-only

Before changing anything, list on every server (including old or retired ones still running) and service:

- their accounts, groups, sudo rights, shells, password state and expiry
- every authorized_keys file that holds one of their keys (match by fingerprint, not by comment), including shared app and service accounts
- their crontabs, timers, user services, running processes and open sessions (tmux, screen)
- their home directories: size, private keys, shell histories (which show where else they went)
- database users and app-level accounts: admin flags, rights, sessions, app tokens
- their logins and sudo use from the auth logs, and how far back the logs go
- the secrets they could read: with root, or with access to an account that reads config, that is all of them

Why first: it is safe, it finds the places the cut must cover (keys in shared accounts are easy to miss), and it records the state before any change. When a server cannot be reached, say so and hand the read-only script to someone who can run it; never route around a refused permission.

## 3. Cut server access

Copy before removing: save every file you change to a root-only folder on that server first, so every step can be undone. Then, per server: move their authorized_keys aside, remove their keys from shared accounts (rewrite in place so owner, mode and inode stay), lock the password, expire the account, set a no-login shell, drop sudo and extra groups, save and disable their crontab, end their processes by PID (never by name). Lock rather than delete: the account and home may be evidence. Do the same in app-level admin (database admin flags and rights, CMS admin accounts): copy the rows first.

Verify on each server: their key is in no authorized_keys, sudo is refused, the account shows locked and expired, the sites still answer. Where password logins are allowed, a removed key alone does not stop anyone.

## 4. Rotate the secrets they could read, highest risk first

Rank each secret by what a copy lets someone do from outside today: anything that signs a person in or controls DNS or money first, then mail, payment and accounting API keys, database passwords and machine-to-machine keys, then low-value keys. Do the ones that need no provider console at once; the console ones need the account owner.

- Write new values in place (keep owner, mode, ACLs), back up the old file first, restart what reads it, and never let a value pass through chat, logs, command lines or shell history (read it from a hidden prompt and pipe it).
- Check every place a value lives; a copy on a standby or a second environment is easy to miss, and may already be stale.
- Encryption keys that protect stored data cannot simply be rotated (every encrypted field would need re-encrypting). Record them as an accepted risk with the reason, unless the person also had a copy of the data.
- Reissue TLS certificates whose private key they could read.

## 5. Verify the old values are refused

For every rotated secret, test that the new value works and the old one is refused (an HTTP 401, a database access-denied, a refused ssh key, an expired API key). Why: most providers keep the old key valid until someone deletes it or its expiry passes, so "rotated" does not mean "dead". Recheck after any expiry window.

## 6. External services and seats

List every outside service and who can act on it, and have the owners remove the person: code hosting organization (also its webhooks, personal access token approvals, audit log, app installations and Actions secrets), email and office suite (suspend rather than delete, keep their files, remove them from groups, revoke app passwords and sign-ins), shared drives (managers and content managers), chat, design tools, hosting and DNS panels (users, API keys, support PINs), app store developer accounts, payment, mail and accounting dashboards, the password manager (then rotate what it held), and AI tool seats. Record which ones were confirmed and which were not checked.

## 7. Other people's stale access found on the way

The inventory usually turns up former people who still have access, or current people with more than they need (for example root, or an idle root shell left open in a tmux or screen session, which anyone attaching it can use). List them, ask who is still current, and treat the former ones the same way. Close idle privileged sessions after saving their screens.

## 8. Reviews and process

If the person reviewed or approved others' work, decide who reviews now (for example the independent AI review plus the tech lead's go) and update everything that waits on them: open PRs (adopt, reassign or close their own; re-request reviews they owed), merge rules, assistant notes, tools and hooks that tag or wait for them, thread briefs, the Guides' People section, and any docs that name them as an owner. Open items they owned become "no owner" until reassigned. Check every machine that keeps its own copy of notes, tools or settings, or a sync can bring the old versions back.

## 9. Records

Keep one private record per offboarding: the inventory, every command run and its result with times, what was verified, what was deliberately left (accepted risks, people who stay), and what is still open. Update the private infrastructure document (account lists, admin lists), and the gaps list for anything found.

## 10. After about a week: clean up the copies

The root-only copies and the backup files of old configs still hold old values, including any that were not rotated. Once nothing needs a rollback (about a week), propose deleting them, and do the low-priority rotations that were deferred.

## 11. Chat last

Deactivate their chat account last, at the agreed time. Why: it is the most visible step, and the team may still need the conversation with them until every handover question is answered.
