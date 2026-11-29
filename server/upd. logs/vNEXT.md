# Server: next version

**Unreleased.** On branch `fix/serv`, not on `MASTER` yet.

## New

- **The server says when it's starting, updating or ready**, so the website and extension can show a "being updated" notice instead of errors. (`ad391d1`, `7939fe0`)
  - `GET /api` adds `state`: `starting` (the database isn't connected yet), `ready`, or `stopping` (a Render redeploy has begun).
  - During a redeploy, new requests get "The server is being updated, try again in a few seconds" (`503 DEPLOYING`, retry after 15 s) instead of a dropped connection; requests already running still finish.
  - While starting, or if the database is lost, database routes answer at once with `503 STARTING` / `DB_UNAVAILABLE` instead of hanging for about 10 seconds.
  - The "retry after" hint is readable by the website (CORS).
- **Parts store a shape fingerprint** (`geometryHash`), sent by the extension on publish. (`6ef7715`)

## Changes

- **A part's revision goes up ONLY when its shape changes** (the user's rule: only a change that would make the part's G-code invalid). Material, name, catalog number, description, engineer, price, mass, size and the STL / Parasolid choices no longer change it. The first fingerprint a part gets, or a save from an older extension without one, never bumps it. Existing revision numbers are kept. (`026c4b7`)
  - Fixed on the way: two all-digit fingerprints could have been compared as equal numbers.

## Not tested yet

- A real Render redeploy (the states were tested by faking them locally); the starting and ready states were checked over HTTP on a local server.
- Revisions with a real publish from the new extension.
