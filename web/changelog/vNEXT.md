# Website: next version

**Unreleased.**

## For the team

- **Files reorganized, one top-level folder per part of the app:** the website is in `web/` (its logs in `web/changelog/`), code the website and the panel share is in `shared/`, the extension in `extension/{chrome,firefox,panel,common}`, the vite configs in `build/`, and all tests in `tests/{web,shared,extension,server,build}`. Only `src/util/backendHost.ts` stays in `src/` (the frozen 6.0.0 shell imports it). The built Chrome shell, Firefox build and panel CSS are byte-identical to before. No user-visible change. (`b5af541`, `acea00a`, `8289892`, `ac91d69`, `0cac7e0`)

## New

- **What's new in the extension** (`#/whatsnew/extension`): the extension's release notes, newest first, with the next version folded at the top. What's new gets Website | Extension tabs, and the extension version in the top bar links there (on phones, from What's new). Ships with extension 6.0.0. (`f02309c`)
- **Create Work Order on a BOM that already has one** asks first: "This BOM already has a work order, “<name>” (+N more). It updates automatically when the BOM changes." with [Open work order], [Create another anyway] and [Cancel]. Only live (not deleted) orders count; if the check fails, the form opens as before. (`fb327b9`)
