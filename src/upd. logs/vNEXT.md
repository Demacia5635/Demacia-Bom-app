# Website: next version

**Unreleased.** On branch `fix/web`, not on `MASTER` yet.

## New

- **`#/server` shows the IP the server sees for you** ("Your IP as the server sees it: … (trusted proxy hops: N)", with the forwarded chain in its tooltip), under "Wrong admin secrets": lock-outs and limits are counted per IP, so this confirms the server sees real addresses. Hidden on older servers. (`4d46059`)

## For the team

- Tests that the website shows the server's new "Too many requests" (429) message in its usual error banner without signing out or showing the server-down screen, and carries the new FILE_DELETE_NEEDS_SIGN_IN code. (`4d46059`)
