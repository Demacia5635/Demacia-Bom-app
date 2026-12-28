import{C as e,D as t,L as n,T as r,s as i,vt as a}from"./index-CHZ81csP.js";import{n as o,r as ee,t as te}from"./WhatsNewTabs-Df_wPff-.js";var s=`# Website v0.0.1

**Pushed:** 2026-11-14 14:53. Groundwork for the BOM extension.

- Shared code for the new BOM side panel in the Onshape extension. No change on the website itself.
`,c=`# Website v0.0.2

**Pushed:** 2026-11-14 15:49. Part IDs encoded in requests.

- Part IDs are encoded in database requests, so IDs with special characters (e.g. "/") load correctly.
`,l=`# Website v0.0.3

**Pushed:** 2026-11-14 16:47. Privacy policy page.

- **New privacy policy page,** needed for the Google sign-in app.
`,u=`# Website v0.0.4

**Pushed:** 2026-11-14 17:01. Saved images on the website.

- **The website shows the saved part images,** and fills in missing thumbnails.
`,d=`# Website v0.1.0

**Pushed:** 2026-11-14 18:54. No more user accounts or Onshape-tab app.

- **User accounts, Onshape API keys and the separate Onshape-tab app are removed.** The website no longer asks you to sign in; the extension now publishes BOMs.
- The BOM panel's single button became **Refresh BOM** and **Publish BOM**, with progress shown while publishing.
`,f=`# Website v0.1.1

**Pushed:** 2026-11-14 19:06. Work-order creation fix.

- Creating a work order no longer fails with "Assembly ID is missing".
`,p=`# Website v0.1.2

**Pushed:** 2026-11-14 19:15. Standard Content is purchased.

- **Onshape Standard Content (screws, bearings...) counts as purchased in work orders.**
`,m=`# Website v0.1.3

**Pushed:** 2026-11-14 19:59. Frozen table header.

- **The BOM table's header row and first two columns stay in place** while you scroll.
`,h=`# Website v0.1.4

**Pushed:** 2026-11-14 20:09. Usage statistics page.

- **New unlisted /tele page** showing the extension's Onshape usage statistics.
`,g=`# Website v0.2.0

**Pushed:** 2026-11-14 20:56. Faster loading and images.

- **Records load in batches** instead of one request each, so pages open faster.
- Images load faster and use less memory, are kept until their model changes, and load lazily.
- If something takes more than 3 seconds, the page tells you what it's waiting for.
- Choosing STL/Parasolid per part in the extension, and faster table updates.
`,_=`# Website v0.2.1

**Pushed:** 2026-11-14 21:12. Standard Content locked.

- Standard Content rows are frozen and locked in the website's tables.
`,v=`# Website v0.3.0

**Pushed:** 2026-11-14 21:35. Problem marks, search and checks.

- Shared table features for the extension panel: a search box, Expand all / Collapse all, red marks on values that would stop a work order, and a preview of what Publish BOM will do.
- Opening a part no longer creates an empty part record.
- The project type-checks cleanly (\`npm run typecheck\`).
`,y=`# Website v0.3.1

**Pushed:** 2026-11-14 21:47. Work-order filters.

- **Part filters above the work-order table,** and each work order's assembly image in the work-order list.
`,b=`# Website v0.4.0

**Pushed:** 2026-11-14 22:20. Editable work orders.

- **Edits in the work-order table are saved,** one part at a time.
- Every status, method and priority cell is coloured; a **Hide finished parts** filter; Last Updated shown in Israel time; the Name column is read-only.
`,x=`# Website v0.5.0

**Pushed:** 2026-11-14 23:02. Catalog-number rules.

- **Creating a work order checks the catalog-number rules.**
- Shared code for the extension: catalog-number checks, Hide standard parts / assemblies, marking items as standard, and the extension zips.
`,S=`# Website v0.6.0

**Pushed:** 2026-11-15 15:05. First fixes from the code review.

- Links open in a new tab safely (\`noopener\`), and only \`http(s)\` links are opened.
- Tables pick up column changes, React warnings in dropdown cells are gone, and arrow keys only move within the same table.
- A work order built from a BOM that contains itself shows an error instead of loading forever.
- The theme toggle now applies to the BOM pages too, and a missing-stylesheet error on every page load is gone.
`,C=`# Website v0.6.1

**Pushed:** 2026-11-15 15:40. Image loading limits.

- Onshape images load at most 4 at a time, rate-limited requests are retried, and a request with no answer for 30 seconds shows as failed.
`,w=`# Website v0.7.0

**Pushed:** 2026-11-15 17:30. Table fixes and Search Parts.

- **No more ghost or multiplying rows in tables.**
- **Search Parts also lists sub-assemblies,** with a "Sub-assembly" badge, and still shows parts if the assembly list fails to load.
- Red (problem) cells explain themselves on hover and focus, and table search opens every parent of a shared sub-assembly.
`,T=`# Website v1.0.0

**Pushed:** 2026-11-15 20:13. Standard Parts page, PDF export, safer saves.

## New

- **Standard Parts page.** Bought items (Onshape Standard Content, vendor parts, items marked standard, and sub-assemblies marked standard) have their own page in the sidebar instead of appearing in Search Parts and on the BOMs page. Nothing in the database is changed; BOM pages, links and work orders still show these items.
- **Export a work order's parts to PDF.** **Export PDF** (next to "Showing N of M parts") makes a printable list of the parts the table shows, with the current filters and sort order: a large image, name, catalogue number and quantity for each.
- **Search Parts shows when it's loading or failed:** "Loading...", the actual error, or "No parts have been published yet", instead of always "Nothing found".
- **Right-clicking a sub-assembly offers both "Go to Subassembly BOM" and "Show Part Data".** One the team makes opens a read-only summary.

## Safer saves

- **Editing a cell on a BOM page saves only what you changed,** so it no longer undoes someone else's newer changes. Failed saves are listed per part and sent again with the next edit.
- **Saves report failures, and local testing no longer writes to production.** Saving a part shows "Saved ✓"; a failed cell save shows a "Change not saved" banner.
- **Invalid numbers are rejected instead of saved as 0.**
- **Part details lock only bought parts.**

## Fixes

- No stale data when switching quickly between BOMs or work orders.
- Right-click and avatar click on a BOM page open the right part, also when sorted, filtered or the Avatar column was moved.
- BOM and work-order pages show the saved part name, even long ones.
- "Linked BOMs" in part details loads faster.
- The last column of every table fills the spare width.
`,E=`# Website v1.0.1

**Pushed:** 2026-11-15 21:36. Work-order PDF: catalogue column.

- **Work order PDF: the catalogue number has its own column** ("Catalogue #", between Name and Qty, with "-" when empty). It was small grey text under the name.
`,D=`# Website v1.1.0

**Pushed:** 2026-11-16 22:59. BOM page views.

- **Three views of a BOM:** a **View** switch above the table on a BOM page: **Single-level** (the default: sub-assemblies are rows, like parts), **Structured** (open a sub-assembly with ▶ to see its own parts) and **Flattened** (every sub-assembly already open, like the extension). Quantities are per parent, edits are kept when you switch views, and the browser remembers the view.
- *Tested:* checked in a real browser by the user on 2026-11-16.
`,O=`# Website v1.2.0

**Pushed:** 2026-11-17 22:52. Show part sizes.

- **Show part sizes.** A **Show size** checkbox on the BOM page and the work-order page adds a read-only **Size** column after Name, e.g. \`25 × 8 × 8 mm\`. Sizes come from Publish BOM in the extension, so it's empty for parts published earlier and for bought parts.
- A column that's shown appears next to its neighbour, not at the far right.
`,k=`# Website v1.3.0

**Pushed:** 2026-11-17 23:18. CNC jobs in work orders.

- **Merge work-order parts into CNC jobs:** parts cut together in one CNC run (same thickness and material) share one G-code link. A **CNC merge** card suggests jobs; right-click a part for **Select for CNC merge** / **Merge selected** / **Remove from CNC job**. Merged parts share one Links cell spanning their rows; each keeps its own status and progress. The PDF export doesn't show jobs.
- **New work orders fill in the manufacturing method:** STL → "Printed", Parasolid → "CNC", both or neither → "Manual".
- Needs the server redeployed on Render, or merging fails.
`,A=`# Website v1.3.1

**Pushed:** 2026-11-21 14:59. Marked standard = bought.

- **Items marked standard in the extension count as bought everywhere:** work-order creation skips their checks and adds them as Purchased; they're locked on the BOM page, in Part details and in work orders, and left out of CNC suggestions. Only older records with just the "Standard part" mark change.
`,j=`# Website v1.3.2

**Pushed:** 2026-11-21 15:48. Table options for the extension.

- No visible change: the shared table got options the extension used (a row menu, a picture badge, a per-row open button).
`,M=`# Website v1.3.3

**Pushed:** 2026-11-21 16:27. Row-menu option removed.

- No visible change: the table's row-menu option was removed again.
`,N=`# Website v1.3.4

**Pushed:** 2026-11-21 17:28. Table back to before.

- No visible change: the badge and open-button options were removed too, so the table is exactly as it was before 1.3.2.
`,P=`# Website v2.0.0

**Pushed:** 2026-11-21 18:23. The fixes and cleanup from the code review: a large update.

## New

- **The top bar shows the running version** next to the title, in small grey text. Since 2.0.2 that's the website's own version (\`site-version.json\`).

## Fixes (from the code-review checklist)

- **Part Portal's Download STL and Download Parasolid buttons work.** They always failed before. A button is greyed out when that file doesn't exist, and a failed download shows a message instead of doing nothing.
- The Parasolid download is now named \`<part>.x_t\`, the standard extension that CAD programs open (it was \`.parasolid\`).
- **New work orders get the right quantities.** Each part's total used to be its quantity in one parent only: a sub-assembly's own quantity wasn't multiplied in, a sub-assembly used twice was counted once, and a part used in several sub-assemblies got a separate line for each. Now each part gets one line with its full total, the same numbers the work-order page shows. Existing work orders aren't changed.
- **A sub-assembly bought whole (marked standard, or with a vendor) is one "Purchased" line in a work order.** Its insides aren't listed, and they aren't checked for material or engineer, which used to block creating the work order. This applies on the work-order page too, so **existing work orders show such a sub-assembly as one Purchased line instead of its inner parts** (any progress recorded on those inner parts is no longer shown).
- On a work order, **"Show Part Data" on a bought sub-assembly line opens its summary** (picture, name, catalog number, description, Open Onshape), the same as on the BOM page.
- **A work order follows its assembly's current BOM, and says so:** a grey note under the title reads "Parts and quantities follow the assembly's current BOM: publishing it again updates this work order." New work orders no longer store quantities nobody used, and merging into or removing from a CNC job drops parts that are no longer in the BOM.
- A work order no longer flashes an empty table before it loads, and one without a BOM says so instead of showing nothing.
- The "Create work order" form can't be closed by clicking outside it while it's creating.
- If "Show Part Data" can't load a part, you're told, instead of nothing happening.
- An empty BOMs list says "No BOMs published yet" instead of showing a blank table.
- If the work-order list fails to load, you see the real error, not a misleading second one.
- A mistyped address goes to the Home page instead of quietly showing it under the wrong address.
- **The privacy policy now describes the extension's usage statistics** (what's recorded, that records are deleted after about 6 months, where they can be seen) and what's kept in the browser (BOM copies, image cache, display settings).
- The sidebar's buttons can't be reached with the Tab key while it's closed.
- A file download can no longer be cancelled by the browser right after it starts.
- A download that gets an unexpected answer from the server shows an error instead of saving an empty or broken file.
- **The browser tab says "Demacia BOM"** instead of "bom-app".
- A BOM page asks the server for its assembly once instead of twice, and a work order's header picture can't show the previous work order's when you switch quickly.
- **Creating a work order is faster:** each assembly in the tree is loaded once and in parallel, instead of twice and one at a time.
- **Work orders open and are created with far fewer requests:** the BOM page, the work-order page and work-order creation now load an assembly the same way, one request per level instead of one per sub-assembly. The quantities and lists are unchanged. A sub-assembly missing from the database now says so plainly instead of showing the server's "404" text.
- **A work order's header shows the assembly's catalog number** instead of always "N/A".
- **New work orders get a long random ID** (and so a longer address, /workOrder/<id>), so two people creating one at the same moment can't collide. Existing work orders keep their IDs and addresses.
- Each page of the site loads the first time you open it, so the first page appears faster; "Loading..." shows briefly the first time. **After a new version is deployed, a tab that was already open reloads itself** when it next changes page, instead of breaking.
- **No dark flash when the site opens in light mode:** the right colours show from the first moment, and all parts of the page share one theme setting.
- The PDF export always frees the memory of its pictures, even when drawing one fails.
- Tables stay smoother: scrolling and clicking no longer redraw the whole table, and the bottom scrollbar's size watcher isn't rebuilt after every edit. (P2, P12:,; also in the extension panel)
- Internal fixes with no visible change: a failed image-cache write is handled, a work-order save helper no longer changes on every edit, and lint warnings cleaned up.
- Code cleanup with no visible change: data types match what the server stores, server errors are proper error objects (a cancelled request is no longer reported as a network error), shared CNC-job defaults, and dead code and unused CSS removed.
- Lint warnings cut from 23 to 1: the request code is split into separate files (API, images, the image component, the server address), work-order option lists have their own file, and pages no longer reset their state inside effects (opening a different BOM or work order now starts a fresh page). No visible change.
- **The BOM and work-order pages share their building blocks** instead of each having its own copy: one image viewer (was 7 copies), one "bought part" rule, shared Onshape-link and download columns, one dialog frame, one right-click menu helper, one delayed-save helper and one header card. No visible change, except that a vendor field holding only spaces no longer counts as a vendor on the BOM page, and the work-order header's "NO IMAGE" placeholder has the BOM header's grey.
- The work-order page's code was split up (CNC jobs, filters, PDF export, loading), from about 860 to about 440 lines. No change in behaviour.
- **The shared table was split into smaller pieces** (cell, editing box, visible-rows logic, column resize, column reorder, scroll sync, problem tooltips), from about 950 to about 440 lines, and is now typed by its row type. Its look and behaviour are unchanged, on the website and in the extension panel. (R5, T4: …)
- More cleanup with no visible change: the server address is built in one place, one red error banner component, and clearer names for folders, files and types (the "Qty Per Assembly" label and the stored field names stay as they are).
- The two theme CSS files are merged into one \`table.css\`, and the repeated light/dark colour classes come from one shared helper. Nothing looks different.
- **Clicking a part's picture on a work order opens the image viewer again after the Avatar column has been moved,** and on rows of a merged CNC job.
- **A failed save on a work order no longer loses your change.** It's sent again with your next edit of that part, as on the BOM page. The "Couldn't save" banner stays as it was.
- **Saving in Part Portal no longer overwrites changes the extension published while the dialog was open.** Only the fields you changed are sent, and nothing is sent if you changed nothing.
- On bought parts (vendor, Standard Content or marked standard), Part Portal's **Save / Upsert Part** button is greyed out, with a note that they're edited in the extension. Before, it could be clicked and showed "Saved ✓" without saving anything.
- The clear buttons in the search boxes on the Search Parts and Work Orders pages change colour on hover again.
- **The work-order PDF shows the "Assembly:" line again.**
- The BOM page's **Open CAD** button is greyed out when the part's Onshape link is incomplete, instead of opening a broken page.
- Part Portal's **Open Onshape** is greyed out when there's no link.
- **Part Portal has one Open Onshape button,** next to the STL and Parasolid downloads. The duplicate "Open CAD Link ↗" next to Save is gone.
- **The STL / Parasolid downloads on the BOM and work-order pages use the same server as the rest of the site,** and a failed download shows a message instead of doing nothing.
- **Editing a work-order cell no longer moves rows around.** A part that leaves its CNC job goes back to its place in the BOM.
- **Typing in a CNC job's Links cell no longer flickers back to older text** when a save answer arrives late.
- **Right-clicking a CNC job's shared Links cell acts on the part on that line,** not always on the job's first part. ("Remove from CNC job" used to remove the wrong part.)
- **The BOMs page loads at once,** without one extra request per BOM and the "Structuring assembly tree..." wait.
- Telemetry page: switching the date range quickly can't show an older range's data, and a selected user who isn't in the new range falls back to all users.
- **Sub-assembly rows on the BOM page are read-only,** like bought items. Edits to them showed on screen but were never saved; sub-assemblies are edited in the extension.
- **After saving in Part Portal, the list or table behind it shows the new values** right away, instead of the old ones until a reload.
- An internal fix to how BOM-page edits are kept in memory.

## Tables (also in the extension panel)

- **Right-click works normally on table rows again,** including copy and paste inside a cell. The BOM and work-order pages keep their own "Show Part Data" menu.
- Dragging a column edge to resize can't get stuck following the mouse any more.
- The column menu (Move Left / Move Right) closes when you click anywhere outside it.
- A row's picture never briefly shows the previous picture when the row changes.
`,F=`# Website v2.0.1

**Pushed:** 2026-11-21 18:35. Follow-ups after the code review.

- No visible change on the website, apart from the top bar: it showed "v4.0.0", the extension's version, because both still shared \`package.json\`. Fixed in 2.0.2.
- The slow-request notice's code was split into two files.
`,I=`# Website v2.0.2

**Pushed:** 2026-11-21 18:55 (with the reorganised logs).

- **The top bar shows the website's own version** (from \`site-version.json\`), e.g. "Bom App v2.0.2", instead of the extension's. The extension keeps its version in \`package.json\`.
`,L=`# Website v2.1.0

**Pushed:** 2026-11-21. The quality-of-life round: a medium update (+0.1.0).

## New

- **Press \`/\` to jump to the search box** on the Parts, Standard Parts, BOMs and Work Orders pages; Esc clears it. **The BOMs page has a search box** (name or catalog number).
- **Search Parts also finds parts by material, engineer, description and vendor,** ignoring case and extra spaces, and highlights the matching text.
- **Share a part by link:** Part Portal has a **Copy link** button, and opening that link (\`…/#/partSearch?part=<id>\`) opens the part's card directly. While a part is open on any page, the address includes it, so you can copy the address too. The extension's "Open on the website" uses the same link.
- **Copy a catalog number with one click:** a small copy icon appears next to catalog numbers on hover (part cards, BOM / work-order / sub-assembly headers, Part Portal, the work-order list), with a short "Copied" note. Inside the BOM and work-order tables it comes later.
- **A save indicator next to the BOM and work-order tables:** "Saving…" while edits are being sent, "Saved ✓" for a few seconds after, and "Not saved" in red when a save fails (the red error box stays too).
- **A warning before leaving with unsaved edits:** closing or reloading the tab, or clicking a sidebar link, while an edit is still being saved or has failed asks first.
- **Pulsing grey placeholders while lists and tables load,** instead of "Loading…" text.
- **Totals in the header card,** in the middle next to the description and engineer: on a BOM page "N parts · total quantity Q", on a work order "N parts · Q pieces · F finished (P%)".
- **A BOM page lists its work orders** (name, owner, date; click to open), and **a work order has an "Open BOM" link** back to its assembly. It works with the current server too.
- **Breadcrumbs on BOM pages** (Robot › Arm › Gripper) for the path you came through, and a **"Used in"** line listing every assembly that contains this one. Each shows the assembly's picture and opens it on a click. The path is kept in the address, so it survives a reload or a shared link. "Used in" appears once the new server is deployed.
- **"Last published <date time> by <name>"** on the BOM page header. The name shows for saves made with the new server and extension; older records show just the time. Website edits are recorded as "website".
- **The work-order PDF always has a Size column and a "Done ☐" column** to tick by hand.
- **Export CSV** on the BOM page and the work order: the rows and columns the table shows, in the shown order, ready for Excel (Hebrew included).
- **The Work Orders list shows each work order's progress** in the bottom middle of its card (a bar of finished / made parts and a count per status), and can be filtered by owner or "has unfinished parts" and sorted by newest, oldest or name. The progress needs the new server.
- **The image viewer zooms** (mouse wheel or pinch, up to 4×, drag to move around), **← / → show the previous / next picture** in the same table, and Esc closes it.
- **Click the version in the top bar for "What's new":** every website version, built from these update logs (\`src/upd. logs/\`).
- **Printing a BOM page prints just the table:** no sidebar, top bar, buttons or menus, full width in black on white, with the header row repeated on every page.
- **Charts on the statistics page (tele):** requests per day by kind, requests per user, and failures per day, in the current theme. They use the new server's totals and a chart library (Recharts, a new package, loaded only on that page).
- **Tables remember their columns** in this browser: widths, order, sort and hidden columns, per page. Right-click a column header for **Columns…** (a checkbox per column) and **Reset columns**. The extension panel doesn't use this.
- **The website works on phones and tablets:** nothing overflows sideways; header cards stack; list columns that don't fit move under the name instead of being cut off; toolbars wrap; frozen table columns take at most half a narrow table; dialogs nearly fill a phone screen and close with Esc or a tap outside; bigger tap targets. Checked at 320, 390, 820 and 1440 px wide in the browser's device mode.
- **Messages appear as small notes in the bottom-right corner** (red for errors, grey for information) that close by themselves after a few seconds or on a click, instead of browser pop-ups you had to dismiss.
- **When you move around with the keyboard, the focused button or field gets a clear blue outline** (not when clicking with the mouse), and in light mode the faintest grey text (like "NO IMAGE") is a shade darker so it's readable.

## Changes

- A part size is always listed longest side first, even for an unusual bounding box (found by the new tests; sizes shown today don't change).
- **BOM pages, work orders and work-order creation load an assembly in one request** from the new server's tree route, instead of one per level. With the current server they fall back to the old way.
- Screen readers announce the table's open/close buttons, sort direction and dialogs, and skip decorative symbols. Nothing visible changes.
- Code moves with no visible change: the \`Subpages\` folder name, and random IDs for added table rows.
`,R=`# Website v2.1.1

**Pushed:** 2026-11-23. A small update (+0.0.1).

## Changes

- **The browser tab shows which assembly you're looking at:** "<assembly name> - BOM" on a BOM page and "<assembly name> - Work Order" on a work order (e.g. "Chassis - BOM"), so several open tabs can be told apart. Without a name, the catalog number is used. Other pages keep "Demacia BOM".
`,z=`# Website v2.1.2

**Pushed:** 2026-11-23. A small update (+0.0.1).

## Changes

- **Bought items in a work order have their own status:** Onshape Standard Content, parts marked standard, vendor parts and bought sub-assemblies choose between **Untracked**, **To buy** (orange) and **Finished** (green), instead of the manufacturing list. New work orders still start them at "Untracked". In older work orders, a bought item saved as "Finished Manufacturing" shows as Finished and any other manufacturing status as To buy; nothing is rewritten until you pick a status. Finished also hides it with "Hide finished parts". Their method stays "Purchased", and they don't count towards the progress bars and totals, which only count made parts.
- **The Work Orders list's status line counts made parts only,** so it matches the progress bar (needs server 4.1.1).
`,B=`# Website v2.1.3

**Pushed:** 2026-11-23. A small update (+0.0.1).

## Changes

- No visible change: request errors keep the server's error code and request ID, so the extension can explain a "catalog number already used" refusal precisely.
`,V=`# Website v2.2.0

**Pushed:** 2026-11-23. A medium update (+0.1.0).

## New

- **Work orders: "Copy list"** button, under the CNC merge card on the left. It copies the parts currently shown (after filters, in table order) as plain text for messages to suppliers or WhatsApp: a header line with the work order's name and date, then one line per part, e.g. \`5635-25-100 – Bracket ×4\`. Invisible left-to-right marks keep each line in order when names are in Hebrew. A message says "Copied N parts".
- **Right-click "Open in Google Drive"** on any image, STL or Parasolid stored in Drive. In the BOM and work-order tables it's the last item of the row menu when you right-click that cell (greyed out when there's no file). Everywhere else (page titles, breadcrumbs, the BOM and work-order lists, part search, the part card, the image viewer) right-click shows a one-item menu. Images that aren't in Drive keep the browser's menu.
- **Two unlisted pages** (not in the menu; type the address):
  - **\`#/health\`, Data health:** every problem in the database from the server's check, one collapsible section per problem type, with count chips at the top that jump to their section, "Last checked", Refresh and a filter box. Each item links to its part card or BOM page, with the assemblies it's used in. Errors (red) are records a BOM points to that aren't saved; everything else is a warning (amber): problems that keep an item out of work orders. The "Not in any assembly" section says "Talk to Eyal for further questions."
  - **\`#/orphans\`, Parts in no assembly:** each such part as a card with all its data, newest first, with a filter box. Each card has a **Delete…** button: the dialog asks for the admin secret (remembered for that browser tab), says how many of its files go to the Drive trash, and shows the result (deleted, or refused with the reason, e.g. "used by assembly Robot").
- \`#/health\` and \`#/orphans\` fit a phone screen.
`,H=`# Website v2.2.1

**Pushed:** 2026-11-24. A small update (+0.0.1).

## New

- **Phones: parts as cards.** On a screen narrower than 640 px, the BOM and work-order pages show one card per part instead of the wide table: image, name, catalog number, a large ×quantity, and a "Bought" or "Sub-assembly" tag. Tapping a card opens the part card; a sub-assembly card also has "Open its BOM ›".
  - On work orders, each card has **Status and Priority** as coloured chips you can change, with the same choices and rules as the table (bought items: Untracked / To buy / Finished).
  - A **Table view / Card view** button (phones only) switches back to the table; the choice is remembered in the browser.
  - Copy list and Export PDF work from the cards; Export CSV is greyed out in card view.
  - Desktop doesn't change.
`,U=`# Website v2.2.2

**Pushed:** 2026-11-24. A small update (+0.0.1).

## Changes

- No visible change: the website now publishes the extension's latest version (\`extension-version.json\`), which the extension's "Update available" tag reads.
`,W=`# Website v2.2.3

**Pushed:** 2026-11-24. A small update (+0.0.1).

## Changes

- **Revision is the server's number, read-only.** Parts show a whole number that the server raises when their data changes (server 5.2.0); it can't be typed any more. "—" for standard parts.
  - On the part card, in the BOM table, in a **new Revision column in the work-order table** (after the catalog number), on the phone cards ("5635-25-100 · Rev 3 · Bought") and on \`#/orphans\`.
  - After saving a part, its new revision shows straight away.
  - Old hand-typed values (e.g. "B") show as they are until the revisions are started at 1 on the server.
`,G='# Website v2.3.0\n\n**Pushed:** 2026-11-24. A medium update (+0.1.0).\n\n## New\n\n- **`#/orphans`: bulk delete.** A "Bulk delete" button shows checkboxes on the cards and a bar with "Delete all shown (N)…", "Delete selected (N)…" and Cancel. Only parts the filter shows can be selected. The confirm dialog lists the parts and how many files go to the Drive trash; the result lists every part (deleted, not deleted with the reason, or not tried). More than 200 parts go in batches of 200. The per-card Delete stays.\n- **Admin pages in the sidebar.** On the hidden page `#/admin`, enter the admin secret once: that browser then shows an "Admin" section at the bottom of the sidebar with Onshape Footprint (`#/tele`), Data Health (`#/health`), Parts in No Assembly (`#/orphans`) and Admin (to lock it again). The browser remembers only that it\'s unlocked, never the secret; deleting still asks for the secret once per tab.\n',K='# Website v2.4.0\n\n**Pushed:** 2026-11-24. A medium update (+0.1.0).\n\n## New\n\n- **Admin pages, in the sidebar\'s ADMIN section** (unlocked at `#/admin`). A browser that isn\'t unlocked sees "This is an admin page. Unlock it at #/admin". The new pages\' data needs the admin secret, asked once per tab. `#/tele`, `#/health` and `#/orphans` are behind the same lock now.\n  - **`#/activity`:** a live feed of what happened: new parts, revision changes, deletes, publishes, work-order changes, Drive sorts and cleanups. Filters by kind, person and text; 100 at a time with "Load more"; new events appear every 30 s.\n  - **`#/production`:** a manufacturing board. Totals (open orders, blocked, still to buy, no material), parts waiting per process (CNC, Printed, Manual…), and a card per open work order with its progress and a red "Blocked" line when something is still to buy or has no material. Finished orders go in a collapsed "Done" list.\n  - **`#/revisions`:** parts whose revision went up ("rev 3 → 4"), with the fields that changed, who and when, and **every** open work order that has the part (⚠ on all of them: red when it\'s already being made, made or bought, amber otherwise).\n  - **`#/stale`:** work orders whose parts changed since the order was made: "rev 2 → 4 · qty 4 → 6", "added to the BOM", "removed from the BOM". Exact for work orders made from now on; older ones are greyed as "maybe changed".\n  - **`#/files`:** the Drive overview: counts and sizes of images, STL and Parasolid; missing files; parts that want a file but never got one; the largest files; and **files no record uses**, deletable exactly like `#/orphans` (per file or in bulk, to the Drive trash).\n  - **`#/server`:** version, uptime, database / Drive / Render status, the last Drive sorts and cleanups, wrong admin secrets, and response times per route.\n  - **`#/tele` additions:** extension versions in use (who\'s on an old one), Publish BOM success rate and time, and the most common errors.\n- The sidebar scrolls when its items don\'t fit a short screen.\n',q=`# Website v2.4.1

**Pushed:** 2026-11-24. A small update (+0.0.1).

## Fixes

- **Un-finishing a work-order part didn't update the progress.** Finishing a part also set its Priority to "Finished", but changing the status back left it there, so the part still counted as finished (in the header's "25/26", the chips, "Hide finished" and the work-order list), even after a reload. The link now works both ways: a status that's no longer finished sets Priority to Medium, and a Priority changed away from "Finished" sets the status to "In manufacturing" (or "To buy" for bought items). Lines already saved that way are repaired by the server's one-off repair (server 5.4.1).
- **Revision:** a made part without a revision number yet shows "1" (the server's rule) instead of a blank; vendor parts show "—" like other standard parts.
`,J=`# Website v2.4.2

**Pushed:** 2026-11-24. A small update (+0.0.1).

## Changes

- **Work-order progress counts bought / standard parts too.** "Finished" now covers every line, made and bought (e.g. "43/46 (93%) finished" instead of "24/26"): a made part is finished at "Finished Manufacturing", a bought one at "Finished" (or Priority "Finished"). Lines set to "Untracked" aren't counted, so the bar can reach 100%. Same everywhere: the work-order page, the work-order list (and its "Only with unfinished parts" filter), and \`#/production\`. "Hide finished" and the chips are unchanged. (with server)
`,Y=`# Website v3.0.0

**Pushed:** 2026-11-29. A large update (+1.0.0): **Google sign-in.**

## New

- **Sign in with Google** in the top bar (Google's own button; just the icon on phones). Signed in: your picture and first name, with a menu showing your email, "Admin" for the admin account, and Sign out. A sign-in lasts 30 days. A Google account that isn't on the team list stays signed out: "<email> isn't on the team list. Ask Eyal to add it."
- **Signed out, the website is look-only:** Home, Search Parts and Standard Parts. No work orders (the sidebar item is hidden; a work-order link shows "Team members only: sign in…" and opens the page right after signing in), no "Create Work Order", read-only tables and part card. Reading, images, downloads, Copy and Open in Drive / Onshape still work.
- **The admin account needs no secret:** signed in as the admin, the ADMIN section and every admin page and delete just work. Signed out or as a member, admin pages say who can open them. The admin secret stays as a backup (\`#/admin\`). \`#/tele\` and \`#/orphans\` are admin-only; \`#/health\` moved to the main sidebar for every signed-in member.
- **Change Log (\`#/changes\`, admin):** every change made anywhere: who, from where (website, extension, admin secret, script, server cleanup), which record, and each field's old → new value. A publish from the extension folds into one line ("Amit published from the extension · 3 changes"). Filters by person, kind and source; "only this" for one record; deletes keep the old record behind "show details".
- "Last updated by" shows the person's name (from the team list) instead of "website".
- **"Hello, <first name>"** next to your picture in the top bar (just the picture on phones).

## Changes

- **Mass is in grams and price in dollars** everywhere: "Mass (g)", "Price ($)", "4 g", "$12". Mass is still stored in kilograms; typing grams on the website saves kilograms, so the extension and the data are unchanged. Empty mass and price show "—" instead of 0.
- **Standard parts' card says why it's locked** ("Standard part: edit it in Onshape"), shows its fields as text and has no Save button, instead of a Save that did nothing. The button on other parts says "Save part".
- **BOM view buttons say what they show:** "This level", "Tree" and "Tree, all open".
- Right-click menus close on Escape, a click elsewhere, scrolling or switching windows.
- Long names cut short in tables show the full text on hover.
- "Open Onshape" follows one rule in the BOM table, the work order and the part card (none for standard parts).
- \`#/activity\` shows work-order edits in words ("changed status, priority of 2714-1111 in work order 2714-0000").

## Security

- Stored Onshape links only open when they're \`https://\` on onshape.com, so a planted link can't send anyone elsewhere.
`,X=`# Website v3.0.1

**Pushed:** 2026-11-29. A small update (+0.0.1).

## Changes

- **BOM page on a computer: the table is tall enough for many rows.** It fills the screen below the header instead of a short box (about twice as many rows on a typical screen).
- **Work order on a phone: the parts come first.** Right after the header there's one row with **Filters** (showing how many are on, and "Showing N of M parts"), Copy list and Table / Card view. The filters open from that button. The CNC-merge note (merging is a right-click on a computer), the "parts follow the BOM" note and "Show size" in card view are hidden on phones. Computers are unchanged.
`,Z=`# Website v3.1.0

**Pushed:** 2026-11-29. A medium update (+0.1.0): **the assembly tree.** Follow-ups are 3.1.1 to 3.1.4.

## New

- **Assembly tree diagram.** A "Tree diagram" button on the BOM page (next to the view buttons) opens \`#/bom/<id>/tree\`, a drawing of the assembly laid out like the team's reference: each assembly a box centred over its sub-assemblies, its parts hanging on a line from the box, the top assembly's own parts on a long line at the far left. Open to everyone (read-only). (ext,; web)
  - Checkboxes, remembered per browser: Hide standard parts (on), Long names, Assembly images, Part images (images sit right of the text and never overlap).
  - Zoom (−, +, Fit, 100%, Ctrl+wheel) and drag to move around.
  - Clicking a box opens that assembly's BOM; clicking an image enlarges it in the usual image viewer.
  - **Print / PDF** prints the tree as shown on one A4 page, or saves it as a PDF. (ext)
- **"Being updated" screen.** While the server redeploys, wakes up from sleep or reconnects to its database, every page shows a calm notice instead of errors: "The server is being updated", "Waking up the server (it sleeps when nobody's using it, about 30–60 seconds)" or "The database is reconnecting", with "Please don't make changes until it's back; they may not be saved." It appears after 1.5 s (so blips never flash it), covers any open dialog, checks every 5 s, and reloads the page by itself when the server is back. After 2 minutes it adds "Taking longer than usual… tell Eyal". After a website update, a missing page file reloads once; if that already happened, it shows "The website was just updated" with a Reload button instead of looping.

## Changes

- The BOM view buttons are back to **Single-level / Structured / Flattened** (the clearer tooltips stay).
- **No status shown by colour alone** (for colour-blind users): \`#/server\` shows ✓ / ✕ with "Connected" / "Down" / "Awake"; \`#/health\` types have ✕ (error) or ⚠ (warning); \`#/tele\` tags "latest" / "old" versions and a "low" success rate; \`#/revisions\` says "Already started" or "In an open order".
- \`#/revisions\` and the Change Log say "Shape changed" for a revision change (revisions now follow the part's shape only).
`,Q=`# Website v3.1.1

**Pushed:** 2026-11-30. A small update (+0.0.1).

## Changes

- **Assembly tree: no "100%" button when it would do the same as "Fit"** (the whole tree already fits at full size); bigger trees show both.
- **The assembly tree's Print / PDF button is removed.** It didn't work from the extension's side panel and isn't needed.
`,ne=`# Website 3.10.0

**Pushed 2026-12-06.** Errors in plain words, and extension panel 6.1.5.

## Better

- **Errors in plain words.** Unexpected errors say "Something went wrong. Take a screenshot of this and send it to Eyal" (the name comes from the server's \`ADMIN_NAME\`), with a small grey line showing the code, the action, the page and a reference for the server log. Errors you can act on keep their own words (sign-in, no access, catalog number taken, server restarting, …).
- **No more blank pages.** A page that crashes shows that message and a Reload button. A page that fails to load right after an update asks you to reload.
- **Extension panel 6.1.5** (see \`publish/6.1.5/\`): the same plain-words errors in the panel. The installed Chrome extension stays 6.0.0.
`,re='# Website 3.2.0\n\n**Pushed 2026-12-02.** Part of the "last manual install" round: the server and website side of Chrome / Firefox 6.0.0 (the extension itself isn\'t released yet).\n\n## New\n\n- **Versions in the top bar.** Next to "Bom App": "v3.1.1 · extension Chrome 5.0.0 / Firefox 5.1.0" (or "extension 6.0.0" when both browsers match), small and grey, linking to What\'s new. On phones only the website version shows; What\'s new now starts with both. The extension versions are read from `extension-version.json` when the page loads, so a release that only changes that file updates the label without a website rebuild.\n- **Work-order list: bought parts in the summary line.** "2 in manufacturing · 24 finished manufacturing · 1 to buy · 19 bought". Untracked parts and zero counts aren\'t listed.\n- **`#/server`: "Extension sign-in" section** (admin). Says whether old extensions without sign-in are still allowed, how many writes came without sign-in in the last 7 days ("No writes without sign-in in the last 7 days ✓" at zero), and a table "Who still uses an old extension" (Name, Browser, Writes, Last); in required mode also "Refused attempts". Hidden on servers older than the sign-in round.\n- **The extension\'s panel is now also a page of the website** (`/panel/`, for Chrome 6.0.0\'s shell). `npm run build` builds it next to the website (no deploy change); `npm run dev:panel` serves it locally. It has its own strict content security policy (scripts only from the site, connections only to the site and the server, no frames, no forms) and publishes `panel/version.json` (version + bridge protocol) and `panel/shell-config.json` (which tab types show the extension button: assemblies). Opened outside the extension it only shows "The extension didn\'t answer. [Retry]".\n- **Every website deploy is a new panel version.** `panel/version.json` gains `build` (the commit plus the build time) and `builtAt`; the same id is built into the panel, so the extension can tell any deploy apart, even one without a version bump.\n\n## Changes\n\n- `extension-version.json` lists each browser\'s version next to the old `version` field (which stays: Chrome 5.0.0 and Firefox 5.1.0 read it for their "Update available" tag): `{ "version": "5.0.0", "chrome": "5.0.0", "firefox": "5.1.0" }`.\n- Release script: `firefox-update` sets only the Firefox version (it used to raise `version` too, which would have shown Chrome users a false "Update available"); `extension-announce` sets the Chrome version and `version`; `--dry-run` now really changes nothing.\n\n## Fixes\n\n- Record IDs are URL-encoded in the BOM list\'s and the work-order page\'s requests.\n',ie=`# Website 3.3.0

**Pushed 2026-12-03.** The security round after Sec's review (\`SECURITY_REVIEW.md\`), and work-order deletes that need the admin's approval.

## New

- **\`#/server\` shows the IP the server sees for you** ("Your IP as the server sees it: … (trusted proxy hops: N)", with the forwarded chain in its tooltip), under "Wrong admin secrets": lock-outs and limits are counted per IP, so this confirms the server sees real addresses. Hidden on older servers.

- **Work orders can be deleted, with the admin's approval.** A red "Delete" button on the work-order page (in the filter row; on phones next to Copy list) asks 'Delete work order “<name>”? It will be hidden right away, and the admin will be asked to approve the deletion. Until then, the admin can bring it back.' The order is hidden at once. The admin's own delete skips the approval ("You can bring it back from Deletes for 30 days."). Opened by link, a hidden order is read-only under a banner ("This work order is waiting for the admin to approve its deletion." / "This work order was deleted. The admin can bring it back until <date>."), with Accept deletion / Restore for the admin. A save to a deleted order says "This work order was deleted, so your change wasn't saved. Ask the admin if you need it back."
- **Admin page \`#/deletes\`** ("Deletes" in the ADMIN sidebar, with a count badge): Waiting (Accept / Deny) and Deleted (Restore, "removed for good on <date>").

## Changes

- **Export CSV and Export PDF are removed from the work-order page**. This was a misunderstanding: they are back in 3.4.0.
- "Too many requests" on a read without sign-in adds "Signing in removes this limit."

## For the team

- Tests that the website shows the server's new "Too many requests" (429) message in its usual error banner without signing out or showing the server-down screen, and carries the new FILE_DELETE_NEEDS_SIGN_IN code.
`,ae=`# Website 3.4.0

**Pushed 2026-12-04.** Fixes after the 3.3.0 live tests, and the panel fixes found while testing extension 6.0.0.

## Changes

- **Work-order page:** Export CSV and Export PDF are back (removed by mistake in 3.3.0); the red Delete is now at the top, in the header next to Open BOM (on phones under the facts).
- **Assembly tree:** an assembly's box now fits its image, name and catalog number, also with Long names on and on phones; the extension's Tree tab gets the same fix.
- **Extension panel** (the hosted panel deploys with the website; details in the extension's next notes):
  - An empty catalog number is filled from a name that starts with one: on load, after a panel edit of the name or number, and after a refresh that keeps edits. It never overwrites a number.
  - Usage statistics are sent only with the panel's Google session, and are dropped if a different account signs in.
  - The engineer comes from the database only: never read from or written to Onshape. A new item defaults to the person publishing.

## For the team

- Git: from this version on, \`MASTER\` holds one commit per release; work happens on \`dev\`. The commit hashes above are in the tag \`backup/master-2026-12-04\`.
`,oe=`# Website 3.5.0

**Pushed 2026-12-05.** Parts are found by their catalog number (with server 6.5.0), pictures always fully visible, safer CSV export.

## Security

- **CSV export:** text that starts like a formula (= + - @, tab or line break) gets a leading ' so Excel and Sheets show it as text instead of running it. Quantities stay plain numbers. (Sec L7)

## Changes

- **Pictures always fully visible** in the BOM and work-order tables: the tree's indent and ▸ arrow are now in the Name column, so pictures line up in one column, centred; the Avatar column stays frozen next to Name when scrolling sideways and is narrower on phones. Its header no longer has a sort arrow or drag handle.
- **\`#/activity\`:** a new "Re-links" filter and line, "<who> re-linked <part> to its new Onshape part ID", when Publish moves a part's record to its new Onshape ID.
`,se="# Website 3.5.1\n\n**Pushed 2026-12-05.** Work orders: a BOM that already has one asks first (with server 6.5.1); files reorganized.\n\n## For the team\n\n- **Files reorganized, one top-level folder per part of the app:** the website is in `web/` (its logs in `web/changelog/`), code the website and the panel share is in `shared/`, the extension in `extension/{chrome,firefox,panel,common}`, the vite configs in `build/`, and all tests in `tests/{web,shared,extension,server,build}`. Only `src/util/backendHost.ts` stays in `src/` (the frozen 6.0.0 shell imports it). The built Chrome shell, Firefox build and panel CSS are byte-identical to before. No user-visible change.\n\n## New\n\n- **What's new in the extension** (`#/whatsnew/extension`): the extension's release notes, newest first, with the next version folded at the top. What's new gets Website | Extension tabs, and the extension version in the top bar links there (on phones, from What's new). Ships with extension 6.0.0.\n- **Create Work Order on a BOM that already has one** asks first: \"This BOM already has a work order, “<name>” (+N more). It updates automatically when the BOM changes.\" with [Open work order], [Create another anyway] and [Cancel]. Only live (not deleted) orders count; if the check fails, the form opens as before.\n",ce=`# Website 3.6.0

**Pushed 2026-12-05 (together with 3.7.0).** A new table that works like Excel, bulk edits and CNC merge rules on work orders; ships with extension 6.0.0 and server 6.5.2.

## New

- **The table works like Excel** (BOM and work-order pages, and the extension panel):
  - Click a cell, drag or Shift+click for a range, Ctrl+click to add more, click a row number for the row, Ctrl+A for everything.
  - Arrows, Tab, Enter, Ctrl+arrow, Home/End and PageUp/PageDown move around; typing replaces a cell, F2 or a double-click edits it, Esc cancels, Delete clears.
  - Copy and paste in Excel's format, both ways; pasted values are checked like typed ones. The fill handle copies a value down or across. Ctrl+Z / Ctrl+Y undo and redo.
  - A ▾ menu in each header sorts and filters; clicking the title selects the column. Drag a header edge to resize, double-click it to fit.
  - The footer shows Count, and Sum / Average for numbers, of the selection.
  - The page fits the window: only the table scrolls. Sideways scrolling stops on whole columns, so nothing hides half under the frozen Avatar and Name.
- **Standard parts have a teal row background**, so they stand out from made parts.
- **Problems inside closed assemblies show:** a red ⚠ count and an amber ✎ count on the closed assembly; hovering lists the parts, clicking opens the way to them, and the footer's "n to fix · show next" jumps to each one. Empty required cells say "⚠ Missing".
- **Bulk edits on work orders.** Change Status, Manufacturing method, Priority, owner or arrival date on many rows at once: select the cells and press Ctrl+Enter, paste one value over a range, drag the fill handle, or right-click → "Set Status / Method / Priority for N selected". Each row's value is checked; locked or invalid ones are skipped with a note ("Set 4, skipped 1 (1 not in its list)"), and one Ctrl+Z undoes it all. The BOM page's editable text fields work the same way.
- **CNC merge has rules:** parts can be merged into one CNC run only if they are all polycarbonate or all aluminum, and share a side of 10 mm or less (e.g. 3×50×150, 50×3×200 and 500×200×3 share 3 mm). A selected range offers the largest group that fits; otherwise the option is hidden or disabled with the reason.
- **What's new in the extension** (\`#/whatsnew/extension\`): the extension's release notes, newest first, as a second tab of What's new; the extension version in the top bar links there.

## Changes

- The Links, STL and Parasolid buttons have a clearer outline and hover state; column titles are centred; the page's header buttons are the same height with centred text.
`,le=`# Website 3.7.0

**Pushed 2026-12-05 (together with 3.6.0).** Six colour themes; ships with extension 6.0.0 and server 6.5.2.

## New

- **Six colour themes.** A palette icon replaces the sun/moon: Light, Dim, Ocean, Violet, Midnight and Dark, lightest first. The box previews each theme as you point at it. Your saved light/dark choice carries over.
- The tree diagram and the extension panel follow the chosen theme too.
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

- **The top bar always shows one extension version**, the newest of Chrome and Firefox, never "Chrome X / Firefox Y". "What's new in the extension" shows the same number.
- **The extension notes on #/whatsnew/extension are rewritten for non-programmers:** every version from 1.0.0 to 6.0.0 has a short summary and New / Better / Fixed lists. Hand-out checklists, build details and developer-only items are gone; they stay in git history.
`,fe=`# Website 3.7.3

**Pushed 2026-12-06.** Safer pictures, and unused code removed.

## Changed

- **Pictures load only from the team's Drive, inline images, or Onshape** (security review L9). The website no longer sends its access key with any picture, including in the PDF export, and anything else shows "No image". The panel's Onshape picture check now parses the address properly.
- **Unused code removed** across the website, the shared code and the extension panel. Nothing visible changes; the installed Chrome extension is untouched.
`,pe=`# Website 3.8.0

**Pushed 2026-12-06.** Part Studios get their own BOM view in the extension, and mass comes only from Onshape.

## New

- **Part Studio view in the extension panel.** The BOM button now also shows on Part Studio tabs. Each part is a card, in Onshape's order, with its status, a Standard mark for standard parts, the editable fields, any problems, what changed since it was last published, and the BOMs it's used in. Each part is published on its own: only the fields you edited are written back to Onshape. The revision goes up only when the shape changed. A catalog number that's already on another part shows a warning first, then replaces it. Edits that haven't been published aren't kept when the panel closes. Works in the installed Chrome 6.0.0 with no reinstall; Firefox gets the button with its next signed release.

## Changed

- **Mass and size are read-only everywhere on the website** (BOM page, Part Portal). They come only from Onshape, through the extension's publish.
- **Statistics page:** "Extension versions in use" marks the released version (6.0.0) as latest, even before anyone uses it, and older versions as old.
`,me=`# Website 3.9.0

**Pushed 2026-12-06.** The extension panel 6.1.1 and 6.1.2: suppress helper parts, Part Studio pictures, and the panel's own version.

## New

- **Extension panel 6.1.1 and 6.1.2** (see \`publish/6.1.1/\`, \`publish/6.1.2/\`): suppress helper parts in Part Studios, part pictures on the Part Studio cards, a saved material no longer erased, and the panel shows its own version. The installed Chrome extension stays 6.0.0.
- **Version shown is the panel's.** The top bar, What's new and the statistics "latest" label use the panel version (6.1.2). Installed extensions still get no update prompt. The statistics page also shows which installed version (shell) each panel ran in.

## Fixed

- **Statistics "All time" range.** It asked for one minute more than the server allows, failed, and then showed wrong numbers for every range until a reload. "All time" is now the last 366 days.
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
`,_e=`# Website 4.0.0

**Pushed 2026-12-06.** The website in Hebrew, a Tutorials page, and two fixes.

## New

- **Hebrew for the whole website.** An ENG / עבר switch at the top left of every page. In Hebrew, every page reads right to left. Catalog numbers, part names, emails and codes stay left-to-right so lines don't scramble. Exports (CSV, PDF, copied lists) and the small technical line under errors stay in English. Admin pages stay in English. The panel follows the same choice.
- **Tutorials page** (top bar, left; signed-in users only). How to use every feature of each page and of the extension panel, in English and Hebrew, with screenshots and short clips made from made-up data.
- **Extension panel 6.1.6 and 6.1.7** (see \`publish/6.1.6/\`, \`publish/6.1.7/\`): the theme picker fits the panel, and the panel in Hebrew. The installed Chrome extension stays 6.0.0.

## Fixed

- **Right-clicking a column header** on the BOM and work-order pages opens its menu again (Move Left / Move Right / Columns… / Reset columns). It was broken since 3.7.
- **Theme picker** stays inside narrow windows.
`,ve=`# Website 4.1.0

**Pushed 2026-12-07.** Hebrew wording, Hebrew tutorials, a pictures fix, and extension panel 6.1.8.

## New

- **Tutorials fully in Hebrew.** In Hebrew, every tutorial text, label and caption is Hebrew and matches what the screen shows, and all 68 screenshots and clips were recorded again in Hebrew (the English ones stay for English).
- **Hebrew wording chosen by the team:** בום (BOM), גרסה (revision), חזור (revert), הוראת עבודה (work order), חלקים סטנדרטיים (Standard Content); no English in brackets.
- **Theme and top bar during server wake-up.** While the server wakes up, the top bar (theme, language, account, Tutorials) still works.
- **Extension panel 6.1.8** (see \`publish/6.1.8/\`): bought kits show their parts, configurations count, Hebrew wording.

## Fixed

- **Work Orders list pictures.** Every row showed "NO IMG" since 3.7.3; the assembly's picture shows again.
- Hebrew pages with big tables are faster. Error reports stay in English.
`,ye=`# Website 4.1.1

**Pushed 2026-12-08.** Work orders can be created again, with clear reasons when they can't.

## Fixed

- **Creating a work order** showed "Something went wrong" instead of the reason since 3.10.0, even for ordinary problems such as a missing material or a catalog number to fix. The reason (the part's name or the list of catalog-number problems) is shown again.
- **Work orders from any assembly.** A work order can now be made from a sub-assembly (for example 2710-4200), not only from a project or main assembly number. All other catalog-number rules still apply.
- The facts row at the top of a BOM or work order wraps instead of cutting off "Last published", and the Hebrew date reads in the right order.
`,be=`# Website 4.2.0

**Pushed 2026-12-08.** The team's shared Google account, clearer error messages, and extension panel 6.2.0.

## New

- **The team's shared Google account.** Signing in with the team's account asks "Who's using the team account?". Type your first name (any capitals) and from then on everything you do counts as you, for 12 hours. If two people share a first name, pick your full name from the buttons. The top bar says "Hello, {name} (team account)", and the account menu has "Not {name}? Switch person" so someone else can take over the same computer.
- **"Via team account".** Activity, the Change log, Revisions and Extension usage show an amber "via team account" tag next to the name of anything done through the shared account.
- **Details on unexpected errors.** "Something went wrong" now has **Details**, with the last steps taken before the error and a **Copy details** button. Send a screenshot of it to the admin, or put it in the team's issues folder: the message links to it.
- **A new work order's owner** starts as the signed-in person's name. You can still change it.

## Changed

- **Error messages in plain words**, in English and Hebrew, saying what went wrong and what to do.
- **Same catalog number:** "The catalog number X is also used by the part "Y"."
- Saving or publishing with a catalog number that's already taken says to fix it, then try again.
- **Extension panel 6.2.0** (see \`publish/6.2.0/\`): the team account, error details, work orders from any assembly level.
`,xe=`# Website 4.3.0

**Pushed 2026-12-13.** Easier-to-read tables, and extension panel 6.3.0.

## Changed

- **Tables:** the line beside a sub-assembly's parts is clearly visible in both themes, and the sideways scrollbar stays at the bottom of the window while you scroll a long table.
- **Extension panel 6.3.0** (see \`publish/6.3.0/\`): questions about mirrored copies of bought parts, with Merge / Keep separate, Undo and Skip, and warning icons on every problem.
`,Se=`# Website 4.3.1

**Pushed 2026-12-13.** Extension panel 6.3.1.

## Changed

- **Extension panel 6.3.1** (see \`publish/6.3.1/\`): mirrored-copy questions show catalog numbers and rows, and a click jumps to the row.
`,Ce=`# Website 4.3.2

**Pushed 2026-12-13.** Extension panel 6.3.2.

## Fixed

- **Extension panel 6.3.2** (see \`publish/6.3.2/\`): same-name parts are only asked about when they're the same shape, and the warning icon sits next to the text.
`,we=`# Website 4.4.0

**Pushed 2026-12-15.** The team's terms everywhere, and extension panel 6.4.0.

## Changed

- **The team's terms.** The website and the tutorials now use the words from the team's procedures:
  - Hebrew: מכלול and תת-מכלול (instead of הרכבה), פקודת עבודה (instead of הוראת עבודה), עץ מוצר, מהדורה for a part's revision (גרסה only for software versions), מרכיב for any row, פריטים סטנדרטיים, and קטלוג כללי.
  - English: "Item Master", "Standard Items", "Product tree", "Catalog No.", and "Assembly" where one assembly is meant. "BOM" now means only the list itself (as in Publish BOM).
  - Work-order statuses in Hebrew: נרשם מק״ט, מאושר לייצור, סיום ייצור, לא למעקב.
- **Item Master.** The parts search page is now called Item Master / קטלוג כללי. Old links still work.
- The Hebrew tutorial pictures and clips were recorded again with the new terms.
- **Extension panel 6.4.0** (see \`publish/6.4.0/\`): the new terms, plus NumNum (automatic catalog numbers) for admins.
`,Te=`# Website 4.4.1

**Pushed 2026-12-15.** More of the team's terms, and extension panel 6.4.1.

## Changed

- **Bought items are called items.** Standard (bought) items now say item / פריט where they said part: on their card (name, description, editing), in the Standard Items intro, and in the "Show size" tooltip. The Engineer column and the card show "Standard Item" / "פריט סטנדרטי".
- **One spelling: "Catalog No."** In English, the Item Master cards, search hints and copy buttons now all say "Catalog No.". The catalog-number example is now a real team number (2603-1101).
- **הקבוצה.** The Hebrew sign-in messages, Data Health and the tutorials now say הקבוצה instead of הצוות.
- The page title of an assembly is in Hebrew when the site is in Hebrew ("… - מכלול").
- Counts use the singular for one ("מכלול אחד", "1 assembly").
- The home page's expand arrow says "Show or hide sub-assemblies".
- Some tutorial pictures were recorded again with the new words.
- **Extension panel 6.4.1** (see \`publish/6.4.1/\`): singular counts in the product tree.
`,Ee=`# Website 4.4.2

**Pushed 2026-12-15.** Bought items say item, not part, in the last few places.

## Changed

- On a bought item's card, the revision hint and the picture's description now say item / פריט.
- On the Standard Items page, the search box, the pictures and the "couldn't load" message now say items / פריטים.
`,De=`# Website 4.5.0

**Pushed 2026-12-15.** Data Health in Hebrew.

## Changed

- **Data Health speaks Hebrew.** The section titles and every problem line now follow the site's language, with the team's terms (מכלול, מק״ט, פרסמו את הבום). In English, the titles say "Catalog No.".
- The Data Health tutorial pictures were recorded again.

## Fixed

- Bought kits (gearboxes, motors and other items marked standard) no longer show up under "Catalog No. breaks the numbering rules" (with server 6.12.0).
`,Oe=`# Website 4.6.0

**Pushed 2026-12-21.** The new name, Demacia PIM, and the words from the team's latest review.

## Changed

- **Demacia PIM.** The site is now called Demacia PIM.
- **BOMs.** The home page is now called BOMs / בומים.
- **Designer.** Engineer is now Designer / מתכנן, everywhere.
- **Work-order words:**
  - Externally produced → Outsourced / מיקור חוץ.
  - In Planning → In Design / בתיכון.
  - Manufacturing → Production.
  - Finished Manufacturing → Finished / הושלם.
  - Approx. Arrival Date → ETC (Estimated Time of Completion) / צפי סיום.
  - Saved work orders keep their data; only the words changed.
- The work-order list's summary line uses these words too.
- The tutorial pictures and clips were recorded again.
- **Extension panel 6.5.0** (see \`publish/6.5.0/\`): the same new name and words.
`,ke=`# Website 4.7.0

**Pushed 2026-12-21.** New table layouts, and the website only edits comments and price.

## Changed

- **Assembly tables.** The columns are now: picture, Catalog No., revision, name, quantity, designer, material, mass, comments, link, STL, Parasolid. Size, price and description are no longer in the table.
- **BOMs (home) table:** picture, Catalog No., name, designer.
- **Flattened view** is now a plain list: every part and bought item once, with its total quantity, and no sub-assembly rows.
- **Item Master and Standard Items** can show a table as well as cards (your choice is remembered).
- **Only comments and price can be changed on the website.** Everything else comes from Onshape through the extension. Bought items can now have their comments and price edited too.
- **No more descriptions,** on parts, assemblies or work orders. Saved descriptions are kept, just not shown.
- The tutorial pictures and clips were recorded again.
- **Extension panel 6.6.0** (see \`publish/6.6.0/\`): descriptions removed there too.
- **Server 6.13.0:** the server enforces the comments-and-price rule.
`,Ae=`# Website 4.7.1\r
\r
**Pushed 2026-12-22.** Every part and assembly now has a part type.\r
\r
## Changed\r
\r
- **Part type** replaces the Standard tick. Each part and sub-assembly is a Regular part, a Standard item or a Purchased item. It's chosen in the extension, and the website shows it in a "Part type" column (also in the CSV).\r
- Items that were ticked Standard by hand are now **Purchased**. Onshape's standard parts and mirrored copies of bought items are **Standard**.\r
- Standard and Purchased items count as **bought items**: no Onshape link, no revision, and they're exempt from the catalog-number rules, as before.\r
- The **Standard Items** page lists both Standard and Purchased items.\r
- "Hide standard items" in the tree diagram and in work orders is now **"Hide bought items"**.\r
- **Activity:** new "Part type changes" and "Assembly type changes" filters.\r
- The tutorials and their pictures were updated.\r
- **Opening animation.** When you open the site, "Demacia PIM" hops in letter by letter and the logo rises, then it opens the page. It plays once per visit; a click or any key skips it, and it's off when your system asks for reduced motion.\r
- **New loading screen.** When the site is slow to load (usually the server waking up), the same animation stays on screen with what's loading and for how long, and the page only appears once everything has loaded. It replaces the old "Waking up the server" box. If loading fails, you see the usual error message.\r
- **Extension panel 6.6.1** (see \`publish/6.6.1/\`) and **server 6.13.1** come with this update.\r
`,je=`# Website 4.7.10

**Pushed 2026-12-28.** Work-order files.

## Added

- **Export all STLs.** On a work order, "Export all STLs" saves one ZIP with the STL of every part that has one. It tells you how many were saved and how many parts had no STL.
- **Quantity in STL names.** An STL downloaded from a work order ends with its quantity when there's more than one, for example "2714-2006 x8.stl".
- **Process G-code.** In a work order's files, "Process" runs the production team's G-code tool on a G-code: it removes G28, adds the tool-change stops with spindle and feed, the height offsets and the setup-change stops. The result becomes the current G-code, marked "Processed", and the previous one is kept as Old.
`,Me=`# Website 4.7.11

**Pushed 2026-12-28.** Export all from the column headers.

## Changed

- **Export all STLs moved to its column.** On a work order, the download icon in the Export STL column's header saves one ZIP with every part's STL. It moves, resizes and hides with its column. The old button next to Export CSV is gone.

## Added

- **Export all Parasolids.** The same icon in the Export Parasolid column's header saves one ZIP with every part's Parasolid. Parasolids of parts with a quantity over 1 end with the quantity, like the STLs, for example "Hex insert x2.x_t".
`,Ne=`# Website 4.7.2\r
\r
**Pushed 2026-12-22.** Work orders get numbers, and a new one-page PDF.\r
\r
## Changed\r
\r
- **Work-order numbers.** Every work order has a number, starting at 1000, and is called by it everywhere: "Work order 1042" / "פקודת עבודה 1042". The number replaces the name, so the create form no longer asks for a name. Its address is #/workOrder/1042; old links still work.\r
- The work-order list searches by number and sorts in number order.\r
- **Existing work orders** keep showing their old name until an admin numbers them (Server page, "Work-order numbers": check first, then number them). Until then, new work orders can't be created.\r
- **Export PDF** now makes one compact page (A4 landscape) in the site's language: the work order's details and comments at the top, then one short row per part with a small picture, its details and a Done box. No links or 3D files.\r
- The tutorials describe the new loading screen.\r
- **Server 6.13.2** comes with this update.\r
`,Pe=`# Website 4.7.3\r
\r
**Pushed 2026-12-22.** G-code, pictures and drawings on work orders.\r
\r
## New\r
\r
- **Files on work-order parts.** Each part in a work order can have G-code, pictures and drawings (PDF). A new "Files" column shows how many it has. It turns amber with ⚠ when a file needs a decision. On a phone, each card has a Files button.\r
- **Upload, replace and download** from the part's Files window. When you replace a file, you choose whether the old one is **Old** (can still be made, but a newer one exists) or **Obsolete** (nothing should be made with it).\r
- Old files move to an "archive" folder in Drive. Obsolete files go to the Drive trash; the work order still lists them, without a download. An admin can restore them for 30 days.\r
- Drawings and G-code are uploaded by hand for now. The extension will export drawings from Onshape in a later version.\r
- Pictures can be viewed on the page; G-code and drawings are downloaded.\r
- The work-order PDF lists each part's files with their state.\r
- A new "Files" topic in the tutorials.\r
- **Extension panel 6.6.2** (see \`publish/6.6.2/\`) and **server 6.13.3** come with this update.\r
`,Fe=`# Website 4.7.4\r
\r
**Pushed 2026-12-22.** Work-order files, easier to use.\r
\r
## New\r
\r
- **Drag and drop** files onto a part's Files window. Each file goes to the right place by itself: a PDF becomes a drawing, a PNG, JPEG or WebP becomes a picture, and anything else becomes G-code.\r
- **G-code and its picture side by side.** The G-code and the picture of the same part are shown together, with the picture larger on the right. Click a picture to see it full size.\r
- **Drawing previews.** Each drawing shows a small picture of its first page. Download still gives you the PDF.\r
- **Designer column** on work orders: in the table, on phone cards and in the PDF. Bought items show "—".\r
- **"View: Cards | Table"** on Item Master and Standard items, at the top left like on the BOM page.\r
\r
## Changed\r
\r
- Files are shown by their name in Drive (for example "2714-1203-gcode v1 Up to date.nc"), not the name of the file that was uploaded.\r
- **Obsolete files disappear** from the work order, its PDF and the file counts. They go to the Google Drive trash, where they can be recovered for 30 days.\r
- **Drawings can't be marked Obsolete.** A drawing that is replaced or out of date becomes Old.\r
\r
## Fixed\r
\r
- A scrollbar no longer flashes on the right during the loading screen.\r
- Short pages no longer scroll for no reason.\r
- When a part's name is the same as its catalog number, the Files window shows it once.\r
\r
**Extension panel 6.6.4** (see \`publish/6.6.4/\`) and **server 6.13.5** come with this update.\r
`,Ie=`# Website 4.7.5\r
\r
**Pushed 2026-12-22.** A catalog-number rule.\r
\r
## Changed\r
\r
- Parts numbered like 2603-0001 to 2603-0009 fit in any assembly. The BOM page no longer marks them as out of place.\r
\r
**Extension panel 6.6.6** (see \`publish/6.6.6/\`) and **server 6.13.7** come with this update.\r
`,Le=`# Website 4.7.6\r
\r
**Pushed 2026-12-24.** Tables you can shrink.\r
\r
## Changed\r
\r
- **Narrower columns.** Any column can be dragged down to about 10 characters. Text that doesn't fit ends in "…", and hovering shows all of it. Columns with only a button or a tick box shrink as far as before.\r
- **Column titles wrap** onto up to 3 lines instead of keeping the column wide.\r
- **Numbers are centred:** quantity, mass, revision and other counts.\r
\r
## Fixed\r
\r
- Column widths you set are now kept. Before, a column you narrowed jumped back to the width of its longest text.\r
- On a narrow window or phone, shrinking the picture column no longer leaves a gap or hides the start of the names.\r
\r
**Extension panel 6.6.8** (see \`publish/6.6.8/\`) comes with this update.\r
`,Re=`# Website 4.7.7

**Pushed 2026-12-24.** Hiding bought assemblies.

## Fixed

- **Tree view hides bought assemblies too.** With "Hide bought/standard parts" ticked, bought and standard assemblies are hidden together with everything inside them. The count above the tree includes them.

## Changed

- "Hide bought items" is now "Hide bought/standard parts", on the tree, the work order's filter and in the tutorials.
`,ze=`# Website 4.7.8

**Pushed 2026-12-24.** Makers as designers, and better exports.

## Changed

- **Bought items show their maker as Designer** (for example WCP, AndyMark, REV), from the vendor or the catalog number. Items with neither show "Generic Purchased Item". Standard items still show "Standard Item".
- **Work order "Last updated"** is now the date the part's revision last changed. Bought items show "—".

## Fixed

- **CSV exports match the table.** Part type, designer and the other columns export the words the table shows, not internal values. A missing mass exports as an empty cell instead of 0.
`,Be=`# Website 4.7.9

**Pushed 2026-12-24.** Smoother tables.

## Fixed

- **Dragging a column edge is smooth.** The edge stays under the mouse, and the table no longer jumps up and down while you drag.

## Changed

- The picture column has a fixed width and can't be dragged.
`,$=n(),Ve=Object.assign({"../../../changelog/v0.0.1.md":s,"../../../changelog/v0.0.2.md":c,"../../../changelog/v0.0.3.md":l,"../../../changelog/v0.0.4.md":u,"../../../changelog/v0.1.0.md":d,"../../../changelog/v0.1.1.md":f,"../../../changelog/v0.1.2.md":p,"../../../changelog/v0.1.3.md":m,"../../../changelog/v0.1.4.md":h,"../../../changelog/v0.2.0.md":g,"../../../changelog/v0.2.1.md":_,"../../../changelog/v0.3.0.md":v,"../../../changelog/v0.3.1.md":y,"../../../changelog/v0.4.0.md":b,"../../../changelog/v0.5.0.md":x,"../../../changelog/v0.6.0.md":S,"../../../changelog/v0.6.1.md":C,"../../../changelog/v0.7.0.md":w,"../../../changelog/v1.0.0.md":T,"../../../changelog/v1.0.1.md":E,"../../../changelog/v1.1.0.md":D,"../../../changelog/v1.2.0.md":O,"../../../changelog/v1.3.0.md":k,"../../../changelog/v1.3.1.md":A,"../../../changelog/v1.3.2.md":j,"../../../changelog/v1.3.3.md":M,"../../../changelog/v1.3.4.md":N,"../../../changelog/v2.0.0.md":P,"../../../changelog/v2.0.1.md":F,"../../../changelog/v2.0.2.md":I,"../../../changelog/v2.1.0.md":L,"../../../changelog/v2.1.1.md":R,"../../../changelog/v2.1.2.md":z,"../../../changelog/v2.1.3.md":B,"../../../changelog/v2.2.0.md":V,"../../../changelog/v2.2.1.md":H,"../../../changelog/v2.2.2.md":U,"../../../changelog/v2.2.3.md":W,"../../../changelog/v2.3.0.md":G,"../../../changelog/v2.4.0.md":K,"../../../changelog/v2.4.1.md":q,"../../../changelog/v2.4.2.md":J,"../../../changelog/v3.0.0.md":Y,"../../../changelog/v3.0.1.md":X,"../../../changelog/v3.1.0.md":Z,"../../../changelog/v3.1.1.md":Q,"../../../changelog/v3.10.0.md":ne,"../../../changelog/v3.2.0.md":re,"../../../changelog/v3.3.0.md":ie,"../../../changelog/v3.4.0.md":ae,"../../../changelog/v3.5.0.md":oe,"../../../changelog/v3.5.1.md":se,"../../../changelog/v3.6.0.md":ce,"../../../changelog/v3.7.0.md":le,"../../../changelog/v3.7.1.md":ue,"../../../changelog/v3.7.2.md":de,"../../../changelog/v3.7.3.md":fe,"../../../changelog/v3.8.0.md":pe,"../../../changelog/v3.9.0.md":me,"../../../changelog/v3.9.1.md":he,"../../../changelog/v3.9.2.md":ge,"../../../changelog/v4.0.0.md":_e,"../../../changelog/v4.1.0.md":ve,"../../../changelog/v4.1.1.md":ye,"../../../changelog/v4.2.0.md":be,"../../../changelog/v4.3.0.md":xe,"../../../changelog/v4.3.1.md":Se,"../../../changelog/v4.3.2.md":Ce,"../../../changelog/v4.4.0.md":we,"../../../changelog/v4.4.1.md":Te,"../../../changelog/v4.4.2.md":Ee,"../../../changelog/v4.5.0.md":De,"../../../changelog/v4.6.0.md":Oe,"../../../changelog/v4.7.0.md":ke,"../../../changelog/v4.7.1.md":Ae,"../../../changelog/v4.7.10.md":je,"../../../changelog/v4.7.11.md":Me,"../../../changelog/v4.7.2.md":Ne,"../../../changelog/v4.7.3.md":Pe,"../../../changelog/v4.7.4.md":Fe,"../../../changelog/v4.7.5.md":Ie,"../../../changelog/v4.7.6.md":Le,"../../../changelog/v4.7.7.md":Re,"../../../changelog/v4.7.8.md":ze,"../../../changelog/v4.7.9.md":Be}),He=e=>(e.match(/v(\d+)\.(\d+)\.(\d+)\.md$/)??[]).slice(1).map(Number),Ue=Object.entries(Ve).map(([e,t])=>({version:He(e),text:t})).filter(e=>e.version.length===3).sort((e,t)=>t.version[0]-e.version[0]||t.version[1]-e.version[1]||t.version[2]-e.version[2]);function We(){let n=o.useT(),s=i(),c=e(r());return(0,$.jsx)(`div`,{className:`flex-1 p-4 sm:p-6 transition-colors duration-200 ${s.page}`,children:(0,$.jsxs)(`div`,{className:`max-w-3xl mx-auto space-y-4`,children:[(0,$.jsx)(`h1`,{className:`text-2xl font-bold tracking-tight ${s.textHeading}`,children:n(`title`)}),(0,$.jsx)(te,{}),(0,$.jsxs)(`p`,{className:`text-sm ${s.textValue}`,children:[t(n(`websiteVersion`),{version:(0,$.jsx)(`bdi`,{dir:`ltr`,children:`4.7.11`})}),c&&(0,$.jsxs)($.Fragment,{children:[` · `,(0,$.jsx)(a,{to:`/whatsnew/extension`,className:`hover:underline hover:text-blue-500`,children:c.charAt(0).toUpperCase()+c.slice(1)})]})]}),(0,$.jsx)(`p`,{className:`text-sm ${s.textMuted}`,children:n(`websiteIntro`)}),Ue.map(({version:e,text:t},r)=>(0,$.jsxs)(`details`,{open:r<3,className:`rounded-xl border px-5 py-4 shadow-sm ${s.cardWithText}`,children:[(0,$.jsxs)(`summary`,{className:`cursor-pointer font-semibold ${s.textHeading}`,children:[n(`version`,{version:e.join(`.`)}),r===0&&(0,$.jsx)(`span`,{className:`ms-2 rounded-full bg-blue-500/15 px-2 py-0.5 text-xs font-semibold text-blue-500`,children:n(`latest`)})]}),(0,$.jsx)(`div`,{className:`mt-3`,children:(0,$.jsx)(ee,{text:t,skipTitle:!0})})]},e.join(`.`)))]})})}export{We as default};