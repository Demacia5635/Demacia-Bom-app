# Extension releases

One folder per extension version that was built and handed out: `publish/<version>/`.

- `v<version>.md` lists what changed in the extension since the previous version. It is committed.
- `demacia-bom-extension-<browser>-<version>.zip` are the zips (`npm run package:extension` writes them here). They are git-ignored, because they contain the client secret: share them only inside the team.
- The version comes from `package.json`. Bump it before building a new zip, or the old one is overwritten.

Website changes are logged in `web/changelog/`, server changes in `server/changelog/`.

## How versions are made

- Log entries are written on the `logs` branch, not on `MASTER`, in `vNEXT.md` (the extension's in `publish/next/`).
- When a new version is made (4.0.0, 5.0.0, …), `vNEXT.md` is renamed to that version, dated, and `logs` is merged into `dev`. The release is then one commit on `MASTER`, named after the version.

| Version | Built | Highlights |
|---|---|---|
| [6.6.12](6.6.12/v6.6.12.md) | 2026-12-24 (hosted panel) | Every standard-part size read correctly; smooth column dragging; fixed picture column |
| [6.6.11](6.6.11/v6.6.11.md) | 2026-12-24 (hosted panel) | Bought items show their maker as Designer; standard-part sizes read consistently |
| [6.6.10](6.6.10/v6.6.10.md) | 2026-12-24 (hosted panel) | Tree view hides bought assemblies too; "Hide bought/standard parts" |
| [6.6.9](6.6.9/v6.6.9.md) | 2026-12-24 (hosted panel) | Card edits reach the assembly; old assemblies refresh; each standard-part size is its own item |
| [6.6.8](6.6.8/v6.6.8.md) | 2026-12-24 (hosted panel) | Mass in grams and read with its unit; columns shrink; numbers centred |
| [6.6.7](6.6.7/v6.6.7.md) | 2026-12-23 (hosted panel) | No more false "no catalog number" warning on assemblies |
| [6.6.6](6.6.6/v6.6.6.md) | 2026-12-22 (hosted panel) | AutoCATNUM fixes and Part Studios; numbers written to Onshape; vendor parts Purchased |
| [6.6.5](6.6.5/v6.6.5.md) | 2026-12-22 (hosted panel) | A mirrored copy and its original share their part type |
| [6.6.4](6.6.4/v6.6.4.md) | 2026-12-22 (hosted panel) | AutoCATNUM (DEMO) for everyone; STLs in millimetres |
| [6.6.3](6.6.3/v6.6.3.md) | 2026-12-22 (hosted panel) | Drawings switch off quietly when the file folders aren't set up |
| [6.6.2](6.6.2/v6.6.2.md) | 2026-12-22 (hosted panel) | Publish BOM asks about work-order files |
| [6.6.1](6.6.1/v6.6.1.md) | 2026-12-22 (hosted panel) | Part type replaces the Standard tick |
| [6.6.0](6.6.0/v6.6.0.md) | 2026-12-21 (hosted panel) | No more descriptions |
| [6.5.0](6.5.0/v6.5.0.md) | 2026-12-21 (hosted panel) | Demacia PIM; Designer; פורסם |
| [6.4.1](6.4.1/v6.4.1.md) | 2026-12-15 (hosted panel) | Singular counts in the product tree |
| [6.4.0](6.4.0/v6.4.0.md) | 2026-12-15 (hosted panel) | The team's terms (מכלול, פקודת עבודה, מהדורה…); NumNum for admins |
| [6.3.2](6.3.2/v6.3.2.md) | 2026-12-13 (hosted panel) | Same-name parts asked about only when the shapes match; warning icon inline |
| [6.3.1](6.3.1/v6.3.1.md) | 2026-12-13 (hosted panel) | Mirrored-copy questions show catalog numbers and rows; click to jump |
| [6.3.0](6.3.0/v6.3.0.md) | 2026-12-13 (hosted panel) | Mirrored copies: auto-Standard, merge questions, Undo/Skip; warning icons everywhere |
| [6.2.0](6.2.0/v6.2.0.md) | 2026-12-08 (hosted panel) | Team shared account, error Details, work orders from any level, crash fix |
| [6.1.8](6.1.8/v6.1.8.md) | 2026-12-07 (hosted panel) | Bought kits show their parts, configurations count, Hebrew wording |
| [6.1.7](6.1.7/v6.1.7.md) | 2026-12-06 (hosted panel) | The panel in Hebrew (ENG / עבר switch) |
| [6.1.6](6.1.6/v6.1.6.md) | 2026-12-06 (hosted panel) | Theme picker fits a narrow panel |
| [6.1.5](6.1.5/v6.1.5.md) | 2026-12-06 (hosted panel) | Errors in plain words ("send a screenshot to Eyal"), no blank panel on a crash |
| [6.1.4](6.1.4/v6.1.4.md) | 2026-12-06 (hosted panel) | Publish ready (only parts without problems); no double publishing; no false "saved from another Onshape part" warning |
| [6.1.3](6.1.3/v6.1.3.md) | 2026-12-06 (hosted panel) | Publish all in Part Studios, card-wide X on suppressed parts, themes in Part Studios |
| [6.1.2](6.1.2/v6.1.2.md) | 2026-12-06 (hosted panel) | Part Studio pictures load more reliably; a failed picture shows why on hover |
| [6.1.1](6.1.1/v6.1.1.md) | 2026-12-06 (hosted panel) | Suppress helper parts, panel shows its own version, material no longer erased |
| [6.1.0](6.1.0/v6.1.0.md) | 2026-12-06 (hosted panel; Chrome shell stays 6.0.0) | Part Studio view: parts as cards, publish one part at a time, mass read-only |
| [6.0.0](6.0.0/v6.0.0.md) | 2026-12-05 (Chrome and Firefox) | The Chrome shell + the panel hosted on the website, Google sign-in, parts found by catalog number, Excel-style table, themes |
| [5.1.0](5.1.0/v5.1.0.md) | 2026-11-30 23:43 (Firefox 5.1.0, signed by Mozilla 2026-11-30; Chrome 5.0.0; first build 2026-11-24, never signed) | Team check, Tree mode, shape-only revisions, Refresh keeps edits, stoppable publish, Firefox automatic updates |
| [5.0.0](<5.0.0 firefox/v5.0.0.md>) | 2026-11-23 23:07 (Firefox; signed by Mozilla 2026-11-24) | Excel-style editing, undo, right-click 💡 fixes, changes list, notifications, shortcuts, branch-publish cover |
| [4.0.0](4.0.0/v4.0.0.md) | 2026-11-21 18:33 | Same name + catalog number = same part (asks before combining); light mode |
| [3.0.0](3.0.0/v3.0.0.md) | 2026-11-17 23:17 | Show part sizes; panel toggle; polycarbonate → Parasolid; redder problem cells |
| [2.0.0](2.0.0/v2.0.0.md) | 2026-11-15 20:13 | Safe Publish BOM, correct sub-assembly quantities, vendor parts always standard, no ghost rows |
| [1.0.0](1.0.0/v1.0.0.md) | 2026-11-14 23:00 | The version in use before the code review |
