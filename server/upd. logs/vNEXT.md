# Server: next version

**Unreleased.** On branch `fix/serv`, not on `MASTER` yet.

## Fixes

- **The counter of writes without sign-in counts only writes that succeeded** (a 2xx reply). A write the server refused (bad ID, wrong file type…) or that failed changed nothing, so it isn't counted; in `required` mode the sign-in refusals are still counted as "refused". Found in the 2026-12-02 live tests: a refused test write showed as "1 write without sign-in" on `#/server` (that row was deleted). (`95267bd`)
- **Security (H4): a save without sign-in can no longer delete parts or files.** A BOM saved without a session never hands its dropped parts to the automatic cleanup (they stay for `/orphans`), and a part or BOM saved without a session may point its image / STL / Parasolid only to a file uploaded in the last 6 hours (else "403 FILE_CHANGE_NEEDS_SIGN_IN"). Signed-in saves are unchanged. Clearing a file link stays allowed for old extensions; the cleared file goes to the Drive trash for 30 days. (`8caabf6`, `cc35e6b`)
- **Security (H2): request sizes are counted as actually read**, so a body sent without a Content-Length (chunked) is no longer free; over the per-IP budget the server answers 429 with Retry-After. (`4b47fcb`)
- **Security (H5): upload limits.** Images up to 5 MB (STL / Parasolid stay at 20 MB); at most 2 GB of uploads per IP per day; at most 3 uploads per IP (8 in all) are read at once, and extra ones wait their turn instead of failing (the extension uploads 5 at a time), with 429 only after 30 waiting or 2 minutes. (`aa3ec4e`)
- **Security (H6, code part):** saved bodies drop `__proto__`, `constructor`, `prototype` and `$` keys at any depth and nesting deeper than 20. (`9f220bc`)
- **Security (H6, packages):** updated the packages with known vulnerabilities (no major versions): mongoose 9.13.2 (MongoDB driver 7.9.1), body-parser 2.4.0, qs 6.17.1, morgan 1.12.1, proxy-addr 2.0.8, plus react-router 7.18.7 and vite 8.4.1 for the website. `npm audit` reports 0 in both lockfiles. Tested with a clean install, including the way Render installs (root packages only). (`6ca5f02`)
