# Server: next version

**Unreleased.**

## Fixes

- **Security (Sec L13):** the catalog-number lookup (`POST /db/part/resolve` and the save guard) now uses only the unique catalog-number index, with no case-insensitive text search over every part, and an unsigned resolve is charged by size (1 + 1 per 25 items, so 500 items = 21 reads). Signed-in panels aren't charged. (`cd3edd9`)
- **Merge script:** with several duplicate groups in one work order or BOM, each group's link rewrite overwrote the previous one, so only the last group's links moved. It now rewrites each document once, with every removed → kept link (test: two groups in one order). Found on the 2026-12-05 run, after which 16 lines in the two DELETED work orders "2710-3000 climb" and "ofir chaosho" still pointed at removed parts; they were repaired the same day (partID only, one "repair" audit entry per order). (`33d49ea`)

## Data (2026-12-05, live, the user's OK)

- 2710-3000's 13 parts saved twice were merged (parts 142 → 129; every removed record kept in a "merge" audit entry), their 26 own Drive files trashed, and the unique catalog-number index built.
- 8 lines of the live work order "2710-3000 climb" moved forward to the progress the deleted copy had (e.g. Part 15-Mirrored and Part 20-Mirrored → Finished Manufacturing), each with an audit entry and an Activity line.
