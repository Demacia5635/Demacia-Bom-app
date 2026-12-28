import{n as e,r as t,t as n}from"./WhatsNewTabs-DswEaHby.js";import{D as r,L as i,T as a,s as o,w as s}from"./index-CpnvfzHp.js";var c=`# Extension 1.0.0

The first version of the extension, from November 14, 2026. It's the starting point for everything that came after; its first round of fixes arrived in 2.0.0.
`,l=`# Extension 2.0.0

Released November 15, 2026. The first official release, focused on safer publishing and correct quantities.

## New

- **You are the default engineer.** The panel reads your Onshape name and fills it in for made items with no engineer.
- **Red cells explain themselves.** Hover over or click a red cell to see what's wrong.

## Better

- **Publishing won't overwrite newer work.** If someone published any of the items after your copy loaded, Publish BOM stops and asks you to press Refresh BOM.
- **Safer when something fails.** If an item fails to save, the message names it, and publishing again retries the rest.
- **Vendor parts count as bought.** Anything with a vendor set in Onshape is treated as a standard part.
- **More reliable loading.** Switching Onshape tabs stops the previous load, and the Demacia button comes back after a temporary error.

## Fixed

- **Right quantities for reused sub-assemblies.** A sub-assembly used in several places is now saved under each parent, so work orders count its parts correctly.
- **No more ghost rows.** Rows no longer pile up or multiply.
- **Server problems are shown.** If the server is down while a BOM loads, you see an error instead of every item looking unpublished.
`,u=`# Extension 3.0.0

Released November 17, 2026. This version can show part sizes and makes problems easier to spot.

## New

- **Show part sizes.** Tick **Show size** to add a Size column with each made part's outer dimensions, longest side first (for example 25 × 8 × 8 mm). It helps tell spacers and shafts apart. A part drawn at an angle may show bigger than it really is.
- **Sizes saved on publish.** Publish BOM saves each made part's size to the website, where work orders use it too.

## Better

- **Click again to close.** The toolbar icon and the BOM button on the Onshape page now close the panel as well as open it.
- **Files follow the material.** Changing a part's material updates its file ticks: printing plastics get STL, aluminum and polycarbonate get Parasolid, and Delrin gets neither. You can still change them afterwards.
- **Easier-to-see problems.** Red problem cells are a stronger red, also in frozen columns, and the problem warnings are a deeper red.
- **Columns stay in place.** A column you show appears next to its neighbour, not at the far right.
`,d=`# Extension 4.0.0

Released November 21, 2026. This version helps you find and combine duplicate parts, adds a light mode, and makes publishing clearer and safer.

## New

- **Find duplicate parts.** Items with the same name and catalog number count as one part, even if they were drawn separately. A notice above the table lists them, and **Combine** turns them into one row with the total quantity. Nothing is combined unless you ask.
- **Catalog number mix-ups.** If items with different names share a catalog number, their Catalog No. cells turn red and block a work order. Fix the number in Onshape, or press **Combine anyway**.
- **Duplicate check when publishing.** Publish BOM also lists duplicates and catalog numbers already used by other parts on the website, and offers **Combine and publish**.
- **Light mode.** The panel has the same light/dark button as the website. Until you click it, it follows your computer's setting, so it may turn light after this update.

## Better

- **Clearer publish errors.** If Publish BOM fails, the dialog explains what went wrong and what to do next.
- **Old copies must be refreshed.** When the panel shows a copy saved earlier, press Refresh BOM before publishing, so old data can't overwrite newer work.
- **Default engineer for new items.** The engineer in the Publish dialog only goes to items not saved yet.
- **Faster loading.** Large assemblies download much less from Onshape.

## Fixed

- **Refresh BOM is sturdier.** One failed request no longer breaks the whole load, and it asks inside the panel before discarding unpublished edits.
- **Panel buttons work reliably.** On Chrome, the icon and BOM button open and close the panel every time. On Firefox, the BOM button tells you to use the toolbar icon, and the sidebar follows the tab you switch to.
`,f=`# Extension 5.0.0

Released for Firefox on 24 November 2026, this big update brings Excel-style editing, undo, a right-click menu and keyboard shortcuts.

## New

- **Right-click menu.** Right-click a row to get a suggested fix for a problem, open the item on the website, or copy its Onshape link.
- **Excel-style editing.** Select a range of cells, copy and paste to and from Excel, and fill down with Ctrl+D. With several rows selected, a bar at the bottom sets Material or Engineer for all of them.
- **Undo and revert.** Ctrl+Z and Ctrl+Y undo and redo up to 50 steps. Revert puts a row back to its saved values, and Revert all does it for the whole table.
- **Keyboard shortcuts.** Ctrl+F searches, Alt+R refreshes, Ctrl+Enter publishes, and "?" lists them all.
- **Publish details.** The Publish dialog lists every change and shows the time left, and a desktop notification tells you when a long publish finishes.
- **Status at a glance.** The header shows when the BOM was loaded, whether Onshape changed since then, and the server's status. Arrows next to the problem count jump between red cells.

## Better

- **Fits narrow sidebars.** The panel now works in Firefox's sidebar.
- **You choose about statistics.** Firefox asks once before sending usage statistics. Firefox 140 or newer is needed.
- **Clearer publish errors.** When a save is refused, the message explains why. If an assembly was already published from another workspace, the panel says so and offers a button to open the right one.
`,p=`# Extension 5.1.0

Released on 30 November 2026 (as 5.0.0 in Chrome), this version adds a tree view, keeps your edits when you refresh, and makes publishing safer.

## New

- **Tree view.** A Table | Tree switch shows the assembly as a tree diagram, like on the website, including unpublished edits.
- **Team members only.** The extension checks that you are in the team's Onshape team.
- **Smarter revisions.** A part's revision goes up only when its shape really changes.
- **Stop a publish.** While files are uploading you can stop the publish, and nothing is saved.
- **Update notices.** Firefox now updates automatically, and an "Update available" tag appears next to the panel title when a newer version is out.

## Better

- **Refresh keeps your edits.** Refresh BOM reloads from Onshape and puts your unpublished edits back. If you and Onshape changed the same cell, you choose which to keep.
- **Publish checks Onshape first.** If a name, material or a cell you edited differs from Onshape, you choose which to keep before publishing.
- **Server update banner.** While the server is updating or waking up, a banner asks you to wait and Publish is turned off.
- **Clearer at a glance.** Server status, edited cells and problems show icons and words, not just colours.
- **Material reminder.** Changing a material reminds you to change it in Onshape's Part Studio too.

## Fixed

- **One bad item no longer empties the BOM.** It is shown from Onshape and marked as a problem instead.
`,m=`# Extension 6.0.0 (Chrome and Firefox)

Released on 5 December 2026, this version makes the table work like Excel, adds colour themes and Google sign-in, and makes publishing clearer.

## New

- **Excel-style table.** Select cells and ranges, move with the arrow keys, and type to replace a cell. Copy and paste to and from Excel, drag the fill handle, sort and filter from each column header, and see the Sum and Average of your selection.
- **New Publish shortcut.** Ctrl+Enter now fills every selected cell, as in Excel. Publish BOM moved to Ctrl+Shift+Enter.
- **Six colour themes.** Pick Light, Dim, Ocean, Violet, Midnight or Dark from the palette icon in the header.
- **Google sign-in.** You now sign in with your Google account before the extension does anything, and only team members can use it. Sign out is in the header.
- **Catalog numbers from names.** If a part's catalog number is empty and its name starts with one (for example "9901-0000 Drivetrain"), it fills in by itself.
- **Last manual install for Chrome.** From now on the Chrome panel updates itself from the website, waiting until you have no unpublished edits. Firefox keeps updating automatically.

## Better

- **Smoother publishing.** Publish BOM first checks Onshape for changes, shows any conflicts, and then opens the Publish dialog once. The progress bar moves steadily from the start.
- **Catalog numbers required.** Every part and sub-assembly you make needs a catalog number before you can publish. "Show them" takes you to the missing ones.
- **Parts found by catalog number.** A part keeps its saved revision and engineer even when Onshape changes its internal ID.
- **Easier to read.** Standard parts have a teal row, and part pictures are always fully visible.
- **Assembly tabs only.** On a Part Studio or another kind of tab, the panel tells you to open an assembly.

## Fixed

- **Engineer no longer goes blank.** The engineer now comes only from the BOM, never from Onshape, so saved engineers no longer show up empty. Change it in the BOM.
`,h=`# Extension 6.1.0 (Chrome)

Released on 6 December 2026, this version adds Part Studios to the panel. It updates itself: nothing to install. Firefox gets it with its next update.

## New

- **Part Studios in the panel.** The BOM button now also appears on Part Studio tabs. Each part is shown as a card, in the same order as in Onshape, with:
  - whether it's up to date or changed;
  - a Standard mark for standard parts;
  - the fields you can edit;
  - any problems;
  - what changed since it was last published;
  - the BOMs it's used in.
- **Publish one part at a time.** "Publish to BOM" on a card saves just that part. Only the fields you edited are written back to Onshape.
  - The revision goes up only when the part's shape changed.
  - If its catalog number is already on another part, you get a warning first, then it replaces it.
  - Edits you haven't published are lost when you close the panel.

## Better

- **Mass and size come only from Onshape.** They're read-only in the panel and on the website.
`,g=`# Extension 6.1.1 (Chrome)

Released on 6 December 2026. It updates itself: nothing to install.

## New

- **Suppress helper parts in Part Studios.** Some parts are only there to help make other parts and never go into an assembly. Choose "Suppress" in a card's ⋯ menu:
  - the card is crossed out with an X and shows no errors or warnings;
  - "Hide suppressed" (on by default) hides these cards;
  - it's shared with the whole team. "Unsuppress" brings the part back.
- **The panel shows its own version** in the header, for example "Panel 6.1.1 · extension 6.0.0". The installed Chrome extension stays 6.0.0: nothing to reinstall.

## Fixed

- **Material no longer erased.** When a part had no material in Onshape, its Part Studio card showed the saved material as "edited" and empty, so publishing would have erased it. Now the saved material stays unless Onshape has one.
`,_=`# Extension 6.1.2 (Chrome)

Released on 6 December 2026. It updates itself: nothing to install.

## Fixed

- **Part pictures in Part Studios load more reliably.** The panel now spreads its picture requests out instead of asking for them all at once, and it tries a picture again when it was too busy.
- **When a picture still fails, you can see why.** Hover over "Image Load Failed" to see the reason. The text also no longer runs into the part's name.
`,v=`# Extension 6.1.3 (Chrome)

Released on 6 December 2026. It updates itself: nothing to install.

## New

- **Publish all in Part Studios.** "Publish all (N)", next to Refresh, publishes every new or changed part in one go.
  - Suppressed parts and parts with a catalog-number problem are skipped.
  - One confirm dialog lists what will be published, what goes to Onshape, any revision change, and what's skipped and why.
  - Parts are published one after another, with progress. You can stop after the current part. A part that fails doesn't stop the rest, and a summary at the end shows what was published.

## Better

- **Suppressed cards are crossed out with one big X** across the whole card. The ⋯ menu still works, so you can unsuppress.

## Fixed

- **Colour themes in Part Studios.** The palette button changed colours only on assembly tabs. Themes now apply to the Part Studio view too.
`,y=`# Extension 6.1.4 (Chrome)

Released on 6 December 2026. It updates itself: nothing to install.

## New

- **Publish ready.** The publish dialog gets a second button that publishes only the parts with no problems or warnings, with no tick needed. The other parts are left as they are for you to fix later.
  - In a Part Studio: "Publish ready (N)" in the Publish all dialog.
  - In an assembly: "Publish ready parts (N)" in the Publish BOM dialog. It saves those parts only. The BOM itself (its part list, quantities and sub-assemblies) is saved by the next full Publish BOM.

## Fixed

- **No double publishing in Part Studios.** A fast double click or a double Ctrl+Enter on "Publish to BOM" or "Publish all" no longer starts the publish twice. Neither can start while the other is still running.
- **No false catalog-number warning.** Publishing a part whose Onshape ID changed at some point no longer warns that its catalog number is "already saved from another Onshape part". The warning now appears only when the saved part really is linked to a different Onshape part.
`,b=`# Extension 6.1.5 (Chrome)

Released on 6 December 2026. It updates itself: nothing to install.

## Better

- **Errors in plain words.** When something goes wrong that you can't fix yourself, the panel now says "Something went wrong. Take a screenshot of this and send it to Eyal" instead of technical codes.
  - A small grey line below it helps Eyal find the cause.
  - Messages you can act on stay as they were, for example "Press Refresh", Onshape being busy, or a catalog number already in use.
- **No more blank panel.** If the panel crashes, it shows that message and a "Reload the panel" button.
`,x=`# Extension 6.1.6 (Chrome)

Released on 6 December 2026. It updates itself: nothing to install.

## Fixed

- **All colour themes can be picked.** In a narrow panel the theme picker went off the screen, so Light, Dim and Ocean couldn't be chosen. It now fits the panel: in two rows of three when the panel is narrow.
`,S=`# Extension 6.1.7 (Chrome)

Released on 6 December 2026. It updates itself: nothing to install.

## New

- **The panel in Hebrew.** An ENG / עבר switch at the top left of the panel shows everything in Hebrew, right to left: headers, buttons, dialogs, cards, messages and errors. Names, catalog numbers and values from Onshape stay as they are. The choice is shared with the website: pick it once and both follow it.
`,C=`# Extension 6.1.8 (Chrome)

Released on 7 December 2026. It updates itself: nothing to install.

## New

- **Bought kits show what's inside.** A sub-assembly from a vendor (for example REV's MAXPlanetary), or one marked standard, still counts as one bought item, but now opens to show its parts. They are greyed out, can't be edited, and are left out of problem checks, catalog checks and publishing.
- **Configurations count.** A sub-assembly's parts are read in the configuration chosen in the assembly (for example 3:1 / 4:1), and each configuration is its own item. Sub-assemblies with a non-default configuration that were published before show as not saved until the next Publish BOM; an admin cleanup then merges the old records (server 6.9.0).

## Hebrew

- Wording chosen by the team: בום (BOM), גרסה (revision), חזור (revert), הוראת עבודה (work order), חלקים סטנדרטיים (Standard Content). No English in brackets. "The others are in the console" reads השאר נמצאים בקונסול.
- Part names in Hebrew sentences and "(מ-Onshape)" no longer scramble.
- Error reports sent to the team stay in English (one shared English record with the website).

## Fixed

- Parts whose configuration contains ! or ' could not be checked for shape changes.
`,w=`# Extension 6.2.0 (Chrome)

Released on 8 December 2026. It updates itself: nothing to install.

## New

- **The team's shared Google account.** Signing in with the team's account asks "Who's using the team account?". Type your first name and from then on everything you do counts as you, for 12 hours. The header says "Hello, {name} (team account)", and "Switch person" lets someone else take over.
- **Details on unexpected errors.** "Something went wrong" now has **Details**, with the last steps taken before the error and **Copy details**. The message links to the team's issues folder for screenshots.
- **Work orders from any assembly level**, the same as on the website.

## Changed

- **Messages in plain words**, in English and Hebrew, including the reasons a publish is refused.
- **Same catalog number:** "The catalog number X is also used by the part "Y"."

## Fixed

- The notice for one catalog number used on several items could crash the panel.
`,T=`# Extension 6.3.0 (Chrome)

Released on 13 December 2026. It updates itself: nothing to install.

## New

- **Mirrored copies of bought parts.** A part or sub-assembly named like a bought item plus "Mirrored" (for example "MAXPlanetary (REV)-Mirrored") is ticked Standard by itself. You can untick it.
- **Merge questions.** When a mirrored copy, or a part with the same name as a bought part, could be the same item, a card above the table asks: "Merge X into Y?". **Merge** makes them one row with the quantities added. A mirrored kit counts as one more of that kit. **Keep separate** leaves it as its own row, and **Later** asks again next time. Until you answer, the copy stays on its own row and counts as a problem.
- **Answers are saved for the whole team**, for that assembly only. The card's **Undo** takes back your last answer and **Skip** moves to the next question. The "answers saved" box lists every answer, each with **Take back**.

## Changed

- Every problem shows the warning icon: in the tree view too, and on the row number when the problem's column is hidden. Problems in hidden columns now count in the problem total.
- The line beside a sub-assembly's parts is clearly visible in every theme.
- The sideways scrollbar stays at the bottom of the panel while you scroll a long table.
- A warning shows if the saved answers can't be loaded.
`,E=`# Extension 6.3.1 (Chrome)

Released on 13 December 2026. It updates itself: nothing to install.

## Changed

- **Mirrored-copy questions show which rows they mean.** Each side shows its catalog number and name, for example "Merge 2710-3015 (Part 1) into 2710-3001 (Part 1)?". When the names are the same, each side also says its row and the assembly it's in.
- **Click a name in the question** to jump to its row: the panel opens its assembly, scrolls to it and flashes it, in the table or in Tree view. If a search or filter hides it, the panel clears that first.
- While a question is shown, its rows are highlighted and tagged "copy" (blue) and "original" (purple).
- The list of saved answers shows catalog numbers too.
`,D=`# Extension 6.3.2 (Chrome)

Released on 13 December 2026. It updates itself: nothing to install.

## Fixed

- **Same-name parts are only asked about when they're the same shape.** Two parts with the same name (for example two "Part 1"s) were paired even when they were clearly different parts. Now the panel asks only when Onshape says their shapes are identical. Mirrored copies ("…-Mirrored") are asked about as before.
- The warning icon in a table cell sits next to the text again, not on its own line above it.
`,O=`# Extension 6.4.0 (Chrome)

Released on 15 December 2026. It updates itself: nothing to install.

## Changed

- **The team's terms.** The panel now uses the words from the team's procedures. In Hebrew: מכלול and תת-מכלול (instead of הרכבה), פקודת עבודה, מהדורה for a part's revision, מרכיב for any row, and פריטים סטנדרטיים. In English: "Standard items", "Product tree", and "assembly" where one assembly is meant. "BOM" now means only the list itself (as in Publish BOM).
- Catalog-number levels in Hebrew: המערכת (the whole project), מכלול, and המכלול העליון.

## New (admins only)

- **NumNum: automatic catalog numbers.** A toolbar button gives catalog numbers to the items without one, following the catalog-number rules and lining up with the numbers already there. A preview shows every new number first. Numbers that can't work, and assemblies nested too deep, are listed, and you can keep a number or type another (checked as you type). Apply makes normal edits (Undo works), saved on Publish BOM. For now only admins see it.
`,k=`# Extension 6.4.1 (Chrome)

Released on 15 December 2026. It updates itself: nothing to install.

## Changed

- The product tree's count now uses the singular for one: "1 assembly" / "מכלול אחד" and "1 part" / "חלק אחד".
`,A=`# Extension 6.5.0 (Chrome)

Released on 21 December 2026. It updates itself: nothing to install.

## Changed

- **Demacia PIM.** The panel is now called Demacia PIM. (Chrome still shows the installed extension as Demacia BOM until the next extension release.)
- **Designer.** The Engineer column and field are now called Designer / מתכנן.
- "Catalog No." on every label, bought items called items / פריטים, and הקבוצה instead of הצוות.
- The stored "Standard Part" shows as "Standard item" / פריט סטנדרטי.

## Fixed

- Hebrew: a published assembly is now "פורסם" (מכלול is masculine).
`,j=`# Extension 6.6.0 (Chrome)

Released on 21 December 2026. It updates itself: nothing to install.

## Changed

- **No more descriptions.** The Description column, the description under an assembly's name, and the description field on the part card and in Publish BOM are gone, and search no longer looks in descriptions. Descriptions already saved are kept; the panel just stops showing and sending them.
`,M=`# Extension 6.6.1 (Chrome)

Released on 22 December 2026. It updates itself: nothing to install.

## Changed

- **Part type instead of the Standard tick.** Each part and sub-assembly has a "Part type": Regular part, Standard item or Purchased item. The default is Regular part.
- Onshape's standard parts and "-Mirrored" copies of bought items are set to **Standard** automatically.
- Items you ticked Standard by hand before are now **Purchased**. Your unpublished edits are kept.
- Standard and Purchased items are bought items: the catalog-number checks skip them, as before.
`,N=`# Extension 6.6.10 (Chrome)

Released on 24 December 2026. It updates itself: nothing to install.

## Fixed

- **Tree view hides bought assemblies too.** With "Hide bought/standard parts" ticked, bought and standard assemblies (for example a motor or a bearing bought whole) are hidden together with everything inside them, not only single bought parts. The count above the tree includes them.

## Changed

- The tree's option is now called "Hide bought/standard parts".
`,P=`# Extension 6.6.11 (Chrome)

Released on 24 December 2026. It updates itself: nothing to install.

## Changed

- **Bought items show their maker as Designer.** For example, the Kraken X44 shows "WCP". The maker comes from the vendor, or else from the catalog number (WCP-…, am-…). Items with neither show "Generic Purchased Item". Screws, nuts and other standard items still show "Standard Item". The Designer filter list shows the makers too.

## Fixed

- **Sizes of standard parts stay apart properly.** The size of a standard part is now read the same way every time, so one size always gives one item. Publish 2714-2000 and 2714-3000 again, then the other assemblies that use standard parts, to tidy their lists.
`,F=`# Extension 6.6.12 (Chrome)

Released on 24 December 2026. It updates itself: nothing to install.

## Fixed

- **Every size of a standard part is read correctly.** Some sizes from Onshape were still saved in a form the panel couldn't read, so the same size could become two items. Publish 2714-0000 again to tidy them.
- **Dragging a column edge is smooth.** The edge stays under the mouse, and the table no longer jumps up and down while you drag.

## Changed

- The picture column has a fixed width and can't be dragged.
`,I=`# Extension 6.6.2 (Chrome)\r
\r
Released on 22 December 2026. It updates itself: nothing to install.\r
\r
## New\r
\r
- **Publish BOM asks about work-order files.** When a part that changed has G-code, pictures or drawings on a work order, Publish BOM lists it and asks what to do with its files: **Up to date**, **Old** (can still be made, but a newer one exists) or **Obsolete** (nothing should be made with it). Nothing is decided automatically.\r
- If any choice is Obsolete, a line above Save says how many files will move to the trash (the admin can restore them for 30 days).\r
`,L=`# Extension 6.6.3 (Chrome)\r
\r
Released on 22 December 2026. It updates itself: nothing to install.\r
\r
## Fixed\r
\r
- If the work-order file folders aren't set up yet, the panel stops trying to export drawings for the rest of the session instead of showing errors.\r
`,R=`# Extension 6.6.4 (Chrome)\r
\r
Released on 22 December 2026. It updates itself: nothing to install.\r
\r
## New\r
\r
- **AutoCATNUM (DEMO)** (until now an admin-only test): suggests catalog numbers for an assembly. Every team member can use it now. It's a demo: the numbers might not be 100% accurate, so check them before you apply. Nothing changes until you press Apply, and Publish BOM is still needed to save them.\r
\r
## Fixed\r
\r
- **STL files are exported in millimetres.** Until now they came out in metres, so they looked 1000 times too small in a slicer. STLs made before this fix are exported again the next time their assembly is published.\r
\r
## Changed\r
\r
- Publish BOM never offers Obsolete for drawings: they can only be Up to date or Old.\r
- The warning before saving says obsolete files go to the Google Drive trash, where they can be recovered for 30 days.\r
`,z=`# Extension 6.6.5 (Chrome)\r
\r
Released on 22 December 2026. It updates itself: nothing to install.\r
\r
## Changed\r
\r
- **A mirrored copy and its original share their part type.** Changing one (for example "MAXPlanetary (REV)-Mirrored") changes the other too, and the other way round. Hovering over the part type shows which item also changes. Undo reverts both, and the choice is kept after Publish BOM instead of being reset on the next load.\r
`,B=`# Extension 6.6.6 (Chrome)\r
\r
Released on 22 December 2026. It updates itself: nothing to install.\r
\r
## New\r
\r
- **AutoCATNUM suggests a fix for catalog-number problems.** A part that ends in 0, a number that doesn't fit its assembly, a duplicate, a missing or badly written number: each now comes with a suggested number. On a card it is in the red box, with a "Use it" button. In the table it is in the problem's tooltip, and "Use …" is in the row's menu and on the bar when that one row is selected. Using it is a normal edit (Undo works), saved on Publish BOM. Two parts with the same number both get a new one, and a suggestion never repeats a number already in use. These are demo suggestions: they may not be 100% accurate.\r
- **AutoCATNUM on Part Studios.** The AutoCATNUM (DEMO) button is now on the Part Studio page too. It numbers the studio's parts in the range their numbers already use, or from a start you type (for example "2714-3" gives 2714-3001, 2714-3002...).\r
- **Part Studio numbers go into Onshape right away.** A catalog number set on a Part Studio card (typed, "Use it" or AutoCATNUM) is written into the part's Part number in Onshape as soon as you press Enter or leave the field. "Undo edits" puts back the number Onshape had before. Publish is still what saves the number in the app. In a version (not the workspace) the number can't be changed.\r
- **Publish BOM writes the top assembly's own number to Onshape**, not only its parts' and sub-assemblies' numbers. The panel no longer says to set it in Onshape by hand.\r
\r
## Changed\r
\r
- **A part with a vendor is Purchased.** Every item that has a vendor in Onshape is shown as Purchased, with the note "Marked purchased: it has a vendor". You can still pick another type, but it goes back to Purchased the next time the panel loads. Onshape standard parts stay Standard.\r
- **Parts numbered like 2603-0001 to 2603-0009 fit in any assembly.** They no longer get the "doesn't fit" problem.\r
`,V=`# Extension 6.6.7 (Chrome)\r
\r
Released on 23 December 2026. It updates itself: nothing to install.\r
\r
## Fixed\r
\r
- **"This assembly has no catalog number" no longer shows by mistake.** The panel now reads the assembly's own Part number from Onshape. It also finds the number in an assembly named like "BOM : 2603-1000", the same as in one named "2603-1000".\r
`,H=`# Extension 6.6.8 (Chrome)\r
\r
Released on 24 December 2026. It updates itself: nothing to install.\r
\r
## Changed\r
\r
- **Mass is in grams.** The BOM table's column is now "Mass (g)". Part Studio cards show grams too: "12 g", "1,500 g".\r
- **Narrower columns.** Any table column can be dragged down to about 10 characters. Text that doesn't fit ends in "…", and hovering shows all of it. Long column titles wrap onto more lines.\r
- **Numbers are centred** in the table: quantity, mass and revision.\r
- **Full text on hover on Part Studio cards.** When a value is cut off with "…", hovering shows the whole value.\r
\r
## Fixed\r
\r
- **Wrong mass from documents set to grams.** A part's mass was saved 1000 times too big when the Onshape document's units were grams (for example 12 g saved as 12 kg). The panel now reads the unit. Parts saved with a wrong mass are corrected when their assembly is published again.\r
- On a narrow table, shrinking the picture column no longer leaves a gap or hides the start of the names.\r
`,U=`# Extension 6.6.9 (Chrome)

Released on 24 December 2026. It updates itself: nothing to install.

## Changed

- **Card edits reach the assembly.** What you change on a Part Studio card (part type, material, designer, comments, STL/Parasolid…) is kept on this computer until you publish. Opening an assembly that uses the part shows the change there as an unpublished edit, and Publish BOM saves it. Unpublished card edits are dropped after 30 days.
- **Old assemblies refresh themselves.** Opening the panel on an assembly that hasn't been published for 3 days reloads it from Onshape, so it shows the latest parts and quantities.
- **Faster publishing.** Pictures, STL and Parasolid files are made again only for parts whose shape changed. Bought parts keep their saved picture until their version changes.

## Fixed

- **Each size of a standard part is its own item.** Different sizes of the same Onshape standard part (for example M5 and M10 nuts) were saved as one item, so quantities, mass and names got mixed between sizes. Each size is now a separate item. Publish each affected assembly again to correct its list.
`,W=(e,t)=>t[0]-e[0]||t[1]-e[1]||t[2]-e[2];function G(e){let t=new Set,n=[],r=null;for(let[i,a]of Object.entries(e)){if(/\/vNEXT\.md$/.test(i)){r={planned:(a.split(/\r?\n/,1)[0]??``).match(/planned (\d+\.\d+\.\d+)/)?.[1]??null,text:a};continue}let e=i.match(/\/v(\d+)\.(\d+)\.(\d+)\.md$/);if(!e)continue;let o=e.slice(1).map(Number),s=o.join(`.`);t.has(s)||(t.add(s),n.push({version:o,text:a}))}return n.sort((e,t)=>W(e.version,t.version)),{versions:n,next:r}}var K=i(),q=G(Object.assign({"../../../../publish/1.0.0/v1.0.0.md":c,"../../../../publish/2.0.0/v2.0.0.md":l,"../../../../publish/3.0.0/v3.0.0.md":u,"../../../../publish/4.0.0/v4.0.0.md":d,"../../../../publish/5.0.0 firefox/v5.0.0.md":f,"../../../../publish/5.1.0/v5.1.0.md":p,"../../../../publish/6.0.0/v6.0.0.md":m,"../../../../publish/6.1.0/v6.1.0.md":h,"../../../../publish/6.1.1/v6.1.1.md":g,"../../../../publish/6.1.2/v6.1.2.md":_,"../../../../publish/6.1.3/v6.1.3.md":v,"../../../../publish/6.1.4/v6.1.4.md":y,"../../../../publish/6.1.5/v6.1.5.md":b,"../../../../publish/6.1.6/v6.1.6.md":x,"../../../../publish/6.1.7/v6.1.7.md":S,"../../../../publish/6.1.8/v6.1.8.md":C,"../../../../publish/6.2.0/v6.2.0.md":w,"../../../../publish/6.3.0/v6.3.0.md":T,"../../../../publish/6.3.1/v6.3.1.md":E,"../../../../publish/6.3.2/v6.3.2.md":D,"../../../../publish/6.4.0/v6.4.0.md":O,"../../../../publish/6.4.1/v6.4.1.md":k,"../../../../publish/6.5.0/v6.5.0.md":A,"../../../../publish/6.6.0/v6.6.0.md":j,"../../../../publish/6.6.1/v6.6.1.md":M,"../../../../publish/6.6.10/v6.6.10.md":N,"../../../../publish/6.6.11/v6.6.11.md":P,"../../../../publish/6.6.12/v6.6.12.md":F,"../../../../publish/6.6.2/v6.6.2.md":I,"../../../../publish/6.6.3/v6.6.3.md":L,"../../../../publish/6.6.4/v6.6.4.md":R,"../../../../publish/6.6.5/v6.6.5.md":z,"../../../../publish/6.6.6/v6.6.6.md":B,"../../../../publish/6.6.7/v6.6.7.md":V,"../../../../publish/6.6.8/v6.6.8.md":H,"../../../../publish/6.6.9/v6.6.9.md":U}));function J(){let i=e.useT(),c=o(),l=a(),u=s(l),d=`rounded-xl border px-5 py-4 shadow-sm ${c.cardWithText}`;return(0,K.jsx)(`div`,{className:`flex-1 p-4 sm:p-6 transition-colors duration-200 ${c.page}`,children:(0,K.jsxs)(`div`,{className:`max-w-3xl mx-auto space-y-4`,children:[(0,K.jsx)(`h1`,{className:`text-2xl font-bold tracking-tight ${c.textHeading}`,children:i(`extensionTitle`)}),(0,K.jsx)(n,{}),u&&(0,K.jsx)(`p`,{className:`text-sm ${c.textValue}`,children:r(i(`extensionVersion`),{version:(0,K.jsx)(`bdi`,{dir:`ltr`,children:u})})}),(0,K.jsx)(`p`,{className:`text-sm ${c.textMuted}`,children:i(`extensionIntro`)}),q.next&&(0,K.jsxs)(`details`,{className:d,children:[(0,K.jsx)(`summary`,{className:`cursor-pointer font-semibold ${c.textHeading}`,children:q.next.planned?i(`nextVersionPlanned`,{planned:q.next.planned}):i(`nextVersion`)}),(0,K.jsx)(`div`,{className:`mt-3`,children:(0,K.jsx)(t,{text:q.next.text,skipTitle:!0})})]}),q.versions.map(({version:e,text:n},r)=>(0,K.jsxs)(`details`,{open:r<3,className:d,children:[(0,K.jsxs)(`summary`,{className:`cursor-pointer font-semibold ${c.textHeading}`,children:[i(`version`,{version:e.join(`.`)}),r===0&&(0,K.jsx)(`span`,{className:`ms-2 rounded-full bg-blue-500/15 px-2 py-0.5 text-xs font-semibold text-blue-500`,children:i(`latest`)})]}),(0,K.jsx)(`div`,{className:`mt-3`,children:(0,K.jsx)(t,{text:n,skipTitle:!0})})]},e.join(`.`)))]})})}export{J as default};