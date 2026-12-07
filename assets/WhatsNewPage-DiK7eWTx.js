import{E as e,F as t,O as n,c as r,ut as i,w as a}from"./index-Bu8bIt2I.js";import{n as o,r as ee,t as s}from"./WhatsNewTabs-Bio2TU1T.js";var c=`# Website v0.0.1

**Pushed:** 2026-11-14 14:53 (\`cb4d602\`). Groundwork for the BOM extension.

- Shared code for the new BOM side panel in the Onshape extension. No change on the website itself.
`,l=`# Website v0.0.2

**Pushed:** 2026-11-14 15:49 (\`4dcdaea\`). Part IDs encoded in requests.

- Part IDs are encoded in database requests, so IDs with special characters (e.g. "/") load correctly. (\`b797332\`)
`,u=`# Website v0.0.3

**Pushed:** 2026-11-14 16:47 (\`96f5c1c\`). Privacy policy page.

- **New privacy policy page,** needed for the Google sign-in app. (\`8c56075\`)
`,d=`# Website v0.0.4

**Pushed:** 2026-11-14 17:01 (\`14131dc\`). Saved images on the website.

- **The website shows the saved part images,** and fills in missing thumbnails. (\`14131dc\`)
`,f="# Website v0.1.0\n\n**Pushed:** 2026-11-14 18:54 (`b2ca577`). No more user accounts or Onshape-tab app.\n\n- **User accounts, Onshape API keys and the separate Onshape-tab app are removed.** The website no longer asks you to sign in; the extension now publishes BOMs. (`b2ca577`)\n- The BOM panel's single button became **Refresh BOM** and **Publish BOM**, with progress shown while publishing. (`6235fe4`, `ace9e35`)\n",p=`# Website v0.1.1

**Pushed:** 2026-11-14 19:06 (\`f077e31\`). Work-order creation fix.

- Creating a work order no longer fails with "Assembly ID is missing". (\`f077e31\`)
`,m=`# Website v0.1.2

**Pushed:** 2026-11-14 19:15 (\`026d9a0\`). Standard Content is purchased.

- **Onshape Standard Content (screws, bearings...) counts as purchased in work orders.** (\`026d9a0\`)
`,h=`# Website v0.1.3

**Pushed:** 2026-11-14 19:59 (\`d32504c\`). Frozen table header.

- **The BOM table's header row and first two columns stay in place** while you scroll. (\`40e3254\`)
`,g=`# Website v0.1.4

**Pushed:** 2026-11-14 20:09 (\`aa04aa2\`). Usage statistics page.

- **New unlisted /tele page** showing the extension's Onshape usage statistics. (\`aa04aa2\`)
`,_="# Website v0.2.0\n\n**Pushed:** 2026-11-14 20:56 (`49f62c7`). Faster loading and images.\n\n- **Records load in batches** instead of one request each, so pages open faster. (`9fa68c4`)\n- Images load faster and use less memory, are kept until their model changes, and load lazily. (`1dcae1d`, `5b4f934`, `efbd272`)\n- If something takes more than 3 seconds, the page tells you what it's waiting for. (`71cf857`)\n- Choosing STL/Parasolid per part in the extension, and faster table updates. (`49f62c7`, `e7b8f21`)\n",v=`# Website v0.2.1

**Pushed:** 2026-11-14 21:12 (\`a9f254f\`). Standard Content locked.

- Standard Content rows are frozen and locked in the website's tables. (\`a9f254f\`)
`,y="# Website v0.3.0\n\n**Pushed:** 2026-11-14 21:35 (`152c40b`). Problem marks, search and checks.\n\n- Shared table features for the extension panel: a search box, Expand all / Collapse all, red marks on values that would stop a work order, and a preview of what Publish BOM will do. (`152c40b`, `cc6daee`, `b57085d`, `b8862ff`)\n- Opening a part no longer creates an empty part record. (`5e3b8c9`)\n- The project type-checks cleanly (`npm run typecheck`). (`89642bf`)\n",b="# Website v0.3.1\n\n**Pushed:** 2026-11-14 21:47 (`dfe32b8`). Work-order filters.\n\n- **Part filters above the work-order table,** and each work order's assembly image in the work-order list. (`dfe32b8`, `1c0e257`)\n",x="# Website v0.4.0\n\n**Pushed:** 2026-11-14 22:20 (`6cf8a02`). Editable work orders.\n\n- **Edits in the work-order table are saved,** one part at a time. (`9aedc8f`)\n- Every status, method and priority cell is coloured; a **Hide finished parts** filter; Last Updated shown in Israel time; the Name column is read-only. (`8db0814`, `46802fa`, `4d13f1d`, `635c3fb`)\n",S="# Website v0.5.0\n\n**Pushed:** 2026-11-14 23:02 (`9db8dd1`). Catalog-number rules.\n\n- **Creating a work order checks the catalog-number rules.** (`d767953`)\n- Shared code for the extension: catalog-number checks, Hide standard parts / assemblies, marking items as standard, and the extension zips. (`45fca65`, `53e5cc5`, `1f1fbf2`, `9db8dd1`)\n",C="# Website v0.6.0\n\n**Pushed:** 2026-11-15 15:05 (`4548f62`). First fixes from the code review.\n\n- Links open in a new tab safely (`noopener`), and only `http(s)` links are opened.\n- Tables pick up column changes, React warnings in dropdown cells are gone, and arrow keys only move within the same table.\n- A work order built from a BOM that contains itself shows an error instead of loading forever.\n- The theme toggle now applies to the BOM pages too, and a missing-stylesheet error on every page load is gone. (`7eb4e40`-`4548f62`)\n",w="# Website v0.6.1\n\n**Pushed:** 2026-11-15 15:40 (`a829bcd`). Image loading limits.\n\n- Onshape images load at most 4 at a time, rate-limited requests are retried, and a request with no answer for 30 seconds shows as failed. (`7f7e5e6`, `b1e0e49`)\n",T='# Website v0.7.0\n\n**Pushed:** 2026-11-15 17:30 (`d7448e8`). Table fixes and Search Parts.\n\n- **No more ghost or multiplying rows in tables.** (`ccbbacc`)\n- **Search Parts also lists sub-assemblies,** with a "Sub-assembly" badge, and still shows parts if the assembly list fails to load. (`57664b7`, `a547678`)\n- Red (problem) cells explain themselves on hover and focus, and table search opens every parent of a shared sub-assembly. (`59f596a`, `83fd158`)\n',E=`# Website v1.0.0

**Pushed:** 2026-11-15 20:13 (\`0bcb14e\`). Standard Parts page, PDF export, safer saves.

## New

- **Standard Parts page.** Bought items (Onshape Standard Content, vendor parts, items marked standard, and sub-assemblies marked standard) have their own page in the sidebar instead of appearing in Search Parts and on the BOMs page. Nothing in the database is changed; BOM pages, links and work orders still show these items. (\`386f08a\`)
- **Export a work order's parts to PDF.** **Export PDF** (next to "Showing N of M parts") makes a printable list of the parts the table shows, with the current filters and sort order: a large image, name, catalogue number and quantity for each. (\`9241d72\`)
- **Search Parts shows when it's loading or failed:** "Loading...", the actual error, or "No parts have been published yet", instead of always "Nothing found". (\`141ff7d\`)
- **Right-clicking a sub-assembly offers both "Go to Subassembly BOM" and "Show Part Data".** One the team makes opens a read-only summary. (\`6cf62f8\`)

## Safer saves

- **Editing a cell on a BOM page saves only what you changed,** so it no longer undoes someone else's newer changes. Failed saves are listed per part and sent again with the next edit. (\`ed00725\`)
- **Saves report failures, and local testing no longer writes to production.** Saving a part shows "Saved ✓"; a failed cell save shows a "Change not saved" banner. (\`e6e42e2\`)
- **Invalid numbers are rejected instead of saved as 0.** (\`7f00521\`)
- **Part details lock only bought parts.** (\`ea20ed2\`)

## Fixes

- No stale data when switching quickly between BOMs or work orders. (\`0802c28\`)
- Right-click and avatar click on a BOM page open the right part, also when sorted, filtered or the Avatar column was moved. (\`d79ff7d\`, \`7f95743\`)
- BOM and work-order pages show the saved part name, even long ones. (\`f197edb\`)
- "Linked BOMs" in part details loads faster. (\`46e1382\`)
- The last column of every table fills the spare width. (\`b62e82a\`)

## Not tested yet

- The Standard Parts page against the real database, and the PDF export on the live site in browsers other than Chrome.
`,D=`# Website v1.0.1

**Pushed:** 2026-11-15 21:36 (\`d52c674\`). Work-order PDF: catalogue column.

- **Work order PDF: the catalogue number has its own column** ("Catalogue #", between Name and Qty, with "-" when empty). It was small grey text under the name. (\`d52c674\`)
`,O=`# Website v1.1.0

**Pushed:** 2026-11-16 22:59 (\`dd49849\`). BOM page views.

- **Three views of a BOM:** a **View** switch above the table on a BOM page: **Single-level** (the default: sub-assemblies are rows, like parts), **Structured** (open a sub-assembly with ▶ to see its own parts) and **Flattened** (every sub-assembly already open, like the extension). Quantities are per parent, edits are kept when you switch views, and the browser remembers the view. (\`cd99eb5\`)
- *Tested:* checked in a real browser by the user on 2026-11-16.
`,k="# Website v1.2.0\n\n**Pushed:** 2026-11-17 22:52 (`5cdbcd9`). Show part sizes.\n\n- **Show part sizes.** A **Show size** checkbox on the BOM page and the work-order page adds a read-only **Size** column after Name, e.g. `25 × 8 × 8 mm`. Sizes come from Publish BOM in the extension, so it's empty for parts published earlier and for bought parts. (`b53260a`)\n- A column that's shown appears next to its neighbour, not at the far right. (`420e89f`)\n",A=`# Website v1.3.0

**Pushed:** 2026-11-17 23:18 (\`b9e253a\`). CNC jobs in work orders.

- **Merge work-order parts into CNC jobs:** parts cut together in one CNC run (same thickness and material) share one G-code link. A **CNC merge** card suggests jobs; right-click a part for **Select for CNC merge** / **Merge selected** / **Remove from CNC job**. Merged parts share one Links cell spanning their rows; each keeps its own status and progress. The PDF export doesn't show jobs. (\`0f88dd2\`, \`6c4c647\`)
- **New work orders fill in the manufacturing method:** STL → "Printed", Parasolid → "CNC", both or neither → "Manual". (\`981f030\`)
- Needs the server redeployed on Render, or merging fails.
`,j=`# Website v1.3.1

**Pushed:** 2026-11-21 14:59 (\`bda8c0c\`). Marked standard = bought.

- **Items marked standard in the extension count as bought everywhere:** work-order creation skips their checks and adds them as Purchased; they're locked on the BOM page, in Part details and in work orders, and left out of CNC suggestions. Only older records with just the "Standard part" mark change. (\`cf8a95a\`)
`,M="# Website v1.3.2\n\n**Pushed:** 2026-11-21 15:48 (`fd76b5e`). Table options for the extension.\n\n- No visible change: the shared table got options the extension used (a row menu, a picture badge, a per-row open button). (`fe511b9`, `745a04b`)\n",N=`# Website v1.3.3

**Pushed:** 2026-11-21 16:27 (\`d2024bf\`). Row-menu option removed.

- No visible change: the table's row-menu option was removed again. (\`d2024bf\`)
`,P="# Website v1.3.4\n\n**Pushed:** 2026-11-21 17:28 (`b327961`). Table back to before.\n\n- No visible change: the badge and open-button options were removed too, so the table is exactly as it was before 1.3.2. (`fa2e811`, `b327961`)\n",F="# Website v2.0.0\n\n**Pushed:** 2026-11-21 18:23 (`2a88742`, merging `fix/web` as `22571a1`). The fixes and cleanup from the code review: a large update.\n\n## New\n\n- **The top bar shows the running version** next to the title, in small grey text. Since 2.0.2 that's the website's own version (`site-version.json`). (`d89c9df`)\n\n## Fixes (from the code-review checklist)\n\n- **Part Portal's Download STL and Download Parasolid buttons work.** They always failed before. A button is greyed out when that file doesn't exist, and a failed download shows a message instead of doing nothing. (B1, `5c12c17`)\n- The Parasolid download is now named `<part>.x_t`, the standard extension that CAD programs open (it was `.parasolid`). (`371155d`)\n- **New work orders get the right quantities.** Each part's total used to be its quantity in one parent only: a sub-assembly's own quantity wasn't multiplied in, a sub-assembly used twice was counted once, and a part used in several sub-assemblies got a separate line for each. Now each part gets one line with its full total, the same numbers the work-order page shows. Existing work orders aren't changed. (B2, `2d4e822`)\n- **A sub-assembly bought whole (marked standard, or with a vendor) is one \"Purchased\" line in a work order.** Its insides aren't listed, and they aren't checked for material or engineer, which used to block creating the work order. This applies on the work-order page too, so **existing work orders show such a sub-assembly as one Purchased line instead of its inner parts** (any progress recorded on those inner parts is no longer shown). (B8, `278ec81`)\n- On a work order, **\"Show Part Data\" on a bought sub-assembly line opens its summary** (picture, name, catalog number, description, Open Onshape), the same as on the BOM page. (`36ea642`)\n- **A work order follows its assembly's current BOM, and says so:** a grey note under the title reads \"Parts and quantities follow the assembly's current BOM: publishing it again updates this work order.\" New work orders no longer store quantities nobody used, and merging into or removing from a CNC job drops parts that are no longer in the BOM. (B9, `f727d21`)\n- A work order no longer flashes an empty table before it loads, and one without a BOM says so instead of showing nothing. (W5, `9bb667f`)\n- The \"Create work order\" form can't be closed by clicking outside it while it's creating. (W6, `e9642b7`)\n- If \"Show Part Data\" can't load a part, you're told, instead of nothing happening. (W7, `afca27b`)\n- An empty BOMs list says \"No BOMs published yet\" instead of showing a blank table. (W8, `30b9651`)\n- If the work-order list fails to load, you see the real error, not a misleading second one. (W9, `6f9ecc0`)\n- A mistyped address goes to the Home page instead of quietly showing it under the wrong address. (W11, `0bf51de`)\n- **The privacy policy now describes the extension's usage statistics** (what's recorded, that records are deleted after about 6 months, where they can be seen) and what's kept in the browser (BOM copies, image cache, display settings). (S3, `7ca8d73`)\n- The sidebar's buttons can't be reached with the Tab key while it's closed. (W12, `ee0bb64`)\n- A file download can no longer be cancelled by the browser right after it starts. (W15, `028af0c`)\n- A download that gets an unexpected answer from the server shows an error instead of saving an empty or broken file. (W16, `78daf59`)\n- **The browser tab says \"Demacia BOM\"** instead of \"bom-app\". (W18, `d0a157e`)\n- A BOM page asks the server for its assembly once instead of twice, and a work order's header picture can't show the previous work order's when you switch quickly. (P6, `25bcd78`)\n- **Creating a work order is faster:** each assembly in the tree is loaded once and in parallel, instead of twice and one at a time. (P5, `08fe219`)\n- **Work orders open and are created with far fewer requests:** the BOM page, the work-order page and work-order creation now load an assembly the same way, one request per level instead of one per sub-assembly. The quantities and lists are unchanged. A sub-assembly missing from the database now says so plainly instead of showing the server's \"404\" text. (R2, `346e921`)\n- **A work order's header shows the assembly's catalog number** instead of always \"N/A\". (T1, `08475c7`)\n- **New work orders get a long random ID** (and so a longer address, /workOrder/<id>), so two people creating one at the same moment can't collide. Existing work orders keep their IDs and addresses. (W17, `c5de334`)\n- Each page of the site loads the first time you open it, so the first page appears faster; \"Loading...\" shows briefly the first time. **After a new version is deployed, a tab that was already open reloads itself** when it next changes page, instead of breaking. (P11, `79f2ce7`)\n- **No dark flash when the site opens in light mode:** the right colours show from the first moment, and all parts of the page share one theme setting. (W13, `caaa5fc`)\n- The PDF export always frees the memory of its pictures, even when drawing one fails. (T6, `ddbcbe8`)\n- Tables stay smoother: scrolling and clicking no longer redraw the whole table, and the bottom scrollbar's size watcher isn't rebuilt after every edit. (P2, P12: `304e5c4`, `cbd65bf`; also in the extension panel)\n- Internal fixes with no visible change: a failed image-cache write is handled, a work-order save helper no longer changes on every edit, and lint warnings cleaned up. (T5, P7, P8, C11: `4e49c78`, `9501473`, `43a9031`)\n- Code cleanup with no visible change: data types match what the server stores, server errors are proper error objects (a cancelled request is no longer reported as a network error), shared CNC-job defaults, and dead code and unused CSS removed. (T1, T2, T3, X3, X4, X6: `08475c7`, `4458694`, `9328314`, `ab043e5`, `c7cc588`, `7d80cb2`)\n- Lint warnings cut from 23 to 1: the request code is split into separate files (API, images, the image component, the server address), work-order option lists have their own file, and pages no longer reset their state inside effects (opening a different BOM or work order now starts a fresh page). No visible change. (C11: `f2d90d2`, `5a3dfa6`, `f949048`)\n- **The BOM and work-order pages share their building blocks** instead of each having its own copy: one image viewer (was 7 copies), one \"bought part\" rule, shared Onshape-link and download columns, one dialog frame, one right-click menu helper, one delayed-save helper and one header card. No visible change, except that a vendor field holding only spaces no longer counts as a vendor on the BOM page, and the work-order header's \"NO IMAGE\" placeholder has the BOM header's grey. (R3, R4: `7b07681`, `b3535e6`, `5b47b73`, `8a58541`, `0c3a018`, `ea22d8e`, `05406aa`)\n- The work-order page's code was split up (CNC jobs, filters, PDF export, loading), from about 860 to about 440 lines. No change in behaviour. (R7: `33a7b42`, `3b4dc76`, `7e96b9a`, `dae4653`)\n- **The shared table was split into smaller pieces** (cell, editing box, visible-rows logic, column resize, column reorder, scroll sync, problem tooltips), from about 950 to about 440 lines, and is now typed by its row type. Its look and behaviour are unchanged, on the website and in the extension panel. (R5, T4: `82b1cd4` … `5b8279f`, `6631013`)\n- More cleanup with no visible change: the server address is built in one place, one red error banner component, and clearer names for folders, files and types (the \"Qty Per Assembly\" label and the stored field names stay as they are). (R8, R11, X5: `a6c4e5d`, `91f195e`, `ff2a32f`, `9819f7d`)\n- The two theme CSS files are merged into one `table.css`, and the repeated light/dark colour classes come from one shared helper. Nothing looks different. (R6, R11: `99f02e7`, `02ccb1a`)\n- **Clicking a part's picture on a work order opens the image viewer again after the Avatar column has been moved,** and on rows of a merged CNC job. (B5, `22fe2fb`)\n- **A failed save on a work order no longer loses your change.** It's sent again with your next edit of that part, as on the BOM page. The \"Couldn't save\" banner stays as it was. (B6, `9d827b1`)\n- **Saving in Part Portal no longer overwrites changes the extension published while the dialog was open.** Only the fields you changed are sent, and nothing is sent if you changed nothing. (B7, `1ebe56f`)\n- On bought parts (vendor, Standard Content or marked standard), Part Portal's **Save / Upsert Part** button is greyed out, with a note that they're edited in the extension. Before, it could be clicked and showed \"Saved ✓\" without saving anything. (B7, `4f3ba23`)\n- The clear buttons in the search boxes on the Search Parts and Work Orders pages change colour on hover again. (B17, `6b8be3c`)\n- **The work-order PDF shows the \"Assembly:\" line again.** (B18, `2a467a6`)\n- The BOM page's **Open CAD** button is greyed out when the part's Onshape link is incomplete, instead of opening a broken page. (B19, `797038d`)\n- Part Portal's **Open Onshape** is greyed out when there's no link. (B20, `ae281f3`)\n- **Part Portal has one Open Onshape button,** next to the STL and Parasolid downloads. The duplicate \"Open CAD Link ↗\" next to Save is gone. (B20, `cc1cfe0`)\n- **The STL / Parasolid downloads on the BOM and work-order pages use the same server as the rest of the site,** and a failed download shows a message instead of doing nothing. (B3, `bcb19fe`)\n- **Editing a work-order cell no longer moves rows around.** A part that leaves its CNC job goes back to its place in the BOM. (B24, `378a548`)\n- **Typing in a CNC job's Links cell no longer flickers back to older text** when a save answer arrives late. (B23, `968f448`)\n- **Right-clicking a CNC job's shared Links cell acts on the part on that line,** not always on the job's first part. (\"Remove from CNC job\" used to remove the wrong part.) (B25, `f2d0a45`)\n- **The BOMs page loads at once,** without one extra request per BOM and the \"Structuring assembly tree...\" wait. (P1, `4886ab3`)\n- Telemetry page: switching the date range quickly can't show an older range's data, and a selected user who isn't in the new range falls back to all users. (W1, W2: `dc24aa4`, `cbacae5`)\n- **Sub-assembly rows on the BOM page are read-only,** like bought items. Edits to them showed on screen but were never saved; sub-assemblies are edited in the extension. (B4, `fde49bd`)\n- **After saving in Part Portal, the list or table behind it shows the new values** right away, instead of the old ones until a reload. (W4, `79799f3`)\n- An internal fix to how BOM-page edits are kept in memory. (W3, `cafabff`)\n\n## Tables (also in the extension panel)\n\n- **Right-click works normally on table rows again,** including copy and paste inside a cell. The BOM and work-order pages keep their own \"Show Part Data\" menu. (B15, `d1406d3`)\n- Dragging a column edge to resize can't get stuck following the mouse any more. (B16, `7526b07`)\n- The column menu (Move Left / Move Right) closes when you click anywhere outside it. (W10, `4443c0a`)\n- A row's picture never briefly shows the previous picture when the row changes. (W14, `5c84dcc`)\n\n## For developers\n\n- Pushes that only change the server, Markdown files or the release notes in `publish/` no longer redeploy the website. (C6, `1a8c582`)\n- `vite.config.js` is type-checked, `main.tsx` imports `./App` correctly, and the README's BOM route is corrected. (C7, C8, C10: `1c9e600`, `c89c5b5`, `cd4743e`)\n- `npm run build` (the website) stops with an error when `VITE_CLIENT_URL` isn't set, instead of quietly using the production address. The GitHub Pages deploy already sets it. The extension build is unchanged. (C9, `9961bb6`)\n\n## Decided, not done\n\n- Old work orders made before extension 3.2.0 keep the saved status and links of hidden copies of a part hidden; re-enter them on the combined row (B22, the user's choice).\n- Restricting who can open the statistics page (/tele) waits for the sign-in project.\n\n## Not tested yet\n\n- No work order was created with the fix, since that writes to the database. No actual download was tried in a browser (it needs the server with Drive access). Type check and build pass.\n",I=`# Website v2.0.1

**Pushed:** 2026-11-21 18:35 (\`deda789\`). Follow-ups after the code review.

- No visible change on the website, apart from the top bar: it showed "v4.0.0", the extension's version, because both still shared \`package.json\`. Fixed in 2.0.2. (\`d296764\`)
- The slow-request notice's code was split into two files. (\`b95999f\`)
`,L="# Website v2.0.2\n\n**Pushed:** 2026-11-21 18:55 (`d9acd3a`, with the reorganised logs `11799a1`).\n\n- **The top bar shows the website's own version** (from `site-version.json`), e.g. \"Bom App v2.0.2\", instead of the extension's. The extension keeps its version in `package.json`. (`d9acd3a`)\n",R='# Website v2.1.0\n\n**Pushed:** 2026-11-21. The quality-of-life round: a medium update (+0.1.0).\n\n## New\n\n- **Press `/` to jump to the search box** on the Parts, Standard Parts, BOMs and Work Orders pages; Esc clears it. **The BOMs page has a search box** (name or catalog number). (QW1, `fea957e`)\n- **Search Parts also finds parts by material, engineer, description and vendor,** ignoring case and extra spaces, and highlights the matching text. (QW2, `fea957e`)\n- **Share a part by link:** Part Portal has a **Copy link** button, and opening that link (`…/#/partSearch?part=<id>`) opens the part\'s card directly. While a part is open on any page, the address includes it, so you can copy the address too. The extension\'s "Open on the website" uses the same link. (QW5, `0cec75e`)\n- **Copy a catalog number with one click:** a small copy icon appears next to catalog numbers on hover (part cards, BOM / work-order / sub-assembly headers, Part Portal, the work-order list), with a short "Copied" note. Inside the BOM and work-order tables it comes later. (QW6, `0cec75e`)\n- **A save indicator next to the BOM and work-order tables:** "Saving…" while edits are being sent, "Saved ✓" for a few seconds after, and "Not saved" in red when a save fails (the red error box stays too). (QW12, `909f9ee`)\n- **A warning before leaving with unsaved edits:** closing or reloading the tab, or clicking a sidebar link, while an edit is still being saved or has failed asks first. (QW13, `306ebf6`)\n- **Pulsing grey placeholders while lists and tables load,** instead of "Loading…" text. (QW20, `aa3fd89`)\n- **Totals in the header card,** in the middle next to the description and engineer: on a BOM page "N parts · total quantity Q", on a work order "N parts · Q pieces · F finished (P%)". (QW11, `2251607`)\n- **A BOM page lists its work orders** (name, owner, date; click to open), and **a work order has an "Open BOM" link** back to its assembly. It works with the current server too. (QW4, `d1eec77`)\n- **Breadcrumbs on BOM pages** (Robot › Arm › Gripper) for the path you came through, and a **"Used in"** line listing every assembly that contains this one. Each shows the assembly\'s picture and opens it on a click. The path is kept in the address, so it survives a reload or a shared link. "Used in" appears once the new server is deployed. (QW3, `8a05f43`)\n- **"Last published <date time> by <name>"** on the BOM page header. The name shows for saves made with the new server and extension; older records show just the time. Website edits are recorded as "website". (QW22, `a4c29b3`)\n- **The work-order PDF always has a Size column and a "Done ☐" column** to tick by hand. (QW17, `0efe954`)\n- **Export CSV** on the BOM page and the work order: the rows and columns the table shows, in the shown order, ready for Excel (Hebrew included). (QW9, `1093552`)\n- **The Work Orders list shows each work order\'s progress** in the bottom middle of its card (a bar of finished / made parts and a count per status), and can be filtered by owner or "has unfinished parts" and sorted by newest, oldest or name. The progress needs the new server. (QW14, `81cde11`)\n- **The image viewer zooms** (mouse wheel or pinch, up to 4×, drag to move around), **← / → show the previous / next picture** in the same table, and Esc closes it. (QW23, `f4eb0dc`)\n- **Click the version in the top bar for "What\'s new":** every website version, built from these update logs (`src/upd. logs/`). (QW21, `abd98a9`)\n- **Printing a BOM page prints just the table:** no sidebar, top bar, buttons or menus, full width in black on white, with the header row repeated on every page. (QW27, `874002c`)\n- **Charts on the statistics page (/tele):** requests per day by kind, requests per user, and failures per day, in the current theme. They use the new server\'s totals and a chart library (Recharts, a new package, loaded only on that page). (QW28, `9c62dba`)\n- **Tables remember their columns** in this browser: widths, order, sort and hidden columns, per page. Right-click a column header for **Columns…** (a checkbox per column) and **Reset columns**. The extension panel doesn\'t use this. (QW7, QW8, `767297b`)\n- **The website works on phones and tablets:** nothing overflows sideways; header cards stack; list columns that don\'t fit move under the name instead of being cut off; toolbars wrap; frozen table columns take at most half a narrow table; dialogs nearly fill a phone screen and close with Esc or a tap outside; bigger tap targets. Checked at 320, 390, 820 and 1440 px wide in the browser\'s device mode. (QW25, `25fb61c`)\n- **Messages appear as small notes in the bottom-right corner** (red for errors, grey for information) that close by themselves after a few seconds or on a click, instead of browser pop-ups you had to dismiss. (QW19, `b39f9c6`)\n- **When you move around with the keyboard, the focused button or field gets a clear blue outline** (not when clicking with the mouse), and in light mode the faintest grey text (like "NO IMAGE") is a shade darker so it\'s readable. (QW26, `700f41e`)\n\n## Changes\n\n- A part size is always listed longest side first, even for an unusual bounding box (found by the new tests; sizes shown today don\'t change). (`e5e538e`)\n- **BOM pages, work orders and work-order creation load an assembly in one request** from the new server\'s tree route, instead of one per level. With the current server they fall back to the old way. (`8c0a8dd`)\n- Screen readers announce the table\'s open/close buttons, sort direction and dialogs, and skip decorative symbols. Nothing visible changes. (QW26, `72ee261`)\n- Code moves with no visible change: the `Subpages` folder name, and random IDs for added table rows. (O5, O6: `4bc24db`, `84f77d1`)\n\n## For developers\n\n- **Unit tests:** `npm test` runs 23 tests (vitest, a new development package) for the tree loading, the table\'s rows, CNC groups and part sizes. (QX1, `29ee428`)\n- **A checks workflow on every push and pull request** (`.github/workflows/checks.yml`): install, type check, lint, tests, the website build and both extension builds. Deploying is unchanged. (QX2, `026b770`)\n\n## Not tested yet\n\n- Nothing in a browser yet.\n',z=`# Website v2.1.1

**Pushed:** 2026-11-23. A small update (+0.0.1).

## Changes

- **The browser tab shows which assembly you're looking at:** "<assembly name> - BOM" on a BOM page and "<assembly name> - Work Order" on a work order (e.g. "Chassis - BOM"), so several open tabs can be told apart. Without a name, the catalog number is used. Other pages keep "Demacia BOM". (\`41f17c4\`, \`2b0906f\`)
`,B=`# Website v2.1.2

**Pushed:** 2026-11-23. A small update (+0.0.1).

## Changes

- **Bought items in a work order have their own status:** Onshape Standard Content, parts marked standard, vendor parts and bought sub-assemblies choose between **Untracked**, **To buy** (orange) and **Finished** (green), instead of the manufacturing list. New work orders still start them at "Untracked". In older work orders, a bought item saved as "Finished Manufacturing" shows as Finished and any other manufacturing status as To buy; nothing is rewritten until you pick a status. Finished also hides it with "Hide finished parts". Their method stays "Purchased", and they don't count towards the progress bars and totals, which only count made parts. (\`68aca0b\`, \`61c1e18\`)
- **The Work Orders list's status line counts made parts only,** so it matches the progress bar (needs server 4.1.1).
`,V=`# Website v2.1.3

**Pushed:** 2026-11-23. A small update (+0.0.1).

## Changes

- No visible change: request errors keep the server's error code and request ID, so the extension can explain a "catalog number already used" refusal precisely. (\`e6dd09b\`)
`,H=`# Website v2.2.0

**Pushed:** 2026-11-23. A medium update (+0.1.0).

## Before you deploy

- **Redeploy the server (5.1.0) on Render**: \`/health\` and \`/orphans\` need its new routes. Until then they show a load error.

## New

- **Work orders: "Copy list"** button, under the CNC merge card on the left. It copies the parts currently shown (after filters, in table order) as plain text for messages to suppliers or WhatsApp: a header line with the work order's name and date, then one line per part, e.g. \`5635-25-100 – Bracket ×4\`. Invisible left-to-right marks keep each line in order when names are in Hebrew. A message says "Copied N parts". (\`e0bf11e\`)
- **Right-click "Open in Google Drive"** on any image, STL or Parasolid stored in Drive. In the BOM and work-order tables it's the last item of the row menu when you right-click that cell (greyed out when there's no file). Everywhere else (page titles, breadcrumbs, the BOM and work-order lists, part search, the part card, the image viewer) right-click shows a one-item menu. Images that aren't in Drive keep the browser's menu. (\`0819abe\`)
- **Two unlisted pages** (not in the menu; type the address):
  - **\`#/health\`, Data health:** every problem in the database from the server's check, one collapsible section per problem type, with count chips at the top that jump to their section, "Last checked", Refresh and a filter box. Each item links to its part card or BOM page, with the assemblies it's used in. Errors (red) are records a BOM points to that aren't saved; everything else is a warning (amber): problems that keep an item out of work orders. The "Not in any assembly" section says "Talk to Eyal for further questions." (\`4b8372a\`)
  - **\`#/orphans\`, Parts in no assembly:** each such part as a card with all its data, newest first, with a filter box. Each card has a **Delete…** button: the dialog asks for the admin secret (remembered for that browser tab), says how many of its files go to the Drive trash, and shows the result (deleted, or refused with the reason, e.g. "used by assembly Robot"). (\`2e39be7\`)
- \`#/health\` and \`#/orphans\` fit a phone screen.

## Not tested yet

- Copy list and the Drive menu were checked in a browser on the local site. \`#/health\` and \`#/orphans\` were checked only with made-up server replies, not against the real server.
- The Drive menu on a breadcrumb picture replaces the browser's "Open in new tab" for that picture (the breadcrumb's text keeps it).
`,te=`# Website v2.2.1

**Pushed:** 2026-11-24. A small update (+0.0.1).

## New

- **Phones: parts as cards.** On a screen narrower than 640 px, the BOM and work-order pages show one card per part instead of the wide table: image, name, catalog number, a large ×quantity, and a "Bought" or "Sub-assembly" tag. Tapping a card opens the part card; a sub-assembly card also has "Open its BOM ›". (\`f5b80fd\`)
  - On work orders, each card has **Status and Priority** as coloured chips you can change, with the same choices and rules as the table (bought items: Untracked / To buy / Finished).
  - A **Table view / Card view** button (phones only) switches back to the table; the choice is remembered in the browser.
  - Copy list and Export PDF work from the cards; Export CSV is greyed out in card view.
  - Desktop doesn't change.

## Not tested yet

- Checked in a desktop browser narrowed to 390 px, not on a real phone.
`,U=`# Website v2.2.2

**Pushed:** 2026-11-24. A small update (+0.0.1).

## Changes

- No visible change: the website now publishes the extension's latest version (\`extension-version.json\`), which the extension's "Update available" tag reads. (\`71879c8\`)

## Known problems

- **Revision:** the server (5.2.0) now sets part revisions itself and ignores the Revision typed on the website, so editing Revision on the part card or in the BOM table does nothing. The website's read-only Revision (and a work-order column) comes in the next version.
`,W=`# Website v2.2.3

**Pushed:** 2026-11-24. A small update (+0.0.1).

## Changes

- **Revision is the server's number, read-only.** Parts show a whole number that the server raises when their data changes (server 5.2.0); it can't be typed any more. "—" for standard parts. (\`ce364bd\`)
  - On the part card, in the BOM table, in a **new Revision column in the work-order table** (after the catalog number), on the phone cards ("5635-25-100 · Rev 3 · Bought") and on \`#/orphans\`.
  - After saving a part, its new revision shows straight away.
  - Old hand-typed values (e.g. "B") show as they are until the revisions are started at 1 on the server.

## Not tested yet

- Checked with made-up data only, not against the real server.
`,G=`# Website v2.3.0

**Pushed:** 2026-11-24. A medium update (+0.1.0).

## Before you deploy

- Needs server 5.3.0 (admin check route) for \`#/admin\` to unlock.

## New

- **\`#/orphans\`: bulk delete.** A "Bulk delete" button shows checkboxes on the cards and a bar with "Delete all shown (N)…", "Delete selected (N)…" and Cancel. Only parts the filter shows can be selected. The confirm dialog lists the parts and how many files go to the Drive trash; the result lists every part (deleted, not deleted with the reason, or not tried). More than 200 parts go in batches of 200. The per-card Delete stays. (\`b98db2a\`)
- **Admin pages in the sidebar.** On the hidden page \`#/admin\`, enter the admin secret once: that browser then shows an "Admin" section at the bottom of the sidebar with Onshape Footprint (\`#/tele\`), Data Health (\`#/health\`), Parts in No Assembly (\`#/orphans\`) and Admin (to lock it again). The browser remembers only that it's unlocked, never the secret; deleting still asks for the secret once per tab. (\`802ff5f\`)

## Not tested yet

- Both were checked with made-up server replies, not the real server.
`,K='# Website v2.4.0\n\n**Pushed:** 2026-11-24. A medium update (+0.1.0).\n\n## Before you deploy\n\n- Needs server 5.4.0: the new pages read admin-only routes from it.\n\n## New\n\n- **Admin pages, in the sidebar\'s ADMIN section** (unlocked at `#/admin`). A browser that isn\'t unlocked sees "This is an admin page. Unlock it at #/admin". The new pages\' data needs the admin secret, asked once per tab. `#/tele`, `#/health` and `#/orphans` are behind the same lock now. (`6a95b1c`)\n  - **`#/activity`:** a live feed of what happened: new parts, revision changes, deletes, publishes, work-order changes, Drive sorts and cleanups. Filters by kind, person and text; 100 at a time with "Load more"; new events appear every 30 s. (`0352764`)\n  - **`#/production`:** a manufacturing board. Totals (open orders, blocked, still to buy, no material), parts waiting per process (CNC, Printed, Manual…), and a card per open work order with its progress and a red "Blocked" line when something is still to buy or has no material. Finished orders go in a collapsed "Done" list. (`5175539`)\n  - **`#/revisions`:** parts whose revision went up ("rev 3 → 4"), with the fields that changed, who and when, and **every** open work order that has the part (⚠ on all of them: red when it\'s already being made, made or bought, amber otherwise). (`aabbda4`)\n  - **`#/stale`:** work orders whose parts changed since the order was made: "rev 2 → 4 · qty 4 → 6", "added to the BOM", "removed from the BOM". Exact for work orders made from now on; older ones are greyed as "maybe changed". (`904f113`)\n  - **`#/files`:** the Drive overview: counts and sizes of images, STL and Parasolid; missing files; parts that want a file but never got one; the largest files; and **files no record uses**, deletable exactly like `#/orphans` (per file or in bulk, to the Drive trash). (`ce8655f`)\n  - **`#/server`:** version, uptime, database / Drive / Render status, the last Drive sorts and cleanups, wrong admin secrets, and response times per route. (`0b5d58a`)\n  - **`#/tele` additions:** extension versions in use (who\'s on an old one), Publish BOM success rate and time, and the most common errors. (`a0873ea`)\n- The sidebar scrolls when its items don\'t fit a short screen. (`904f113`)\n\n## Not tested yet\n\n- Every page was checked with made-up server replies only, not the real server.\n',q=`# Website v2.4.1

**Pushed:** 2026-11-24. A small update (+0.0.1).

## Fixes

- **Un-finishing a work-order part didn't update the progress.** Finishing a part also set its Priority to "Finished", but changing the status back left it there, so the part still counted as finished (in the header's "25/26", the chips, "Hide finished" and the work-order list), even after a reload. The link now works both ways: a status that's no longer finished sets Priority to Medium, and a Priority changed away from "Finished" sets the status to "In manufacturing" (or "To buy" for bought items). Lines already saved that way are repaired by the server's one-off repair (server 5.4.1). (\`35418e9\`)
- **Revision:** a made part without a revision number yet shows "1" (the server's rule) instead of a blank; vendor parts show "—" like other standard parts. (\`93e4714\`)
`,J=`# Website v2.4.2

**Pushed:** 2026-11-24. A small update (+0.0.1).

## Changes

- **Work-order progress counts bought / standard parts too.** "Finished" now covers every line, made and bought (e.g. "43/46 (93%) finished" instead of "24/26"): a made part is finished at "Finished Manufacturing", a bought one at "Finished" (or Priority "Finished"). Lines set to "Untracked" aren't counted, so the bar can reach 100%. Same everywhere: the work-order page, the work-order list (and its "Only with unfinished parts" filter), and \`#/production\`. "Hide finished" and the chips are unchanged. (\`23c2204\`, with server \`51338c6\`)
`,Y='# Website v3.0.0\n\n**Pushed:** 2026-11-29. A large update (+1.0.0): **Google sign-in.**\n\n## Before you deploy\n\n- Needs server 6.0.0 (sign-in routes), with `SESSION_SECRET`, `GOOGLE_SIGNIN_CLIENT_ID` and `ADMIN_EMAIL` set on Render.\n- The deploy passes the sign-in client ID to the build (`.github/workflows/deploy.yml`). Locally, sign-in works only on `http://localhost:5173`.\n\n## New\n\n- **Sign in with Google** in the top bar (Google\'s own button; just the icon on phones). Signed in: your picture and first name, with a menu showing your email, "Admin" for the admin account, and Sign out. A sign-in lasts 30 days. A Google account that isn\'t on the team list stays signed out: "<email> isn\'t on the team list. Ask Eyal to add it." (`6f27a9d`)\n- **Signed out, the website is look-only:** Home, Search Parts and Standard Parts. No work orders (the sidebar item is hidden; a work-order link shows "Team members only: sign in…" and opens the page right after signing in), no "Create Work Order", read-only tables and part card. Reading, images, downloads, Copy and Open in Drive / Onshape still work. (`68af530`)\n- **The admin account needs no secret:** signed in as the admin, the ADMIN section and every admin page and delete just work. Signed out or as a member, admin pages say who can open them. The admin secret stays as a backup (`#/admin`). `#/tele` and `#/orphans` are admin-only; `#/health` moved to the main sidebar for every signed-in member. (`82c5270`)\n- **Change Log (`#/changes`, admin):** every change made anywhere: who, from where (website, extension, admin secret, script, server cleanup), which record, and each field\'s old → new value. A publish from the extension folds into one line ("Amit published from the extension · 3 changes"). Filters by person, kind and source; "only this" for one record; deletes keep the old record behind "show details". (`8e817e0`)\n- "Last updated by" shows the person\'s name (from the team list) instead of "website".\n- **"Hello, <first name>"** next to your picture in the top bar (just the picture on phones). (`8d1bb58`)\n\n## Changes\n\n- **Mass is in grams and price in dollars** everywhere: "Mass (g)", "Price ($)", "4 g", "$12". Mass is still stored in kilograms; typing grams on the website saves kilograms, so the extension and the data are unchanged. Empty mass and price show "—" instead of 0. (`ea7d4dc`, `457279f`)\n- **Standard parts\' card says why it\'s locked** ("Standard part: edit it in Onshape"), shows its fields as text and has no Save button, instead of a Save that did nothing. The button on other parts says "Save part". (`dad07ae`, `6c076c9`)\n- **BOM view buttons say what they show:** "This level", "Tree" and "Tree, all open". (`7be3bbd`)\n- Right-click menus close on Escape, a click elsewhere, scrolling or switching windows. (`798cbfe`)\n- Long names cut short in tables show the full text on hover. (`783ef76`)\n- "Open Onshape" follows one rule in the BOM table, the work order and the part card (none for standard parts). (`66e08f6`)\n- `#/activity` shows work-order edits in words ("changed status, priority of 2714-1111 in work order 2714-0000"). (`3f7eecf`)\n\n## Security\n\n- Stored Onshape links only open when they\'re `https://` on onshape.com, so a planted link can\'t send anyone elsewhere. (`60fcccf`)\n\n## Not tested yet\n\n- Tested end to end on 2026-11-28 in Chrome on a local server against a copy of 2714-0000 in a separate test database (deleted afterwards): real Google sign-in, signed-out limits, admin pages, a part edit and a work-order edit showing in the Change Log, Revisions and Stale Orders. Not yet on the live site.\n- The phone layout of a work order and a taller BOM table came in 3.0.1.\n',X=`# Website v3.0.1

**Pushed:** 2026-11-29. A small update (+0.0.1).

## Changes

- **BOM page on a computer: the table is tall enough for many rows.** It fills the screen below the header instead of a short box (about twice as many rows on a typical screen). (\`9571730\`)
- **Work order on a phone: the parts come first.** Right after the header there's one row with **Filters** (showing how many are on, and "Showing N of M parts"), Copy list and Table / Card view. The filters open from that button. The CNC-merge note (merging is a right-click on a computer), the "parts follow the BOM" note and "Show size" in card view are hidden on phones. Computers are unchanged. (\`7441bb6\`)

## Not tested yet

- Checked in a browser at phone (390 px) and computer widths on the local site, not on a real phone.
`,Z=`# Website v3.1.0

**Pushed:** 2026-11-29. A medium update (+0.1.0): **the assembly tree.** Follow-ups are 3.1.1 to 3.1.4.

## Before you deploy

- Needs server 6.1.0 for the "being updated" screen to tell updating, waking up and database problems apart (without it, it still shows "waking up" when the server doesn't answer).

## New

- **Assembly tree diagram.** A "Tree diagram" button on the BOM page (next to the view buttons) opens \`#/bom/<id>/tree\`, a drawing of the assembly laid out like the team's reference: each assembly a box centred over its sub-assemblies, its parts hanging on a line from the box, the top assembly's own parts on a long line at the far left. Open to everyone (read-only). (ext \`d6b55f0\`, \`bf7945d\`; web \`24c71b1\`)
  - Checkboxes, remembered per browser: Hide standard parts (on), Long names, Assembly images, Part images (images sit right of the text and never overlap).
  - Zoom (−, +, Fit, 100%, Ctrl+wheel) and drag to move around.
  - Clicking a box opens that assembly's BOM; clicking an image enlarges it in the usual image viewer.
  - **Print / PDF** prints the tree as shown on one A4 page, or saves it as a PDF. (ext \`cecd1ce\`)
- **"Being updated" screen.** While the server redeploys, wakes up from sleep or reconnects to its database, every page shows a calm notice instead of errors: "The server is being updated", "Waking up the server (it sleeps when nobody's using it, about 30–60 seconds)" or "The database is reconnecting", with "Please don't make changes until it's back; they may not be saved." It appears after 1.5 s (so blips never flash it), covers any open dialog, checks every 5 s, and reloads the page by itself when the server is back. After 2 minutes it adds "Taking longer than usual… tell Eyal". After a website update, a missing page file reloads once; if that already happened, it shows "The website was just updated" with a Reload button instead of looping. (\`3360e32\`)

## Changes

- The BOM view buttons are back to **Single-level / Structured / Flattened** (the clearer tooltips stay). (\`b1ea67c\`)
- **No status shown by colour alone** (for colour-blind users): \`#/server\` shows ✓ / ✕ with "Connected" / "Down" / "Awake"; \`#/health\` types have ✕ (error) or ⚠ (warning); \`#/tele\` tags "latest" / "old" versions and a "low" success rate; \`#/revisions\` says "Already started" or "In an open order". (\`dad0856\`)
- \`#/revisions\` and the Change Log say "Shape changed" for a revision change (revisions now follow the part's shape only). (\`eecb3eb\`)

## Not tested yet

- The tree and the "being updated" screen were checked in a browser with made-up server replies, not the live server.
`,Q=`# Website v3.1.1

**Pushed:** 2026-11-30. A small update (+0.0.1).

## Changes

- **Assembly tree: no "100%" button when it would do the same as "Fit"** (the whole tree already fits at full size); bigger trees show both. (\`81c5e9e\`)
- **The assembly tree's Print / PDF button is removed.** It didn't work from the extension's side panel and isn't needed. (\`97acb6a\`)
`,ne=`# Website 3.10.0

**Pushed 2026-12-06.** Errors in plain words, and extension panel 6.1.5.

## Better

- **Errors in plain words.** Unexpected errors say "Something went wrong. Take a screenshot of this and send it to Eyal" (the name comes from the server's \`ADMIN_NAME\`), with a small grey line showing the code, the action, the page and a reference for the server log. Errors you can act on keep their own words (sign-in, no access, catalog number taken, server restarting, …). (\`e82a8f2\`, \`8703bbb\`)
- **No more blank pages.** A page that crashes shows that message and a Reload button. A page that fails to load right after an update asks you to reload.
- **Extension panel 6.1.5** (see \`publish/6.1.5/\`): the same plain-words errors in the panel. The installed Chrome extension stays 6.0.0.
`,re='# Website 3.2.0\n\n**Pushed 2026-12-02.** Part of the "last manual install" round: the server and website side of Chrome / Firefox 6.0.0 (the extension itself isn\'t released yet).\n\n## New\n\n- **Versions in the top bar.** Next to "Bom App": "v3.1.1 · extension Chrome 5.0.0 / Firefox 5.1.0" (or "extension 6.0.0" when both browsers match), small and grey, linking to What\'s new. On phones only the website version shows; What\'s new now starts with both. The extension versions are read from `extension-version.json` when the page loads, so a release that only changes that file updates the label without a website rebuild. (`cc8d071`)\n- **Work-order list: bought parts in the summary line.** "2 in manufacturing · 24 finished manufacturing · 1 to buy · 19 bought". Untracked parts and zero counts aren\'t listed. (`ff94caf`)\n- **`#/server`: "Extension sign-in" section** (admin). Says whether old extensions without sign-in are still allowed, how many writes came without sign-in in the last 7 days ("No writes without sign-in in the last 7 days ✓" at zero), and a table "Who still uses an old extension" (Name, Browser, Writes, Last); in required mode also "Refused attempts". Hidden on servers older than the sign-in round. (`62ebf0c`)\n- **The extension\'s panel is now also a page of the website** (`/panel/`, for Chrome 6.0.0\'s shell). `npm run build` builds it next to the website (no deploy change); `npm run dev:panel` serves it locally. It has its own strict content security policy (scripts only from the site, connections only to the site and the server, no frames, no forms) and publishes `panel/version.json` (version + bridge protocol) and `panel/shell-config.json` (which tab types show the extension button: assemblies). Opened outside the extension it only shows "The extension didn\'t answer. [Retry]". (`3bad2bb`)\n- **Every website deploy is a new panel version.** `panel/version.json` gains `build` (the commit plus the build time) and `builtAt`; the same id is built into the panel, so the extension can tell any deploy apart, even one without a version bump. (`48e9ca8`)\n\n## Changes\n\n- `extension-version.json` lists each browser\'s version next to the old `version` field (which stays: Chrome 5.0.0 and Firefox 5.1.0 read it for their "Update available" tag): `{ "version": "5.0.0", "chrome": "5.0.0", "firefox": "5.1.0" }`. (`62c5822`)\n- Release script: `firefox-update` sets only the Firefox version (it used to raise `version` too, which would have shown Chrome users a false "Update available"); `extension-announce` sets the Chrome version and `version`; `--dry-run` now really changes nothing. (`62c5822`)\n\n## Fixes\n\n- Record IDs are URL-encoded in the BOM list\'s and the work-order page\'s requests. (`a5b2014`)\n\n## Not tested yet\n\n- The `/panel/` page inside the real Chrome 6.0.0 shell (the live update tests run after this deploy).\n',ie=`# Website 3.3.0

**Pushed 2026-12-03.** The security round after Sec's review (\`SECURITY_REVIEW.md\`), and work-order deletes that need the admin's approval.

## Before you deploy

- Needs server 6.4.0 (the Deletes page, the IP line and the new limits).

## New

- **\`#/server\` shows the IP the server sees for you** ("Your IP as the server sees it: … (trusted proxy hops: N)", with the forwarded chain in its tooltip), under "Wrong admin secrets": lock-outs and limits are counted per IP, so this confirms the server sees real addresses. Hidden on older servers. (\`4d46059\`)

- **Work orders can be deleted, with the admin's approval.** A red "Delete" button on the work-order page (in the filter row; on phones next to Copy list) asks 'Delete work order “<name>”? It will be hidden right away, and the admin will be asked to approve the deletion. Until then, the admin can bring it back.' The order is hidden at once. The admin's own delete skips the approval ("You can bring it back from Deletes for 30 days."). Opened by link, a hidden order is read-only under a banner ("This work order is waiting for the admin to approve its deletion." / "This work order was deleted. The admin can bring it back until <date>."), with Accept deletion / Restore for the admin. A save to a deleted order says "This work order was deleted, so your change wasn't saved. Ask the admin if you need it back." (\`8950739\`)
- **Admin page \`#/deletes\`** ("Deletes" in the ADMIN sidebar, with a count badge): Waiting (Accept / Deny) and Deleted (Restore, "removed for good on <date>"). (\`8950739\`)

## Changes

- **Export CSV and Export PDF are removed from the work-order page** (\`8950739\`). This was a misunderstanding: they are back in 3.4.0.
- "Too many requests" on a read without sign-in adds "Signing in removes this limit." (\`8950739\`)

## For the team

- Tests that the website shows the server's new "Too many requests" (429) message in its usual error banner without signing out or showing the server-down screen, and carries the new FILE_DELETE_NEEDS_SIGN_IN code. (\`4d46059\`)

## Not tested yet

- The Deletes page and banners were checked with made-up data in a headless browser, not on the live site.
`,ae=`# Website 3.4.0

**Pushed 2026-12-04.** Fixes after the 3.3.0 live tests, and the panel fixes found while testing extension 6.0.0.

## Changes

- **Work-order page:** Export CSV and Export PDF are back (removed by mistake in 3.3.0); the red Delete is now at the top, in the header next to Open BOM (on phones under the facts). (\`bcced23\`)
- **Assembly tree:** an assembly's box now fits its image, name and catalog number, also with Long names on and on phones; the extension's Tree tab gets the same fix. (\`bb85864\`)
- **Extension panel** (the hosted panel deploys with the website; details in the extension's next notes):
  - An empty catalog number is filled from a name that starts with one: on load, after a panel edit of the name or number, and after a refresh that keeps edits. It never overwrites a number.
  - Usage statistics are sent only with the panel's Google session, and are dropped if a different account signs in.
  - The engineer comes from the database only: never read from or written to Onshape. A new item defaults to the person publishing.

## For the team

- Git: from this version on, \`MASTER\` holds one commit per release; work happens on \`dev\`. The commit hashes above are in the tag \`backup/master-2026-12-04\`.
`,oe=`# Website 3.5.0

**Pushed 2026-12-05.** Parts are found by their catalog number (with server 6.5.0), pictures always fully visible, safer CSV export.

## Security

- **CSV export:** text that starts like a formula (= + - @, tab or line break) gets a leading ' so Excel and Sheets show it as text instead of running it. Quantities stay plain numbers. (Sec L7, \`9e7b352\`)

## Changes

- **Pictures always fully visible** in the BOM and work-order tables: the tree's indent and ▸ arrow are now in the Name column, so pictures line up in one column, centred; the Avatar column stays frozen next to Name when scrolling sideways and is narrower on phones. Its header no longer has a sort arrow or drag handle. (\`d6a9702\`, \`34f5109\`, \`0da1284\`, \`0e7693e\`)
- **\`#/activity\`:** a new "Re-links" filter and line, "<who> re-linked <part> to its new Onshape part ID", when Publish moves a part's record to its new Onshape ID. (\`1215aa4\`)

## Before you deploy

- Needs server 6.5.0 (the extension panel looks parts up by catalog number). With an older server the panel falls back to the old lookup.
`,se="# Website 3.5.1\n\n**Pushed 2026-12-05.** Work orders: a BOM that already has one asks first (with server 6.5.1); files reorganized.\n\n## For the team\n\n- **Files reorganized, one top-level folder per part of the app:** the website is in `web/` (its logs in `web/changelog/`), code the website and the panel share is in `shared/`, the extension in `extension/{chrome,firefox,panel,common}`, the vite configs in `build/`, and all tests in `tests/{web,shared,extension,server,build}`. Only `src/util/backendHost.ts` stays in `src/` (the frozen 6.0.0 shell imports it). The built Chrome shell, Firefox build and panel CSS are byte-identical to before. No user-visible change. (`b5af541`, `acea00a`, `8289892`, `ac91d69`, `0cac7e0`)\n\n## New\n\n- **What's new in the extension** (`#/whatsnew/extension`): the extension's release notes, newest first, with the next version folded at the top. What's new gets Website | Extension tabs, and the extension version in the top bar links there (on phones, from What's new). Ships with extension 6.0.0. (`f02309c`)\n- **Create Work Order on a BOM that already has one** asks first: \"This BOM already has a work order, “<name>” (+N more). It updates automatically when the BOM changes.\" with [Open work order], [Create another anyway] and [Cancel]. Only live (not deleted) orders count; if the check fails, the form opens as before. (`fb327b9`)\n",ce=`# Website 3.6.0

**Pushed 2026-12-05 (together with 3.7.0).** A new table that works like Excel, bulk edits and CNC merge rules on work orders; ships with extension 6.0.0 and server 6.5.2.

## New

- **The table works like Excel** (BOM and work-order pages, and the extension panel):
  - Click a cell, drag or Shift+click for a range, Ctrl+click to add more, click a row number for the row, Ctrl+A for everything.
  - Arrows, Tab, Enter, Ctrl+arrow, Home/End and PageUp/PageDown move around; typing replaces a cell, F2 or a double-click edits it, Esc cancels, Delete clears.
  - Copy and paste in Excel's format, both ways; pasted values are checked like typed ones. The fill handle copies a value down or across. Ctrl+Z / Ctrl+Y undo and redo.
  - A ▾ menu in each header sorts and filters; clicking the title selects the column. Drag a header edge to resize, double-click it to fit.
  - The footer shows Count, and Sum / Average for numbers, of the selection.
  - The page fits the window: only the table scrolls. Sideways scrolling stops on whole columns, so nothing hides half under the frozen Avatar and Name. (\`3aabbe9\`, \`1c2df11\`, \`c91f73c\`)
- **Standard parts have a teal row background**, so they stand out from made parts. (\`3aabbe9\`)
- **Problems inside closed assemblies show:** a red ⚠ count and an amber ✎ count on the closed assembly; hovering lists the parts, clicking opens the way to them, and the footer's "n to fix · show next" jumps to each one. Empty required cells say "⚠ Missing". (\`3aabbe9\`)
- **Bulk edits on work orders.** Change Status, Manufacturing method, Priority, owner or arrival date on many rows at once: select the cells and press Ctrl+Enter, paste one value over a range, drag the fill handle, or right-click → "Set Status / Method / Priority for N selected". Each row's value is checked; locked or invalid ones are skipped with a note ("Set 4, skipped 1 (1 not in its list)"), and one Ctrl+Z undoes it all. The BOM page's editable text fields work the same way. (\`1c2df11\`, \`5480ce1\`)
- **CNC merge has rules:** parts can be merged into one CNC run only if they are all polycarbonate or all aluminum, and share a side of 10 mm or less (e.g. 3×50×150, 50×3×200 and 500×200×3 share 3 mm). A selected range offers the largest group that fits; otherwise the option is hidden or disabled with the reason. (\`dac0519\`, \`fb08ba4\`)
- **What's new in the extension** (\`#/whatsnew/extension\`): the extension's release notes, newest first, as a second tab of What's new; the extension version in the top bar links there. (\`de162d4\`)

## Changes

- The Links, STL and Parasolid buttons have a clearer outline and hover state; column titles are centred; the page's header buttons are the same height with centred text. (\`3aabbe9\`, \`8136639\`)
`,le=`# Website 3.7.0

**Pushed 2026-12-05 (together with 3.6.0).** Six colour themes; ships with extension 6.0.0 and server 6.5.2.

## New

- **Six colour themes.** A palette icon replaces the sun/moon: Light, Dim, Ocean, Violet, Midnight and Dark, lightest first. The box previews each theme as you point at it. Your saved light/dark choice carries over. (\`c14e1f4\`)
- The tree diagram and the extension panel follow the chosen theme too. (\`3aabbe9\`, \`8f5fd1b\`)
`,ue=`# Website 3.7.1

**Pushed 2026-12-06.** The website shows the extension as 6.0.0 and serves the signed Firefox 6.0.0.

## Changed

- **The top bar says "extension 6.0.0"**, one number for Chrome and Firefox, instead of "extension Chrome 5.0.0 / Firefox 5.1.0" (\`public/extension-version.json\`).
- Panels still on 5.x now show "Update available", linking to the team's Drive folder.
- **Firefox 6.0.0 updates itself:** the signed file (\`public/firefox/demacia-bom-6.0.0.xpi\`, signed by Mozilla 2026-12-05) is in \`updates.json\`. Installed copies move from 5.1.0 on their next update check; the 6.0.0 entry needs Firefox 140, so older Firefox stays on 5.1.0.
- The extension 6.0.0 notes no longer include the hand-out checklist.

Ships with server 6.5.5.
`,de=`# Website 3.7.2

**Pushed 2026-12-06.** One extension version in the top bar, and extension notes anyone can read.

## Changed

- **The top bar always shows one extension version**, the newest of Chrome and Firefox, never "Chrome X / Firefox Y". "What's new in the extension" shows the same number. (\`2d12a34\`)
- **The extension notes on #/whatsnew/extension are rewritten for non-programmers:** every version from 1.0.0 to 6.0.0 has a short summary and New / Better / Fixed lists. Hand-out checklists, build details and developer-only items are gone; they stay in git history.
`,fe=`# Website 3.7.3

**Pushed 2026-12-06.** Safer pictures, and unused code removed.

## Changed

- **Pictures load only from the team's Drive, inline images, or Onshape** (security review L9). The website no longer sends its access key with any picture, including in the PDF export, and anything else shows "No image". The panel's Onshape picture check now parses the address properly (N5). (\`7c27d1c\`, \`2194f94\`)
- **Unused code removed** across the website, the shared code and the extension panel. Nothing visible changes; the installed Chrome extension is untouched. (\`47ecca5\`, \`486bf0b\`, \`6058a8c\`)
`,pe=`# Website 3.8.0

**Pushed 2026-12-06.** Part Studios get their own BOM view in the extension, and mass comes only from Onshape.

## New

- **Part Studio view in the extension panel.** The BOM button now also shows on Part Studio tabs. Each part is a card, in Onshape's order, with its status, a Standard mark for standard parts, the editable fields, any problems, what changed since it was last published, and the BOMs it's used in. Each part is published on its own: only the fields you edited are written back to Onshape. The revision goes up only when the shape changed. A catalog number that's already on another part shows a warning first, then replaces it. Edits that haven't been published aren't kept when the panel closes. Works in the installed Chrome 6.0.0 with no reinstall; Firefox gets the button with its next signed release. (\`239fe52\`)

## Changed

- **Mass and size are read-only everywhere on the website** (BOM page, Part Portal). They come only from Onshape, through the extension's publish. (\`ca5b739\`)
- **Statistics page:** "Extension versions in use" marks the released version (6.0.0) as latest, even before anyone uses it, and older versions as old. (\`a1a7cda\`)
`,me=`# Website 3.9.0

**Pushed 2026-12-06.** The extension panel 6.1.1 and 6.1.2: suppress helper parts, Part Studio pictures, and the panel's own version.

## New

- **Extension panel 6.1.1 and 6.1.2** (see \`publish/6.1.1/\`, \`publish/6.1.2/\`): suppress helper parts in Part Studios, part pictures on the Part Studio cards, a saved material no longer erased, and the panel shows its own version. The installed Chrome extension stays 6.0.0.
- **Version shown is the panel's.** The top bar, What's new and the statistics "latest" label use the panel version (6.1.2). Installed extensions still get no update prompt. The statistics page also shows which installed version (shell) each panel ran in. (\`c5c115f\`)

## Fixed

- **Statistics "All time" range.** It asked for one minute more than the server allows, failed, and then showed wrong numbers for every range until a reload. "All time" is now the last 366 days. (\`2e33ef3\`)
`,he=`# Website 3.9.1

**Pushed 2026-12-06.** Extension panel 6.1.3.

## New

- **Extension panel 6.1.3** (see \`publish/6.1.3/\`): Publish all in Part Studios, and suppressed cards crossed out with one big X. The installed Chrome extension stays 6.0.0.
`,ge=`# Website 3.9.2

**Pushed 2026-12-06.** Extension panel 6.1.4.

## New

- **Extension panel 6.1.4** (see \`publish/6.1.4/\`):
  - "Publish ready" publishes only the parts without problems: in Part Studios, and in an assembly's Publish BOM dialog (parts only; the BOM itself is saved by the next full Publish BOM).
  - No double publishing on a double click.
  - No false "already saved from another Onshape part" warning.
  - The installed Chrome extension stays 6.0.0.
`,_e="# Website 4.0.0\n\n**Pushed 2026-12-06.** The website in Hebrew, a Tutorials page, and two fixes.\n\n## New\n\n- **Hebrew for the whole website.** An ENG / עבר switch at the top left of every page. In Hebrew, every page reads right to left. Catalog numbers, part names, emails and codes stay left-to-right so lines don't scramble. Exports (CSV, PDF, copied lists) and the small technical line under errors stay in English. Admin pages stay in English. The panel follows the same choice. (`d52d338`, `cf61db5`, `6dd8535`, `89aece3`, `be762e6`, `11bd3d9`)\n- **Tutorials page** (top bar, left; signed-in users only). How to use every feature of each page and of the extension panel, in English and Hebrew, with screenshots and short clips made from made-up data. (`a26e12d`)\n- **Extension panel 6.1.6 and 6.1.7** (see `publish/6.1.6/`, `publish/6.1.7/`): the theme picker fits the panel, and the panel in Hebrew. The installed Chrome extension stays 6.0.0.\n\n## Fixed\n\n- **Right-clicking a column header** on the BOM and work-order pages opens its menu again (Move Left / Move Right / Columns… / Reset columns). It was broken since 3.7. (`8e32ebc`)\n- **Theme picker** stays inside narrow windows. (`c5ca6fd`, `173efef`)\n",ve='# Website 4.1.0\n\n**Pushed 2026-12-07.** Hebrew wording, Hebrew tutorials, a pictures fix, and extension panel 6.1.8.\n\n## New\n\n- **Tutorials fully in Hebrew.** In Hebrew, every tutorial text, label and caption is Hebrew and matches what the screen shows, and all 68 screenshots and clips were recorded again in Hebrew (the English ones stay for English). (`0c9f1fc`, `574c28a`, `b280bc7`, `84fefa2`)\n- **Hebrew wording chosen by the team:** בום (BOM), גרסה (revision), חזור (revert), הוראת עבודה (work order), חלקים סטנדרטיים (Standard Content); no English in brackets. (`eab008e`, `5665da9`, `e71e58a`, `ab986e8`, `506950a`)\n- **Theme and top bar during server wake-up.** While the server wakes up, the top bar (theme, language, account, Tutorials) still works. (`f5ba192`)\n- **Extension panel 6.1.8** (see `publish/6.1.8/`): bought kits show their parts, configurations count, Hebrew wording.\n\n## Fixed\n\n- **Work Orders list pictures.** Every row showed "NO IMG" since 3.7.3; the assembly\'s picture shows again. (`85d778c`)\n- Hebrew pages with big tables are faster. Error reports stay in English. (`ee30579`, `06df084`)\n',ye=`# Website 4.1.1

**Pushed 2026-12-08.** Work orders can be created again, with clear reasons when they can't.

## Fixed

- **Creating a work order** showed "Something went wrong" instead of the reason since 3.10.0, even for ordinary problems such as a missing material or a catalog number to fix. The reason (the part's name or the list of catalog-number problems) is shown again. (\`cd4e5c3\`)
- **Work orders from any assembly.** A work order can now be made from a sub-assembly (for example 2710-4200), not only from a project or main assembly number. All other catalog-number rules still apply. (\`4e8c55d\`)
- The facts row at the top of a BOM or work order wraps instead of cutting off "Last published", and the Hebrew date reads in the right order. (\`25238a9\`, \`0d02632\`)
`,$=t(),be=Object.assign({"../../../changelog/v0.0.1.md":c,"../../../changelog/v0.0.2.md":l,"../../../changelog/v0.0.3.md":u,"../../../changelog/v0.0.4.md":d,"../../../changelog/v0.1.0.md":f,"../../../changelog/v0.1.1.md":p,"../../../changelog/v0.1.2.md":m,"../../../changelog/v0.1.3.md":h,"../../../changelog/v0.1.4.md":g,"../../../changelog/v0.2.0.md":_,"../../../changelog/v0.2.1.md":v,"../../../changelog/v0.3.0.md":y,"../../../changelog/v0.3.1.md":b,"../../../changelog/v0.4.0.md":x,"../../../changelog/v0.5.0.md":S,"../../../changelog/v0.6.0.md":C,"../../../changelog/v0.6.1.md":w,"../../../changelog/v0.7.0.md":T,"../../../changelog/v1.0.0.md":E,"../../../changelog/v1.0.1.md":D,"../../../changelog/v1.1.0.md":O,"../../../changelog/v1.2.0.md":k,"../../../changelog/v1.3.0.md":A,"../../../changelog/v1.3.1.md":j,"../../../changelog/v1.3.2.md":M,"../../../changelog/v1.3.3.md":N,"../../../changelog/v1.3.4.md":P,"../../../changelog/v2.0.0.md":F,"../../../changelog/v2.0.1.md":I,"../../../changelog/v2.0.2.md":L,"../../../changelog/v2.1.0.md":R,"../../../changelog/v2.1.1.md":z,"../../../changelog/v2.1.2.md":B,"../../../changelog/v2.1.3.md":V,"../../../changelog/v2.2.0.md":H,"../../../changelog/v2.2.1.md":te,"../../../changelog/v2.2.2.md":U,"../../../changelog/v2.2.3.md":W,"../../../changelog/v2.3.0.md":G,"../../../changelog/v2.4.0.md":K,"../../../changelog/v2.4.1.md":q,"../../../changelog/v2.4.2.md":J,"../../../changelog/v3.0.0.md":Y,"../../../changelog/v3.0.1.md":X,"../../../changelog/v3.1.0.md":Z,"../../../changelog/v3.1.1.md":Q,"../../../changelog/v3.10.0.md":ne,"../../../changelog/v3.2.0.md":re,"../../../changelog/v3.3.0.md":ie,"../../../changelog/v3.4.0.md":ae,"../../../changelog/v3.5.0.md":oe,"../../../changelog/v3.5.1.md":se,"../../../changelog/v3.6.0.md":ce,"../../../changelog/v3.7.0.md":le,"../../../changelog/v3.7.1.md":ue,"../../../changelog/v3.7.2.md":de,"../../../changelog/v3.7.3.md":fe,"../../../changelog/v3.8.0.md":pe,"../../../changelog/v3.9.0.md":me,"../../../changelog/v3.9.1.md":he,"../../../changelog/v3.9.2.md":ge,"../../../changelog/v4.0.0.md":_e,"../../../changelog/v4.1.0.md":ve,"../../../changelog/v4.1.1.md":ye}),xe=e=>(e.match(/v(\d+)\.(\d+)\.(\d+)\.md$/)??[]).slice(1).map(Number),Se=Object.entries(be).map(([e,t])=>({version:xe(e),text:t})).filter(e=>e.version.length===3).sort((e,t)=>t.version[0]-e.version[0]||t.version[1]-e.version[1]||t.version[2]-e.version[2]);function Ce(){let t=o.useT(),c=r(),l=a(e());return(0,$.jsx)(`div`,{className:`min-h-screen p-4 sm:p-6 transition-colors duration-200 ${c.page}`,children:(0,$.jsxs)(`div`,{className:`max-w-3xl mx-auto space-y-4`,children:[(0,$.jsx)(`h1`,{className:`text-2xl font-bold tracking-tight ${c.textHeading}`,children:t(`title`)}),(0,$.jsx)(s,{}),(0,$.jsxs)(`p`,{className:`text-sm ${c.textValue}`,children:[n(t(`websiteVersion`),{version:(0,$.jsx)(`bdi`,{dir:`ltr`,children:`4.1.1`})}),l&&(0,$.jsxs)($.Fragment,{children:[` · `,(0,$.jsx)(i,{to:`/whatsnew/extension`,className:`hover:underline hover:text-blue-500`,children:l.charAt(0).toUpperCase()+l.slice(1)})]})]}),(0,$.jsx)(`p`,{className:`text-sm ${c.textMuted}`,children:t(`websiteIntro`)}),Se.map(({version:e,text:n},r)=>(0,$.jsxs)(`details`,{open:r<3,className:`rounded-xl border px-5 py-4 shadow-sm ${c.cardWithText}`,children:[(0,$.jsxs)(`summary`,{className:`cursor-pointer font-semibold ${c.textHeading}`,children:[t(`version`,{version:e.join(`.`)}),r===0&&(0,$.jsx)(`span`,{className:`ms-2 rounded-full bg-blue-500/15 px-2 py-0.5 text-xs font-semibold text-blue-500`,children:t(`latest`)})]}),(0,$.jsx)(`div`,{className:`mt-3`,children:(0,$.jsx)(ee,{text:n,skipTitle:!0})})]},e.join(`.`)))]})})}export{Ce as default};