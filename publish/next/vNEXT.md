# Extension: next version (Firefox 5.1.0 / Chrome 5.0.0)

**Not built yet.** Merged into `MASTER` (website 3.1.1 / server 6.2.0, 2026-11-30); not released yet. Stoppable publish needs server 6.2.0 and a real-Drive test. The user's version decision: **Firefox 5.1.0, Chrome 5.0.0**; they're matched again at 6.0.0.

## Before handing it out

- Deploy the server's next version first, so shape fingerprints are stored right away (an older server ignores them, and every publish re-reads every part's shape until it's updated).

## New

- **Only for the team's Onshape team.** The panel checks with Onshape that you're in "Demacia 5635 main"; anyone else sees "This extension is for Demacia 5635's Onshape team. You're signed in to Onshape as <name>, who isn't in the team. Ask Eyal for access." with Check again, and nothing is sent to the server for them. A "yes" is remembered for a day; a "no" is re-checked on every open. Chrome and Firefox. (`1c5b53f`)
- **Tree mode.** A Table | Tree switch shows the same assembly tree diagram as the website, built from what the panel loaded from Onshape (so it works before publishing and includes unpublished edits), with the same checkboxes, zoom and image viewer. (`14b65ff`)
- **Revisions follow the part's shape.** Publish reads each made part's shape (only when its Part Studio changed) and sends a fingerprint; the revision goes up only when the shape changed. The Publish dialog shows "Revision: 3 → 4 (shape changed)" only then. The fingerprint was tested in real Onshape across extrude, holes, fillets, chamfer, draft, shell, revolve, loft, helix sweeps, 3D-spline sweeps, patterns, mirror, boolean, scale, thicken and split: each change is caught, renames and moving a whole part are not, and changing something back gives the same fingerprint. (`e9ea5b3`, `64f4861`, `b5a9caf`, `c4a07a8`)
- **"Server is being updated" banner.** When the server is updating or waking up, a banner says "Please don't make changes or publish until it's back; they may not be saved", and Publish BOM is off until the server is ready. Unpublished edits stay. (`8e3f739`)

## Changes

- **Refresh BOM keeps your unpublished edits.** It reloads from Onshape and puts your edits back; where you and Onshape changed the same cell, a dialog lets you keep yours (default) or take Onshape's. "Discard and refresh" is a separate choice, and **Ctrl+Z brings the discarded edits back**. The same happens from the "Onshape changed" line and Ctrl+R. (`64eb24c`)
- **Assembly tree: no "100%" button when it would do the same as "Fit"** (the whole tree already fits at full size); bigger trees show both. (`81c5e9e`)
- **One part the server refuses no longer empties the whole BOM.** If the server refuses one item's saved data (as server 6.2.0 and older did for Onshape part IDs with "/", like `J/D`), that item is shown from Onshape and marked with a problem on its Name cell ("Couldn't read this item's saved data … publishing it may fail too"), reachable with the problem arrows; for the top assembly a toast says it. Server down or 5xx errors still stop the load as before. (`3ab3ae6`)
- **A publish can be stopped.** While files are uploading, "■ Stop publishing" (in the dialog and in the panel's progress box) stops it: nothing has been saved yet, and the files uploaded so far are deleted ("Publish stopped: nothing was saved; N uploaded files were deleted"). Publishing now uploads everything first into a temporary folder and saves all records and Onshape edits only at the end ("Saving… can't stop now"); then the new files move into place and the replaced ones go to the Drive trash. A file that couldn't be made doesn't stop the publish: that item is saved without it and the next publish retries. Needs server 6.2.0 (pushed 2026-11-30). (`efbe38c`)
- **Publish asks about names and materials that differ from Onshape.** After re-reading Onshape, every item whose name (or a part's material) in the panel differs from Onshape's current value is listed — Keep mine (default) / Take Onshape's, with "for all" buttons — even if Onshape didn't change since loading. No other field is asked about. Compared ignoring case and spaces; an empty material in Onshape counts as different. (`54f1a32`)
- The "Checking Onshape for changes…" spinner sits next to its text instead of spinning across the dialog. (`b69bf00`)
- **Every Publish checks Onshape first.** Publish BOM re-reads the assembly from Onshape, keeping your unpublished edits, before publishing. Where Onshape changed a cell you also edited, a separate step lists them per part and field: Keep mine (default) / Take Onshape's, with "for all" buttons; then Continue to Publish. Nothing extra appears when there's no clash. On a long BOM this adds the time of a Refresh. (`9e40ec2`)
- **Publish on a saved copy refreshes first.** Pressing Publish BOM (or Ctrl+Enter) on a saved copy, or after "Onshape changed", shows "Checking Onshape for changes… Your unpublished edits are kept.", reloads keeping the edits, then continues into the Publish dialog. Only clashing edits interrupt it. The old "can't be published, press Refresh BOM first" message is gone. (`8cd9edd`)
- **Material warning:** changing a part's material says "Also change the material in Onshape's Part Studio. The BOM doesn't change the model." (and the Publish dialog notes it too). (`ba25930`)
- **Polycarbonate and aluminium parts start with Parasolid only**, including older parts that never had a file choice saved. (`e26f00c`)
- **No colour-only signals:** the server status is a badge with an icon and a word (✓ Online / ◷ Waking up / ✕ Offline / ↻ Checking…); edited cells show ✎ and problem cells ⚠; the Publish dialog's catalog-number notes start with ⇄ / ⚠ / ⓘ; bought parts in the tree are italic. (`e8959e7`)
- The ↺ column is labelled "Revert" (tooltip "Put this row back to its saved values"); the problems count and its « | » arrows are one compact control; Undo / Redo are icons with tooltips. (`ba25930`, `e03edf5`)
- Usage statistics say why something failed (error codes, items, problems, browser), for `#/tele`'s "most common errors". (`761c3ed`)
- Revision shows "—" for vendor parts. (`59925a5`)

## Not tested yet

- In the real panel: the team check, Tree mode, Print / PDF from the side panel, the banner during a real redeploy, the Refresh-keeps-edits dialogs, and a shape change bumping a revision on a real publish (a test in Edge is in progress).
- Firefox.
