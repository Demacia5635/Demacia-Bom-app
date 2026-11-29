# Server: next version

**Unreleased.** On branch `fix/serv`, not on `MASTER` yet.

## New

- **The server says when it's starting, updating or ready**, so the website can show a "being updated" screen instead of errors. (`ad391d1`)
  - `GET /api` adds `state`: `starting` (the database isn't connected yet), `ready`, or `stopping` (a Render redeploy has begun).
  - During a redeploy, new requests get a clear "The server is being updated, try again in a few seconds" (`503 DEPLOYING`, retry after 15 s) instead of a dropped connection; requests already running still finish.
  - While starting, or if the database is lost, database routes answer at once with `503 STARTING` / `DB_UNAVAILABLE` instead of hanging for about 10 seconds.

## Not tested yet

- A real Render redeploy (tested by faking the states locally).
