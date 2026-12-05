# Server: next version

**Unreleased.**

## For the team

- Server tests no longer fail at random under load: longer hook timeouts where the app is imported, waits on real conditions instead of fixed sleeps, frozen clocks for rate-limit tests, and separate client addresses per test. 8 server suites in parallel all pass. (`adebd1a`)

## New

- **One made part per catalog number (the user's rule).** A made part with a catalog number is found by it; its Onshape ID is an attribute that moves on Publish ("re-link", recorded as a `part.relink` event and in the audit log; same shape = no revision bump). A save that would give a NEW record, or renumber one, to a number another made part holds is refused: 409 `CATALOG_NUMBER_TAKEN` (with the part it belongs to); saving the part that already holds the number, from any Onshape ID, is always allowed. Bought, Standard Content, vendor and standard-marked parts are not affected. A unique index enforces it once the duplicates are merged. (`337f337`, `942862b`)
- **`POST /db/part/resolve`** `{items:[{key, catalogNumber?}]}`: finds each part by catalog number (made parts), then by id, then by its current Onshape ID; up to 500 per request, read-limited like `/ids`. (`fc38331`)

## Before you deploy

- After the deploy, run `scripts/mergeCatalogDuplicates.ts` (dry run first, then `--apply`; `--apply-files` trashes the removed records' own Drive files). It merges the 13 parts of 2710-3000 that were saved twice (the same Onshape re-ID problem), keeping the record the assembly and the live work order use, then builds the unique index. (`a0af8cb`)
