# BrickBench

[![Latest release](https://img.shields.io/github/v/release/xiujunma/brickbench)](https://github.com/xiujunma/brickbench/releases/latest)
[![Tests](https://github.com/xiujunma/brickbench/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/xiujunma/brickbench/actions/workflows/test.yml)
[![MIT licence](https://img.shields.io/badge/licence-MIT-blue)](LICENSE)
[![MCP server on Glama](https://glama.ai/mcp/servers/xiujunma/brickbench/badges/score.svg)](https://glama.ai/mcp/servers/xiujunma/brickbench)

BrickBench (brickbench.app) is a free, open-source 3D brick builder. Choose from over 17,000 parts in 68 colours and snap them together in your browser or in the desktop app, then save your model, export it to LDraw, glTF or an image, or make building instructions and a time-lapse video. Models made in BrickLink Studio, LeoCAD and other LDraw editors open too.

**[Try it](https://app.brickbench.app)** · **[Download](https://brickbench.app/download/)** for macOS, Windows and Linux · **[Source](https://github.com/xiujunma/brickbench)** · [Website](https://brickbench.app)

[![The BrickBench editor with the finished garden cottage, parts on the left and colours on the right, as the camera circles the model](docs/demo.gif)](https://brickbench.app)

Open [the app](https://app.brickbench.app) and choose **File › Open sample cottage**. That is the garden in the picture, 78 bricks. Orbit with the right mouse button, press `/` to search for a part, and click the baseplate to place one.

## Highlights

- **Bricks that snap like bricks.** Point at a top to stack, a side to build beside, or underneath to hang below. The preview turns red when a part will not fit. Build sideways and upside down, and plug in Technic, hinges, minifigures, bars and clips. [How building works](docs/features.md)
- **17,000+ parts in 68 colours.** 87 basic parts generated in code, and the LDraw library on top (nearly 10,000 of them printed or stickered). Search by size, nickname, part number or [part pattern](docs/part-patterns.md).
- **Studio and LDraw files.** Open `.io`, `.ldr` and `.mpd`, in the model's own order, with a report of anything left out. Save `.brickbench.json`, LDraw, glTF, a PNG or a parts list. [Opening files](docs/opening-files.md)
- **Instructions and a time-lapse.** A printable PDF booklet, and a video of the model going together while the camera circles. [Instructions](docs/instructions.md) · [Time-lapse](docs/timelapse.md)
- **The parts you own.** Add a Rebrickable or BrickLink list and BrickBench counts how many of each part you have left. [Your parts](docs/owned-parts.md)
- **A desktop app, and an AI agent.** macOS, Windows and Linux, with the parts library inside. An MCP server lets Claude Code, GPT, Grok or a model on your own computer build with you. [Desktop app](docs/desktop.md)

Mouse, keyboard and the rest of the editor: [Controls](docs/controls.md).

## Build with an AI agent

The agent runs in the [desktop app](docs/desktop.md) only. A page in the browser never connects to an agent on your computer, so your login and API keys stay put.

1. [Download BrickBench](https://brickbench.app/download/), or from this repository run `bun run desktop`.
2. Click **Agent** in the top bar.
3. Ask for something: "build a small red house with a door and two windows". It places, paints and moves bricks while you watch, and one undo takes the whole request back.

[Every agent, tool and setting](docs/agents.md), including Claude Code, coding agents over the Agent Client Protocol, GPT, Grok, OpenRouter, Ollama and LM Studio, and agents in a terminal.

## How it compares

A short, checked comparison. A † marks something this table does not take from that project's own pages, or that those pages do not mention.

| | BrickBench | BrickLink Studio | LeoCAD | Mecabricks |
| --- | --- | --- | --- | --- |
| Price | Free | Free | Free | Free, account required † |
| Source | MIT | Not published | GPL-2.0 | Not published † |
| Where it runs | Browser, and desktop on macOS, Windows and Linux | Desktop on Windows and macOS | Desktop on Windows, macOS and Linux | Browser |
| Parts | 17,000+ LDraw parts | BrickLink's catalogue | LDraw library | Its own library |
| Open LDraw | Yes | Yes | Yes | Yes † |
| Open Studio `.io` | Yes | Yes (its own format) | Not documented † | Yes † |
| Instructions | PDF booklet | Instruction Maker | Steps in the editor † | No instruction maker † |
| Build time-lapse | Yes | Render videos; a brick-by-brick time-lapse is not described | Not documented † | Not documented † |
| AI agent | Yes, in the desktop app | Not in the feature list | Not in the feature list | Not described † |
| Path-traced stills | Yes, in the app | Photorealistic renderer | Not documented † | Blender-based workshop † |

**Studio**, from its [introduction](https://studiohelp.bricklink.com/hc/en-us/articles/5404381697559-Introduction-to-Studio) and [import formats](https://studiohelp.bricklink.com/hc/en-us/articles/6502277722647-Import-formats): a free desktop app for Windows and Mac, with LDraw and LEGO Digital Designer import, an Instruction Maker, and photorealistic images and short videos. The source is not published. The videos are renders; the help pages do not describe a brick-by-brick time-lapse.

**LeoCAD**, from [leocad.org](https://www.leocad.org/) and its [licence](https://www.leocad.org/docs/license.html): GPL-2.0, for Windows, macOS and Linux, reading and writing LDR and MPD, with the LDraw library and [steps in the editor](https://www.leocad.org/docs/tutorial1.html). A PDF booklet, Studio `.io`, a time-lapse and path tracing are not described there.

**Mecabricks** has no feature page cited here. [Rebrickable's guide](https://rebrickable.com/help/mecabricks/) (February 2025) says the workshop is free in the browser once you have an account, imports `.io`, `.ldr`, `.mpd` and LEGO Digital Designer files, and has no instruction maker. Forum replies in 2023 and 2025 say the same about instructions. Every Mecabricks cell marked † rests on that guide.

## Getting started

To build models there's nothing to set up: open [app.brickbench.app](https://app.brickbench.app), or [download the desktop app](https://brickbench.app/download/). To run BrickBench from this repository:

```bash
bun install
bun run ldraw      # once: downloads and converts the LDraw parts library (about 5 minutes)
bun run dev        # http://localhost:5173
bun run api        # optional, in another terminal: accounts and the gallery
```

Requires [Bun](https://bun.sh) 1.4 or later and a browser with WebGL 2. Bun runs everything outside the browser, so Node is not needed. Without GPU acceleration the app still runs, but skips shadows. Without `bun run ldraw` the app works with the basic parts, and the LDraw library tab explains how to add the rest.

[Developing BrickBench](docs/development.md) has the scripts, the tests and how the code is laid out. [Contributing](CONTRIBUTING.md) is the short version for a first change.

## Documentation

- [Features](docs/features.md): building, parts, colours, files and export, in full.
- [Controls](docs/controls.md): mouse and keyboard.
- [Connections](docs/connections.md): what plugs into what, which way a part goes on, and how parts turn and swing.
- [Building instructions](docs/instructions.md): the PDF booklet, and arranging steps by hand.
- [Time-lapse video](docs/timelapse.md): length, shape, camera and encoding.
- [Opening LDraw and Studio files](docs/opening-files.md): what comes in, what stays out, and why.
- [Building with the parts you own](docs/owned-parts.md): Rebrickable and BrickLink lists, and how they are matched.
- [Part patterns](docs/part-patterns.md): the pattern language in full.
- [Accounts and the gallery](docs/accounts.md): signing in, models online, and moderation. Not on app.brickbench.app yet.
- [Desktop app](docs/desktop.md): installers, the native menu, and opening files from the desktop.
- [Building with an AI agent](docs/agents.md): every agent, tool, setting and the MCP server.
- [Developing BrickBench](docs/development.md): scripts and tests, continuous integration, the desktop app from source, the accounts API, how the code is laid out, the file format and adding a part.
- [Hosting](docs/hosting.md): putting the app, its accounts and gallery, and the website online.
- [The LDraw parts library](docs/ldraw-library.md): what `bun run ldraw` makes, and how library parts sit on the grid and connect.

## Not done yet

- **Connections LDraw draws with plain shapes,** which the library build can't find:
  - a Constraction beam's middle ball (98577), a place for the 16.5 mm Bionicle sphere in its shooter (54271) and magazine (53550), and the street sweeper's brush holder (2578a), which LDraw draws with no cavity a towball sits in;
  - minifigure parts that LDraw has no assembled figure or neck hole to place by: more characters' heads (Squidward's, Yoda's, an Ewok's), droids' and mechanical arms and legs, big figures' arms and hands, minifigure babies, and a ghost's or a genie's lower half.
- Telling apart ways that look the same where the axis of a joint or a pin keeps two connections apart (a plain torso on hips, turned half round).
- Tipping over a pasted group (`T` tips the part you build; a pasted group turns with `R` only, and leans with `T` and `Y` only on a ball joint).
- Accounts in the desktop app (it shares models by file for now). [Accounts and the gallery](docs/accounts.md) are on a hosted site that runs the API; app.brickbench.app does not, yet.

## Which BrickBench?

> **Which BrickBench?** This one: the free 3D brick builder at **[brickbench.app](https://brickbench.app)**. Other projects share the name — an [AI benchmark for agentic brick design](https://www.brickben.ch) and a [map editor for TT Games' LEGO games](https://brickbench.opengg.dev) — but this is the builder.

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
