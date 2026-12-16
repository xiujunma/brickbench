# BrickBench

[![Latest release](https://img.shields.io/github/v/release/xiujunma/brickbench)](https://github.com/xiujunma/brickbench/releases/latest)
[![Tests](https://github.com/xiujunma/brickbench/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/xiujunma/brickbench/actions/workflows/test.yml)
[![MIT licence](https://img.shields.io/badge/licence-MIT-blue)](LICENSE)

BrickBench (brickbench.app) is a free, open-source 3D brick builder. Choose from over 17,000 parts in 68 colours and snap them together in your browser or in the desktop app, then save your model, export it to LDraw, glTF or an image, or make building instructions and a time-lapse video. Models made in BrickLink Studio, LeoCAD and other LDraw editors open too.

Build at **[app.brickbench.app](https://app.brickbench.app)**, with nothing to install, or [download the desktop app](https://brickbench.app/download/) for macOS, Windows and Linux. The website is **[brickbench.app](https://brickbench.app)**.

> **Which BrickBench?** This one: the free 3D brick builder at **[brickbench.app](https://brickbench.app)**. Other projects share the name — an [AI benchmark for agentic brick design](https://www.brickben.ch) and a [map editor for TT Games' LEGO games](https://brickbench.opengg.dev) — but this is the builder.

[![BrickBench building the garden cottage, brick by brick, while the camera circles the model](docs/demo.gif)](https://brickbench.app)

## Features

### Building

- **Grid snapping that understands bricks.** Point at a top face to stack, at a side to build beside it (lined up with that brick's courses), or underneath to hang below. Parts never overlap: the preview turns red when there's no room, and drops land on top of whatever is in the way. A part on a jumper plate's stud sits half a stud over, and what you build against it lines up with it.
- **Sideways and upside down (SNOT).** Point at a stud on a part's side, as on a brick with studs on its sides or a bracket, and the part you build faces out from it, its underside on the stud; build on the studs of a part on its side, or under studs facing down, the same way. `R` spins the part about its top, and `T` tips it over, on its side or upside down, to lay it anywhere. Parts off the grid are placed exactly, to the LDraw unit, and collide by the space they really fill.
- **Technic, hinges, minifigures, bars and clips.** Build a pin, axle, beam, gear, wheel, hinge, turntable, minifigure part, bar or clip at a part with a connection it fits, and it plugs in. `C` plugs it in by another of its connections, `D` pushes an axle further into its hole, and `R` swings parts on a hinge, turntable, pin, axle or bar 15° at a time. See [Connections](docs/connections.md).
- **Tools:** Build, Select & move (click, Shift-click, box select, drag to move), Paint and Erase, plus an eyedropper (Alt-click) and rotate, nudge, copy, paste and duplicate.
- **Undo** (up to 200 steps) and **autosave** in the browser.
- **Fast with big models.** Resting bricks are instanced, one draw call per part type, and studs hidden under other bricks are skipped. Rendering only happens when something changes.

### Parts and colours

- **87 basic parts in six families,** generated in code and hollow underneath with tubes and pins, as real bricks are: bricks (including tall 1×1×3 to 1×2×5), plates up to 16×16, tiles, slopes (45°, 33°, 65°, inverted, cheese), round parts and cones, and arches.
- **The LDraw community parts library:** over 17,000 more parts, from Technic beams and hinges to wheels with their tyres, windows, doors and minifigure accessories, nearly 10,000 of them printed or stickered (tiles with displays and signs, minifigure faces and torsos). They're converted from the [LDraw](https://www.ldraw.org) library when the app is built, each takes up only the space its shape fills (a corner plate leaves its corner free, an arch its opening), and each mesh loads the first time you use it.
- **68 colours:** solid, transparent and metallic, following the LDraw palette, the newer ones included (Dark Purple, Light Aqua, Warm Tan, Reddish Orange and more). Parts made in several colours keep the ones they fix, so a wheel's tyre stays black whatever colour you build the wheel in.
- **One search for every part.** Type sizes any way ("2x4", "2 by 4", "two by four", or "4x2" for 2 × 4), hobby nicknames ("cheese", "jumper", "macaroni", "SNOT"), US spellings ("tire", "windshield") or a part number, BrickLink's included. Name a colour too ("red 2x4 brick") and the part is built in it. If you mistype, close spellings show instead.
- **Filters and patterns.** Size, height and shape filters narrow thousands of parts to a handful: say 1 × 2, 1 plate, with a clip. [Part patterns](#part-patterns) describe parts stud by stud, the way regular expressions describe text: `S45[oo/..]` is a 45° slope with its studs at the back, `B1x(1|2)` a 1 × 1 or 1 × 2 brick.
- **Prints when you want them.** Printed and stickered parts come after the plain ones, so a search for "tile 2x2" starts with the tiles rather than their hundreds of prints. Search for what a print shows ("police", "map") or press **Printed** to see only the prints.
- **Mine** keeps your starred favourites, recent picks and the parts already in your model; favourites and picks stay in this browser, shared by its tabs. **Keyboard first:** press `/`, type, use ↑ ↓ and press Enter to build with the part.
- **Build with the parts you own.** Add the parts lists of your sets from Rebrickable or BrickLink, and BrickBench counts how many of each part you have left as you build. The parts list shows what's missing, and an agent can build from your parts too. See [Building with the parts you own](#building-with-the-parts-you-own).

### Sharing and exporting

- **Files:** save and open `.brickbench.json`, or load the sample cottage. **File › Copy share link** puts the whole model in a link: whoever opens it gets their own copy, with no server in between (links to big models get too long, and the file is the way to send those).
- **Open models from elsewhere:** LDraw files (`.ldr`, `.mpd`) and BrickLink Studio files (`.io`) open as BrickBench models, built in the model's own order, with a report on any parts that couldn't come in. Use File › Open, or drop a file on the window. See [Opening LDraw and Studio files](#opening-ldraw-and-studio-files).
- **Building instructions:** a printable PDF booklet with a cover, the parts list, then one page per step showing the parts to add and the model so far, the new parts outlined. Steps are planned for you or arranged by hand, with sub-assemblies on pages of their own and a view for any step. See [Building instructions](#building-instructions).
- **Time-lapse video:** a video of your model being built, each brick dropping into place while the camera circles, ready to share. See [Time-lapse video](#time-lapse-video).
- **Exports:** LDraw (`.ldr`, opens in Studio, LeoCAD and LDView), glTF (`.glb`, at real-world scale for Blender), PNG, a time-lapse video (MP4 or WebM), and a parts list (CSV).
- **Light that looks real.** Ambient occlusion darkens the seams and corners where bricks meet, in the view, in images and in videos (**Scene › Ambient occlusion**; on unless the computer draws 3D without a graphics card). **File › Photo (.png)…** path traces a still of the view: light bounces between the bricks, shadows soften and transparent bricks turn to glass, in seconds to minutes depending on quality and size.
- **Accounts and a gallery (not on app.brickbench.app yet):** sign in with GitHub or Google to keep models online and open them on any computer, and publish them to a gallery where anyone can browse, open a copy and build on it. See [Accounts and the gallery](#accounts-and-the-gallery).

### Desktop app and AI agents

- **A desktop app** for macOS, Windows and Linux, with the parts library inside, a native menu, and LDraw and Studio files opened from Finder or Explorer. See [Desktop app](#desktop-app).
- **Build with an AI agent:** in the desktop app, ask Claude Code, GPT, Grok or a model on your own computer, from a chat panel (or Claude Code and other agents from your terminal), to build or change the model. It places, paints and moves bricks while you watch (the ones you selected, when you say "these"), checks its work with pictures of the model, and one undo takes back a whole request. See [Building with an AI agent](#building-with-an-ai-agent).

## Getting started

To build models there's nothing to set up: open [app.brickbench.app](https://app.brickbench.app), or [download the desktop app](#desktop-app). To run BrickBench from this repository:

```bash
bun install
bun run ldraw      # once: downloads and converts the LDraw parts library (about 5 minutes)
bun run dev        # http://localhost:5173
bun run api        # optional, in another terminal: accounts and the gallery
```

Requires [Bun](https://bun.sh) 1.4 or later and a browser with WebGL 2. Bun runs everything outside the browser, so Node is not needed. Without GPU acceleration the app still runs, but skips shadows. Without `bun run ldraw` the app works with the basic parts, and the LDraw library tab explains how to add the rest.

[Developing BrickBench](docs/development.md) has the scripts, the tests and how the code is laid out.

## Controls

| Action | Mouse | Keyboard |
| --- | --- | --- |
| Place a part (Build) | Click, or drag a part tile onto the scene | |
| Orbit | Right-drag, Alt-drag, or left-drag in Build/Paint/Erase | |
| Pan / zoom | Middle-drag or Shift + right-drag / scroll or pinch | |
| Select | Click, Shift-click to add, drag a box on empty space | `⌘A` all |
| Move selection | Drag a selected brick | Arrows; `⇧↑` / `⇧↓` for one plate up or down |
| Rotate | | `R` (`⇧R` turns back) |
| Tip over, on a side or upside down | | `T` (`⇧T` tips back) |
| Plug in by another of the part's connections | | `C` (`⇧C` back) |
| Push an axle further into a hole | | `D` (`⇧D` back out) |
| Tools | | `V` select, `B` build, `P` paint, `E` erase |
| Copy / cut / paste / duplicate | | `⌘C` `⌘X` `⌘V` `⌘D` |
| Delete | | `Del` / `Backspace` |
| Undo / redo | | `⌘Z` / `⇧⌘Z` |
| Pick up a part and colour | Alt-click a brick | |
| Frame / reset view | | `F` / `Home` |
| Save / open | | `⌘S` / `⌘O` |
| Search parts / help | | `/` / `?` |
| Choose a search result | | `↑` `↓`, `Enter` builds with it, `Esc` clears |
| Previous / next instruction step (while arranging steps) | | `[` / `]` |

On Windows and Linux, use Ctrl in place of ⌘.

- **`R`** turns the part a quarter turn. On its side, it spins the part about its top; plugged into a connection, about that. A selection on a hinge, turntable, pin, axle or bar swings 15°.
- **`T`** tips the part you build away from you.
- **`C`** plugs the part in by another of its connections: another hole of a beam onto a pin, the other clip of a droid's arm. The status bar shows which of how many.
- **`D`** pushes an axle half a stud further each time, as far as the hole's far face or the axle's own end. The status bar shows how far of how far it could go.
- `R`, `C` and `D` work the same for a pasted copy, and for a part you're dragging into place while you hold it.
- A pasted copy or a selection you drag of several parts plugs in as one, by any of its connections not already plugged into another of its parts, and its parts stay as they were.

## Building instructions

Choose **File › Building instructions (.pdf)…**, or **Instructions** in the Model panel, once your model is built.

- **Steps are planned for you.** "Bottom up" builds layer by layer and groups bricks that sit near each other, so every step can actually be built. "As you built it" follows the order you placed the bricks.
- **Parts per step:** 3, 6, 10, 20 or 40. Big models need bigger steps; booklets are limited to 400 pages, which fits models up to about 15,000 bricks.
- **Or arrange them yourself.** **Edit steps…** opens the steps in the 3D view, one at a time: what is built so far, the step's new parts outlined, and later steps faint.
  - `[` and `]`, or the arrows beside the step's number, go from step to step.
  - Select bricks to move them into the step on show or into a new step after it, or to make them a **sub-assembly**: built on pages of its own, named as you like, then added whole in one step.
  - **Draw it from this view** gives a step a view of its own, say to show the back of the model.
  - Every change is one step to undo, and your steps are saved with the model. **Done**, or `Esc`, goes back to building.
  - The booklet then follows "Your steps"; bricks added since you arranged them are planned bottom up after them. A step adding more kinds of parts than a page can list is spread over several pages.
- **Paper:** A4 or US Letter, landscape.
- **Pictures use your current view.** Turn the model to show its best side before you start. Every page uses the same view and scale, so the model grows in place from page to page. New parts get an outline that stays the same width in every picture: blue on red, orange, yellow and tan bricks, orange on the rest.

The PDF is made entirely in your browser: each step is drawn offscreen with three.js and laid out with [jsPDF](https://github.com/parallax/jsPDF), which loads only when you make a booklet.

## Time-lapse video

Choose **File › Time-lapse video…** to film your model going together, brick by brick, for a clip to share.

- **Order:** "As you built it" replays the order you placed the bricks; "Bottom up" builds layer by layer, as the instructions do.
- **Length:** 5 to 60 seconds. However many bricks the model has, they arrive evenly over the video, each dropping into place, and the finished model stays on screen for the last couple of seconds.
- **Shape and size:** landscape (16:9), square, or portrait (9:16) for phones, at 1080p or 720p, 30 frames a second.
- **Camera:** it starts on the side you are looking from, at about the same height (kept between a low and a high angle), and circles the model: once round for 20 seconds or more, part of the way for shorter videos. Untick the option to keep it still. It stays at one distance all the way round, as near as it can while keeping the whole model in the picture.
- **Brick count:** "312 / 1,504 bricks" in a corner as the bricks arrive, unless you turn it off.

The video is made in your browser and saved to your downloads: an MP4 (H.264), or a WebM where the browser can't make MP4. On a computer with a graphics card, a 10-second 1080p video of a model of a few thousand bricks takes a few seconds; bigger models take longer, and software graphics much longer.

Frames are drawn offscreen in the editor's light and encoded with WebCodecs and [Mediabunny](https://mediabunny.dev) (MPL-2.0), which loads only when you make a video.

## Opening LDraw and Studio files

**File › Open…** also opens models made elsewhere: LDraw files (`.ldr`, `.mpd`) from LeoCAD, MLCad or the [LDraw model repository](https://library.ldraw.org/omr) of official sets, and BrickLink Studio files (`.io`), old and new.

- Submodels are built where the model puts them, in their colours.
- Parts come in in the model's own order, so a time-lapse of an opened model follows its building steps.
- Its steps (`0 STEP`) and submodels become the steps of its instructions too: each use of a submodel is a sub-assembly, built on pages of its own and added at the step that uses it.

BrickBench builds parts where the model puts them:

- **Upright parts** go on whole plates and on whole studs, or half a stud over as on a jumper plate.
- **Parts on their sides or upside down, and parts between studs,** go exactly where the model puts them, to the nearest LDraw unit.
- **Parts at an angle,** as on hinges and Technic pins, and **parts that reach into their neighbours,** such as a tyre on its wheel, glass in its frame or a pin in its hole, go in exactly too, loose: they take no part in collisions.

What can't come in stays out, and a report says what and why:

- **Not in BrickBench:** parts the library doesn't have.
- **Mirrored:** mirror images of parts, which LDraw files can hold but no real part is made as.
- **Drawing shapes** (strings and wires a model draws itself) and **submodels kept in other files**.

To bring in as much as it can, it also:

- **finds the grid the model was built on**, wherever the editor put it, and moves a submodel built a little off the rest (a train body resting just above its bogies) by up to a quarter stud or half a plate, as one piece, to line up;
- **turns submodels square** that a model stands at an angle for show, such as a car parked at 30°;
- keeps **printed and stickered parts** with their prints, and builds the few the library lacks (stickers on their own, prints newer than the library) as their plain part;
- builds **colours** BrickBench doesn't have (Light Grey, Brown) in the nearest it does.

The model stands in the middle of the scene on a baseplate big enough to hold it, or on none if it brings its own: then it stands on its own baseplate, every part on it on whole plates, as built on any part. Loose parts keep their exact place and angle in BrickBench's own files and in the LDraw files it saves.

Studio files are ZIP archives: BrickBench reads the LDraw model inside with [zip.js](https://gildas-lormeau.github.io/zip.js/) (BSD-3-Clause), which loads only when you open one.

## Building with the parts you own

Choose **File › Your parts…**, or **Add their parts lists** under **Mine** in the parts panel, and add a parts list for each set you own:

- **From Rebrickable:** open a set's inventory and choose Export Parts, as Rebrickable CSV or BrickLink XML. A CSV with Part, Color and Quantity columns works too, such as an export of all your parts.
- **From BrickLink:** download a set's inventory as XML. Wanted lists and BrickStore files work too.

Set how many copies of a set you have, and BrickBench counts with all of them:

- **Mine** gets a **Parts you own** section: every part in the colours you have, each with how many are left. Click one to build with it in that colour.
- **Part tiles** say how many you have left in the colour they show (under "In this model", how many the model uses). The count turns red when the model uses more than you have.
- **The Owned filter** over the search box keeps a search to your parts.
- **Building with** in the inspector says how many of the part, in the current colour, are left.
- **The parts list** gets Have and Missing columns, in the CSV as well, so you know what to buy. **Buy missing parts** there writes what you lack as a BrickLink wanted list (`.xml`, for Wanted › Upload) or a Rebrickable parts list (`.csv`), in each catalogue's own part numbers and colours. Without sets added, it lists every part the model uses.
- **An agent** can see your parts: ask it to build something from your sets, and it is told whenever a change uses more of a part than you have.

**How lists are matched:**

- BrickLink and Rebrickable mostly number parts as LDraw does. Where they differ, LDraw parts note the other numbers ("BrickLink 4073" on 6141), and the library build records the numbers LDraw moved or merged (3040 is now 3040b).
- Colours are matched with Rebrickable's table of colour numbers.
- Checked against Rebrickable's inventories of 3,145 sets from 2018 on, about 98% of their parts matched before printed parts came into the library, and most of the rest were prints.
- What is still left is listed with each set, with the reason: mostly sticker sheets, which BrickBench leaves out, and parts too new for the LDraw library. Minifigures and alternate parts in BrickLink inventories are left out, and you are told how many.
- A list added while the parts library could not load is matched again once it does, as are all lists when a rebuilt library has more parts.

Your lists stay in this browser, like favourites, and are shared by its tabs.

## Part patterns

Type a part pattern in the search box to say exactly which parts you mean; the **?** beside the box lists the syntax, with examples to try. A capital letter gives the kind, then a size, a top face and a height can follow:

| Pattern | Finds |
| --- | --- |
| `P2x4` | 2 × 4 plates |
| `B1x(1\|2)` | 1 × 1 and 1 × 2 bricks |
| `B1x2x5` | 1 × 2 bricks five bricks tall |
| `S45 2x2` | 2 × 2 slopes at 45° |
| `S45[oo/..]` | 45° slopes with two studs at the back and the slope at the front |
| `T[..]{2}` | tiles with two rows of two smooth cells |
| `[o_/oo]` | anything shaped like a corner plate, with studs on top |
| `P1x2 +clip` | 1 × 2 plates with a clip |
| `@owned S :red` | slopes from your sets, to build in red |

In the brackets, rows go from the back of the part to the front: `o` is a stud, `.` a cell without one, `_` a cell the part leaves out and `#` any cell, with `*`, `+`, `?`, `{2,4}`, `( | )` and `[ ]` as in regular expressions. Terms side by side must all hold, `|` gives a choice and `!` a "not". Library parts have `#` for their cells, since the library doesn't say where their studs are.

Agents get each part's own pattern from `find_parts`, such as `S45[oo/..]^3=3039`, so they know where a part has its studs. [docs/part-patterns.md](docs/part-patterns.md) defines the language in full; its tests check every example there.

## Accounts and the gallery

Where the site is hosted with its API (see [Hosting](docs/hosting.md#accounts-and-the-gallery)), you can sign in with GitHub or Google. Signing in is never needed to build; it keeps models online and lets you share them. app.brickbench.app doesn't run the API yet, so it has no accounts or gallery.

- **File › Save online** keeps the open model online, with a picture of it, and saves over that copy each time after. Open it on any computer you sign in on from **File › Your models online…**, which also publishes models to the gallery, takes them out again, copies their links and deletes them. Each account keeps up to 100 models, in 25 MB (a model of a few hundred bricks takes some 20 kB, its picture included).
- **Saves never pass each other unseen.** Each save follows on from the one you opened, so if the model was saved from somewhere else in the meantime, BrickBench asks before saving, and keeps both.
- **The gallery** (**Gallery** in the top bar, or **File › Gallery…**) shows published models, the latest first, with a search by name. Anyone can open one, which opens a copy to build on: saving it online keeps a copy of your own. A model's link (`#gallery=…`) opens it straight away. Saving a published model again updates it in the gallery.
- **Reports and moderation.** Signed-in builders can report a model as offensive, spam, copied or something else. Moderators (the accounts named in `ADMINS`) see a **Reported** view in the gallery, the most reported models first. There they take models out of the gallery, keep them or delete them, and stop accounts saving, publishing and reporting (their models leave the gallery with them) or let them back in. A stopped account that deletes itself loses its models, but its GitHub or Google account number is kept, so signing in again does not start it afresh.
- **Your account** (from your name in the top bar) changes the name the gallery shows, signs out, or deletes the account with all its models.

The desktop app has no accounts yet: it builds on your computer, and you share its models by file. [Developing BrickBench](docs/development.md#the-accounts-and-gallery-api) says how the API works and how to run it on your computer.

## Desktop app

BrickBench also runs as a desktop app, built with [Electron](https://www.electronjs.org): the same app, with the parts library inside it, so it works offline.

**Download it** from the [latest release](https://github.com/xiujunma/brickbench/releases/latest): a disk image for Macs with Apple silicon or an Intel processor, an installer for 64-bit Windows, and an AppImage for 64-bit Linux.

> [!NOTE]
> The installers aren't signed with a developer certificate yet ([#13](https://github.com/xiujunma/brickbench/issues/13)), so the first time you open BrickBench your system asks first:
>
> - **Mac:** choose **Open Anyway** in System Settings › Privacy & Security (on macOS 14 and earlier, right-click the app and choose Open).
> - **Windows:** choose **More info**, then **Run anyway**.
> - **Linux:** make the AppImage executable, and install FUSE 2 (`libfuse2`) if it doesn't start.

- **Open models from your desktop:** choose BrickBench in a file's **Open With** menu for LDraw (`.ldr`, `.mpd`) and Studio (`.io`) files (it offers to open them without taking them over from other apps), drop a file on the window or on the Dock icon, or use **File › Open…**.
- **A native menu** with File, Edit and View. The keys work as in the browser: ⌘Z undoes in the scene, and undoes your typing in a text box.
- **No title bar of its own on a Mac:** the window's buttons sit at the left end of BrickBench's top bar, and dragging the bar moves the window. In full screen, where macOS hides the buttons, the bar takes back the room. Windows and Linux keep the system's title bar.
- **Saving** asks where to save, as other desktop apps do, then says where the file went (and nothing if you cancel).
- **Your work stays in the app:** autosave, favourites and your parts lists are kept in the app's own storage, apart from your browser's.
- **Told when there is a newer BrickBench:** the app asks GitHub for the latest release when it starts, and **Help › Check for Updates…** asks at any time. When there is a newer version it offers the release's page, where the installers are.
- **The agent works here, and only here** (see [Building with an AI agent](#building-with-an-ai-agent)). The app runs the agent bridge itself once the Agent panel has connected (closing the panel leaves it running), and uses Claude Code if it is installed. It finds Claude Code where its installers put it, since an app opened from the Finder or the Start menu has no terminal's PATH; on Windows, that is the native installer's `claude.exe`. Agents in a terminal build here too, once you let them in from the Agent panel. Opened from a terminal, the app takes the agent's settings, such as `BRICKBENCH_AGENT_PROVIDER`.

To run it from this repository, use `bun run desktop`. [Developing BrickBench](docs/development.md#the-desktop-app) covers making installers, how the app works and its tests.

## Building with an AI agent

An AI agent can build in BrickBench's [desktop app](#desktop-app) while you watch. It places, paints, moves and removes bricks, looks at pictures of the model to check its work, and whatever it does for one request is one step you can undo. It can be:

- **in the Agent panel:** Claude Code; a coding agent that speaks the [Agent Client Protocol](https://agentclientprotocol.com) (Codex, Gemini CLI, OpenCode, Grok Build, Mistral Vibe); or GPT, Grok or a model on your own computer;
- **in a terminal:** Claude Code or any other agent that speaks [MCP](https://modelcontextprotocol.io).

The agent works only in the desktop app. Web pages, the hosted site's or one served from this repository, never connect to agents on your computer, so your login and API keys stay out of reach of every web page; their Agent panel points to the desktop app instead.

![The Agent panel: Claude Code putting a white picket fence round the sample cottage's garden, then painting the roof bricks the user selected dark blue](docs/agent-panel.png)

1. Open the desktop app (from this repository, `bun run desktop`).
2. Click **Agent** in the top bar. Ask for something: "build a small red house with a door and two windows", "make the roof dark grey", "put a fence around it".

### What goes with a request

Under the message box:

- **Selected bricks** (on unless you untick it) sends the bricks you have selected with your request, so "paint these blue" or "move this up a layer" means them: the agent gets each one's id, part, colour and place (up to 200 of them, and how many more there are).
- **My view** sends which way you are looking at the model, and the agent can look at it from there, so "the wall on the left" means your left. With it off, agents see the model only from its sides, the top and the corner.

The chat notes under your words what went with them.

### Chat settings

- **Your instructions for the agent** go with every request, after BrickBench's own: "build in pastel colours", say, or "make walls two bricks thick". Claude Code and the models behind an API take them as they are at each request; a coding agent over ACP keeps those its conversation started with, so a change takes hold with the next new chat.
- **Limit changes per request** caps how many changes one request may make, 24 unless you set another number from 1 to 200.
  - Each call that changes the model counts once (placing, painting, moving or removing bricks, renaming, undoing), however many bricks it touches, and looking at the model is free.
  - A call that changes nothing, such as one whose bricks would all overlap, gives its change back.
  - At the cap the agent stops and says what is left, and you can ask it to carry on.
  - While a request runs, changes from agents in a terminal count towards it too.

The app remembers these settings.

### Claude Code

Unless you choose another agent (below), the chat runs [Claude Code](https://code.claude.com) on your computer with your own login, so Claude Code has to be installed. It gets the BrickBench tools and nothing else: no shell, no files, and none of your Claude Code hooks, plugins or settings files. That use of your login is meant for you on your own computer; if other people will use the chat, set `ANTHROPIC_API_KEY` for the app so it runs on an API key instead.

### Coding agents over ACP

The **Agent** list at the top of the panel offers the coding agents on your computer that speak the Agent Client Protocol, as SolidCraft's chat does. BrickBench looks for them where it looks for Claude Code (your PATH, and where npm, nvm, Volta, Bun, Homebrew and `~/.local/bin` put programs), and lists the others under **More agents** with how to install them. Choosing one starts a new conversation, and the app remembers it.

| Agent | Program BrickBench starts | Install |
|---|---|---|
| Codex | `codex-acp` | `npm install -g @agentclientprotocol/codex-acp` |
| Gemini CLI | `gemini --acp` | `npm install -g @google/gemini-cli` |
| OpenCode | `opencode acp` | `npm install -g @opencode/cli` |
| Grok Build | `grok agent stdio` | `npm install -g @xai-official/grok` |
| Mistral Vibe | `vibe-acp` | `uv tool install --python 3.14 mistral-vibe` |

- **It runs as you.** The agent runs on your computer under your own account with it (sign in to it as it says, before or when the chat asks you to), in an empty folder of its own.
- **It gets BrickBench's tools and nothing else.** BrickBench starts it when you first ask for something and opens a session whose only tools are BrickBench's: its MCP server, which the agent starts as the app's executable run as plain Node, with a token in a file only you can read. BrickBench offers the agent no files and no terminal, lets it use BrickBench's tools, and refuses anything else it asks to do, such as running a shell command, saying so in the chat; an agent that runs its own tools without asking runs them as it would in a terminal.
- **Its instructions** go into its system prompt where it takes one, otherwise in front of your first request.
- **Another agent that speaks ACP** can be offered too: open the app with `BRICKBENCH_ACP_COMMAND` set to its program and arguments as a JSON array, such as `["/opt/agent/bin/agent","--acp"]`, and `BRICKBENCH_ACP_NAME` to its name.
- **On Windows,** BrickBench finds only agents installed as programs (`.exe`), not npm's `.cmd` launchers.

### Other models: GPT, Grok, OpenRouter, or a model on your computer

Open the app from a terminal with `BRICKBENCH_AGENT_PROVIDER` set, and the chat runs that model instead. It gets the same tools and instructions as Claude Code, calls them by function calling, and sees the pictures `look` draws (a model that cannot see pictures carries on without them, and the chat says so). One request is still one step to undo.

| Provider | `BRICKBENCH_AGENT_PROVIDER` | API key | Model, unless `BRICKBENCH_AGENT_MODEL` says otherwise |
|---|---|---|---|
| [OpenAI](https://developers.openai.com/api/docs/models) (GPT) | `openai` | `OPENAI_API_KEY` | `gpt-6.2-sol` |
| [xAI](https://docs.x.ai/developers/models) (Grok) | `xai` | `XAI_API_KEY` | `grok-4.7` |
| [OpenRouter](https://openrouter.ai/models) | `openrouter` | `OPENROUTER_API_KEY` | none: set one |
| [Ollama](https://ollama.com), on your computer | `ollama` | none | none: set one that `ollama list` shows |
| [LM Studio](https://lmstudio.ai), on your computer | `lmstudio` | none | none: set one it has loaded |
| Any other OpenAI-compatible API | `custom`, with `BRICKBENCH_AGENT_BASE_URL` | the variable `BRICKBENCH_AGENT_API_KEY_VAR` names, if any | none: set one |

```bash
# Grok, with the API key from your xAI console in XAI_API_KEY
BRICKBENCH_AGENT_PROVIDER=xai bun run desktop

# or a model on this computer, through Ollama, in an installed app (on a Mac)
BRICKBENCH_AGENT_PROVIDER=ollama BRICKBENCH_AGENT_MODEL=qwen3.5:9b /Applications/BrickBench.app/Contents/MacOS/BrickBench
```

- Choose a model that handles tool calls well and can see pictures; small models on your computer manage simple builds.
- What you ask, and the model being built, go to the provider under your API key (with Ollama or LM Studio, only to wherever you run it). The bridge asks OpenAI and xAI not to store the conversation, and sends it whole with each request instead.
- There is no spending cap as there is for Claude Code; instead, a request stops after 60 rounds of tool calls.

### From a terminal

Agents in a terminal can build in the desktop app once you let them in: in the Agent panel, open **Agents in a terminal** and tick **Let agents in a terminal build here**. The panel then shows the command that adds BrickBench to Claude Code, with the paths of your copy of the app. On a Mac it is:

```bash
claude mcp add brickbench -e ELECTRON_RUN_AS_NODE=1 -- /Applications/BrickBench.app/Contents/MacOS/BrickBench "$HOME/Library/Application Support/BrickBench/agent/mcp.cjs"
```

On Windows and Linux it is the same command with the app's own program (on Linux, the AppImage, wherever you keep it) and the `mcp.cjs` the app writes in `%APPDATA%\BrickBench\agent` on Windows, or `~/.config/BrickBench/agent` on Linux. Then ask Claude Code to build something in BrickBench. If Claude Code says brickbench already exists, an entry left from an earlier setup, remove it with `claude mcp remove brickbench` and add it again.

The app's own executable runs BrickBench's MCP server as plain Node, with no window, so there is nothing else to install. Any MCP client can start it the same way, as it talks over standard input and output (stdio). A client that lists its servers in JSON takes it like this, with your own paths (JSON has no `$HOME`, so write out your home folder; on Windows, write each backslash twice):

```json
{
  "mcpServers": {
    "brickbench": {
      "command": "/Applications/BrickBench.app/Contents/MacOS/BrickBench",
      "args": ["/Users/you/Library/Application Support/BrickBench/agent/mcp.cjs"],
      "env": { "ELECTRON_RUN_AS_NODE": "1" }
    }
  }
}
```

- **How the server finds the app:** through a file the app writes in its own folder, readable only by you, holding the bridge's address and a token. The token is new each time the app opens, and the file goes when you untick the box or close the app.
- **While agents in a terminal are not let in,** every call says how to let them in, so an agent can tell you.
- **The app remembers the box,** and once the Agent panel has connected, the app connects by itself whenever it opens (until you click Disconnect). The panel needn't stay open: agents in a terminal build whenever the app is open.

### The tools agents get

| Tool | What it does |
|---|---|
| `get_model` | The model's name, size, parts and colours, and its bricks with their ids, optionally only those in a region |
| `find_parts` | Searches parts like the search box does, by words or [part pattern](#part-patterns), and returns part ids with their sizes and patterns; with your sets added, also the colours you own and how many are left, or only your parts |
| `list_colors` | The colours, with names and LDraw codes |
| `list_owned_parts` | The parts of your sets, each part and colour with how many you own, the model uses and are left |
| `place_bricks` | Places up to 2,000 parts at once; refuses any that would overlap or leave the build area, with the reason, and points out bricks with nothing holding them up and parts the model now uses more of than you own |
| `paint_bricks`, `move_bricks`, `remove_bricks` | Change bricks named by id or reached by a region; painting, too, points out parts the model now uses more of than you own |
| `look` | A picture of the model from any side, or from where you are looking when you send your view, with bricks outlined if asked |
| `set_model_name`, `undo`, `clear_model` | Rename, undo steps, or start afresh (only when you ask) |

The server is listed on Glama, a directory of MCP servers:

[![BrickBench's MCP server on Glama](https://glama.ai/mcp/servers/xiujunma/brickbench/badges/score.svg)](https://glama.ai/mcp/servers/xiujunma/brickbench)

### Settings

Environment variables for the desktop app: open it from a terminal with them set.

| Variable | What it sets |
|---|---|
| `BRICKBENCH_AGENT_PORT` | The bridge's port, 7425 by default; when another program has it, the app takes a free one (agents in a terminal find it through the connection file) |
| `BRICKBENCH_AGENT_PROVIDER` | Who runs the chat's model: `claude` (Claude Code, the default), `openai`, `xai`, `openrouter`, `ollama`, `lmstudio` or `custom`. Set, it is the agent the app starts with, whatever was chosen in the panel last time; the others stay in the panel's list |
| `BRICKBENCH_AGENT_MODEL` | The model the chat uses: for Claude Code, such as `sonnet` or `opus` (its default otherwise); for the others, as the provider names it |
| `BRICKBENCH_AGENT_BUDGET_USD` | For Claude Code, the most one chat request may spend: $5 unless you set it, or `none` for no cap |
| `BRICKBENCH_CLAUDE` | Where the `claude` command is, if it is not on your PATH |
| `BRICKBENCH_AGENT_API_KEY_VAR` | The name of the environment variable that holds the API key, if not the provider's usual one (as in the table above) |
| `BRICKBENCH_AGENT_BASE_URL` | The API's address, ending in `/v1`: needed for `custom`, or to reach Ollama or LM Studio on another computer |
| `BRICKBENCH_AGENT_API` | `responses` or `chat`, to override how the bridge talks to the API: OpenAI and xAI use the Responses API, the rest Chat Completions |
| `BRICKBENCH_ACP_COMMAND` | Another coding agent that speaks ACP, for the panel's list: its program and arguments as a JSON array, such as `["/opt/agent/bin/agent","--acp"]` |
| `BRICKBENCH_ACP_NAME` | That agent's name in the list, "Custom agent" unless you set it |

### Security

The agent bridge:

- listens on this computer only (127.0.0.1);
- answers only requests addressed to this computer, which stops DNS rebinding;
- refuses every request that comes from a web page;
- takes tool calls only with a token: the chat's own agent gets one from the app, in a file only you can read rather than on its command line, and agents in a terminal get theirs from the file above while you let them in. Each token lasts as long as the bridge.

## Not done yet

- **Connections LDraw draws with plain shapes,** which the library build can't find:
  - ball joints;
  - the hinges still left: the articulated hinge plates, digger buckets and their holders, forklift rails, a few windscreens that hold a roof by two or three fingers;
  - a few more clips of half a turn, which LDraw draws as it does grooves and sockets, or of odd shapes (a wheelbarrow's, a trailer's ramp, old doors and containers, a bar with two clips, a hair piece with one, the slit ring at the end of a fishing rod);
  - minifigure parts that LDraw has no assembled figure or neck hole to place by: some characters' heads (a Wookiee's, a Gungan's, SpongeBob's), skeletons' arms and legs, droids' and mechanical arms, big figures' parts, and a Friends baby's head.
- Telling that an axle inside its part, out of reach but held by nothing close round it, is not free: a shock absorber's piston rod inside its spring, a pneumatic cylinder's inside its bore, the end of a wind-up motor's axle inside its housing.
- A bar in a slot of its part that is open along one side but too narrow for a clip's jaws (the axles of a brick with train wheels) still takes a clip.
- A clip longer than the stretch of bar it goes onto (a minifigure's hand on the free end of a handle) overhangs it at both ends, as a part does a stretch of axle shorter than its hole that its part holds at both ends (a bush between two rings on a stick's shaft).
- Telling apart ways that look the same where the axis of a joint or a pin keeps two connections apart (a plain torso on hips, turned half round).
- Tipping over a pasted group (`T` tips the part you build; a pasted group turns with `R` only).
- Several parts going down an open stud together by a bar of one of them (a copied hand holding a sword): only a part that is little more than its bar goes down one, and parts held together count as one part.
- Accounts in the desktop app (it shares models by file for now).

## Documentation

- [Connections](docs/connections.md): what plugs into what, which way a part goes on, and how parts turn and swing.
- [Part patterns](docs/part-patterns.md): the pattern language in full.
- [Developing BrickBench](docs/development.md): scripts and tests, continuous integration, the desktop app from source, the accounts API, how the code is laid out, the file format and adding a part.
- [Hosting](docs/hosting.md): putting the app, its accounts and gallery, and the website online.
- [The LDraw parts library](docs/ldraw-library.md): what `bun run ldraw` makes, and how library parts sit on the grid and connect.

## Privacy

- **Your models, favourite and recent parts, and parts lists** stay in your browser's storage (in the desktop app, on your computer), unless you sign in and save a model online.
- **Signing in is up to you.** With an account, the site keeps the models you save online, private to you until you put one in the gallery, the name and account number GitHub or Google gives it, and a cookie that keeps you signed in; it never sees your password or email address, and deleting your account deletes them all (if a moderator has stopped the account, the account number stays, so it stays stopped). To limit sign-in attempts, the site counts them for a while by a hash of your internet address, never the address itself.
- **No tracking or adverts.** BrickBench downloads only its own files, such as the LDraw parts you use, from wherever it is hosted.
- **AI agents.** If you connect an AI agent, what you ask it and the model it works on go to whoever runs it, under your own account or API key: Anthropic for Claude Code; OpenAI for Codex and GPT; Google for Gemini CLI; xAI for Grok Build and Grok; Mistral for Mistral Vibe; OpenRouter, which passes them on to the model's provider; and for OpenCode, the provider you set it up with. With Ollama or LM Studio they go only to where the model runs, usually your own computer.
- **Share links** carry the model after its `#`, which browsers never send to the site.

**About & privacy**, at the foot of the parts panel, says the same in the app, with the credits and trademark notices.

## Licence

BrickBench is released under the [MIT Licence](LICENSE). That covers its own code. The LDraw parts library that `bun run ldraw` builds, and the desktop app ships, keeps its own licence (CC BY 4.0, older parts CC BY 2.0; see below), as do the packages BrickBench uses.

## Credits

- Part numbers, colour codes and colour values follow the [LDraw](https://www.ldraw.org) standard. The library parts are converted from the LDraw.org Parts Library, made by its contributors and licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) (older contributions also [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/)); `bun run ldraw` writes the full credits to `public/ldraw/CREDITS.txt`, and the app links to them. LDraw™ is a trademark of the Estate of James Jessiman.
- Rebrickable's and BrickLink's colour numbers are matched to LDraw's with [Rebrickable](https://rebrickable.com)'s colour cross-references (`src/core/inventory/colourNumbers.ts`, written by `scripts/colourNumbers.ts`). Opened models' colours are matched with LDraw's colour table, LDConfig.ldr (`src/core/io/ldrawImport/colourTable.ts`, written by `scripts/ldrawColours.ts`).
- The desktop app is built with [Electron](https://www.electronjs.org) and [electron-builder](https://www.electron.build) (both MIT).
- Studio files are read with [zip.js](https://gildas-lormeau.github.io/zip.js/) (BSD-3-Clause). BrickLink Studio is BrickLink's; BrickBench reads the LDraw model it saves, as the [LDraw wiki](https://wiki.ldraw.org/wiki/Studio) describes.

LEGO® is a trademark of the LEGO Group, which does not sponsor, authorise or endorse this project.
