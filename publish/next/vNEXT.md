# Extension: next version (planned 6.0.0, Chrome and Firefox)

**Not built yet.** On branch `fix/ext`. The user's plan: Chrome 6.0.0 is installed once by zip + Load unpacked and is **the last manual install**. After it, only the panel (hosted on the website) changes. Firefox 6.0.0 reaches users by itself through automatic updates.

## In progress (A1: the Chrome extension becomes a shell around a panel hosted on the website)

- **The bridge's protocol and the shell's Onshape allow-list.** The shell forwards only Onshape reads (assemblies, Part Studios, parts, metadata, thumbnails, document elements / microversion / name, the signed-in user, their teams) and one write: part / element properties in a workspace, with a `{ properties }` body. Everything else (deletes, sharing, copying, feature edits, other paths) is refused, and so is more than 300 requests a minute. The list is fixed in the shell and can't be changed from the website. (`180acd5`)
  - Hardened after review: no dot segments (plain or encoded, e.g. `%2e%2e`), no encoded backslashes, encoded slashes only inside part IDs (`J%2FD`); the fetched URL must be exactly the checked path on the tab's Onshape server, and a followed redirect must stay on `*.onshape.com`. (`059b45c`)
