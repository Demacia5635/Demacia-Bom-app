# Server scripts

One-time maintenance scripts that run against the live database. The server never imports or runs them.

Run each one from `server/` with the database's `.env`:

```
npx tsx scripts/<script>.ts [options]
```

Without `--apply`, a script only reads and prints what it would change. Every change it writes gets an audit entry, by "admin script". Run a dry run first and get the change approved before you use `--apply`.

| Script | What it does | Run |
| --- | --- | --- |
| `mergeCatalogDuplicates.ts` | Merges made parts that were saved twice with the same catalog number. It rewrites the BOM and work-order links to the kept record, then sets every part's `catalogKey` and builds the unique `catalogKey` index. Drive files are trashed only with `--apply-files`. | 2026-12-05 (Server 6.5.0) |
| `copyWorkOrderProgress.ts` | Copies a work order's line progress into another work order, only where the source is ahead, so no line moves backwards. Example: `--from <id> --to <id>`. | 2026-12-05, 2710-3000 climb |

Each script's header explains its options and rules. The tests are in `tests/server/unit/scripts/`.

Script work that is done stays here as a record, until the dead-code review decides otherwise.
