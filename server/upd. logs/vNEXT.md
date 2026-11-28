# Server: next version

**Unreleased.** On branch `fix/serv`, not on `MASTER` yet. A large update: **Google sign-in for the website.**

## Before you deploy

- **Set on Render:** `SESSION_SECRET` (copy it from `server/.env`), `GOOGLE_SIGNIN_CLIENT_ID` (the "BOM website sign-in" client ID) and `ADMIN_EMAIL` (the one admin Gmail). Without the first two, sign-in answers 503 and the website can only read.
- The allowed emails come from the Render **Secret File** `teamemails.csv` (`email,name`), already added. Locally the server reads `./teamemails.csv` (git-ignored). Changes are picked up within 5 minutes.
- Recommended: `NODE_ENV=production` on Render (refuses the localhost origins).
- **New database collection:** a capped `audit` log (50,000 entries / 50 MB), created on first use. Approved.

## New

- **Sign in with Google (website).** `POST /api/auth/google` checks Google's ID token (audience, verified email) and the email against the team list, and answers with the server's own 30-day session token; `GET /api/auth/me` re-checks it. Every request re-checks the email, so removing someone from the list locks them out within 5 minutes; changing `SESSION_SECRET` signs everyone out. Emails are never logged. (`6ee0285`)
- **What needs sign-in** (`401 SIGN_IN_REQUIRED` otherwise): every write, every work-order route (reading too) and `/db/health`. Without signing in, the website can only read BOMs, parts, enums and images. `#/tele`'s statistics and the `#/orphans` list are now admin-only. "Last updated by" is the person's name from the team list. (`4f033c9`)
- **The extension keeps working unchanged** until its own sign-in round: requests with no session that come from our Chrome extension, any Firefox extension, or with no Origin at all get the extension's routes only (BOM / part reads and saves, its Drive upload and delete, telemetry). Work orders and admin stay closed to them. Known limit: a script can pretend to be the extension, as it can today. (`4f033c9`, `d61c21b`)
- **The admin, signed in as `ADMIN_EMAIL`, gets every admin route without the secret.** The role is worked out on the server for each request. The `x-admin-secret` header still works (with its guessing guard) as a backup and for scripts. A member gets `403 ADMIN_ONLY`. (`81ae3ba`)
- **Audit log of every change:** every write by anyone (website, extension, scripts, the server's own cleanups): who, how, which record, and each field's before → after. Unchanged saves are skipped; re-exported files show as one line; BOM lists show added / removed / quantity changes; deletes keep the whole record. `GET /api/admin/audit` (admin) with filters and `grouped=1`, which folds an extension publish into one group. Written in the background; it never slows or fails a save. (`ca95305`)

## Not tested yet

- Against the real Google, database and Drive: tested with a made-up team list and Google's check mocked.
- The Firefox extension after the deploy: publish one BOM from Firefox to confirm it can still save.
