# Website update logs

One file per website version: `v<version>.md`, listing what that deploy changed on the website. The extension's logs are in `publish/<version>/`, the server's in `server/changelog/`.

## Version numbers

- The website has its own version, in `site-version.json`; it's shown in the top bar. (`package.json`'s version is the extension's.)
- **Every push to `MASTER` that changes the website is a new website version** (GitHub Pages deploys each push):
  - a normal deploy: **+0.0.1** (e.g. 2.0.1 → 2.0.2);
  - a medium update or batch of fixes: **+0.1.0** (e.g. 2.0.2 → 2.1.0);
  - a large update: **+1.0.0** (e.g. 2.1.0 → 3.0.0).
- Bump `site-version.json` before pushing. Pushes that only change the server, the extension or the logs get no website version.
- The numbers up to 2.0.1 were given afterwards (on 2026-11-21) to the deploys as they happened.

## How the logs are kept

- Entries are written on the `logs` branch, in the next version's file (marked **Unreleased**), and merged into `dev`; the release is one commit on `MASTER`. On push, the "Unreleased" line gets the date.

| Version | Pushed | Highlights |
|---|---|---|
| [3.7.3](v3.7.3.md) | 2026-12-06 | Safer pictures (L9/N5), unused code removed |
| [3.8.0](v3.8.0.md) | 2026-12-06 | Part Studio view in the extension, mass read-only, statistics "latest" fixed |
| [3.9.0](v3.9.0.md) | 2026-12-06 | Extension panel 6.1.1 + 6.1.2 (suppress, Part Studio pictures), panel version shown, statistics "All time" fixed |
| [3.9.1](v3.9.1.md) | 2026-12-06 | Extension panel 6.1.3 (Publish all in Part Studios) |
| [3.9.2](v3.9.2.md) | 2026-12-06 | Extension panel 6.1.4 (Publish ready, no double publish, no false catalog warning) |
| [3.10.0](v3.10.0.md) | 2026-12-06 | Errors in plain words, no blank pages, extension panel 6.1.5 |
| [4.0.0](v4.0.0.md) | 2026-12-06 | Website in Hebrew (ENG / עבר), Tutorials page, header right-click fixed, extension panel 6.1.6 + 6.1.7 |
| [4.1.0](v4.1.0.md) | 2026-12-07 | Tutorials fully in Hebrew (text + media), Hebrew wording, Work Orders pictures fixed, extension panel 6.1.8 |
| [4.1.1](v4.1.1.md) | 2026-12-08 | Work orders: reasons shown again, allowed from any assembly level; header wraps |
| [4.2.0](v4.2.0.md) | 2026-12-08 | Team shared account, error Details, plain-word errors, extension panel 6.2.0 |
| [4.3.0](v4.3.0.md) | 2026-12-13 | Clearer tree line, sticky scrollbar, extension panel 6.3.0 |
| [4.3.1](v4.3.1.md) | 2026-12-13 | Extension panel 6.3.1 |
| [4.3.2](v4.3.2.md) | 2026-12-13 | Extension panel 6.3.2 |
| [4.4.0](v4.4.0.md) | 2026-12-15 | The team's terms everywhere, Item Master, Hebrew tutorials re-recorded, extension panel 6.4.0 |
| [4.4.1](v4.4.1.md) | 2026-12-15 | Bought items called items, one "Catalog No." spelling, הקבוצה, extension panel 6.4.1 |
| [4.4.2](v4.4.2.md) | 2026-12-15 | Bought items say item, not part, in the last few places |
| [4.5.0](v4.5.0.md) | 2026-12-15 | Data Health in Hebrew; bought kits no longer flagged |
| [4.6.0](v4.6.0.md) | 2026-12-21 | Demacia PIM; BOMs, Designer and the new work-order words; extension panel 6.5.0 |
| [4.7.0](v4.7.0.md) | 2026-12-21 | New table layouts; only comments and price editable; no descriptions; panel 6.6.0, server 6.13.0 |
| [4.7.1](v4.7.1.md) | 2026-12-22 | Part type: Regular / Standard / Purchased; opening animation and loading screen; panel 6.6.1, server 6.13.1 |
| [4.7.2](v4.7.2.md) | 2026-12-22 | Work-order numbers; one-page work-order PDF; server 6.13.2 |
| [4.7.3](v4.7.3.md) | 2026-12-22 | G-code, pictures and drawings on work orders; panel 6.6.2, server 6.13.3 |
| [4.7.4](v4.7.4.md) | 2026-12-22 | Drag and drop, G-code beside its picture, drawing previews, Designer column; panel 6.6.4, server 6.13.5 |
| [4.7.5](v4.7.5.md) | 2026-12-22 | AABB-000x parts fit in any assembly; panel 6.6.6, server 6.13.7 |
| [4.7.6](v4.7.6.md) | 2026-12-24 | Columns shrink to 10 characters, titles wrap, numbers centred; panel 6.6.8 |
| [4.7.7](v4.7.7.md) | 2026-12-24 | Tree view hides bought assemblies too; "Hide bought/standard parts" |
| [4.7.8](v4.7.8.md) | 2026-12-24 | Makers as designers; Last updated = revision date; CSV matches the table |
| [4.7.9](v4.7.9.md) | 2026-12-24 | Smooth column dragging; fixed picture column |
| [4.7.10](v4.7.10.md) | 2026-12-28 | Export all STLs, quantity in STL names, Process G-code |
| [4.7.11](v4.7.11.md) | 2026-12-28 | Export all STLs / Parasolids on their column headers |
| [3.7.2](v3.7.2.md) | 2026-12-06 | One extension version in the top bar, plain-language extension notes |
| [3.7.1](v3.7.1.md) | 2026-12-06 | Extension 6.0.0 shown in the top bar |
| [3.7.0](v3.7.0.md) | 2026-12-05 | Six colour themes |
| [3.6.0](v3.6.0.md) | 2026-12-05 | Excel-style table, bulk edits and CNC merge rules on work orders, extension notes |
| [3.5.1](v3.5.1.md) | 2026-12-05 | Work-order "already has one" dialog, files reorganized |
| [3.5.0](v3.5.0.md) | 2026-12-05 | Parts found by catalog number (panel), pictures always visible, safe CSV export, Re-links in Activity |
| [3.4.0](v3.4.0.md) | 2026-12-04 | Work-order exports back, Delete at the top, tree boxes fit; panel fixes (catalog numbers, engineer, usage statistics) |
| [3.3.0](v3.3.0.md) | 2026-12-03 | Security round, work-order deletes |
| [3.2.0](v3.2.0.md) | 2026-12-02 | Extension panel page (/panel/), versions in the top bar, bought parts in the work-order summary, #/server sign-in section |
| [3.1.1](v3.1.1.md) | 2026-11-30 | Tree: Print removed, 100% hidden when it equals Fit |
| [3.1.0](v3.1.0.md) | 2026-11-29 | Assembly tree, "being updated" screen, colour-blind labels |
| [3.0.1](v3.0.1.md) | 2026-11-29 | Taller BOM table; phone work order shows parts first |
| [3.0.0](v3.0.0.md) | 2026-11-29 | Google sign-in, Change Log, grams and $ |
| [2.4.2](v2.4.2.md) | 2026-11-24 | Progress counts bought parts |
| [2.4.1](v2.4.1.md) | 2026-11-24 | Fix: progress after un-finishing a part |
| [2.4.0](v2.4.0.md) | 2026-11-24 | Admin pages: activity, production, revisions, stale orders, files, server |
| [2.3.0](v2.3.0.md) | 2026-11-24 | Bulk delete on #/orphans, admin section in the sidebar |
| [2.2.3](v2.2.3.md) | 2026-11-24 | Revision read-only, work-order Revision column |
| [2.2.2](v2.2.2.md) | 2026-11-24 | Extension version file (no visible change) |
| [2.2.1](v2.2.1.md) | 2026-11-24 | Phones: parts as cards |
| [2.2.0](v2.2.0.md) | 2026-11-23 | Copy list, Open in Google Drive, #/health and #/orphans |
| [2.1.3](v2.1.3.md) | 2026-11-23 | Error codes kept for the extension (no visible change) |
| [2.1.2](v2.1.2.md) | 2026-11-23 | Bought items: Untracked / To buy / Finished |
| [2.1.1](v2.1.1.md) | 2026-11-23 | Tab title shows the assembly (name - BOM / Work Order) |
| [2.1.0](v2.1.0.md) | 2026-11-21 | Quality-of-life round: search, links between pages, save indicator, CSV, progress, phone layout, What's new, charts |
| [2.0.2](v2.0.2.md) | 2026-11-21 18:55 | The website's own version number |
| [2.0.1](v2.0.1.md) | 2026-11-21 18:35 | Follow-ups after the code review |
| [2.0.0](v2.0.0.md) | 2026-11-21 18:23 | Code-review fixes and cleanup (large) |
| [1.3.4](v1.3.4.md) | 2026-11-21 17:28 | Table back to before |
| [1.3.3](v1.3.3.md) | 2026-11-21 16:27 | Row-menu option removed |
| [1.3.2](v1.3.2.md) | 2026-11-21 15:48 | Table options for the extension |
| [1.3.1](v1.3.1.md) | 2026-11-21 14:59 | Marked standard = bought |
| [1.3.0](v1.3.0.md) | 2026-11-17 23:18 | CNC jobs in work orders |
| [1.2.0](v1.2.0.md) | 2026-11-17 22:52 | Show part sizes |
| [1.1.0](v1.1.0.md) | 2026-11-16 22:59 | BOM page views |
| [1.0.1](v1.0.1.md) | 2026-11-15 21:36 | Work-order PDF: catalogue column |
| [1.0.0](v1.0.0.md) | 2026-11-15 20:13 | Standard Parts page, PDF export, safer saves (large) |
| [0.7.0](v0.7.0.md) | 2026-11-15 17:30 | Table fixes and Search Parts |
| [0.6.1](v0.6.1.md) | 2026-11-15 15:40 | Image loading limits |
| [0.6.0](v0.6.0.md) | 2026-11-15 15:05 | First fixes from the code review |
| [0.5.0](v0.5.0.md) | 2026-11-14 23:02 | Catalog-number rules |
| [0.4.0](v0.4.0.md) | 2026-11-14 22:20 | Editable work orders |
| [0.3.1](v0.3.1.md) | 2026-11-14 21:47 | Work-order filters |
| [0.3.0](v0.3.0.md) | 2026-11-14 21:35 | Problem marks, search and checks |
| [0.2.1](v0.2.1.md) | 2026-11-14 21:12 | Standard Content locked |
| [0.2.0](v0.2.0.md) | 2026-11-14 20:56 | Faster loading and images |
| [0.1.4](v0.1.4.md) | 2026-11-14 20:09 | Usage statistics page |
| [0.1.3](v0.1.3.md) | 2026-11-14 19:59 | Frozen table header |
| [0.1.2](v0.1.2.md) | 2026-11-14 19:15 | Standard Content is purchased |
| [0.1.1](v0.1.1.md) | 2026-11-14 19:06 | Work-order creation fix |
| [0.1.0](v0.1.0.md) | 2026-11-14 18:54 | No more user accounts or Onshape-tab app |
| [0.0.4](v0.0.4.md) | 2026-11-14 17:01 | Saved images on the website |
| [0.0.3](v0.0.3.md) | 2026-11-14 16:47 | Privacy policy page |
| [0.0.2](v0.0.2.md) | 2026-11-14 15:49 | Part IDs encoded in requests |
| [0.0.1](v0.0.1.md) | 2026-11-14 14:53 | Groundwork for the BOM extension |
