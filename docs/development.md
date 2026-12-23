# Developing BrickBench

How to work on BrickBench: the scripts and tests, continuous integration, the desktop app, the accounts API, how the code is laid out and the file format. Start with [Getting started](../README.md#getting-started) in the README; [Hosting](hosting.md) covers putting BrickBench online.

## Scripts

| Command | What it does |
| --- | --- |
| `bun run dev` | Start the dev server (Vite) |
| `bun run build` | Type-check, build the LDraw library if it is missing, and build to `dist/` |
| `bun run ldraw` | Download and convert the LDraw parts library into `public/ldraw/` ([The LDraw parts library](ldraw-library.md)) |
| `bun run api` | Run the accounts and gallery API on this computer, on SQLite ([below](#the-accounts-and-gallery-api)) |
| `bun test` | Run the unit tests (`bun test`, about a second) |
| `bun run coverage` | Run the unit tests with coverage; fails if any file drops below 80% of its lines or functions |
| `bun run e2e` | Run the browser tests (Playwright; starts the dev server itself) |
| `bun run desktop` | Build the web app and open it in the desktop app (Electron) |
| `bun run desktop:dist` | Build everything and package the desktop app into `release/` |
| `bun run e2e:desktop` | Build the desktop app and run its tests in Electron |
| `bun run site` | Build the website, brickbench.app, into `dist-site/` ([The website](hosting.md#the-website)) |
| `bun run site:preview` | Build the website and serve it at `http://127.0.0.1:4321`, with its own headers |
| `bun run e2e:site` | Build the website and run its browser tests |
| `bun run typecheck` | Type-check the app, tests and tooling with `bun check` |

- The first time you run the browser tests, install a browser with `bunx playwright install chromium`.
- Unit tests share one process, so they must not depend on each other's state: `bun test --randomize` and `bun test --isolate` should pass too.
- Editors check types with the TypeScript in the dev dependencies: 6.0, the last release with the `tsserver` that editors' language servers run (TypeScript 7 has none), which agrees with `bun check`. `tsconfig.json` only lists the seven configs, so an editor checks each file with the settings `bun run typecheck` uses for it.

### Colour tables

- `bun scripts/colourNumbers.ts <colours.json> <LDConfig.ldr>` rewrites the table that matches Rebrickable's and BrickLink's colour numbers to LDraw's, from Rebrickable's colour list (as its API gives it) and LDraw's colour table. Run it when the catalogues add colours.
- `bun scripts/ldrawColours.ts .ldraw-cache/ldraw/LDConfig.ldr` rewrites the table of every LDraw colour (name, value and finish) that opened models in colours outside the palette are matched by. Run it when LDraw adds colours.

## Continuous integration

GitHub Actions runs `.github/workflows/test.yml` on every push to `main` and on every pull request, in two jobs, plus a third that deploys the site once it is [set up](hosting.md#the-app):

- **Type check and unit tests:** `bun run typecheck` and `bun run coverage`, about a minute.
- **LDraw checks, browser and desktop tests:** builds the LDraw library, runs `bun test verify` against it, builds the app, then runs `bun run e2e` against that build in headless Chromium, and `bun run e2e:desktop` in Electron on a virtual display (the agent works only in the desktop app, so its tests are there). The library download and the converted library are cached, so only the first run, or one after the converter changes, spends a few minutes converting. Traces of failed tests are kept for a week as a `playwright-traces` artifact.

A pull request can merge into `main` only once both jobs pass.

How the tests run there:

- **The runners have no GPU,** so WebGL is drawn on the CPU. With `CI` set, Playwright tests the production build (`vite preview`, which sends the hosted site's headers and security policy; any test whose page breaks the policy fails) one test at a time, gives each test two minutes, retries once, and stops after three failures. Run the same way locally with `bunx --bun vite build && CI=1 bun run e2e`.
- **The browser tests start the accounts and gallery API** too, on port 7490, on a database that lasts as long as the tests.
- **The desktop tests spend nothing on a real model:** they give the app's chat a stand-in for Claude Code that builds through MCP, and a stand-in for a model behind an API.
- **A newer LDraw release:** to pick one up in CI, bump `ldraw-download-v1` in the workflow.

`.github/workflows/site.yml` checks the website when a push or pull request touches it: its unit tests, then `bun run e2e:site`, which builds it and runs its browser tests in headless Chromium (every page at 320 to 1440 pixels wide without sideways scrolling or console errors, the header, the video, the copy button and the missing page). It also runs when a release is published, so the download page picks up the new installers, and deploys the website once that is [set up](hosting.md#the-website).

## The desktop app

- `bun run desktop` builds the web app and opens it in Electron; `bun scripts/desktop.ts start --skip-web` reuses the last build.
- `bun run desktop:dist` builds everything and writes an installer to `release/`: a `.dmg` on macOS, an installer on Windows and an AppImage on Linux. Build each on its own system; `bun scripts/desktop.ts dist --dir` makes just the app, unpacked, which is quicker to try.
- Signing the installers needs an Apple Developer ID and a Windows code-signing certificate; until then the macOS app is signed ad hoc.
- Pushing a version tag (`v*`) builds the installers on each system in CI (`.github/workflows/desktop.yml`) and keeps them as artifacts, from which a release takes them.

### Desktop updates

The packaged Windows installer and Linux AppImage use `electron-updater`, bundled into the Electron main process. `electron/updateCheck.ts` checks the latest public GitHub release. `electron/updates.ts` accepts an installer for that same stable version and platform and waits for confirmation before restarting. Development builds, unpacked Linux builds and the ad-hoc Mac build keep the GitHub download link. Mac updates will need Developer ID signing, a ZIP target and a published `latest-mac.yml` feed.

Keep the asset names in `electron-builder.yml` and `electron/updateAssets.ts` in sync. The desktop workflow keeps `latest.yml` and the NSIS blockmap with the Windows installer, and `latest-linux.yml` with the AppImage, which has an embedded blockmap. The release workflow checks the feeds against the tag, filenames and installer SHA-512 hashes before publishing. Renaming installers after packaging breaks the feeds. Run `bun scripts/checkUpdate.ts vX.Y.Z` with both sets of assets in `release/` to check them locally.

### How the desktop app works

- Electron shows the built web app from a scheme of its own, `brickbench://app`, which serves only the app's own files (a `file://` page couldn't load the parts library).
- The page runs sandboxed, with no access to Node or your files; a small preload script passes it menu commands and the files you open. Links to websites open in your browser, and the page can't navigate anywhere else.
- On a Mac, the window hides its title bar and turns on the Window Controls Overlay, which tells the page where the window's buttons are, so the top bar can leave room for them.
- The main process is in `electron/`, bundled by Bun. `bun run e2e:desktop` builds the app and runs its tests in Electron, and with `BRICKBENCH_DESKTOP_APP` set to a packaged app's executable, `bunx --bun playwright test -c playwright.desktop.config.ts` runs them against that instead. The tests keep their own storage, apart from your copy of the app.

## The accounts and gallery API

The API is one function from a request to a response (`server/app.ts`). On Cloudflare Pages it runs as a Pages Function (`functions/api/[[path]].ts`) on a D1 database, at the site's own address, so the page needs no permission to reach it. It makes its tables itself the first time it runs.

- **Sessions:** a signed-in browser holds a random secret in a cookie that scripts cannot read, and the database keeps only its hash. A session lasts 30 days from when it was last renewed, and is renewed when used in its last 15.
- **Changes:** anything that changes something must come from the site's own page (its `Origin`) as well as carry the cookie, and is limited per account (saves, publishing, reports) or per visitor (sign-ins, counted by a hash of the visitor's address that is cleared out after a day).
- **Signing in** uses OAuth with PKCE and asks the provider for an id and a name only, never an email address; the provider's token is used once and not kept.
- **Models online:** a model online is its file, deflated, with a JPEG of it drawn the way the building instructions draw their pages. The gallery shows only models that are published, not taken out by a moderator, and from accounts in good standing.

`bun run api` runs the same API on this computer, on SQLite (kept in `.data/`), at `http://127.0.0.1:8788`, and the dev server and `bun run preview` pass the site's `/api` requests to it. It offers **Sign in for testing**, which lets anyone in under any name and is honoured only on this computer, never on a hosted site; signing in for testing as "admin" moderates. To try real sign-in, set `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`, or Google's, with `http://127.0.0.1:5173/api/auth/github/callback` (or `…/google/callback`) as the app's callback address, and open the site at `http://127.0.0.1:5173`.

[Hosting](hosting.md#accounts-and-the-gallery) says how to put it online.

## How it is built

TypeScript, [three.js](https://threejs.org) for rendering, React for the panels, [zustand](https://zustand.docs.pmnd.rs) for state and [zod](https://zod.dev) to validate files. Vite builds it. [Bun](https://bun.sh) installs the packages and runs the scripts, the LDraw converter, the unit tests and type checking, and runs Vite and Playwright too.

```
src/
  core/       pure logic, no three.js: units and rotation, colours, part catalogue
              and part finder (search, nicknames, filters, part patterns),
              immutable model operations, spatial index, picking and placement,
              undo history, file format, LDraw and Studio import, LDraw and
              parts-list export, and
              instruction steps, page layout and camera framing
  engine/     three.js: procedural part geometry, library mesh loading, instanced
              batches, selection and preview layers, ground, viewport, thumbnails,
              glTF export
  editor/     connects state and scene: pointer gestures, keyboard, drag and drop
  state/      zustand store and actions, selectors, autosave and saved models, file commands, accounts
              and models online
  ui/         React panels, dialogs and toasts
  agent/      the build tools agents call, the link to the agent bridge, and the chat
  instructions/  building-instruction booklets: rendering steps and writing the PDF
  buildAlong/ the page a build-along link opens: the steps in 3D, without the editor
  desktop/    what the desktop app and the page say to each other
  samples/    the sample cottage
scripts/ldraw/  the LDraw library converter (run straight from TypeScript by Bun)
agent/        the agent bridge the desktop app runs: an MCP server for agents, the link to the
              app's window, and the chat's agents: Claude Code run headless, a coding agent over the
              Agent Client Protocol (acp/), or a model behind an API (api/)
electron/     the desktop app's main process and preload script, the agent bridge it runs, and
              the MCP server for agents in a terminal (mcp.ts, which the app's executable runs as Node)
server/       the accounts and gallery API, as Cloudflare runs it, and on SQLite here (local.ts)
functions/    the Cloudflare Pages Function that runs the API
site/         the website, brickbench.app: its pages, styles, media and the script that builds it
e2e/          Playwright tests (e2e-desktop/: the desktop app's; e2e-site/: the website's)
```

- **Grid and units.** One world unit is one stud pitch (8 mm). Bricks snap to whole studs on X/Z and whole plates (3.2 mm) on Y. A brick is stored as its part, its colour and the corner of the box it fills, plus which of the 24 ways it faces (`src/core/orientation.ts`): upright, turned in quarter turns, or on a side or upside down. Upright bricks on whole or half studs and whole plates fill grid cells; the rest are placed to the LDraw unit and collide by their exact boxes, which the spatial index keeps in each cell they reach into.
- **Placement.** Picking intersects the cursor ray with the boxes each part fills (arches leave their opening free, and library parts fill only the cells their shape takes up), so it never needs triangle tests. The solver turns the face that was hit into a grid position, and a spatial index answers "who fills this cell?" in constant time for collision checks.
- **Geometry.** Parts are built from three generators: a beveled loft along an axis (boxes, slopes, arches), a lathe (round parts, cones, studs) and filleted 2D paths. Explicit normals keep bevels smooth and flat faces flat.

## File format

```json
{
  "format": "brickbench.model",
  "version": 1,
  "name": "Garden cottage",
  "settings": { "baseplateSize": 32, "baseplateColor": 2 },
  "bricks": [{ "part": "brick-2x4", "color": 4, "x": 0, "y": 0, "z": 0, "r": 0 }]
}
```

- `x`, `y` and `z` are the corner of the box the part fills: `x` and `z` in studs, `y` in plates.
- `r` is the way it faces: 0 to 3 upright, turned that many quarter turns; 4 to 23 on a side or upside down, as `src/core/orientation.ts` counts them (four quarter turns about the part's own top for each of the six ways its top can face: up, down, +x, -x, +z, -z).
- Upright parts stand on whole or half studs (a part on a jumper plate's stud stands half a stud over) and whole plates; parts on their sides, and parts built on them, stand on any whole LDraw unit, a twentieth of a stud or an eighth of a plate.
- Parts from the LDraw library are written as `ldraw:` plus their LDraw number, e.g. `ldraw:3001`. Colours are LDraw colour codes.
- Files are validated on load: unknown parts, bricks off the grid and bricks that overlap others are skipped, unknown colours are replaced, and you get a warning for each. Models are limited to 50,000 bricks and 2 million grid cells.

A model with instruction steps of its own (arranged by hand, or from an opened LDraw file) also has an `instructions` field. Its steps name bricks by their place in `bricks`, counting from 0, and sub-assemblies by their place in `assemblies`; a `view` is a direction to look along (x, y, z), never straight up or down:

```json
"instructions": {
  "steps": [{ "bricks": [0, 1] }, { "bricks": [4], "assembly": 0, "view": [1, -0.6, -1] }],
  "assemblies": [{ "name": "Roof", "steps": [{ "bricks": [2] }, { "bricks": [3] }] }]
}
```

Bricks it leaves out are planned bottom up after its steps. If it cannot be read, the model still opens, with a warning, and its steps are planned afresh.

### Links

A link carries the model's file, deflated and written in base64url, after the address's `#` (`src/core/io/shareLink.ts`, `buildLink.ts`):

- `#model=1.<model>` opens a copy in the editor.
- `#build=1.<model>.<heading>.<tilt>.<parts per step><order>` opens the build-along page, for example `#build=1.7Vd….218.36.6b`. The model is seen along `heading`, in degrees from +z round towards +x, and `tilt`, in degrees downward. The order is `b` (bottom up), `a` (as built) or `c` (the model's own steps).

`src/main.tsx` chooses between the editor and the build-along page before either loads, so a phone downloads only the page it needs. The `1` is the format: links already sent cannot be changed, so a new format gets a new number and the old ones still have to open (`buildLink.test.ts` keeps a few to check).

## Checking LDraw mappings

Each part records its LDraw part number and where the LDraw origin sits on it, which keeps exports correctly placed and turned. A test compares every part against the real LDraw library:

```bash
bun run ldraw --fetch-only    # downloads the library into .ldraw-cache/ldraw, if you have not yet
LDRAW_DIR=.ldraw-cache/ldraw bun test src/core/parts/ldraw.verify.test.ts src/core/io/ldrawExport.verify.test.ts
```

`LDRAW_DIR=.ldraw-cache/ldraw bun test verify` runs every check against the real library.

The first file checks each part's size, origin and slope direction. The second exports every part at all four rotations and confirms the LDraw part lands exactly where the brick sits. Without `LDRAW_DIR` both are skipped. Run them whenever you add or change a part.

## Adding a part

1. Add it to `src/core/parts/catalog.ts`. The helpers (`rectangular`, `slope`, `round`, `arch`) cover the existing families; give the LDraw file and, if it isn't the default, the LDraw origin.
2. Run `bun test`. Every part is checked for a clean mesh, a sensible footprint and stud layout.
3. Run the [LDraw check](#checking-ldraw-mappings).
