# Server: next version

**Unreleased.** On branch `fix/serv`, not on `MASTER` yet. Part of the extension sign-in round (plan C).

## New

- **The extension can sign in with Google**, like the website. `POST /api/auth/google` takes `{ client: "website" | "extension", nonce }` (the extension must send its Google request's nonce, and the ID token must carry it, so a stolen token can't be replayed). Sessions record which client signed in; the audit log shows "extension (signed in)". `POST /api/auth/refresh` renews a valid 30-day session while the email is still on the team list, so users sign in once. `GOOGLE_SIGNIN_CLIENT_ID` may list several client IDs. (`ad6cfa5`)
- **Counter of the extension's writes without sign-in** (by day, Chrome / Firefox / no Origin, route and name; kept 35 days), shown in `GET /admin/status` as the last 7 days, by name and browser. It tells the admin when sign-in can be required. (`f191da8`, `b6751db`)
- **`EXTENSION_SIGNIN` switch** (Render environment): `optional` (default: the extension works with or without sign-in, as today) or `required` (writes need a signed-in session; old extensions get "401 SIGN_IN_REQUIRED"). Reads stay open. Shown in `GET /admin/status`. The user's plan: switch to `required` once Chrome 6.0.0 and Firefox 6.0.0 are out and the counter shows a quiet week. (`4ba2438`)

## Fixes

- `npm --prefix server run build` (the server's type check) failed since 6.2.1 because of the new test file; tests are now left out of it. The live server wasn't affected. (`65670e5`)

## For the team

- `npm test` also runs the server's tests (`server/**/*.test.ts`). (`f42eff7`)
- `API.md` documents the sign-in routes, the `EXTENSION_SIGNIN` switch and the counter. (`abd158f`)
- Tests that the panel hosted on the website, when signed in, can reach every route the extension uses, even with sign-in required (`server/hostedPanel.test.ts`, 23 tests). (`ecc680c`)
