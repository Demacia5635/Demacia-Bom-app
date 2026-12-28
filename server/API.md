# Server API

Every route of the Express server in `server/`, its body and its replies. The routes are in `server/routes/`, the handlers in `server/controllers/`.

## Basics

- **Base URL:** `https://demacia-bom-app-n2ag.onrender.com/api` (local: `http://localhost:5050/api`).
- **"Per IP" in every limit** (admin-secret lock, writes, uploads, reads, unknown files, downloads): an IPv4 address on its own (also written as `::ffff:a.b.c.d`), an IPv6 address by its `/64` network, since one home or server gets a whole `/64` and could otherwise rotate through it. `#/server`'s lockouts show that key.
- **Read limit (security review L8):** database reads (`/api/db` GETs and the `ids` batch lookups) without a session are limited per IP: 1,200, refilled 20 a second. A whole list (`/all` without `limit`, `after` or `q`, whatever else it has, since it then returns everything), a BOM tree or `/workOrder/summary` costs 20, anything else 1. Paths are compared in any case, as Express routes them. Over it: `429` with `Retry-After`. Signed-in reads aren't limited.
- **Auth:** every `/api` route needs the `x-client-secret` header (the shared `CLIENT_SECRET`). Two routes are public: `GET /api` and `GET /api/drive/file/id/:fileID` (so images load in `<img>` tags). A browser `Origin` must be in `ALLOWED_ORIGINS` (localhost is allowed too, unless `NODE_ENV=production`).
- **Bodies** are JSON: up to 2 MB on a BOM save and a whole work-order save, 256 KB everywhere else (`413` above that). File uploads are the exception: they send the raw file.
- **Write limit, per IP:** at most 3000 writes, refilled 5 per second, and 30 MB of JSON, refilled 30 KB per second. Beyond that the server answers `429` with `Retry-After`. A big real publish (about 300 parts) uses about 1300 writes and 2 MB.
- **New parts and BOMs** must have an Onshape-shaped ID, `documentID_wvmType_wvmID_elementID_entityID` (`400` otherwise). Existing records with other IDs can still be edited.
- **X-Request-Id:** every reply has one. It is also in the server's log line and in error replies, so an error can be found in Render's logs. A caller may send its own (1-64 letters, digits, `-` or `_`).
- **X-Updated-By** (optional, on writes): who is saving, URL-encoded with `encodeURIComponent` (header values can't carry Hebrew). The extension sends the Onshape user name; the website sends `website`. It's stored as `updatedBy` on the record. Nothing checks it, so it's a convenience, not an audit trail.
- **Caching:** `GET /api/db/...` replies have an `ETag` and `Cache-Control: private, no-cache`, so the browser revalidates and an unchanged reply comes back as an empty `304`.

### Google sign-in (website and extension)

The website signs in with Google (Google Identity Services), and the extension with `identity.launchWebAuthFlow` (a Google window, `response_type=id_token` with a nonce). Either sends the resulting ID token to the server once. The server answers with its own session token, which is sent on every request as `Authorization: Bearer <token>`, next to `x-client-secret`. In Chrome's hosted panel, the shell signs in and hands the token to the panel.

| Route | Body | Reply |
|---|---|---|
| `POST /api/auth/google` | `{ credential, client?, nonce? }`: the Google ID token; `client` is `"website"` (the default) or `"extension"`; `nonce` (16-128 of `A-Z a-z 0-9 _ -`) is the one sent to Google, **required for the extension**, and the ID token must carry the same one | `200 { token, expiresAt, user: { email, name, picture?, role: "member" \| "admin", client } }`. `400`: a missing credential, an unknown client, or a missing or malformed nonce. `401 BAD_CREDENTIAL`: an invalid or expired token, the wrong audience, an unverified email, or a nonce that doesn't match. `403 NOT_ALLOWED` (with `email`): a valid Google account that isn't on the team list. `503`: sign-in isn't set up (`GOOGLE_SIGNIN_CLIENT_ID` or `SESSION_SECRET` missing). |
| `POST /api/auth/refresh` | none (`Authorization: Bearer <token>`) | `200 { token, expiresAt, user }`: a new 30-day token for the same person and `client`, while the token is valid and the email is still on the list. `401 SIGN_IN_REQUIRED` otherwise. (The extension on the shared account: see below.) The extension calls it quietly when less than 15 days are left, so a sign-in lasts as long as it's used. |
| `GET /api/auth/me` | | `200 { user, expiresAt }`, or `401 SIGN_IN_REQUIRED` when the token is missing, expired, tampered with, or the email has been removed from the list. |
| `POST /api/auth/shared/name` | `{ name, nonce? }` (`Authorization: Bearer <pendingToken>` or a shared-account session) | The team's shared account: picks or switches the member (below). `200 { token, expiresAt, user }`. |

- **Checking Google's token:** google-auth-library checks it against Google's published keys, plus the audience `GOOGLE_SIGNIN_CLIENT_ID`, the issuer and the expiry. The email must also be verified. The website and the extension use the same Google OAuth client; its redirect URIs list the extension's `https://<chrome-extension-id>.chromiumapp.org/` and Firefox's `identity.getRedirectURL()`. `GOOGLE_SIGNIN_CLIENT_ID` may list several client IDs, comma-separated.
- **Who may sign in:** the team CSV (`email,name`), read from `ALLOWED_EMAILS_FILE`, else Render's Secret File `/etc/secrets/teamemails.csv`, else `teamemails.csv` at the repo root. It's re-read every 5 minutes. `ADMIN_EMAIL` is the one admin (`role: "admin"`) and may sign in without being in the CSV.
- **Privacy:** emails are never logged, only how many are on the list.
- **The session token:** signed by the server (HMAC-SHA256, `SESSION_SECRET`), valid for 30 days, and records which app signed in (`client`, shown in the audit log's `via`). It's stateless: changing `SESSION_SECRET` signs everyone out. Every request re-checks the email against the list, so removing someone takes effect within 5 minutes. Sign-out happens in the app, which just drops the token.

### The team's shared account (`TEAM_SHARED_EMAIL`)

Signing in with the team's shared Google account (`TEAM_SHARED_EMAIL`) asks for a first name, and the session then acts as that team member.

1. `POST /api/auth/google` with the shared account (from the website; the extension: see **In the extension** below) answers **`403 { code: "NAME_REQUIRED", message, pendingToken, expiresAt }`**, not a session (an older client then just shows the message). The pending token lasts 10 minutes and is used up by one pick. Anywhere else it isn't a session: `GET /auth/me`, `POST /auth/refresh` and every route that needs a session answer `401 { code: "NAME_REQUIRED" }` (the extension's old unsigned rights don't apply either); open reads work as without a token. The extension's sign-in `nonce` signs in once (the same Google token and nonce again: `401 BAD_CREDENTIAL`).
2. `POST /api/auth/shared/name { name }` with `Authorization: Bearer <pendingToken>` (from the extension also `nonce`: the one of that sign-in, else `401 SIGN_IN_REQUIRED`):
   - `name` is trimmed, its spaces collapsed and NFC-normalized, at most 60 characters, no control characters (else `400 BAD_NAME`). It's compared as plain text, case-insensitively, with each name on the team list: a whole name, else its first word. Hebrew names are compared as written.
   - One member: **`200 { token, expiresAt, user }`**, a session of that member. `user` is `{ email, name, role: "member", client, actedVia: "shared account" }`.
   - Several: **`409 { code: "NAME_AMBIGUOUS", message, matches: [full names] }`**: show them as buttons and send the chosen full name. Two rows with the very same full name can't be told apart (the message says to ask the admin).
   - None: **`400 { code: "NAME_NOT_FOUND", message, fields: ["name"] }`**.
   - Never picked: the shared account's own row and rows without a name. The admin's own row may be picked, but only as a plain member: such a session never has admin rights (`x-admin-secret` works as always).
3. The session lasts **12 hours from the Google sign-in**, whatever renews it: `POST /auth/refresh` keeps its `expiresAt`. Then sign in with Google again.
4. **Switch person:** `POST /api/auth/shared/name { name }` with the shared-account session itself (no Google). A new token for the other member, with the same `expiresAt`. A member's own session gets `403 NOT_SHARED_ACCOUNT`.
5. **Limits** (`429 { code: "TOO_MANY_TRIES" }` with `Retry-After`): 10 wrong names in 15 minutes per sign-in and per IP; 30 picks or switches an hour per Google account and per IP.
6. **Counts as the member:** records, `updatedBy`, work orders and the audit log's `who` are the member's. The audit log and events also get `actedVia: "shared account"`. Telemetry events get `user` = the member's name and `actedVia`, and suppressed parts `by` = the member's name and `actedVia`, whatever the client sent (the shared Onshape account's name). Each pick is an `auth.sharedPick` event, each switch `auth.sharedSwitch` (`{ from, to, client }`).
7. **Ending it:** a shared session stops when its member leaves the list, when `TEAM_SHARED_EMAIL` is unset, or when its Google sign-in was before `SHARED_SESSIONS_SINCE` (the kill switch: set it to now to sign everyone on the shared account out).

**In the extension** (`client: "extension"`). Its installed shell (6.0.0, frozen) keeps a token only from a `200`, and can't take a new token from the panel, so:

- **Sign-in:** `POST /api/auth/google` answers **`200 { token, expiresAt, user: { email: <shared address>, name: "", role: "member", client: "extension", namePending: true } }`**. This *name-pending* token lasts the sign-in's 12 hours and isn't used up, but it is never a session: only `POST /auth/shared/name` and `POST /auth/refresh` take it; `GET /auth/me` and every route that needs a session answer `401 NAME_REQUIRED`, and it is never admin. The `nonce` is checked and spent here.
- **Pick:** `POST /api/auth/shared/name { name }` with the name-pending token, no `nonce`: the same replies as above. The server keeps the pick for that Google sign-in (the `sharedPicks` collection, removed when its 12 hours end); `503 PICK_NOT_SAVED` when it can't be kept.
- **Refresh:** `POST /auth/refresh` with **any** token of that sign-in (the name-pending one, or an earlier member's) gives the member picked last: `200` with `user.actedVia` and the same `expiresAt`. No pick yet (or it was lost, or that member left the list): `200` with a name-pending token again, so the panel asks for the name. After the 12 hours: `401 SIGN_IN_REQUIRED`.
- **Switch person:** `POST /api/auth/shared/name { name }` with the name-pending token or the member's session, then refresh. Logged as `auth.sharedSwitch` from the member picked before.
- The limits, the plain-member rule, `actedVia` and the kill switch are as above.

### Who may call what

Every `/api` route needs `x-client-secret` (and an allowed origin), as before. On top of that (`server/middleware/access.ts`):

| Access | Routes | Without a session |
|---|---|---|
| **Open** | `GET /api`, `/api/auth/*`, every GET under `/db/bom` and `/db/part` (except `/db/part/orphans`), `POST /db/bom/ids`, `/db/part/ids` and `/db/part/resolve`, `GET /drive/file/id/:id` (images) | allowed |
| **Signed in** | everything else: every write, every `/db/workOrder` route including reads, `/db/health` | `401 { code: "SIGN_IN_REQUIRED" }` |
| **Admin** | `/api/admin/*`, `/drive/organize*`, `/db/part/orphans` (list and delete), `/db/part/revisions/init`, `/db/part/revisions/dates`, GET `/telemetry/*` | an admin session or `x-admin-secret` (see Admin secret) |

**The extension's old rights (`EXTENSION_SIGNIN`):** the extension now signs in like the website. While older versions are still in use (`EXTENSION_SIGNIN=optional`, the default), a request without a session keeps the old rights on the routes the extension uses when its `Origin` is the extension's (our `chrome-extension://` id from `ALLOWED_ORIGINS`, or any `moz-extension://` origin, since Firefox gives each install a random id), or when it has **no `Origin` at all**. The user decided on the no-`Origin` case so the Firefox build works whatever it sends; a browser page always sends its `Origin` on these calls. Any other `Origin`, the website's included, follows the website's rules. Those routes are POST `/db/bom/id/:id`, `/db/bom/<Onshape key>`, `/db/part/id/:id`, DELETE `/db/part/id/:id`, POST `/drive/file/name/...`, DELETE `/drive/file/id/:id`, DELETE `/drive/staging/:publishId`, POST `/drive/staging/:publishId/finish` and POST `/telemetry/events`. The website's requests always carry the website's origin, which a browser sets and a page can't change, so the website can't pass as the extension. Chrome's hosted panel runs on the website's origin, so it always needs its session.

- **`EXTENSION_SIGNIN=required`** (set on Render once every extension signs in): the old rights are gone. Those routes need a session like every other write; without one they answer `401 SIGN_IN_REQUIRED` ("Sign in to the extension to do this. If it has no sign-in, update it first."). Reads stay open. Any other value stops the server at startup, so a typo can't leave the old rights on. It changes with an environment variable and a restart, no deploy.
- **Knowing when:** every write that succeeds (a `2xx` reply) on the old rights is counted (by day, source, route and the `X-Updated-By` name); one the route refuses changed nothing and isn't, and `GET /api/admin/status` shows the last 7 days (`unsignedWrites`, below). Switch to `required` after a week at zero. In `required` mode, refused attempts are counted too.

- **File fields without a session (security review H4):** an unsigned part or BOM save may set `avatarID`, `driveFileId`, `stlLink` or `parasolidLink` only to a file uploaded in the last 6 hours (through this server, or created that recently in the team folders). Unchanged fields are always allowed; clearing (`""`) is allowed only for `stlLink` and `parasolidLink` (the old extension clears them when they're unticked). Anything else answers `403 { code: "FILE_CHANGE_NEEDS_SIGN_IN", fields: [field] }`. And an unsigned `DELETE /drive/file/id/:id` may only remove a file that a part or BOM save moved a record off (replaced or cleared) in the last 6 hours, once; any other answers `403 { code: "FILE_DELETE_NEEDS_SIGN_IN" }`. This server remembers those files in memory, so after a restart a publish's leftover file isn't deleted; it shows on the website's Files page for a signed-in delete. So a script can't point a record at another record's file, or at any ID, and then delete the old file as unused. It can still untick STL / Parasolid on a part (or point a field at a junk upload) and delete that part's old file; the file stays in Drive's trash for 30 days. `EXTENSION_SIGNIN=required` closes that. Signed-in saves and deletes aren't checked.
- **Image fields (security review L9):** on every part, BOM and work-order save, signed in or not, `avatarID`, `driveFileId` and `imageUrl` may hold only a Drive file ID (10-200 of `A-Z a-z 0-9 _ -`), an inline `data:image/(png|jpeg|gif|webp);base64,...`, `""` or `null` (`shared/util/parts/imageSources.ts`, which the website uses too). Never a URL or a path, since every viewer would load it. A value equal to the stored one always passes. Anything else answers `400 { message, fields: [field] }`, checked before the sign-in rule above.
- **Mass and size come from Onshape (the user's rule, 2026-12-06):** a part save may change `mass` or `size` only from the extension: a signed-in extension session (`client: "extension"`), or, while `EXTENSION_SIGNIN=optional`, the extension's unsigned old rights (so 5.x publishes keep working; `required` refuses those anyway). From a website session, member or admin, a different value answers `400 { code: "MEASURED_IN_ONSHAPE", message: "Mass and size come from Onshape: publish from the extension", fields: [field] }` and saves nothing. The same value passes this check (the website rule below then refuses the field anyway). Empty (missing, `null`, `""`) counts as one value, a mass sent as text is compared as a number, and a size is compared trimmed. (`server/lib/onshapeMeasures.ts`)
- **STL units (`stlUnits`):** STLs made before the millimetre fix were in metres (`units=meter`); each one is exported again on its assembly's next publish. The panel sends `stlUnits: "mm"` with an STL in millimetres (exported now, or carried over with a stored `"mm"`) and `""` when there's no STL or a failed export left the old one. Stored as `"mm"` or absent (absent = made before the fix). `"mm"` with a new, non-empty `stlLink` stores it; with the link unchanged or not sent it keeps a stored `"mm"` and adds nothing (a metre STL can't be relabelled). `""`, a cleared `stlLink`, or a new `stlLink` without `stlUnits` (an older panel) removes it. Any other value: `400 { code: "BAD_STL_UNITS", fields: ["stlUnits"] }`. The website can't send it. Part reads return it with the rest of the record. (`server/controllers/parts/stlUnitsSave.ts`)
- **The website edits comments and price only (#42, security review D2):** a part save from a website session (any signed-in session whose `client` isn't `"extension"`, member or admin) may send only `comments` and `price`. Any other field answers `400 { code: "NOT_EDITABLE_ON_WEBSITE", fields: [the other fields] }` and saves nothing. `price`: a number (or text holding one) from 0 to 1,000,000, or `null`; anything else is `400 BAD_PRICE` (with `max`). `comments`: text up to 4000 characters (`null` saves `""`); longer is `400 TEXT_TOO_LONG` (with `max`), not text is `400 BAD_COMMENTS`. The website can't create parts: an unknown id answers `404 PART_NOT_FOUND`. The extension's publish uses the same route with an extension session (or its unsigned old rights) and isn't limited. (`server/controllers/parts/websitePartFields.ts`)
- **No automatic deletes after an unsigned BOM save (H4):** see "Sorted folders".

**Known limit (until `EXTENSION_SIGNIN=required`):** the old rights aren't protection against scripts. Outside a browser, a script can send any `Origin`, or none, and the client secret is readable in the website's public code, so a script can still use the extension's routes listed above. In the audit log, a request without an `Origin` shows as `via: "extension or script (no Origin)"`. The user accepted this until the switch to `required`, which closes it. Work orders and admin routes are closed to the client secret alone.

**`updatedBy`:** with a session, it's the signed-in person's name from the team list, and `X-Updated-By` is ignored.

### Errors

Every error reply has this shape:

```json
{ "code": "BAD_REQUEST", "message": "partID is required", "fields": ["partID"], "requestId": "..." }
```

- `code` follows the status: `BAD_REQUEST` (400), `UNAUTHORIZED` (401), `FORBIDDEN` (403, origin not allowed), `NOT_FOUND` (404), `METHOD_NOT_ALLOWED` (405), `CONFLICT` (409; a BOM save's clashes have their own codes, see the BOM routes), `TOO_LARGE` (413), `UNSUPPORTED_TYPE` (415), `TOO_MANY_REQUESTS` (429, admin secret locked), `INTERNAL` (500), `UNAVAILABLE` (503).
- `fields` (only when known) lists the input fields that were wrong.
- `message` is safe to show. For a 500 it is just "Internal server error"; the details are in the log under the `requestId`. A field of the wrong type or value says only which field (`Invalid value for quantity`), not the value or Mongoose's message (security review L6).

### While the server is updating or starting

For the website's "being updated" screen. All of these mean: show the screen and try again after `Retry-After` seconds.

- **No answer at all** (a network error, or nothing within ~5 s): the server can't report this. Render is waking it from sleep (30–60 s) or switching to a new version, and Render's own 502/503 has no CORS headers, so `fetch` just fails. Poll `GET /api` every 5 s until it answers with `state: "ready"`.
- **`503 DEPLOYING`** (`Retry-After: 15`, `Connection: close`): the server got SIGTERM (a redeploy). Every new request except `GET /api` gets this; requests already running finish. CORS headers are there, so the website can read it.
- **`503 STARTING`** (`Retry-After: 5`): the server is up but MongoDB isn't connected yet. Only routes that need the database: `/api/db/*` (except `GET /api/db`), `/api/telemetry/*`. Answered right away instead of hanging.
- **`503 DB_UNAVAILABLE`** (`Retry-After: 10`): same routes, after the database connection was lost.

These come before the client-secret and sign-in checks: they say only what `GET /api` already says publicly.

### Records

Parts, BOMs and work orders each have a string `id` (unique), `createdAt`, `updatedAt` and, once anyone sent `X-Updated-By`, `updatedBy`. The fields are in `server/models/`. The server sets `id`, `createdAt`, `updatedAt` and `updatedBy` itself: a body can't set them. The same goes for a BOM's `publishedAt` (below).

**A part is its catalog number** (the user's rule, 2026-12-05: "if it has the same catalog number, it's the same part; the Onshape ID is a bonus"). A part's `id` never changes, so BOM and work-order links to it hold. Its Onshape key (`onshapeID`, `onshapeURL`) is an attribute that each publish updates. When Onshape gives a part a new ID, the panel finds the record by its catalog number and saves it, so the record follows the part.
- Only **made parts** count: Standard Content, marked-standard parts and parts with a `vendor` often share vendor numbers or placeholders, so they keep their Onshape key as identity.
- Numbers are compared trimmed and in upper case. Placeholders (`N/A`, `NA`, `TBD`, `TBA`, `none`, `-`, `_`, `?`, `x`, repeated) count as none. The rule is in `server/lib/catalogNumbers.ts`, a copy of the panel's (`extension/panel/bom/rows/sameParts.ts`), and a test keeps the two equal.
- The server stores the compared number as `catalogKey` on each made part with one (a body can't set it). `scripts/mergeCatalogDuplicates.ts` merges the records saved twice before this rule and then builds a unique index on it.
- `POST /db/part/id/:id` answers `409 { code: "CATALOG_NUMBER_TAKEN", fields: ["catalogNumber"], conflictsWith: { id, name, catalogNumber } }`, saving nothing, when a **new** record, or one **renumbered**, would take a number another made part holds. Saving the record that already has the number is never refused, whichever Onshape key it comes with (the panel's "combine" saves two Onshape parts as one record).
- When a save moves a part to a different Onshape key, a `part.relink` event records it.
- **`POST /db/part/resolve`** (open, read-only; without a session it costs 1 read plus 1 per 25 items, so 21 for 500): which saved part each Onshape part is. Body `{ items: [{ key: "documentID_wvmType_wvmID_elementID_partID", catalogNumber?: "2714-1102", configuration?: "Size=M5" }] }`, at most 500 items. Reply `{ results: [{ record, matchedBy }] }` in the same order. Each item is matched by its catalog number (the made part whose `catalogKey` it is, found through the unique index), else by its key as a record `id`, else by its key's document, element and part ID against each record's `onshapeID` (a re-linked part whose number was cleared since). `matchedBy` is `"catalogNumber"`, `"id"`, `"onshapeID"` or `null` (with `record: null`: not saved). **Configured parts (one record per size):** `configuration` is the Onshape configuration as the panel normalises it (decoded, parameters sorted, `""` for the default), and such an item's key may end in `_c` + 8 hex (a part record id may, too). An item with a non-empty `configuration` matches by `onshapeID` only a record whose `onshapeID.configuration` is the same string (the `_c` ending is dropped from the key first), so records saved without one never match it that way. Without one (absent, `null` or `""`) an item matches by `onshapeID` only records without one (every record saved before), never a size's record. A part save stores `onshapeID.configuration` (text, at most 500 characters, no control characters (C0, DEL, C1) or bidi controls (U+200E/F, U+202A–E, U+2066–9); on a BOM's `onshapeID` it's refused). A bad key, a non-text number, a bad configuration or over 500 items answers `400`.

## Health

| Route | Reply |
|---|---|
| `GET /api` | `200 { status: "online", state: "starting" \| "ready" \| "stopping", version, startedAt, database: "connected" \| "disconnected" }`. Public. `state`: starting = MongoDB not connected yet since the process started; stopping = shutting down for a redeploy (see "While the server is updating or starting"). A changed `version` means a new deploy is live. `adminName` (`ADMIN_NAME`, left out when not set): who the website's and the extension's unexpected-error message says to send a screenshot to; without it they say "the team's admin". `issuesFolderUrl` (`ISSUES_FOLDER_URL`, left out when not set): the Google Drive folder to put screenshots of problems in, for a link next to that message. Only an `https://drive.google.com/...` link is given; anything else is ignored, with a warning in the server log at startup. |
| `GET /api/db` | `200 { connected: true }`, or `503 { connected: false }`. |
| `GET /api/admin/check` | **Admin:** `204` when `x-admin-secret` is right; `404` when it's missing or wrong, as for every admin route. For the website's admin unlock (below). |
| `GET /api/admin/status` | **Admin.** How the server is doing (the website's `#/server`), described below. |
| `GET /api/admin/production` | **Admin.** Work orders' progress for `#/production`, described below. |
| `GET /api/admin/events?limit=&before=&kind=` | **Admin.** What happened, newest first (`#/activity`), described below. |
| `GET /api/admin/revisions?limit=&before=` | **Admin.** Revision bumps for `#/revisions`, each with the open work orders that contain the part, described below. |
| `POST /api/admin/workorders/repair-finished` | **Admin**, one-off. Body `{ "dryRun": true }` or `{}`. Work-order lines saved with Priority `"Finished"` but a status that isn't finished (not `"Finished Manufacturing"`, `"Finished"` or the old code `4`) counted as finished forever; this sets their Priority to `"Medium"`, leaving their `updatedAt` alone. It's one update that re-checks each line, so running it again changes nothing. Returns `{ dryRun, count, lines: [{ workOrder: { id, serialNumber?, name }, partID, partName, status }], updated? }` (at most 1000 lines listed). The real run writes one log line and a `workOrders.repairFinished` event. |
| `POST /api/admin/workorders/serials` | **Admin**, one-off (#50). Body `{}` (a dry run) or `{ "apply": true }`; any other `apply` is `400`. Numbers the work orders that have no `serialNumber`, deleted ones included, by `createdAt` then `_id` (oldest first; any without a date first), after the highest number already given out (1000 for the first). New work orders are refused (`503 SERIALS_NOT_READY`) while it runs; afterwards the counter is set to the highest number. Leaves `updatedAt` alone. Running it again numbers only work orders still without one. Returns `{ dryRun, alreadyNumbered, toNumber, first?, last?, orders: [{ id, name, createdAt, serialNumber }], updated? }` (at most 1000 listed). The real run writes one log line, an audit entry and a `workOrders.serials` event. |
| `POST /api/admin/boms/merge-config-twins` | **Admin**, one-off migration for extension panel 6.1.8. Body `{}` (a dry run) or `{ "apply": true }`, optionally `ids` (1-200 old record IDs). Merges the old records of configured sub-assemblies into the records their configuration now gives them, described below. |
| `GET /api/admin/audit?limit=&before=&who=&recordId=&collection=&grouped=1` | **Admin.** The audit log: every write, by anyone, described below. |
| `GET /api/admin/stale` | **Admin.** Work orders whose parts changed since they were created (`#/stale`), described below. |
| `POST /api/admin/production-files/:fileId/trash` | **Admin** (#40). Makes a work-order file or drawing obsolete and moves it to Drive's trash, like a member's Obsolete choice ([Work-order files](#work-order-files-and-drawings-40)). `204`; `404` when it's unknown or already in the trash; `400 DRAWING_CANT_BE_OBSOLETE` for a drawing (drawings are never obsolete); `400 PREVIEW_FOLLOWS_DRAWING` for a drawing's preview. |
| `POST /api/admin/production-files/previews` | **Admin** (#40). Queues the missing drawing previews; `202 { drawings, withPreview, queued, skipped }` at once ([Work-order files](#work-order-files-and-drawings-40)). |
| `GET /api/admin/files[?refresh=1]` | **Admin.** The team's Drive files for `#/files`, described below. |
| `POST /api/admin/files/delete` | **Admin.** `{ ids }` (1-200 Drive file IDs): moves unused files to Drive's trash. Each file is re-checked first and refused if a part or BOM uses it, if it isn't in the team folders, or if it's not found. Returns `200 { deleted: [{ fileId, name }], refused: [{ fileId, reason }] }`, with one log line per file. |
| `GET /api/db/health` | Every problem in the parts and BOMs (the website's data health page), described below. Read-only. |
| `GET /api/drive` | `200` when Drive answers, `503` when it doesn't: `{ connected }`, and for the admin also the Drive account (`user`) or Drive's error (`error`). Others get only a generic `error` (security review L6); the real one is in the log. |

### `GET /api/db/health`

Every problem in the database. It reads all BOMs and all parts in two queries and does the rest in memory, so it's one call with no paging.

```json
{
  "generatedAt": "...",
  "counts": { "problems": 14, "byCode": { "MISSING_MATERIAL": 3 } },
  "codeTitles": { "MISSING_MATERIAL": "Missing material" },
  "problems": [{
    "code": "MISSING_MATERIAL", "severity": "warning", "message": "Work orders need a material for made parts.",
    "records": [{ "kind": "part", "id": "...", "name": "Bracket", "catalogNumber": "2603-1002", "onshapeURL": "...",
                  "parents": [{ "id": "...", "name": "Robot", "catalogNumber": "2603-1000" }] }]
  }]
}
```

- **`problems`** is sorted by code, then by catalog number or name.
- **`records`** has one entry for most problems and several for duplicates. A record that isn't saved has only `kind`, `id` and `parents`.
- **`parents`** lists the BOMs that list the record directly, at most 10.
- **`codeTitles`** holds a short, stable title for every code.

"Made" means not bought: not Standard Content, not marked standard, and with no vendor. The checks use the same rules that publishing and work orders use.

Severity follows the user's definitions:
- **`warning`:** data the team must fix before the item can go into a work order.
- **`error`:** data the code should have made impossible, such as a BOM pointing at a record that isn't saved.

A part that no BOM lists is reported once, as `NOT_IN_ANY_ASSEMBLY`, and isn't checked further.

| Code | Severity | What |
|---|---|---|
| `CATALOG_NUMBER_INVALID` | warning | Breaks the numbering rules (`shared/util/parts/catalogNumbers.ts`, as in the extension and "Create work order"), checked on each top-level assembly's tree. Bought items are exempt. The message is the rule's own text. |
| `CATALOG_NUMBER_DUPLICATE` | warning | Several assemblies have the same catalog number (republishing them is refused). |
| `ASSEMBLY_NAME_DUPLICATE` | warning | Assemblies with no catalog number and the same name under one parent. |
| `ASSEMBLY_IN_TWO_WORKSPACES` | warning | The same Onshape assembly saved from several workspaces or versions (with short IDs in the message). |
| `PART_MISSING`, `SUB_ASSEMBLY_MISSING` | error | A BOM lists an ID that isn't saved. |
| `MISSING_MATERIAL`, `MISSING_ENGINEER` | warning | A made part without them (work orders need them; "Standard Part" doesn't count as an engineer). |
| `MISSING_IMAGE` | warning | A made part or assembly without an image. |
| `MISSING_STL`, `MISSING_PARASOLID` | warning | A made part set to export the file (`wantStl` / `wantParasolid`) that has none. |
| `NOT_IN_ANY_ASSEMBLY` | warning | A part no BOM lists. It shouldn't exist and should be deleted (there's no delete from here). |

### Admin secret

The admin routes let in either of two things, as well as `x-client-secret`:
- **The admin's session:** signed in on the website as `ADMIN_EMAIL`. The admin role comes from `ADMIN_EMAIL` on every request, never from the token itself.
- **The `x-admin-secret` header** (the `ADMIN_SECRET` setting): for curl, scripts, and the website's backup unlock.

A signed-in member without the secret gets `403 { code: "ADMIN_ONLY" }` at once; that doesn't count as a wrong try. The routes are:
- `GET /api/admin/check`
- `POST/GET /api/drive/organize`
- `POST /api/db/part/orphans/delete`
- `POST /api/db/part/revisions/init`

Without `ADMIN_SECRET` set, or with a wrong secret, they answer `404` as if they didn't exist. A secret shorter than 16 characters stops the server at startup with an error, and one shorter than 32 logs a `[SETTINGS WARNING]` (security review L10); use 32 or more random characters.

Against guessing:
- **Delay:** every wrong try is answered after 1 s.
- **Lock:** after 10 wrong tries from one IP within 15 minutes, every admin call from that IP answers `429 TOO_MANY_REQUESTS`, even one with the right secret, until 15 minutes pass with no tries. Other addresses aren't affected (security review L1). A safety net: past 1,000 wrong tries overall within 15 minutes (many addresses guessing), every IP with at least one wrong try in that time is locked too; an address that hasn't guessed wrong never is. Signing in as the admin always works.
- **IP:** Express's `req.ip` with `trust proxy` set to `TRUST_PROXY_HOPS` (default 3; a whole number 0-10, anything else stops the server). Checked live on Render (2026-12-03): `X-Forwarded-For` arrives as `<client>, <Cloudflare>, <Render internal>`, from a Render-internal socket peer, so 3 hops make `req.ip` the address Cloudflare saw. Entries a client forges sit further left and are ignored. With 1 hop (server 6.4.0), `req.ip` was Render's internal address, shared by every client. If a proxied request's `req.ip` is still private, the log says `[PROXY WARNING]` (at most every 10 minutes) and `proxyCheck.ipIsPrivate` is `true`: the hop count must change. Everyone behind one network address shares a counter, so 10 typos at school lock the admin pages there for 15 minutes.
- **Memory:** the counts are kept in memory, and a restart clears them.

### Events: `GET /api/admin/events`

An `events` collection, capped so that MongoDB keeps the last 5000, records what happened. Recording never delays or fails the action.

`{ events: [{ id, at, kind, who?, record?: { kind: "part" | "bom" | "workOrder", id, name }, message, details? }], next }`, newest first.
- **Paging:** `limit` is 1-200 (default 50). For the next page, pass `before=<next>`; `next` is `null` on the last page.
- **Filtering:** `kind=` keeps only one kind.
- **`message`:** one line ready to show.
- **Work orders** are named by their serial number (#50) in `message`, `record.name` and the audit log's `recordName` ("work order 1042"; `record.name` is `"1042"`); one not numbered yet by its name, then its id.

| `kind` | When | `details` |
|---|---|---|
| `part.create` | A new part is saved. | |
| `part.revision` | A part's geometry changed, so its revision went up. | `{ from, to, fields: ["geometryHash"] }` |
| `part.relink` | Onshape gave a part a new ID and a publish moved its record to it (same record, same revision when the geometry didn't change). | `{ from, to }` (record keys `documentID_wvmType_wvmID_elementID_partID`) |
| `part.delete` | A part was deleted (`/orphans`, the cleanup after a publish, or `DELETE /part/id`). | `{ filesTrashed, source }` when unused |
| `bom.publish` | A publish settled: one per top-level assembly, with the Drive sort run. | `{ bomSaves }` |
| `workOrder.create`, `workOrder.save` | A work order was created or saved whole. | |
| `workOrder.part` | One line of a work order changed. | `{ partID, fields, partName, catalogNumber, changes: [{ field, label, from, to }] }` |
| `workOrder.cncGroup` | A CNC job was set, changed or dissolved. | `{ groupID, partIDs?, links? }` |
| `workOrder.file` | G-code or a picture was added to a work-order line (or replaced one). | `{ fileId, partID, kind, replaced?, replacedAs? }` |
| `part.drawing` | A part's drawing was saved: by the extension, or by hand on the website (`byHand`). | `{ fileId, pending? }` or `{ fileId, workOrderID, byHand, replaced?, replacedAs? }` |
| `part.filesDecided` | Publish BOM decided a part's pending files (one per part). | `{ partID, from, to, fileIds, labels, bomID? }` |
| `productionFile.trash` | A file became obsolete and went to Drive's trash. | `{ fileId, label, partID, workOrderID?, kind, why }` |
| `drive.organize` | A manual Drive sort or dry run ended. | `{ jobId, summary, ... }` |
| `parts.cleanup` | A publish's run moved files or deleted dropped parts. | `{ jobId, summary, cleanup }` |
| `drive.fileDelete` | An unused Drive file went to the trash. | `{ fileId, name }` |
| `publish.abort` | A publish was stopped and its staged files trashed. | `{ publishId, trashed, kept, failed, folders, moved }` |
| `publish.sweep` | The server cleared abandoned publishes' staged files. | `{ publishes, trashed, kept, failed, folders, moved }` |
| `revisions.init` | The one-time revision start ran. | `{ setTo1, standardCleared, overwrittenCount }` |
| `admin.locked` | An IP was locked out of the admin routes. | `{ ip }` |
| `workOrders.repairFinished` | The one-off "stuck as finished" repair changed lines. | `{ workOrders, lines }` |
| `boms.mergeConfigTwin` | The configuration migration merged an old record into its twin (one per record). | `{ from, to, filled, workOrders, filesTrashed }` |

Part saves that don't change the revision aren't recorded: a publish saves every part, so recording them would keep only the last few publishes.

### Configured sub-assemblies: `POST /api/admin/boms/merge-config-twins`

Since extension panel 6.1.8, a sub-assembly's BOM is read in its instance's configuration, and its record ID ends with the configuration's tag: `<doc>_<w|v|m>_<wvm>_<elem>_<bomID>_c<8 hex>` (`configTag` in `extension/panel/bom/models/onshapeKeys.ts`; no tag for no configuration or the default one). Records published before are under the untagged ID. The server doesn't store the configuration, so it can't work out the tag itself: the panel's next Publish BOM saves the tagged record (the "twin") and relinks the parent. This route then merges the old record into its twin. Publishing the twin is never refused because of the old record: both are the same Onshape tab (see Saving a BOM: clashes).

In `boms` and in `parts` (a bought kit is also a part record under the same ID), each untagged record with a twin is one of:

| List | When | What happens |
|---|---|---|
| `merge` | Exactly one twin, and no BOM lists the old record (in `subAssemblies` or `parts`). | Merged (below). |
| `stillLinked` | A BOM still lists it: its parent wasn't republished yet, or uses the default configuration, where the old record is right. | Nothing; listed with `linkedBy: [{ id, name }]`. |
| `ambiguous` | Two or more twins: two configurations shared the old record, so its data can't go to one. | Nothing; the user decides. |
| `conflicts` | A work order lists both records (two lines would become one). | Nothing. |

**Merging**, each record re-checked right before its writes (refused, with a `reason`, if it changed):
1. The twin's **empty** fields are filled from the old record; nothing is overwritten. BOMs: `name`, `catalogNumber`, `projectCatalogNumber`, `description`, `engineer`, `comments`, `onshapeURL`. Parts: `name`, `description`, `engineer`, `material`, `price`, `productionType`, `comments`, `links`, `onshapeURL`, `wantStl`, `wantParasolid`, and `catalogNumber` only for a bought one (a made part's number is its identity). The image (`avatarID`, `driveFileId`, `imageUrl`) moves as a set when the twin has none. Not copied: `vendor` and `markedStandard` (they decide how parents list it, so the publish sets them), mass, size, STL and Parasolid (from Onshape, in the twin's configuration).
2. Work orders that link the old record link the twin: `bomID`, lines and CNC groups. Deleted ones too, so a restore finds them.
3. The old record is deleted. The audit log (action `merge`) and the server log keep it whole, so it can be restored by hand.
4. Its Drive files that no part or BOM uses any more go to Drive's trash (30 days); files that moved to the twin stay. Files are found by ID and the sorted folders by catalog number, which the two records share, so nothing on Drive moves or is renamed.

Reply `200 { dryRun, merge: [{ collection, oldId, newId, name, catalogNumber, fills: { field: value }, workOrders: [{ id, name, deleted, fields }], filesToTrash }], stillLinked, ambiguous, conflicts }`. With `apply`, also `merged: [{ collection, oldId, newId, filled, workOrders, filesTrashed }]` and `refused: [{ collection, oldId, reason }]`; a partial success is still `200`. Running it again changes nothing. `apply` that isn't a boolean, or a bad `ids`, is `400`.

### `GET /api/admin/revisions`

`{ items: [{ event, part: { id, name, catalogNumber, revisionNow }, openWorkOrders: [{ id, serialNumber?, name, status, method }] }], next }`
- **`event`:** a `part.revision` event, newest first, paged like `/events`.
- **`openWorkOrders`:** the work orders open now (not 100% finished, as in `#/production`) that contain the part, with its status and method in each, whatever that status is.

### The audit log: `GET /api/admin/audit`

Every write to the data, by anyone, is recorded in an `audit` collection (approved by the user). It's capped at the last 50,000 entries, at most 50 MB. Recording happens in the background and never delays or fails the write.

An entry is `{ id, at, who, via, requestId, action, collection, recordId, recordName, changes: [{ field, before, after }] }`:
- **`via`:** `"website"` (signed in), `"extension"`, `"extension or script (no Origin)"`, `"admin-secret"`, `"script"`, or `"server (cleanup after a publish)"`.
- **`action`:** `"create"`, `"update"` or `"delete"` (a delete's `before` is the whole record), or an admin run: `"repair"`, `"init"`.
- **`collection`:** `"part"`, `"bom"`, `"workOrder"`, `"driveFile"` or `"system"`.
- **`changes`:** only the fields that changed. Values longer than 300 characters are cut. `updatedAt`, `createdAt`, `updatedBy`, `filesModelVersion` and `stlUnits` aren't compared.
- **Drive file IDs:** a change in `avatarID`, `driveFileId`, `stlLink` or `parasolidLink` becomes one line, `{ field: "files", after: "re-exported (stl, image)" }`, without the IDs.
- **Lists:** a BOM's `parts` and `subAssemblies` show as `{ removed }` → `{ added, quantity: ["id: 2 → 3"] }`. A work order's lines show as `parts[<partID>].<field>`.
- **What's skipped:** a save that changes nothing (a publish re-saves every item, but only real changes are recorded), and reads.

The route returns `{ entries, next }`, newest first. `limit` is 1-500 (default 100), and `before=<next>` gets the next page. The filters are exact matches: `who`, `recordId` and `collection`. With `grouped=1` it returns `{ groups, next }`, where each group is either `{ kind: "entry", entry }` or `{ kind: "publish", who, from, to, count, entries }`. A publish group is consecutive extension entries by the same person, less than 2 minutes apart; a group may continue on the next page.

### `GET /api/admin/stale`

`[{ workOrder: { id, serialNumber?, name, owner, bomID, createdAt }, open, snapshot, parts: [{ partID, name?, change, revisionAtCreation?, revisionNow?, quantityAtCreation?, quantityNow? }] }]`, listing only work orders with at least one change.

- **`snapshot: true`:** created after snapshots existed, so they're compared exactly with the live BOM. `change` is one of:
  - `revision`: the part's revision went up;
  - `quantity`: its total quantity changed;
  - `added`: the part is new in the BOM;
  - `removed`: the part is no longer in the BOM.
- **`snapshot: false`:** older orders, compared only approximately. `change: "edited"` means the part was saved after the order was created; the page shows it greyed as "maybe changed".
- **`open`:** the same rule as `#/production`.

### `GET /api/admin/files`

Lists the whole Drive once, at about one request per 1000 files, and reuses the result for 10 minutes; `?refresh=1` lists it again.

```json
{ "generatedAt": "...", "totals": { "files": 3, "bytes": 14020000 },
  "types": [{ "type": "STL", "folderId": "...", "files": 2, "bytes": 14000000, "folders": [{ "path": "2714-0000/2714-1000", "files": 2, "bytes": 14000000 }] }],
  "largest": [{ "fileId": "...", "name": "old.stl", "bytes": 9000000, "type": "STL", "path": "2714-0000/2714-1000", "usedBy": { "kind": "part", "id": "...", "name": "..." } }],
  "unused": [{ "fileId": "...", "name": "old.stl", "bytes": 9000000, "type": "STL", "path": "...", "modifiedTime": "..." }],
  "missing": [{ "kind": "part", "id": "...", "name": "...", "field": "parasolidLink", "reason": "file not found or in trash" }] }
```

- **Scope:** only files under the three type folders count.
- **`largest`:** the top 50 files.
- **`unused`:** files no part or BOM points at.
- **`missing`:** links to files that are gone or trashed (`reason: "file not found or in trash"`), and parts with `wantStl` or `wantParasolid` but no link (`reason: "no link"`).

### `GET /api/admin/production`

`{ orders: [...], totals: { open, blockedOrders, byStatus, byMethodOpen, byOwner } }`

Each order is `{ id, name, owner, createdAt, updatedAt, bomID, madeParts, finishedParts, progress, percent, open, blocked: { toBuy, noMaterial }, byStatus, purchased }`, or `{ ..., error }` when its tree can't be built. Lines are counted exactly as in `GET /db/workOrder/summary`.
- **`progress`** and **`percent`:** over all lines, made and bought, except Untracked ones; the same as on the summary.
- **`open`:** not 100% finished by `progress`, which is also the rule `#/revisions` and `#/stale` use.
- **`blocked`:** bought lines still to buy, and unfinished made lines whose part has no material.

`totals` covers the open orders:
- **`byStatus` and `byMethodOpen`:** their unfinished made lines, by status and by method (the queue per process).
- **`byOwner`:** the open orders per owner.

### `GET /api/admin/status`

```json
{
  "version": "5.3.0", "startedAt": "...", "uptimeSeconds": 3600,
  "database": { "connected": true },
  "drive": { "connected": true, "user": "...", "checkedAt": "..." },
  "organizeJobs": [ /* the last 10 Drive sort runs, as in GET /api/drive/organize */ ],
  "lockouts": [{ "ip": "...", "wrongTries": 3, "lastAt": "...", "lockedUntil": "..." }],
  "requests": { "since": "...", "total": 1234, "window": 1000,
                "routes": [{ "route": "GET /api/db/part/id/:id", "count": 40, "errors": 0, "p50": 12.5, "p95": 80.1, "maxMs": 300.2 }] },
  "imageCache": { "images": 12, "bytes": 1048576, "maxBytes": 67108864 },
  "extensionSignIn": "optional",
  "unsignedWrites": { "days": 7, "total": 6, "refused": 0, "lastAt": "...",
                      "bySource": [{ "source": "Chrome extension", "count": 6, "lastAt": "..." }],
                      "byWho": [{ "who": "Noa", "source": "Chrome extension", "count": 6, "lastAt": "..." }],
                      "byRoute": [{ "route": "POST /db/part/id", "count": 5, "lastAt": "..." }] }
}
```

- **`drive`** is checked at most once a minute.
- **`lockouts`** lists the IPs with wrong admin secrets in the current 15 minutes. `lockedUntil` is there only when the IP is locked.
- **`requests`** covers the last 1000 requests. `errors` counts 5xx replies. Routes are the request path with IDs shown as `:id`, slowest `p95` first.
- **`extensionSignIn`** is `EXTENSION_SIGNIN`: `"optional"` or `"required"`.
- **`proxyCheck`** `{ trustProxyHops, ip, ipIsPrivate, forwardedFor }`: the caller's own request as the server saw it, to check `trust proxy` (see Admin secret). `ip` must be the caller's public IP, and `ipIsPrivate` `false`.
- **`unsignedWrites`** counts the extension's writes made without signing in, over the last 7 days (today included). It's `null` if the database couldn't be read.
  - `source`: `Chrome extension`, `Firefox extension`, or `no Origin (Chrome|Firefox|other browser)`.
  - `who`: the `X-Updated-By` name the old extension sent (`""` if none). It shows who still has to update. `byWho` has one row per name and `source`, so a name that used two browsers has two rows.
  - `route`: the method and the first path segments, IDs as `:id`.
  - `refused`: the attempts refused in `required` mode. They are counted by day and source only, under the route `POST|DELETE an extension route` and no name (security review H2b), so a caller can't make new rows with its own name or path.
  - At most 200 kinds of rows are kept per 30 s; writes of further new kinds are only logged as not counted.
  - They're saved in MongoDB (`unsignedwrites`, rows expire 35 days after their last write), so restarts and sleep don't reset them. New writes show within 30 s.
- **Memory:** everything else here is kept in memory, and a restart starts it over.

## Parts: `/api/db/part`

| Route | Body | Reply |
|---|---|---|
| `GET /all` | | Every part, by `id`. See [Lists](#lists) for paging. |
| `POST /ids` | `{ ids: string[] }` (at most 500) | The parts that exist, in any order. Never creates any. |
| `POST /usedIn` | `{ ids: string[] }` (at most 500, each 1-200 characters) | **Signed in.** Read-only: the BOMs whose own parts list has each part (not counting sub-assemblies), for the extension's Part Studio "Publish to BOM" cards. `{ [partId]: [{ id, name, catalogNumber }] }`, sorted by name; every asked ID is a key, with `[]` when no BOM lists it. One query on the `parts.partID` index. Bad `ids`: `400`. Not counted as a write. |
| `GET /orphans` | | Read-only: the parts no BOM and no work order uses (the ones `POST /orphans/delete` would take; a part a work order's line or CNC group still points at is left out), newest first, as full part records plus `filesToTrash`: how many of the part's Drive files no other part or BOM points at. For the website's `/orphans` page. A part is **in use** when a BOM lists it in its `parts`, or when it is the part record of a bought assembly (part type Standard or Purchased, or still carrying the old hand tick `markedStandard`, so #44's change makes nothing deletable). A Regular, unticked assembly's leftover part record is not in use. |
| `POST /orphans/delete` | `{ ids: string[] }` (1-200) | **Admin** (the `x-admin-secret` header as well, like the Drive sort; a missing or wrong one gets `404`). Deletes those parts if no BOM and no work order uses them, re-checking each one right before deleting it. A part that a work order's line or CNC group still points at (hidden work orders too) is refused with `"is used by work order …"`, so its stored status isn't left pointing at nothing. The automatic cleanup after a publish uses the same check. Returns `200 { deleted: [{ id, name, catalogNumber, filesTrashed }], refused: [{ id, reason }] }`; a partial success is still `200`. A deleted part's Drive files that no other record points at go to Drive's trash, for 30 days; shared files stay. There's no undo: each delete is one server-log line with who (`X-Updated-By`), the trashed files and the whole record, so it can be restored by hand. |
| `GET /id/:id` | | The part (`onshapeID` and `onshapeURL` filled in from the id when missing), or `404`. |
| `POST /id/:id` | The part's fields | Creates or updates it: `201` created, `200` updated, with the record. A new part without a usable `name` gets one from `title`, `catalogNumber` or its Onshape part ID. An empty `name` never overwrites a saved one. |
| `DELETE /id/:id` | | `204`, or `404`. Refused with `409 PART_IN_USE` while a BOM lists the part, or while it is the part record of a bought assembly (as for `GET /orphans`). An assembly's leftover part record, once it's Regular and unticked, may go, even if its parent still lists it (the extension deletes it during a publish). Drive files are left alone. Each delete is logged with the whole record. |
| `POST /files/pending` | `{ partIDs, bomID? }` (at most 500) | **Signed in** (#40). The parts' files waiting for a decision: `[{ partID, name, catalogNumber, files }]`, only parts that have some. Checks for changed parts first. With `bomID`, only files in that BOM's scope (as for `/files/states`), so Publish BOM lists only what it can decide. |
| `POST /files/states` | `{ states: { [partID]: "current" \| "old" \| "obsolete" }, bomID? }` (at most 500) | **The extension's session only** (Publish BOM), else `403`. Decides each part's *pending* files (others don't change): `{ files: { [partID]: [file] } }`. Every key must be a part with pending files (with `bomID`: on that BOM's work orders, or a drawing of a part in it); otherwise `400 { code: "NOTHING_PENDING", partIDs }` and nothing changes. Drawings are never obsolete (they're updated later): `"obsolete"` makes the part's drawings `old` and its G-code and pictures `obsolete`; for a part whose pending files (in scope) are all drawings it's `400 { code: "DRAWING_CANT_BE_OBSOLETE", partIDs }` and nothing changes (choose `current` or `old`). With `bomID`, only those files are decided; another BOM's wait for its own Publish BOM. One audit entry and `part.filesDecided` event per part. Obsolete ones go to Drive's trash. |
| `POST /drawings/exports` | `{ partIDs }` (at most 500) | **Signed in.** `{ [partID]: microversion }`: the drawing tab version each part's drawing was last exported from (parts with none, or only hand-uploaded ones, are left out). |
| `POST /drawing?partID=&eid=&mv=&tabName=` | The PDF (`application/octet-stream`) | **The extension's session only.** Saves the part's drawing exported from Onshape (`eid` the drawing tab, `mv` its microversion, both 24 hex). The document comes from the part record (`400 PART_HAS_NO_DOCUMENT` without one) and the link is built here. The same tab and microversion as a saved drawing: `200 { unchanged: true }`, nothing saved. Otherwise `201` with the file; the part's earlier drawings become *pending*. |
| `GET /d/:documentID/wvmT/:wvmType/wvmI/:wvmID/e/:elementID/p/:partID` | | The part with this Onshape identity, or `404`. Read-only. |
| `DELETE` (same path) | | **Turned off:** `405`. |

### A part's revision

`revision` is a whole number that only the server sets; a `revision` in a request body is ignored. On every part save (from Publish or from the website):
- **A new made part** starts at `1`.
- **Only geometry counts.** A revision changes only when a change would make the G-code made for the part invalid. Name, catalog number, description, material, engineer, comments, vendor, price, mass, size and the STL/Parasolid ticks never bump it.
- **`geometryHash`** is how geometry is followed. The extension sends it on a made part's save: a hash of the part's mass properties (volume, centroid, inertia), which changes only when that part's own geometry changes. It's text of at most 200 characters (else `400`); a blank value is ignored and the stored hash kept.
- **A save whose `geometryHash` differs from the stored one** adds 1. It's compared only when both exist (as exact text), so the first save with a hash, or a save from an older extension without one, keeps the number.
- **Any other save** keeps the number.
- **Bought parts** (part type Standard or Purchased, see [Part type](#part-type-parttype)) have **no** `revision`; the field is absent. A part that becomes Regular starts again at `1`.
- **A part saved before revisions existed** counts as `1` (`2` if that save changed it). A one-time run sets every other made part to `1`.

The rules live in `server/controllers/parts/partRevision.ts` (`COUNTED_FIELDS`).

**`revisionAt`** is when the revision was last set or raised: the first `1`, an older record's `1` or `2`, and every bump. It's cleared with the revision when a part becomes bought. Like `revision`, only the server sets it; a body's value is ignored. It comes with every part read, and the work-order summary's lines carry it as `partRevisionAt`. It isn't in the audit log (the revision change is).

**Dating older parts** is an admin route, `POST /api/db/part/revisions/dates`. With `{}` it's a dry run; with `{ "apply": true }` it writes. Every made part that has a whole-number revision and no `revisionAt` gets one, from the first of these that exists: the latest `part.revision` event for it (the events keep only the last 5000), the latest audit entry that changed its revision, or its `createdAt` (revision 1 = its first save). Parts that already have a date keep it, `updatedAt` isn't touched, and running it again changes nothing. Reply: `{ dryRun, total, standard, noRevision, alreadyDated, toDate, fromEvent, fromAudit, fromCreatedAt, noDate, raisedFromCreatedAt, samples: { fromCreatedAt: [{ id, name, revision }] }, updated? }`. `raisedFromCreatedAt` counts parts above revision 1 dated from `createdAt` (no record of the bump left), so their date is earlier than the real change. The real run writes one log line and an audit entry.

**The one-time start** is an admin route, `POST /api/db/part/revisions/init` with body `{ "dryRun": true }` or `{}`. It needs `x-admin-secret` as well, like the Drive sort, and answers `404` without it. It gives every made part without a whole-number revision `1`, overwriting old manual values, and removes the revision from standard parts. Parts that already have a number keep it, so running it again changes nothing.

The reply is `{ dryRun, total, standard, alreadyNumbered, setTo1, standardCleared, overwrittenCount, overwritten: [{ id, name, old }], updated? }`. `overwritten` lists up to 500 entries; `updated` holds the real run's counts. The real run writes one log line. Run the dry run first.

### Part type (`partType`)

Every part and BOM has a type (#44), the extension's picklist that replaced the "Standard" tick: `"regular"` (made by the team, the default), `"standard"` (Onshape Standard Content and "-Mirrored" copies of bought items, set by the extension) or `"purchased"` (picked by hand). Standard and Purchased are both **bought**: exempt from the catalog-number rules (no `catalogKey`), no `revision`, listed in work orders as bought lines (Untracked / To buy / Finished), and a bought sub-assembly's contents aren't looked into. The rule is shared: `shared/util/parts/partType.ts` (`partTypeOf`, `isBoughtType`).

- **On a save** (`POST /api/db/part/id/:id`, `POST /api/db/bom/id/:id` and the BOM Onshape-key save): `partType` may be sent; anything but the three values is `400 { code: "BAD_PART_TYPE", fields: ["partType"] }`. Not sent: the stored type stays. The resolved type is stored on every save, so every exemption reads a stored, checked value, never `isStandardContent`, `markedStandard` or `vendor` from the request.
- **Records saved before the field existed** have none until their next save; they read as Standard when they are Onshape Standard Content (`isStandardContent` without `markedStandard`), as Purchased when they carry the old hand tick (`markedStandard`, still stored, saved with `isStandardContent` too; the user, 2026-12-21), else Regular. A vendor alone doesn't make anything bought. A mirror auto-tick is stored like a hand tick, so it reads as Purchased until the extension saves its type (Standard).
- **Changing the type** needs a signed-in session: an unsigned save that would change it is `403 { code: "PART_TYPE_NEEDS_SIGN_IN" }`. Each change is an event, `part.type` or `bom.type` (`details: { from, to }`, with `who` and `actedVia` like every event), besides the save's audit entry.
- **The website** can't set it: website sessions may change only a part's comments and price, and may not save BOMs (`400 NOT_EDITABLE_ON_WEBSITE`). The read-only `POST /ids` lookups stay open.

## BOMs (assemblies): `/api/db/bom`

| Route | Body | Reply |
|---|---|---|
| `GET /all` | | Every BOM, by `id`. See [Lists](#lists). |
| `POST /ids` | `{ ids: string[] }` (at most 500) | The BOMs that exist. |
| `GET /tree/:id` | | The whole tree in one request (below). |
| `GET /publishedElsewhere?documentID=&elementID=&wvmType=&wvmID=` | | Read-only: whether this Onshape assembly is already saved from another workspace or version, in which case saving it from this one is refused with `ASSEMBLY_PUBLISHED_ELSEWHERE`. Returns `{ elsewhere: false }` or `{ elsewhere: true, bom: { id, name, catalogNumber, onshapeURL, onshapeID: { documentID, wvmType, wvmID, elementID } } }`. Missing or malformed parameters give `400`. |
| `GET /usedIn/:id` | | The BOMs that use this one as a sub-assembly, by name: `[{ id, name, catalogNumber, quantity, driveFileId, avatarID, imageUrl, thumbnailURL }]`. `quantity` is how many of it each one lists; the image fields appear only when set. An empty list when nothing uses it. |
| `GET /id/:id` | | The BOM, or `404`. |
| `POST /id/:id` | The BOM's fields | Creates or updates it: `201` or `200`, with the record. Refused with `409` when its folder name would clash (below). The extension's publish only: a website session gets `400 NOT_EDITABLE_ON_WEBSITE`. `partType`: see [Part type](#part-type-parttype). **`published: true`** in the body (not stored) marks the save as the panel's publish: the server sets `publishedAt` to now, only when the save comes from the extension (an extension session, or unsigned from the extension's `Origin`). Any other save leaves `publishedAt` as it is, and a `publishedAt` in the body is ignored. It comes back with the BOM on every read; BOMs not published since server 6.14 have none. Not in the audit log. |
| `DELETE /id/:id` | | **Turned off:** `405` "Deleting BOMs is turned off". |
| `GET /d/:documentID/wvmT/:wvmType/wvmI/:wvmID/e/:elementID/b/:bomID` | | The BOM with this Onshape identity, or `404`. |
| `POST` (same path) | The BOM's fields | Creates or updates it; `onshapeID` is taken from the path. |
| `DELETE` (same path) | | **Turned off:** `405`. |

### Saving a BOM: clashes (`409`)

In the sorted Drive folders, every assembly has its own folder, named by its catalog number (or its name). So saving a BOM is refused with `409`, and nothing is saved, when:

| `code` | When | Extra fields |
|---|---|---|
| `ASSEMBLY_PUBLISHED_ELSEWHERE` | The same Onshape assembly (document + element) is already saved from another workspace or version. Its BOM is kept for one workspace only. | `publishedFrom: { documentID, wvmType, wvmID, elementID, onshapeURL }` |
| `CATALOG_NUMBER_TAKEN` | Another assembly has this catalog number. | `fields: ["catalogNumber"]` |
| `ASSEMBLY_NAME_TAKEN` | It has no catalog number, and another sub-assembly of the same parent has no catalog number and the same name. | `fields: ["name", "catalogNumber"]` |

Each reply also has `conflictsWith: { id, name }` (the other record; for `CATALOG_NUMBER_TAKEN` also its `catalogNumber`, as the part route's reply) and a `message` to show as is. For example: "Catalog number 2714-1000 is already used by another assembly, "Arm". Give this assembly its own catalog number in Onshape, then publish again. Nothing was saved." Saving the same record again is fine, and so is a record of the same Onshape assembly and workspace (if its BOM table ID changed).

A BOM lists its parts as `parts: [{ partID, quantity }]` and its sub-assemblies as `subAssemblies: [{ bomID, quantity }]`.

### `GET /api/db/bom/tree/:id`

```json
{
  "rootID": "...",
  "boms": [ /* the root and every sub-assembly at any depth, as records */ ],
  "parts": [ /* every part those BOMs list, as records */ ],
  "missing": { "boms": ["ids listed but not saved"], "parts": ["..."] },
  "truncated": false
}
```

The server makes one query per level, then one for all the parts. A sub-assembly that appears twice (shared, or in a cycle) is fetched once. `truncated` is `true` when the tree goes more than 10 levels below the root or past 2000 BOMs; anything beyond that is left out. If the root is missing, the reply is `404`. The records are the same as those `POST /ids` returns.

## Work orders: `/api/db/workOrder`

| Route | Body | Reply |
|---|---|---|
| `GET /all` | | Every work order, oldest first. `?bomID=` keeps only the work orders of that assembly (also with paging). See [Lists](#lists). |
| `GET /summary` | | Every work order with its progress (below). |
| `GET /id/:id` | | The work order, or `404`. |
| `GET /serial/:serial` | | The work order with this serial number (#50, below), or `404`. `serial` must be 1-9 digits, else `400 BAD_SERIAL`. Same access as `GET /id/:id`. |
| `POST /id/:id` | The work order's fields | Creates or updates it: `201` or `200`. `parts` is used only on create (deduplicated by `partID`, first wins). On create, the server also stores each part's `revisionAtCreation` and `quantityAtCreation` (its total through the live BOM) for `#/stale`; values the client sends for them are ignored. `cncGroups` is ignored. Both change only through the routes below. Checked (security review L15), see below. A new work order gets its `serialNumber` (below); until the existing ones are numbered, creating one is `503 SERIALS_NOT_READY`. |
| `POST /id/:id/part` | `{ partID, changes: { field: value } }` | Changes one part of the work order (it is added if missing). Returns that part. Editable fields: `statusCode`, `Priority`, `manufacturingMethod`, `productionGCOwner`, `productionMakingOwner`, `comments`, `links`, `approxArrivalDate`, `quantityMade`. Checked (security review L14), see below. |
| `POST /id/:id/cncGroup` | `{ groupID?, partIDs?, links? }` | Creates, changes or dissolves a CNC group (parts cut together that share one G-code link). Returns `{ groupID, cncGroups }`. |
| `DELETE /id/:id` | | Soft delete (see Deleting a work order below): `202 { id, deletion }`, or `404`. |

Codes on these `400` replies, so clients can word them themselves (other refusals have the generic `BAD_REQUEST`; show their `message`):

- **`TEXT_TOO_LONG`**, with `max` (the limit in characters): a text field is too long. On the part route and on `POST /id/:id`, `fields` names the field (`["parts"]` for a new work order's line, whose `message` starts "Line <partID>:"); on the CNC-group route it's `["links"]`.
- **`LINES_NOT_IN_BOM`**, with `partIDs` (the unknown IDs, at most 50; the `message` names 5): lines that aren't in the work order's BOM, on create (`fields: ["parts"]`) and on the CNC-group route (`fields: ["partIDs"]`).

What the part route accepts (security review L14). Anything else answers `400 { message, fields: [field] }` and saves nothing:

- **`statusCode`, `Priority`, `manufacturingMethod`:** text from the website's lists (`shared/util/workOrders/workOrderOptions.ts`; a status from the made or the bought list), or `""` (cleared).
- **`productionGCOwner`, `productionMakingOwner`, `comments`, `links`, `approxArrivalDate`:** text (or `null`), up to 4000 characters.
- **A value equal to the stored one is always accepted**, so an old work order's value from before the current lists (such as a numeric status) still saves when the website sends it back with another edit.

What creating or saving a work order (`POST /id/:id`) accepts (security review L15). Anything else answers `400 { message, fields: [field] }` and saves nothing:

- **Its own fields:** `name`, `workOrderOwner`, `bomID` and `avatarID` are text (or `null`) up to 200 characters; `description` and `comments` up to 4000.
- **`parts`, on create only:** a list of lines, each an object whose `partID` (1-200 characters) is a line of the work order's live BOM (as the website's form sends: sub-assemblies included, a bought sub-assembly by its BOM id). So lines need a `bomID`. Each line's fields pass the part route's checks above, with two of the form's values taken as they are: `statusCode` `0` (shown as "In Planning"), and a `manufacturingMethod` that isn't on the list, which is dropped (the line gets the default) rather than refusing the work order. Each line is stored with only its `partID` and the part route's editable fields; the server sets `createdAt`, `updatedAt`, `updatedBy` and the creation snapshot, so anything else a line carries is dropped. A save of an existing work order ignores `parts`, as before.

How the CNC-group route behaves:

- **No `groupID`:** a new group. It needs at least 2 `partIDs`, and the server makes its ID.
- **`partIDs`:** the group's parts (at most 500, each up to 200 characters). A part leaves any other group it was in. A group left with fewer than 2 parts is removed, so `[]` dissolves it. A part that the work order's `parts` doesn't list yet is added to it.
- **Checks (security review L14):** each part must be listed in the work order's `parts` or be a line of its live BOM (sub-assemblies included); otherwise `400`, naming them. When parts join a group, the whole group must pass the website's CNC rule (`cncMergeCheck` in `shared/util/workOrders/cncRules.ts`: all polycarbonate or all aluminum, every size known, a shared side of 10 mm or less, within 0.05 mm); otherwise `400` with the reason. Taking parts out isn't checked, so a group whose parts changed since still shrinks.
- **`links`:** up to 4000 characters. Left out, the links don't change.
- **A `groupID` with no `partIDs`:** changes only the links. If someone else removed the group meanwhile, the reply is `409`.

The whole change is a single atomic update, so people merging at the same time don't overwrite each other.

### Serial numbers (#50)

Every work order has a `serialNumber`, from 1000 up, so people can name it ("work order 1042"). It comes back in every work-order reply, including `GET /all` and `GET /summary`.
- **Only the server gives them out.** A new work order takes the next number in the same write that creates it (an atomic counter, `counters` collection; a unique index on `serialNumber` backs it, and a clash moves the counter past the highest stored number and tries again). A `serialNumber` in a request body is ignored. A number never changes and is never given out twice; numbers may skip (e.g. two saves creating the same work order at the same moment).
- **The existing work orders** are numbered once by the admin: `POST /api/admin/workorders/serials` (below). Until a real run has finished, and while one runs, creating a work order answers `503 { code: "SERIALS_NOT_READY" }`, so no new work order takes a number before the older ones. A database with no work order missing a number (new, or after the run) is ready by itself. Older work orders show no `serialNumber` until then.
- Rules: `server/services/records/workOrderSerials.ts`.

### Deleting a work order

Security review M4, the user's design: a member's Delete only asks the admin; nothing is lost by mistake.

- **`deletion`** on a work order (absent on normal ones): `{ state: "pending" | "deleted", requestedAt, requestedBy, decidedAt?, decidedBy?, purgeAt? }`, dates as ISO text. It's server-owned: a save's body can't set or clear it.
- **A member's `DELETE /id/:id`:** `state: "pending"`, `202 { id, deletion }`. The order is hidden at once and waits for the admin. Again: the same `202`, nothing changes.
- **The admin's `DELETE /id/:id`** (signed in as the admin): straight to `state: "deleted"`, with `purgeAt` 30 days later.
- **Hidden** (any `deletion`): left out of `GET /all` (also `?bomID=` and paged), `/summary`, `/api/admin/production`, `/stale`, `/revisions` and the open work orders in `/events`. `GET /id/:id` still returns it, with `deletion`, so the page can say so. Writes to it (`POST /id/:id`, `/part`, `/cncGroup`) answer `409 { code: "WORK_ORDER_DELETED", message, deletion }`.
- **Admin (`#/deletes`):**
  - `GET /api/admin/deletes?state=pending|deleted` (default `pending`): `{ items }`, newest request first. Each item is a `/summary` item (`id`, `name`, `owner`, progress... or `error`) plus `deletion`.
  - `POST /api/admin/deletes/:id/accept`: pending → `deleted`, `purgeAt` 30 days later: `200 { id, deletion }`. Already deleted: the same `200`, unchanged. Otherwise `404`.
  - `POST /api/admin/deletes/:id/deny`: removes `deletion`, so the order is back (a pending one is kept; a deleted one is restored before its purge): `200 { id, restored: true }`, or `404`.
  - `GET /api/admin/status` has `pendingDeletes`.
- **Purge:** MongoDB removes a deleted order at `purgeAt` by itself (a TTL index on `deletion.purgeAt`); that isn't logged when it happens, but the accept's entries say when.
- **Audit and events:** audit actions `deleteRequest` (with the whole order, as a delete always had), `deleteAccept`, `deleteDeny` and `restore` (deny on a deleted order); events `workOrder.deleteRequest`, `.deleteAccept`, `.deleteDeny`, `.restore` for `#/activity`. The admin's own Delete writes `deleteRequest` and `deleteAccept`.

### Work-order files and drawings (#40)

G-code and pictures belong to a work-order line; drawings (PDF) belong to the part and show on every work order that has it. They're kept in two Drive roots, never sent to Drive by the client: G-code and pictures under the CNC files folder (`GOOGLE_DRIVE_CNC_FOLDER_ID`), drawings under the Drawings folder (`GOOGLE_DRIVE_DRAWINGS_FOLDER_ID`). Without a root, only that kind's uploads answer `503 FILES_NOT_CONFIGURED`.

| Route | Body | Reply |
|---|---|---|
| `POST /id/:id/files?partID=&kind=gcode\|picture\|drawing&label=[&replaces=&replacedAs=old\|obsolete]` | The file (`application/octet-stream` only, else `415`; at most 20 MB, else `413 FILE_TOO_BIG`) | **Signed in** (a name-pending session: `401 NAME_REQUIRED`). `201` with the file. |
| `GET /id/:id/files` | | **Signed in.** `{ files, drawings }`: the work order's files and its parts' drawings; obsolete (trashed) ones are left out. `404` for a deleted work order. |
| `GET /files/:fileId/content` | | **Signed in.** The file, through this server only: G-code as `text/plain; charset=utf-8`, drawings as `application/pdf`, both as attachments; pictures (PNG, JPEG, WebP) inline. Always `nosniff`, `Content-Security-Policy: sandbox; default-src 'none'` and `Cache-Control: private, no-cache` (with an ETag), so an obsolete file can't open from the browser's cache. `404 FILE_REMOVED` once the file is obsolete. |
| `POST /id/:id/files/:fileId/process` | | **Signed in** (#59). No body. Runs a line's G-code through the team's processor (the GCodeProcessor tool: removes N numbers and renumbers, drops G28, splits `G80 Z`, Z999 setup-change stops, G92/M00 stops at each tool change; tool table in `services/gcode/processGcode.ts`) and saves the result as the line's new version: `201` with the new file (as in an upload's answer, with `processedFrom: <old id>`); the old one becomes `old` with `replacedBy`, like an upload with `replacedAs=old`. Never automatic on upload. Only a `current` or `pending` G-code file of this work order whose part is still a line. Errors (nothing changes): `400 NOT_GCODE` / `PART_NOT_IN_WORK_ORDER` / `NOT_A_MADE_PART`, `404 FILE_NOT_FOUND` / `FILE_REMOVED`, `409 FILE_NOT_CURRENT`, `409 ALREADY_PROCESSED` (made by Process, or the text already has the processor's `(reset G92 offsets)` line), `409 FILE_CHANGED` (replaced meanwhile), `422 PROCESS_FAILED` (`message` is the processor's own text, safe to show; a quoted line is cut to 120 characters; also for files over 5 MB or 200,000 lines, or a result over 20 MB, checked as it's built), `429 TOO_MANY_UPLOADS` / `503 UPLOADS_BUSY` (counts as an upload), `502 DRIVE_FAILED`. |

- **Upload checks, before anything reaches Drive:** the part is a line of the work order (`400 PART_NOT_IN_WORK_ORDER`) and a made part (`400 NOT_A_MADE_PART`); the work order isn't hidden (`409`); at most 20 open files per line (per part for drawings; `409 TOO_MANY_FILES`); 60 uploads an hour per person (`429 TOO_MANY_UPLOADS`), 3 at once on the server (`503 UPLOADS_BUSY`). Then the type comes from the bytes (`400 BAD_FILE_TYPE`): PNG/JPEG/WebP magic, G-code as UTF-8 text that isn't HTML or XML, PDF for drawings.
- **From the server, never the request:** the revision and geometry snapshot (from the stored part), the state, who uploaded it, the Drive name `<Catalog No.>-<gcode | picture | drawing> v<revision> <Up to date | Needs a decision | Old>[ (n)].<ext>` (also the download's file name, from the state now). Each file also carries `seq`, the number in that name (1 for the first of a line's kind, shown as " (n)" from 2), so a line's G-code and picture with the same `seq` pair up as they sit in the folder. A hand-uploaded drawing has no Onshape link; only the extension's export sets one (`POST /api/db/part/drawing`).
- **States:** `current`, `pending`, `old`, `obsolete`. When the part changes (geometry, revision) or leaves the work order's BOM, or a newer drawing is exported, its files become `pending` (`pendingReason`): never old or obsolete by themselves. A person decides: Publish BOM (`POST /api/db/part/files/states`), or `replaces` on an upload (same line and kind, current or pending; `replacedAs` defaults to `old`; a drawing's can't be `obsolete`: `400 DRAWING_CANT_BE_OBSOLETE`). Drawings are only ever `current`, `pending` or `old`.
- **Drive:** each root has the same assembly folder tree as the images. A current file sits in its part's assembly folder (a part's G-code and picture side by side); an old one moves into that folder's `archive`. An obsolete one goes to Drive's trash (never deleted for good; the server never calls a permanent delete): the record is written first (`state`, `trashedAt`, `trashedBy`), so downloads stop at once, then Drive is told, retried if it fails. From then on it's gone from the app (the user's rule): no list shows it, its download is `404 FILE_REMOVED`, and there's no restore (only by hand in Drive's trash, which Drive empties after 30 days). Its record and audit stay. Each trash is audited, with a `productionFile.trash` event. `seq` keeps counting obsolete files, so a later file never takes a trashed one's Drive name.
- **Drawing previews:** when a drawing is saved (the extension's export or a hand upload), the server draws its first page as a PNG (long side 1600 px), after the reply, one drawing at a time, one try. The drawing's file then carries `previewId`; show it through `GET /files/:previewId/content`, which answers like a picture (`image/png`, inline, the same headers), only while the drawing is there (else `404`). The site never opens the PDF in the page. A drawing without a preview (still rendering, refused, failed) has no `previewId`; the upload never fails because of it. The preview is the server's own record (kind `preview`, never a client's kind): it sits next to its drawing in the Drawings tree as `<drawing's name> (preview).png`, moves and is renamed with it (the archive too), and is never listed, counted, numbered (`seq`) or decided on its own; the admin's trash answers `400 PREVIEW_FOLLOWS_DRAWING`.
  - Rendering (`server/services/productionFiles/preview/`): a child process (pdfjs-dist with @napi-rs/canvas; no network, no env secrets, no scripting, XFA off, local standard fonts only) under Node's permission model (it may read only its own script and the two packages; no writes, processes or workers), with a 160 MB heap, 12 s then SIGKILL, and on Linux an RSS watchdog (300 MB), `oom_score_adj` 1000 and low CPU priority. Before pdfjs, every stream is checked (`pdfScan.ts`, fail closed): objects are read forwards with a tokenizer (strings, hex strings, comments); escaped names (`#xx`) in a stream dictionary, "stream" without an end of line, an indirect `/Length` that doesn't resolve to one integer landing on `endstream`, and any "stream" keyword outside an object refuse; Flate is inflated with a cap (32 MB a stream, 64 MB in all, object and xref streams and incremental updates included); only Flate, DCT and JPX (or Flate then DCT/JPX), known DecodeParms, uncompressed or DCT inline images; encrypted files and external streams refuse. Then at most 200 pages and a first page of at most 200 inches. The PNG is checked again (magic bytes, at most 5 MB). A failure logs the drawing id and a short reason (never file contents or names).
  - `POST /api/admin/production-files/previews` (**admin secret**): queues a preview for every current, pending or old drawing without one, and answers at once `202 { drawings, withPreview, queued, skipped }` (`skipped`: the queue of 20 was full; run it again). One audit entry per run, counts only.
- **Not done yet:** files stay in the assembly folder they were uploaded to when the tree changes later (a renumbered assembly).

### `GET /api/db/workOrder/summary`

Every work order, oldest first, with its progress counted from its assembly's **live** BOM, the same way the work-order page does:

```json
[{
  "id": "...", "name": "...", "owner": "...", "createdAt": "...", "updatedAt": "...", "bomID": "...",
  "lines": 40, "trackedParts": 35, "madeParts": 28, "finishedParts": 12,
  "madeQty": 90, "finishedQty": 31, "totalQty": 120,
  "byStatus": { "In Planning": 10, "In manufacturing": 6, "Finished Manufacturing": 12 },
  "purchased": { "lines": 9, "toBuy": 4, "finished": 3, "untracked": 2 }
}]
```

- **Lines:** every part, with each quantity multiplied through its sub-assemblies. A bought sub-assembly (marked standard, or with a vendor) is one line.
- **A line's status:** the stored one (old numeric codes become names; the default is "In Planning"). A bought sub-assembly with no stored entry is "Untracked".
- **`trackedParts`:** lines that aren't "Untracked".
- **`madeParts`:** lines the team makes, which the bar divides by. A line is excluded if it's purchased (Standard Content, marked standard, has a vendor, or its method is "Purchased") or "Untracked".
- **`finishedParts`:** made lines whose status is "Finished Manufacturing" or whose priority is "Finished".
- **`*Qty`:** the same counts, as total quantities.
- **`byStatus`:** counts made lines only (the same lines as `madeParts`), by status.
- **`progress`** `{ finished, total, percent }`: over ALL lines, made and bought, as the work-order page counts them. `percent` is 100 when `total` is 0.
  - **A bought line** goes by its bought status, as in `purchased`. Untracked isn't counted. Finished is counted and finished; that includes a line stored as `"Untracked"` with priority `"Finished"`. To buy is counted.
  - **A made line** isn't counted when it's `"Untracked"`. It's finished when its status is `"Finished Manufacturing"` or `"Finished"`, or its priority is `"Finished"`.
- **`purchased`:** the bought lines (purchased, as above), by their bought status:
  - `finished`: status "Finished Manufacturing" or "Finished", or priority "Finished".
  - `untracked`: status "Untracked". A bought sub-assembly with no stored entry is also untracked.
  - `toBuy`: anything else, including "To buy" and a line with no stored entry.

  A line that isn't purchased but is "Untracked" (made outside the team) is in neither `byStatus` nor `purchased`.
- **Errors:** a work order whose tree can't be built (no assembly, a missing assembly, an assembly that contains itself) has `error` with the page's message and no counts.

The whole list costs one query for the work orders, one per BOM level for all of them together, and one for the parts.

## Suppressed parts: `/api/db/suppressed`

Part Studio parts the team marked as helpers in the extension (6.1.1), so its panel shows no errors for them. Shared team-wide, saved in the `suppressedParts` collection (one document per part, `_id` `${documentID}_${elementID}_${partID}`, with `by` and `at`). **Signed in**, both routes.

| Route | Body | Reply |
|---|---|---|
| `GET /?documentID=&elementID=` | | `{ partIDs: string[] }`: the Part Studio's suppressed parts, sorted; `[]` when none. |
| `POST /` | `{ documentID, elementID, partID, suppressed, by? }` | `200 { ok: true }`. `suppressed: true` saves it (again: only `by` and `at` change), `false` removes it (also when it wasn't there). `by` is the Onshape user name (at most 100 characters kept); without it, the signed-in name. Counted as a write. |

`documentID` and `elementID` must be Onshape IDs (24 lowercase hex characters), `partID` 1-300 characters, `suppressed` `true` or `false`, `by` text when sent; otherwise `400` with `fields`.

## Mirror answers: `/api/db/mirror-answers`

The team's answers to the panel's question about mirrored copies of bought parts and kits (panel 6.2): is the mirrored copy the same item as the bought original? Shared team-wide per top assembly (`documentID`, `elementID`, `config`), saved in the `mirrorAnswers` collection (one document per answer, indexed on the assembly). **Signed in**, both routes.

| Route | Body | Reply |
|---|---|---|
| `GET /?documentID=&elementID=&config=` | | `200 { answers: [{ kind, mirrored, original, same, by, at }] }`: the assembly's answers (`at` as ISO text, `by` `""` when unknown), sorted by `kind`, `original`, `mirrored`; `[]` when none. A missing `config` counts as `""`. |
| `POST /` | `{ documentID, elementID, config, kind, mirrored, original, same, by? }` | `200 { ok: true }`. `same: true` or `false` saves the answer for (assembly, `kind`, `mirrored`, `original`), replacing an earlier one; `same: null` removes it (also when it wasn't there). `by` is the Onshape user name (at most 100 characters kept); without it, the signed-in name. On the team's shared account `by` is the picked member's name, with `actedVia`. Counted as a write. |

Checks, else `400` with `fields`:

- `documentID`, `elementID`: Onshape IDs (24 lowercase hex characters).
- `config`: `""` or `"_c"` and 8 lowercase hex characters.
- `kind`: `"part"` or `"kit"`.
- `mirrored`, `original`: 1-2000 characters of `A-Z a-z 0-9 _ / , : . -`. A part's key is `docId/elemId/partId[_cXXXXXXXX]`; a kit's `mirrored` is its part keys, sorted and joined by `,`.
- `same`: `true`, `false` or `null`; `by`: text when sent.

## Lists

`GET /api/db/part/all`, `/bom/all` and `/workOrder/all`:

- **No parameters:** every record, as an array.
- **With any of `limit`, `after`, `q`:** one page, as `{ items, next }`, ordered by `id`:
  - `limit`: 1-500, default 100.
  - `after`: the previous page's `next`.
  - `q`: text that one of these fields contains, in any case. Parts: `name`, `catalogNumber`, `description`, `vendor`, `id`. BOMs: `name`, `catalogNumber`, `projectCatalogNumber`, `description`, `id`. Work orders: `name`, `description`, `workOrderOwner`, `id`.
  - `next` is `null` on the last page.
- **Work orders only:** `?bomID=<assembly id>` keeps just that assembly's work orders, with or without paging.

## Google Drive: `/api/drive`

| Route | Body | Reply |
|---|---|---|
| `GET /file/id/:fileID` | | The file's content. **Public.** Only files in the three team folders are served; anything else is `404`. A malformed ID is `400`. Images keep their type; anything else is sent as `application/octet-stream`. **Caching:** a Drive file's content never changes, because a re-export uploads a new file with a new ID. So images are sent with `Cache-Control: private, max-age=31536000, immutable` and the browser keeps them; other files get one day. The server also keeps recent images in memory (64 MB in all, at most 3 MB each, least recently used first out), so after the first view they don't wait for Drive. Simultaneous requests for one image share one download, and `X-Cache: hit\|miss` says which happened. A deleted file is dropped from the cache. `GET /api/admin/status` shows the cache's fill (`imageCache`). **STL and Parasolid are public too** (anyone with a file's ID can download it), as before. They aren't cached, so each one is a whole Drive download: per IP, at most 1,000 such files and 1 GB a day, refilled over the day (security review M2). A 300-part BOM's STL and Parasolid files are a few hundred MB at most. Over it: `429` with `Retry-After`, checked before asking Drive for the content. Images aren't counted. **Unknown IDs (security review M2):** the "is it a team file" answers are cached apart: up to 5,000 team files, and up to 1,000 "not a team file" answers for 10 minutes each, so made-up IDs can't push real files out. An ID the server doesn't already know costs Drive requests, so each IP may look up 120 that turn out not to exist, refilled one every 5 seconds; past that, unknown IDs answer `429` with `Retry-After` (without asking Drive), while known files are still served. |
| `POST /file/name/:fileName/mime/:mimeType` | The raw file, up to 20 MB | Uploads it to the image, STL or Parasolid folder, chosen by type, and returns `201` with the Drive file. Only `png`, `jpg`/`jpeg` and `webp` images, `stl`, and `x_t`/`x_b` files are accepted, with a MIME type that fits the extension (CAD files may also be `application/octet-stream`). Anything else is `415`. Too large is `413`: images (thumbnails) up to 5 MB, STL and Parasolid up to 20 MB. **Limits (security review H5):** the bytes uploaded per IP have a budget of 2 GB, refilled 2 GB a day (over it: `429` with `Retry-After`; counted from the bytes actually read). At most 3 uploads per IP (8 on the server) are read at once: more wait their turn before their body is read, and only past 30 waiting for one IP, or after 2 minutes, answer `429`. With `?staging=<publishId>` the file goes into that publish's staging folder instead (see Stoppable publish below; a malformed ID is `400`). |
| `DELETE /file/id/:fileID` | | Moves a team-folder file to Drive's trash (Drive empties it after 30 days): `204`, or `404`. Refused with `409 { code: "FILE_IN_USE", usedBy: { kind, id, name } }` while a part or BOM still points at the file. The extension deletes a replaced file only after saving the record that points at the new one, so replacing still works. Without a session, only a file a save just moved a record off (`403 FILE_DELETE_NEEDS_SIGN_IN` otherwise; see Who may call what). Writes an event and an audit entry. |

| `DELETE /staging/:publishId` | | Stops a publish: `200 { trashed, kept }`. See below. |
| `POST /staging/:publishId/finish` | | Ends a publish's staging: `200 { moved }`. See below. |

Drive requests time out after 30 s, and uploads after 120 s.

### Stoppable publish: staging

A publish can be stopped until it starts saving records. The extension makes a `publishId` (a lowercase UUID) and works in two phases:

1. **Prepare** (stoppable): every new file is uploaded with `?staging=<publishId>`. It lands in `<type folder>/_staging/<publishId>` (Images, STL or Parasolid, by type; made on first use). No record is saved yet. The file's ID is final: moving a file keeps its ID.
2. **Save** (short): the records are saved pointing at the staged file IDs. The replaced old files are deleted with `DELETE /file/id/:id`; they're no longer used by any record by then, so `FILE_IN_USE` doesn't block them. Then `POST /staging/:publishId/finish`.

- **`POST /staging/:publishId/finish`** moves every staged file of that publish to the top of its type folder, then trashes the empty staging folders: `200 { moved }`. The usual after-publish sort later puts the files in their assembly folders. Call it only after every record is saved, because it moves all staged files, used or not.
- **`DELETE /staging/:publishId`** (stop) trashes the staged files no part or BOM uses (re-checked now, as on `/orphans`). Any that one does use (there shouldn't be any) are moved to their type folder instead (`kept`), since trashing a folder trashes what's inside. Then the staging folders are trashed: `200 { trashed, kept }`. Writes a log line, an audit entry and a `publish.abort` event.
- Both are idempotent: an unknown or finished `publishId` gives `200` with zeros. A malformed one is `400`. If a file couldn't be handled, the reply adds `failed` and that staging folder stays for the sweep.
- **The sweep:** staging folders older than 6 hours (a closed or crashed panel) are cleared like a stop. It runs at startup and every hour, writes a log line, an audit entry and a `publish.sweep` event.
- Access: like uploads (the extension's rights, or signed in). `#/files` leaves staged files out of its "unused" list, so a publish in progress can't be trashed from there. The after-publish sort is fine with a file still in staging: it finds the type folder through the file's parents and moves it as usual.

### Sorted folders

Inside each type folder (Images, STL, Parasolid), the files are sorted into one folder per assembly, nested like the BOM tree, for example `Images/2714-0000/2714-1000/2714-1100`. The rules (`server/services/drive/driveFolderPlan.ts`):

- **Folder name:** the assembly's catalog number, or its name if it has none. Saving a BOM whose folder name would clash is refused (see the BOM routes).
- **An assembly's own image** goes in its own folder.
- **A part's files** go in the folder of the first assembly that lists it. "First" follows a fixed order: top-level assemblies (listed in no other BOM) oldest first, by `createdAt` then `id`. Each one is walked depth-first: its own parts before its sub-assemblies, both in BOM order. A file only moves when a BOM or a catalog number changes.
- **Bought items** go in `Standard parts`, directly inside the type folder. A bought part goes there directly. A bought sub-assembly gets its own folder there, with everything inside it nested the same way.
- **Files no assembly reaches** (parts in no BOM) stay where they are.
- **Files are moved, never copied or deleted:** their IDs and links stay, and the database doesn't change. Folders are found or created by name, never twice. Emptied folders are left alone.

The server sorts an assembly's tree by itself after a publish: 60 s after the last BOM save in that tree, in the background (it never delays or fails a save).

Just before that sort, the same background run deletes the parts the publish dropped from its BOMs that no BOM uses by then (only for BOM saves made with a signed-in session: an unsigned save's dropped parts are left for the `/orphans` page, security review H4), under the same rules as `POST /api/db/part/orphans/delete`: it re-checks each part, moves unshared Drive files to Drive's trash, and writes one log line per part. A part moved between sub-assemblies within one publish is listed again by then, so it stays. Only parts a publish dropped are considered; other orphans are left to the `/orphans` page. If the cleanup fails, the sort still runs. The first full sort is started by hand with the admin routes below.

### Admin: `/api/drive/organize`

These routes need the `x-admin-secret` header (the `ADMIN_SECRET` setting, set only on Render) as well as `x-client-secret`. Without `ADMIN_SECRET` set, or with a wrong one, they answer `404`.

| Route | Body | Reply |
|---|---|---|
| `POST /organize` | `{ "dryRun": true }` or `{}` | Starts a sort in the background: `202 { jobId, dryRun, status }`, or `409` if one is running. A dry run creates and moves nothing; it reports what it would do. |
| `GET /organize/:jobId` | | The job (below), or `404`. |
| `GET /organize` | | The last 10 jobs, without their lists (in memory: a restart forgets them). |

A job:

```json
{
  "id": "...", "dryRun": true, "trigger": "manual", "status": "running | done | failed",
  "startedAt": "...", "finishedAt": "...", "progress": { "done": 120, "total": 480 },
  "summary": { "moved": 300, "alreadyInPlace": 150, "notInAnyAssembly": 12, "skipped": { "not found in Drive": 3 }, "foldersCreated": 40 },
  "moves": [{ "fileId": "...", "record": { "kind": "part", "id": "...", "name": "Plate" }, "field": "stlLink", "from": "STL", "to": "STL/2714-0000/2714-1000" }],
  "skipped": [{ "fileId": "...", "record": { "kind": "part", "id": "..." }, "reason": "in Drive's trash" }],
  "clashes": {
    "catalogNumbers": [{ "catalogNumber": "2714-1000", "boms": [{ "id": "...", "name": "..." }] }],
    "names": [],
    "workspaces": [{ "documentID": "...", "elementID": "...", "boms": [{ "id": "...", "name": "...", "catalogNumber": "...", "wvmType": "w", "wvmID": "..." }] }]
  },
  "cleanup": { "candidates": 2, "deleted": [{ "id": "...", "name": "...", "filesTrashed": ["..."] }], "kept": [{ "id": "...", "reason": "is used by assembly Base (...)" }], "error": "..." },
  "error": "..."
}
```

- **`cleanup`** (publish runs only) covers the dropped parts: those deleted, and those kept because something uses them again. The log line ends with, for example, `cleanup: 1 deleted, 1 kept (...)`.

- **In a dry run,** `moved` and `foldersCreated` mean "would move" and "would create".
- **`clashes`** lists the existing records that will be refused when they're published again, so they can be fixed first:
  - `catalogNumbers`: assemblies sharing a catalog number. They also share a folder until fixed.
  - `names`: assemblies with no catalog number and the same name under one parent.
  - `workspaces`: the same Onshape assembly saved from more than one workspace or version.
- **Skip reasons:** `not found in Drive`, `in Drive's trash`, `not in a team folder`, `is a folder`, or `error: ...`.
- **Lists:** `moves` and `skipped` keep at most 5000 entries each, while the counts are always complete.
- **Repeat runs:** running a sort again moves nothing.

Drive requests are throttled to about 5 per second and retried on rate limits. The server log has a summary line for every run.

## Telemetry: `/api/telemetry`

The extension's record of the Onshape calls it made, shown on the website's unlisted `/tele` page. Entries are deleted after 180 days.

| Route | Body | Reply |
|---|---|---|
| `POST /events` | `{ events: [...] }` (1-200) | `201 { saved }`. Unknown fields are dropped. Each event has `at`, `user`, `action`, `assembly`, `documentID`, `elementID`, `counts: { kind: number }`, `failed`, `durationMs`, `ok`, `error` and `version`. Optional fields: `errorCode` (a stable code such as `CATALOG_NUMBER_TAKEN`, `HTTP_500` or `ONSHAPE_429`: upper snake case, at most 64 characters, `""` on success), `items`, `problems`, `browser` (`chrome` or `firefox`), and `shell` (the installed extension's version when the hosted panel sent the event, its `version` then being the panel's; cut to 20 characters, left out when empty). |
| `GET /events?limit=&since=` | | The newest events first: up to `limit` (default 500, at most 2000), from `since` (an ISO date) onward. |
| `GET /stats?from=&to=` | | Totals for charts, aggregated in MongoDB (below). |

### `GET /api/telemetry/stats`

`from` and `to` are ISO dates or times. `to` is an exact moment, so to include a whole day, send the start of the next day. The default is the last 30 days, and the range can be at most 366 days.

```json
{
  "from": "...", "to": "...", "timezone": "Asia/Jerusalem",
  "days": [{ "day": "2026-11-02", "events": 3, "requests": 40, "failed": 1, "failedEvents": 1, "byKind": { "bom": 30, "stl": 10 } }],
  "users": [{ "user": "Dana", "events": 3, "requests": 40, "failed": 1 }]
}
```

- **Days:** counted in Israel time. Only days with events are listed, oldest first.
- **`requests`:** the number of Onshape requests (the events' `total`).
- **`failed`:** Onshape requests that failed.
- **`failedEvents`:** operations that ended with an error.
- **`byKind`:** requests per kind.
- **`users`:** the users with the most requests come first; `""` means the user is unknown.
