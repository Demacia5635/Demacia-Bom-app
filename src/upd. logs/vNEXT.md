# Website: next version (planned 3.1.0)

**Unreleased.** On branches `fix/web` and `fix/ext`, not on `MASTER` yet. Planned as **website 3.1.0** (the tree); follow-ups are 3.1.1 to 3.1.4.

## Before you deploy

- Needs the server's next version for the "being updated" screen to tell updating, waking up and database problems apart (without it, it still shows "waking up" when the server doesn't answer).

## New

- **Assembly tree diagram.** A "Tree diagram" button on the BOM page (next to the view buttons) opens `#/bom/<id>/tree`, a drawing of the assembly laid out like the team's reference: each assembly a box centred over its sub-assemblies, its parts hanging on a line from the box, the top assembly's own parts on a long line at the far left. Open to everyone (read-only). (ext `d6b55f0`, `bf7945d`; web `24c71b1`)
  - Checkboxes, remembered per browser: Hide standard parts (on), Long names, Assembly images, Part images (images sit right of the text and never overlap).
  - Zoom (−, +, Fit, 100%, Ctrl+wheel) and drag to move around.
  - Clicking a box opens that assembly's BOM; clicking an image enlarges it in the usual image viewer.
  - **Print / PDF** prints the tree as shown on one A4 page, or saves it as a PDF. (ext `cecd1ce`)
- **"Being updated" screen.** While the server redeploys, wakes up from sleep or reconnects to its database, every page shows a calm notice instead of errors: "The server is being updated", "Waking up the server (it sleeps when nobody's using it, about 30–60 seconds)" or "The database is reconnecting", with "Please don't make changes until it's back; they may not be saved." It appears after 1.5 s (so blips never flash it), covers any open dialog, checks every 5 s, and reloads the page by itself when the server is back. After 2 minutes it adds "Taking longer than usual… tell Eyal". After a website update, a missing page file reloads once; if that already happened, it shows "The website was just updated" with a Reload button instead of looping. (`3360e32`)

## Changes

- The BOM view buttons are back to **Single-level / Structured / Flattened** (the clearer tooltips stay). (`b1ea67c`)
- **No status shown by colour alone** (for colour-blind users): `#/server` shows ✓ / ✕ with "Connected" / "Down" / "Awake"; `#/health` types have ✕ (error) or ⚠ (warning); `#/tele` tags "latest" / "old" versions and a "low" success rate; `#/revisions` says "Already started" or "In an open order". (`dad0856`)
- `#/revisions` and the Change Log say "Shape changed" for a revision change (revisions now follow the part's shape only). (`eecb3eb`)

## Not tested yet

- The tree and the "being updated" screen were checked in a browser with made-up server replies, not the live server.
