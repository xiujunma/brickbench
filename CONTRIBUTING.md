# Contributing

Issues and pull requests are welcome. BrickBench is [MIT licensed](LICENSE). The LDraw parts library it builds keeps the library's own licence (CC BY 4.0, older parts CC BY 2.0).

[Developing BrickBench](docs/development.md) is the longer guide: every script, continuous integration, the desktop app, the accounts API, the file format and adding a part. This page is the short way in.

## Setup

[Bun](https://bun.sh) 1.4 or later, and a browser with WebGL 2. Node is not used.

```bash
bun install
bun run ldraw      # once: downloads and converts the LDraw parts library (about 5 minutes)
bun run dev        # http://localhost:5173
```

Without `bun run ldraw` the app still runs, with the basic parts only. Without a graphics card it skips shadows. `bun run api`, in another terminal, runs accounts and the gallery on this computer. `bun run desktop` opens the desktop app.

## Tests

| Command | What it does |
| --- | --- |
| `bun test` | Unit tests, about a second |
| `bun run coverage` | Unit tests, and fails if any file drops below 80% of its lines or functions |
| `bun run typecheck` | Type-check the app, tests and tooling |
| `bun run e2e` | Browser tests (Playwright). The first time, `bunx playwright install chromium` |
| `bun run e2e:desktop` | Desktop tests, in Electron |
| `bun run e2e:site` | The website's tests |

Unit tests share one process, so they must not depend on each other's state. `bun test --randomize` and `bun test --isolate` should pass too.

GitHub Actions runs the type check, the unit tests with coverage, and the browser and desktop tests on every pull request. A pull request can merge only once those pass. [Continuous integration](docs/development.md#continuous-integration) says how that is set up, including the runners having no GPU.

## Code layout

TypeScript, [three.js](https://threejs.org) for rendering, React for the panels, [zustand](https://zustand.docs.pmnd.rs) for state and [zod](https://zod.dev) to validate files. Vite builds the app. Bun runs the scripts, the tests and the type check.

```
src/
  core/          pure logic, no three.js: grid, colours, parts, model, files
  engine/        three.js: geometry, meshes, the viewport, export
  editor/        pointer, keyboard, drag and drop
  state/         the store, autosave and saved models, file commands, accounts
  ui/            React panels, dialogs and toasts
  agent/         the tools an agent calls, and the chat
  instructions/  building-instruction PDFs
  desktop/       what the desktop app and the page say to each other
  samples/       the sample cottage
scripts/ldraw/   the LDraw library converter
agent/           the agent bridge the desktop app runs (MCP, Claude Code, ACP, APIs)
electron/        the desktop app's main process, preload and MCP server
server/          the accounts and gallery API
site/            brickbench.app
e2e/             Playwright tests (e2e-desktop/, e2e-site/)
```

[How it is built](docs/development.md#how-it-is-built) explains the grid, placement and the file format. [Adding a part](docs/development.md#adding-a-part) is the checklist for a new basic part.

## Changes

- Match the code around the change, including its British spelling (`colour`, `licence`).
- Add or update a test for behaviour you change. Unit tests live next to the code (`*.test.ts`); flows through the editor live in `e2e/`.
- Run `bun test` and `bun run typecheck` before you open a pull request. Run `bun run e2e` when the change is something a person does in the editor.
- Say in the pull request what changed and how you checked it.

## Reporting a bug

Use the bug report template and include the smallest model that shows it (`.brickbench.json`, or an `.ldr` / `.io` if the problem is opening a file), whether it was the browser or the desktop app, and the version (the app's About dialog, or the release).
