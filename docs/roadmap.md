# Roadmap

Where BrickBench is going, and in what order. The [README](../README.md) links here.

There are no dates. BrickBench has one maintainer, so the order is the plan: a version comes out when it does what its heading says. What people ask for can change that order, so add a 👍 or a comment to an [issue](https://github.com/xiujunma/brickbench/issues), or open a new one.

| Version | What it gives you | What it waits for |
| --- | --- | --- |
| [0.2](#02-a-good-first-five-minutes) | An app that is easy to install and makes sense at once, on a phone too | Signing certificates |
| [0.3](#03-share-what-you-build) | Your models online, and a gallery to show them in | A server for accounts, and someone to moderate |
| [0.4](#04-tools-for-big-models) | Groups, hiding, mirroring and swapping | A second version of the file format |
| [0.5](#05-models-you-can-really-build) | A warning before you design something that can't be built | Data on part colours that BrickBench may use |
| [1.0](#10-one-you-can-rely-on) | Files that always open, offline, on a tablet, in more languages | The versions before it |

## Where it stands

Version 0.1 covers the building itself: over 17,000 parts, sideways building, Technic and minifigures, Studio and LDraw files, instructions, video and an AI agent. [Features](features.md) has the full list. Three things decide what comes next:

- **Getting started is harder than building.** The installers set off security warnings, the first hint on a phone says to right-drag, and accounts and the gallery are finished but not switched on.
- **Speed is not what holds big models back.** In a browser on an M2 Pro Mac, 5,000 bricks made of 300 different parts turn at 60 frames a second, and 15,000 at 30 (December 2026). What's missing is ways to handle them: there are no groups, and nothing can be hidden or mirrored.
- **New graphics can wait.** three.js, which draws the bricks, is putting its new work into WebGPU. [Its manual](https://threejs.org/manual/pages/webgpurenderer.html) still calls that renderer experimental, and recommends the one BrickBench uses for WebGL 2 apps.

## 0.2 A good first five minutes

Someone who has never seen BrickBench builds something, or opens their own file, within five minutes.

- **Signed installers** for the Mac and Windows ([#13](https://github.com/xiujunma/brickbench/issues/13)). Once signed, the Mac app can update itself too, as the Windows and Linux ones do. On Windows the warning fades instead of stopping at once: [Microsoft](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/smartscreen-reputation) shows it until enough people have installed the app.
- **Tested where people use it.** The browser tests run only in Chromium, and the desktop tests only on Linux. Add the engines of Safari and Firefox, and Windows and macOS ([#12](https://github.com/xiujunma/brickbench/issues/12)).
- **A start screen** that asks what you came for: open a file, start building, or look round the sample model. Today you get an empty baseplate and one hint.
- **Words and buttons for fingers.** On a touch screen, hints that don't mention the mouse, and buttons for what needs a key today: tipping a part over, choosing another connection, pushing an axle further in.
- **Just look at a model.** Open a Studio or LDraw file on a phone and turn it round, without the editor in the way.
- **Choose any AI model in the app.** Coding agents such as Codex are in a list already, but a model that needs an API key, or one on your own computer, has to be set up from a terminal. On Windows, agents installed with npm aren't found yet.
- **Report a problem** from Help, with the version and system filled in for you to check before you send it.
- **A clear message about newer files.** A copy of the app that is older than a file calls it "Not a BrickBench model". It should say to update, and has to learn that before 0.4 changes the format.
- **A website and an app that keep up with releases.** Updating them is a separate step today, so they can fall behind.

**Done when** five people new to BrickBench have each built something on their first visit, without help.

## 0.3 Share what you build

Your models on any computer you sign in on, and one link that shows a model to anyone. It comes second because a shared model is how the next person finds BrickBench.

- **Accounts and the gallery on app.brickbench.app.** The code is finished ([Accounts and the gallery](accounts.md)); running it is the work. It needs house rules, a way to ask for a model to be taken down, a privacy page that covers accounts, backups that have been restored once as a test, and someone who reads the reports.
- **A page for every published model,** with its picture, so that a link shows the model in a chat and search engines can find it. A gallery link ends in `#gallery=…` now, which neither can read.
- **A viewer for other sites,** to put a model that turns in a blog or a forum post.
- **Accounts in the desktop app,** so a model started in the browser can be finished there.

**Done when** people other than the maintainer have published models, and opened them on a second computer.

The plan gets checked here. What people publish, report and ask for decides the order of everything below.

## 0.4 Tools for big models

Handling 5,000 bricks as easily as 50. This is the largest change on the list, because a model is one flat list of bricks today.

- **Groups.** Name a set of bricks, move it as one and place it as often as you like; change it once and every copy changes. Submodels in LDraw and Studio files open as groups and are saved as submodels again. The instructions build a group once and say how many to make.
- **Hide, isolate and lock,** to reach the inside of a model without moving its walls.
- **Mirror** a selection, swapping left-hand parts for right-hand ones.
- **Find and swap.** Select every brick of one part or colour, and change them all for another.
- **Tip a pasted group over,** and close the other small gaps under [Not done yet](../README.md#not-done-yet).
- **A second version of the file format.** Files from version 1 keep opening, and a model without groups is still saved as version 1, so older copies of the app can open it.

**Done when** a Studio model with submodels can be opened, changed and saved as LDraw with its submodels intact.

## 0.5 Models you can really build

What works on the screen should work on the table.

- **Colours that exist.** Show which colours a part has been made in, and mark the ones in your model that don't exist. This needs data BrickBench may use: Rebrickable's catalogue is the likely source, and its terms have to be checked first.
- **Loose bricks.** The AI agent is already told which bricks have nothing holding them up. Show everyone, then point out weak spots, such as a wall that hangs from one stud.
- **Swaps for parts you lack.** When you don't own a 2 × 4, offer two 2 × 2s, or the same part in a colour you have.
- **An agent that follows the same rules,** and builds with parts that exist, hold together and are in your box.

**Done when** a model designed here has been ordered from its parts list and built from its own booklet, with nothing to work around.

## 1.0 One you can rely on

- **Files that always open.** A model saved by any version since 0.1 opens in every later one, checked by tests that keep files from each release.
- **Offline in the browser,** and installed from it. The desktop app already works offline.
- **Building on a tablet** as comfortably as with a mouse.
- **Everything by keyboard, and with a screen reader,** checked against WCAG 2.2 AA.
- **More languages,** starting with the ones people ask for.

**Done when** all of that holds in Chrome, Safari and Firefox, and no known bug loses anyone's work.

## Later

Good ideas that have no place in the order yet:

- **WebGPU graphics,** once three.js calls that renderer ready and it draws the same pictures at least as fast. The path tracer behind **File › Photo (.png)…** has already moved, so photos have the most to gain.
- **Building together,** several people in one model at once.
- **Parts that bend:** hoses, strings, chains and tracks.
- **Models that move:** gears that turn each other, steering, opening doors.
- **Your model on your own table,** through a phone's camera.
- **Your own prints and stickers** on parts.
- **LEGO Digital Designer files** (`.lxf`), which Studio opens.

## All the time

Work that goes on beside every version:

- **New parts.** LDraw published an update almost every month in 2026, and BrickBench has October's. A monthly job should rebuild the library and list what changed.
- **Up-to-date libraries.** three.js is held at 0.187, because 0.188 removed the pass that draws the soft shadows between bricks. Keeping our own copy of that pass lifts the hold: a trial of it built, and passed the unit tests and the browser tests for shadows and photos. What's left is comparing pictures, because 0.188 also lights materials differently.
- **A speed check** with 5,000 and 15,000 bricks before each release, so that nothing slows down unnoticed.
- **Faster tests.** The browser tests take over 20 minutes, one at a time. Splitting them between machines gets fixes out sooner.
- **An exam for the AI agent:** the same ten requests before each release, marked on bricks refused and bricks left loose.

## Not planned

- **Adverts, or tracking what you do in the app.**
- **An AI agent in web pages.** It works in the desktop app only, which keeps your login and API keys away from every website.
- **Separate phone apps.** The browser version is the one for phones and tablets.
- **Drawing missing parts ourselves.** They are best added to LDraw, where every program gets them.
