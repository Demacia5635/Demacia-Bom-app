# Server: next version

**Unreleased.**

## Before you deploy

- **Change Render's commands in the same visit as this deploy** (the old build command fails on this version, because it builds the website):
  - Build: `npm ci --omit=dev && npm run build:server`
  - Start: `node --enable-source-maps dist-server/server.js`

## For the team

- **Faster deploys and wake-ups.** The root `dependencies` are now only what the server runs (cors, dotenv, express, esbuild, googleapis, mongoose, morgan, tsx); the website's packages are dev-only. `npm run build:server` bundles server/ and shared/ into `dist-server/server.js` (esbuild; it fails if the server imports a package that isn't a runtime dependency), so the server starts with plain `node` instead of compiling on every start. Measured locally: install + build 15.4 s / 445 MB → 9.5 s / 250 MB, start to "Server listening" 3.45 s → 1.55 s. tsx is pinned in the root, so a start never downloads it. (`cdc152e`, `4303d0d`, `c962e2b`)
- **Files reorganized:** controllers/ and services/ are grouped by area (parts/, boms/, workOrders/, drive/, admin/, auth/, shared/; limits/, drive/, auth/, records/), with middleware/ and lib/; the update logs are in `server/changelog/`; `scripts/README.md` says what each one-time script does. Tests are in `tests/server/{unit,api}`, and `npm run typecheck` now type-checks them. (`1d443d3`, `bf73933`, `83cf934`, `c9b59ac`, `ac02c2e`, `e362fa5`, `d100c34`)
- Tidying: 68 exports used only in their own file are no longer exported; the unused `mongodb` dependency is gone (mongoose brings its own driver); `.env.example` lists `EXTENSION_SIGNIN` and `TRUST_PROXY_HOPS`. (`b44a847`, `00d105e`, `77cf864`)

## Fixes

- **Security (Sec L13):** the catalog-number lookup (`POST /db/part/resolve` and the save guard) now uses only the unique catalog-number index, with no case-insensitive text search over every part, and an unsigned resolve is charged by size (1 + 1 per 25 items, so 500 items = 21 reads). Signed-in panels aren't charged. (`cd3edd9`)
- **Merge script:** with several duplicate groups in one work order or BOM, each group's link rewrite overwrote the previous one, so only the last group's links moved. It now rewrites each document once, with every removed → kept link (test: two groups in one order). Found on the 2026-12-05 run, after which 16 lines in the two DELETED work orders "2710-3000 climb" and "ofir chaosho" still pointed at removed parts; they were repaired the same day (partID only, one "repair" audit entry per order). (`33d49ea`)

## Data (2026-12-05, live, the user's OK)

- 2710-3000's 13 parts saved twice were merged (parts 142 → 129; every removed record kept in a "merge" audit entry), their 26 own Drive files trashed, and the unique catalog-number index built.
- 8 lines of the live work order "2710-3000 climb" moved forward to the progress the deleted copy had (e.g. Part 15-Mirrored and Part 20-Mirrored → Finished Manufacturing), each with an audit entry and an Activity line.
