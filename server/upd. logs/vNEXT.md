# Server: next version

**Unreleased.** On branch `fix/serv`, not on `MASTER` yet.

## Fixes

- **The counter of writes without sign-in counts only writes that succeeded** (a 2xx reply). A write the server refused (bad ID, wrong file type…) or that failed changed nothing, so it isn't counted; in `required` mode the sign-in refusals are still counted as "refused". Found in the 2026-12-02 live tests: a refused test write showed as "1 write without sign-in" on `#/server` (that row was deleted). (`95267bd`)
