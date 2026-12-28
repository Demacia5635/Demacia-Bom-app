# Server update logs

One file per version: `v<version>.md`, listing what changed in the server (`server/`). The extension's logs are in `publish/<version>/`, the website's in `web/changelog/`.

- The server is deployed on Render **by hand**. A push to `MASTER` doesn't redeploy it. After redeploying, open `https://demacia-bom-app-n2ag.onrender.com/api` and check that it answers `{"status":"online"}`.
- Render installs only the root `package.json`, so the server's packages must stay there.
- The server has its own version in `server/package.json` (shown by `GET /api`). Up to 4.0.0 it shared the root `package.json`'s number with the extension. Increase it like the website's: +0.0.1 for a small deploy, +0.1.0 for a medium update, +1.0.0 for a large one. A version with no server changes gets no file here.

## How versions are made

- Log entries are written on the `logs` branch, not on `MASTER`, in `vNEXT.md` (the extension's in `publish/next/`).
- When a new version is made (4.0.0, 5.0.0, …), `vNEXT.md` is renamed to that version, dated, and `logs` is merged into `dev`. The release is then one commit on `MASTER`, named after the version.

| Version | Pushed | Highlights |
|---|---|---|
| [next](vNEXT.md) | Unreleased | |
| [6.6.0](v6.6.0.md) | 2026-12-06 | Picture fields checked (L9), ADMIN_SECRET 16+ (L10), unused routes removed |
| [6.7.0](v6.7.0.md) | 2026-12-06 | POST /db/part/usedIn, mass/size only from the extension |
| [6.8.0](v6.8.0.md) | 2026-12-06 | Suppressed parts routes, telemetry shell field |
| [6.8.1](v6.8.1.md) | 2026-12-06 | ADMIN_NAME setting (adminName in GET /api) |
| [6.8.2](v6.8.2.md) | 2026-12-06 | Shared rules return codes (for Hebrew); no behaviour change |
| [6.9.0](v6.9.0.md) | 2026-12-07 | Admin merge-config-twins cleanup (panel 6.1.8 configuration IDs) |
| [6.10.0](v6.10.0.md) | 2026-12-08 | Team shared account, ISSUES_FOLDER_URL, clearer error codes |
| [6.11.0](v6.11.0.md) | 2026-12-13 | Saves the panel's mirrored-copy answers |
| [6.12.0](v6.12.0.md) | 2026-12-15 | Data Health problems carry their kind and values; bought kits not checked as tops |
| [6.13.0](v6.13.0.md) | 2026-12-21 | Website part edits limited to comments and price |
| [6.13.1](v6.13.1.md) | 2026-12-22 | Part type stored on parts and assemblies |
| [6.13.2](v6.13.2.md) | 2026-12-22 | Work-order numbers |
| [6.13.3](v6.13.3.md) | 2026-12-22 | Files on work-order parts |
| [6.13.4](v6.13.4.md) | 2026-12-22 | Two Drive folders for work-order files: CNC files and Drawings |
| [6.13.5](v6.13.5.md) | 2026-12-22 | Drawing previews; obsolete files no longer listed; STL millimetre marker |
| [6.13.6](v6.13.6.md) | 2026-12-22 | Drawing-preview timing in the log |
| [6.13.7](v6.13.7.md) | 2026-12-22 | AABB-000x parts fit in any assembly |
| [6.13.8](v6.13.8.md) | 2026-12-24 | Each standard-part size is its own item; publish time saved |
| [6.13.9](v6.13.9.md) | 2026-12-24 | Revision dates on parts, with an admin fill-in |
| [6.13.10](v6.13.10.md) | 2026-12-24 | Parts a work order uses are kept |
| [6.13.11](v6.13.11.md) | 2026-12-28 | Process G-code |
| [6.5.5](v6.5.5.md) | 2026-12-06 | A new work order's lines keep only the editable fields (Sec N4) |
| [6.5.4](v6.5.4.md) | 2026-12-05 | A new work order's lines checked, its text capped (Sec L15) |
| [6.5.3](v6.5.3.md) | 2026-12-05 | Work-order line edits and CNC merges checked on the server (Sec L14) |
| [6.5.2](v6.5.2.md) | 2026-12-05 | Drive-only Google libraries (faster wake-ups), version-only server/package.json |
| [6.5.1](v6.5.1.md) | 2026-12-05 | Faster deploys (compiled start, server-only install), Sec L13, merge-script fix, files reorganized |
| [6.5.0](v6.5.0.md) | 2026-12-05 | One made part per catalog number, resolve route, 2710-3000 cleanup scripts, steadier tests |
| [6.4.1](v6.4.1.md) | 2026-12-03 | Hotfix: real client IPs behind Render's proxies |
| [6.4.0](v6.4.0.md) | 2026-12-03 | Security round, work-order deletes |
| [6.3.0](v6.3.0.md) | 2026-12-02 | Extension sign-in (server side) |
| [6.2.1](v6.2.1.md) | 2026-11-30 | Hotfix: part IDs with "/" |
| [6.2.0](v6.2.0.md) | 2026-11-30 | Stoppable publish (staging) |
| [6.1.0](v6.1.0.md) | 2026-11-29 | Starting / updating states; revisions follow shape only |
| [6.0.0](v6.0.0.md) | 2026-11-29 | Google sign-in, audit log, security fixes |
| [5.4.2](v5.4.2.md) | 2026-11-24 | Progress counts bought lines |
| [5.4.1](v5.4.1.md) | 2026-11-24 | Repair for work-order lines stuck as finished |
| [5.4.0](v5.4.0.md) | 2026-11-24 | Admin pages' data, events log, work-order snapshots |
| [5.3.0](v5.3.0.md) | 2026-11-24 | Admin check route, guard against guessing the admin secret |
| [5.2.0](v5.2.0.md) | 2026-11-24 | Part revision numbers, set by the server |
| [5.1.2](v5.1.2.md) | 2026-11-24 | Fix: Delete on #/orphans ("Failed to fetch") |
| [5.1.1](v5.1.1.md) | 2026-11-24 | Lint cleanup (no behaviour change) |
| [5.1.0](v5.1.0.md) | 2026-11-23 | Data health, deleting parts in no assembly, cleanup after publish |
| [5.0.0](v5.0.0.md) | 2026-11-23 | Drive files sorted into assembly folders; duplicate catalog numbers blocked |
| [4.1.1](v4.1.1.md) | 2026-11-23 | Work-order summary counts bought items separately |
| [4.1.0](v4.1.0.md) | 2026-11-21 | Health info, whole-tree route, who-saved-it, Drive trash, BOM delete off |
| [4.0.0](v4.0.0.md) | 2026-11-21 | Safer uploads and inputs; CNC merge for parts added later; cleanup |
| [3.0.0](v3.0.0.md) | 2026-11-17 23:18 | Part size field; work-order CNC jobs |
| [2.0.0](v2.0.0.md) | 2026-11-15 | Refuses to start without `CLIENT_SECRET`, Drive limited to team folders, safer saves |
| [0.1.0](v0.1.0.md) | 2026-11-15 15:05 | Health check, proper error codes, settings in one place |
