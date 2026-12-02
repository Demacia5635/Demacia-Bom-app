# Server: next version

**Unreleased.** On branch `fix/serv`, not on `MASTER` yet.

## Fixes

- **The counter of writes without sign-in counts only writes that succeeded** (a 2xx reply). A write the server refused (bad ID, wrong file type…) or that failed changed nothing, so it isn't counted; in `required` mode the sign-in refusals are still counted as "refused". Found in the 2026-12-02 live tests: a refused test write showed as "1 write without sign-in" on `#/server` (that row was deleted). (`95267bd`)
- **Security (H4): a save without sign-in can no longer delete parts or files.** A BOM saved without a session never hands its dropped parts to the automatic cleanup (they stay for `/orphans`), and a part or BOM saved without a session may point its image / STL / Parasolid only to a file uploaded in the last 6 hours (else "403 FILE_CHANGE_NEEDS_SIGN_IN"). Signed-in saves are unchanged. Clearing a file link stays allowed for old extensions; the cleared file goes to the Drive trash for 30 days. (`8caabf6`, `cc35e6b`)
