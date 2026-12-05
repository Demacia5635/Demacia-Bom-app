# Website: next version

**Unreleased.**

## New

- **What's new in the extension** (`#/whatsnew/extension`): the extension's release notes, newest first, with the next version folded at the top. What's new gets Website | Extension tabs, and the extension version in the top bar links there (on phones, from What's new). Ships with extension 6.0.0. (`f02309c`)

## Security

- **CSV export:** text that starts like a formula (= + - @, tab or line break) gets a leading ' so Excel and Sheets show it as text instead of running it. Quantities stay plain numbers. (Sec L7, `2fc71a6`)

## Changes

- **Pictures always fully visible** in the BOM and work-order tables: the tree's indent and ▸ arrow are now in the Name column, so pictures line up in one column, centred; the Avatar column stays frozen next to Name when scrolling sideways and is narrower on phones. Its header no longer has a sort arrow or drag handle. (`d6a9702`, `34f5109`, `0da1284`, `0e7693e`)
- **`#/activity`:** a new "Re-links" filter and line, "<who> re-linked <part> to its new Onshape part ID", when Publish moves a part's record to its new Onshape ID. (`755b664`)

## Before you deploy

- Needs server 6.5.0 (the extension panel looks parts up by catalog number). With an older server the panel falls back to the old lookup.
