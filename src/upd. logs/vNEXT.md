# Website: next version

**Unreleased.** On branch `fix/web`, not on `MASTER` yet.

## New

- **`#/server` shows the IP the server sees for you** ("Your IP as the server sees it: … (trusted proxy hops: N)", with the forwarded chain in its tooltip), under "Wrong admin secrets": lock-outs and limits are counted per IP, so this confirms the server sees real addresses. Hidden on older servers. (`4d46059`)

- **Work orders can be deleted, with the admin's approval.** A red "Delete" button on the work-order page (in the filter row; on phones next to Copy list) asks 'Delete work order “<name>”? It will be hidden right away, and the admin will be asked to approve the deletion. Until then, the admin can bring it back.' The order is hidden at once. The admin's own delete skips the approval ("You can bring it back from Deletes for 30 days."). Opened by link, a hidden order is read-only under a banner ("This work order is waiting for the admin to approve its deletion." / "This work order was deleted. The admin can bring it back until <date>."), with Accept deletion / Restore for the admin. A save to a deleted order says "This work order was deleted, so your change wasn't saved. Ask the admin if you need it back." (`8950739`)
- **Admin page `#/deletes`** ("Deletes" in the ADMIN sidebar, with a count badge): Waiting (Accept / Deny) and Deleted (Restore, "removed for good on <date>"). (`8950739`)

## Changes

- **Export CSV and Export PDF are removed from the work-order page** (the user: not needed). (`8950739`)
- "Too many requests" on a read without sign-in adds "Signing in removes this limit." (`8950739`)

## For the team

- Tests that the website shows the server's new "Too many requests" (429) message in its usual error banner without signing out or showing the server-down screen, and carries the new FILE_DELETE_NEEDS_SIGN_IN code. (`4d46059`)
