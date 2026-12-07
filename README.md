# Demacia BOM

The bill of materials (BOM) tool of the Demacia 5635 FRC robotics team. It connects the robot's Onshape assemblies to a parts database, so the team can see every part and sub-assembly, download its STL and Parasolid files, and track its manufacture through work orders.

The project has three parts:

| Part | What it does | Where it runs |
|---|---|---|
| **Browser extension** (`extension/`) | Shows an assembly's or Part Studio's parts in a side panel next to Onshape. You edit part properties there and **publish**: each part's picture, STL and Parasolid go to the team's Google Drive, and the BOM goes to the database. | Chrome (side panel) and Firefox (sidebar) |
| **Website** (`web/`) | Everything that was published: BOMs, part search, standard parts, work orders and their progress, tutorials, and the admin pages. | GitHub Pages: <https://demacia5635.github.io/Demacia-Bom-app/> |
| **Server** (`server/`) | Express API in front of MongoDB and Google Drive, with Google sign-in. | Render: <https://demacia-bom-app-n2ag.onrender.com> |

The server never calls Onshape and stores no Onshape keys. All Onshape reads and writes come from the extension, using the signed-in user's own Onshape session.

```
Onshape ──(user's browser session)──> Extension ──┐
                                                  ├──> Server ──> MongoDB
                                    Website ──────┘          └──> Google Drive
```

### The extension is a shell plus a hosted panel

The installed extension (the **shell**, version 6.0.0) is small and doesn't change. The panel you see inside it is a web page served from <https://demacia5635.github.io/Demacia-Bom-app/panel/>, so every website deploy also updates the panel for everyone, with no reinstall. The panel has its own version (6.1.x), shown in its header as "Panel 6.1.x · extension 6.0.0".

A change to the Chrome shell would mean everyone reinstalls it by hand, and a change to the Firefox build needs a new signing by Mozilla. So almost all work happens in the panel, the website and the server.

---

# For team members

## Installing the extension (Chrome)

1. Download the extension's zip from the team's Google Drive (it is shared only inside the team) and follow the Hebrew instructions next to it.
2. In short: unzip it to a folder you keep, open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and choose the folder that has `manifest.json` in it.
3. Open an assembly in Onshape and refresh the page.

Firefox users install the signed `.xpi`; Firefox updates it by itself.

You must be signed in to Onshape in the same browser. The extension sees only documents your Onshape account can open.

## Signing in

Both the website and the extension use **Sign in with Google**. Only the emails on the team list can sign in.

If you use the team's shared Google account, you're asked for your first name. From then on everything you do counts as your own account (marked "via team account") for 12 hours. "Switch person" lets someone else take over the same computer.

## Using it

1. Open an assembly (or a Part Studio) in Onshape.
2. Click the Demacia logo button in Onshape's right-hand sidebar, or the extension's icon in the toolbar. The panel opens next to Onshape.
3. Fix what the panel marks (a missing material, engineer or catalog number) and edit part properties. Your changes are written back to Onshape.
4. Click **Publish BOM** (or **Publish to BOM** in a Part Studio) to save it for the team.

On the website you can then:

- browse published BOMs and download part files,
- search all parts and standard parts,
- create work orders from any assembly and track each part's manufacturing,
- read the **Tutorials** (top bar, left) for every page and the extension,
- see **What's new** for every website and extension version.

Every page has an **ENG / עבר** switch at the top left. The extension panel follows the same choice.

## When something goes wrong

Most messages say what's wrong and what to do. If you see **"Something went wrong"**, open **Details**, take a screenshot, and send it to the admin or put it in the team's issues folder (the message links to it).

---

# For developers

## Running it locally

You need Node.js 22 (Vite 8 needs 20.19+ or 22.12+), a MongoDB database, and Google Drive OAuth credentials.

```bash
npm install        # one install, in the repository root (the server has no packages of its own)
npm run server     # the API on http://localhost:5050 (tsx watch, reads server/.env)
npm run dev        # the website on http://localhost:5173/Demacia-Bom-app/
npm run dev:panel  # the hosted panel on http://localhost:5173/panel/
```

In development, Vite forwards `/api` to `http://localhost:5050`.

Server packages must stay in the **root** `package.json`: Render installs only the root.

### Settings

- **`server/.env`**: copy `server/.env.example`, which lists and explains every setting (database, client secret, allowed origins, Google Drive, admin secret and email, sign-in, the team list file, the admin's name and issues folder for error messages, the shared team account, extension sign-in, proxy hops). `server/.env` and `server/.env.example` always list the same names; an optional one is left empty to keep its default. Never commit `server/.env` or the team list (`teamemails.csv`).
- **`.env.local`** in the repository root, read by the website, panel and extension builds:

  ```env
  VITE_CLIENT_URL=http://localhost:5050     # or the Render URL
  VITE_CLIENT_SECRET=...                    # must equal CLIENT_SECRET in server/.env
  VITE_GOOGLE_SIGNIN_CLIENT_ID=...          # the same as GOOGLE_SIGNIN_CLIENT_ID
  ```

  `VITE_CLIENT_SECRET` ends up in the JavaScript bundle, so anyone with the website or the extension can read it. It keeps out casual callers; sign-in is what protects writes.

### Extension

```bash
npm run build:extension            # Chrome  -> dist-extension/
npm run build:extension:firefox    # Firefox -> dist-extension-firefox/
npm run watch:extension            # Chrome, rebuilt on every change (points at the local panel)
npm run verify:build -- chrome <folder of the released 6.0.0 build>   # the Chrome shell must stay byte-identical
```

- **Chrome:** `chrome://extensions` → Developer mode → Load unpacked → `dist-extension/`.
- **Firefox:** `about:debugging` → This Firefox → Load Temporary Add-on → any file in `dist-extension-firefox/`.

`extension/common/manifest.json` is the Chrome manifest; the Firefox one is generated from it. Its `key` keeps the Chrome extension ID fixed at `ijejpoheiljnajdnanepbkhiegidelkl`, which the server must allow in `ALLOWED_ORIGINS`.

`npm run package:extension` builds and zips both browsers into `publish/<version>/`. The zips are git-ignored and contain the client secret: share them only inside the team.

## Checks

```bash
npm run typecheck && npm run lint && npm test
npm run build && npm run build:extension && npm run build:server
```

`.github/workflows/checks.yml` runs the same on every push.

## Deployment

- **Website and hosted panel:** every push to `MASTER` runs `.github/workflows/deploy.yml`, which builds the website and the panel and publishes them to GitHub Pages.
- **Server:** on Render, deployed by hand (Manual Deploy → Deploy latest commit). Build `npm ci --omit=dev && npm run build:server`, start `node --enable-source-maps dist-server/server.js`. Its environment variables are the names in `server/.env.example`; the team list is a Render Secret File.
- **Versions:** the website's version is in `site-version.json`, the server's in `server/package.json`, the panel's in `package.json` (`panelVersion`). `public/extension-version.json` tells installed panels what's current (`npm run release -- panel-announce`).
- **Branches:** work happens on `dev`; `MASTER` gets one commit per release, and `history/<version>` tags keep the work commits.

## Release notes

- Website: `web/changelog/v<version>.md` (shown on the site's What's new page).
- Extension: `publish/<version>/v<version>.md` (also shown on the site).
- Server: `server/changelog/v<version>.md`.

The site shows the first two to the whole team, so they're written in plain words: what changed for the user, no commit codes and no internal notes.

## API

Every route, with its body and replies, is in [server/API.md](server/API.md). Every `/api` route needs the `x-client-secret` header and an allowed origin, except `GET /api` (health check) and `GET /api/drive/file/id/:fileID` (so images load in `<img>` tags). Writes need a signed-in session.

## Repository layout

```
web/            Website (React 19, React Router, Tailwind 4): pages/, components/, layout/, changelog/
extension/      chrome/ (shell + hosted entry), firefox/, common/ (manifest, Google session, bridge), panel/ (the side panel)
shared/         Code the website, panel and server share: i18n (ENG/עבר), table, tree, catalog-number rules, API client
server/         Express API: routes/, controllers/, models/ (Mongoose), services/ (Drive, sign-in), changelog/
tests/          Vitest tests, mirroring the folders above
public/         Permanent URLs: privacy.html, extension-version.json, firefox/updates.json, tutorials/ media
publish/        Extension release notes (and the git-ignored zips)
scripts/        release/ (package, announce) and verify/ (shell byte check)
build/          Vite configs for the panel and the extension builds
```

## License

For internal use by the Demacia 5635 robotics team only. Not licensed for use, copying or distribution outside the team.
