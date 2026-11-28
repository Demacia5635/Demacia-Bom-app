# Website: next version

**Unreleased.** On branch `fix/web`, not on `MASTER` yet. A large update: **Google sign-in.**

## Before you deploy

- Needs the server's next version (sign-in routes), with `SESSION_SECRET`, `GOOGLE_SIGNIN_CLIENT_ID` and `ADMIN_EMAIL` set on Render.
- The deploy passes the sign-in client ID to the build (`.github/workflows/deploy.yml`). Locally, sign-in works only on `http://localhost:5173`.

## New

- **Sign in with Google** in the top bar (Google's own button; just the icon on phones). Signed in: your picture and first name, with a menu showing your email, "Admin" for the admin account, and Sign out. A sign-in lasts 30 days. A Google account that isn't on the team list stays signed out: "<email> isn't on the team list. Ask Eyal to add it." (`6f27a9d`)
- **Signed out, the website is look-only:** Home, Search Parts and Standard Parts. No work orders (the sidebar item is hidden; a work-order link shows "Team members only: sign in…" and opens the page right after signing in), no "Create Work Order", read-only tables and part card. Reading, images, downloads, Copy and Open in Drive / Onshape still work. (`68af530`)
- **The admin account needs no secret:** signed in as the admin, the ADMIN section and every admin page and delete just work. Signed out or as a member, admin pages say who can open them. The admin secret stays as a backup (`#/admin`). `#/tele` and `#/orphans` are admin-only; `#/health` moved to the main sidebar for every signed-in member. (`82c5270`)
- **Change Log (`#/changes`, admin):** every change made anywhere: who, from where (website, extension, admin secret, script, server cleanup), which record, and each field's old → new value. A publish from the extension folds into one line ("Amit published from the extension · 3 changes"). Filters by person, kind and source; "only this" for one record; deletes keep the old record behind "show details". (`8e817e0`)
- "Last updated by" shows the person's name (from the team list) instead of "website".

## Not tested yet

- With the real Google sign-in and server: checked with a made-up Google script and made-up server replies.
