# Website: next version

**Unreleased.**

## New

- **What's new in the extension** (`#/whatsnew/extension`): the extension's release notes, newest first, with the next version folded at the top. What's new gets Website | Extension tabs, and the extension version in the top bar links there (on phones, from What's new). Ships with extension 6.0.0. (`f02309c`)

## Security

- **CSV export:** text that starts like a formula (= + - @, tab or line break) gets a leading ' so Excel and Sheets show it as text instead of running it. Quantities stay plain numbers. (Sec L7, `2fc71a6`)
