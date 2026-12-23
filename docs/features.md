# Features

What BrickBench does while you build. The [README](../README.md) is the short tour. Controls, instructions, time-lapse, opening files, the parts you own, part patterns, accounts and the AI agent each have a page of their own, linked below.

## Building

- **Grid snapping that understands bricks.** Point at a top face to stack, at a side to build beside it (lined up with that brick's courses), or underneath to hang below. Parts never overlap: the preview turns red when there's no room, and drops land on top of whatever is in the way. A part on a jumper plate's stud sits half a stud over, and what you build against it lines up with it.
- **Sideways and upside down (SNOT).** Point at a stud on a part's side, as on a brick with studs on its sides or a bracket, and the part you build faces out from it, its underside on the stud; build on the studs of a part on its side, or under studs facing down, the same way. `R` spins the part about its top, and `T` tips it over, on its side or upside down, to lay it anywhere. Parts off the grid are placed exactly, to the LDraw unit, and collide by the space they really fill.
- **Technic, hinges, minifigures, bars and clips.** Build a pin, axle, beam, gear, wheel, hinge, turntable, minifigure part, bar or clip at a part with a connection it fits, and it plugs in. `C` plugs it in by another of its connections, `D` pushes an axle further into its hole, and `R` swings parts on a hinge, turntable, pin, axle or bar 15° at a time. See [Connections](connections.md).
- **Tools:** Build, Select & move (click, Shift-click, box select, drag to move), Paint and Erase, plus an eyedropper (Alt-click) and rotate, nudge, copy, paste and duplicate.
- **Undo,** up to 200 steps.
- **Every model saved as you build.** **File › Your models…** shows them all with their pictures, to open, duplicate or delete, so starting or opening another model never costs you the one you have. If two tabs change the same model, both versions are kept. They stay in this browser until you delete them or clear its data, so save the ones that matter to a file too.
- **Fast with big models.** Resting bricks are instanced, one draw call per part type, and studs hidden under other bricks are skipped. Rendering only happens when something changes.

## Parts and colours

- **87 basic parts in six families,** generated in code and hollow underneath with tubes and pins, as real bricks are: bricks (including tall 1×1×3 to 1×2×5), plates up to 16×16, tiles, slopes (45°, 33°, 65°, inverted, cheese), round parts and cones, and arches.
- **The LDraw community parts library:** over 17,000 more parts, from Technic beams and hinges to wheels with their tyres, windows, doors and minifigure accessories, nearly 10,000 of them printed or stickered (tiles with displays and signs, minifigure faces and torsos). They're converted from the [LDraw](https://www.ldraw.org) library when the app is built, each takes up only the space its shape fills (a corner plate leaves its corner free, an arch its opening), and each mesh loads the first time you use it.
- **68 colours:** solid, transparent and metallic, following the LDraw palette, the newer ones included (Dark Purple, Light Aqua, Warm Tan, Reddish Orange and more). Parts made in several colours keep the ones they fix, so a wheel's tyre stays black whatever colour you build the wheel in.
- **One search for every part.** Type sizes any way ("2x4", "2 by 4", "two by four", or "4x2" for 2 × 4), hobby nicknames ("cheese", "jumper", "macaroni", "SNOT"), US spellings ("tire", "windshield") or a part number, BrickLink's included. Name a colour too ("red 2x4 brick") and the part is built in it. If you mistype, close spellings show instead.
- **Filters and patterns.** Size, height and shape filters narrow thousands of parts to a handful: say 1 × 2, 1 plate, with a clip. [Part patterns](part-patterns.md) describe parts stud by stud, the way regular expressions describe text: `S45[oo/..]` is a 45° slope with its studs at the back, `B1x(1|2)` a 1 × 1 or 1 × 2 brick.
- **Prints when you want them.** Printed and stickered parts come after the plain ones, so a search for "tile 2x2" starts with the tiles rather than their hundreds of prints. Search for what a print shows ("police", "map") or press **Printed** to see only the prints.
- **Mine** keeps your starred favourites, recent picks and the parts already in your model; favourites and picks stay in this browser, shared by its tabs. **Keyboard first:** press `/`, type, use ↑ ↓ and press Enter to build with the part.
- **Build with the parts you own.** Add the parts lists of your sets from Rebrickable or BrickLink, and BrickBench counts how many of each part you have left as you build. The parts list shows what's missing, and an agent can build from your parts too. See [Building with the parts you own](owned-parts.md).

## Sharing and exporting

- **Files:** save and open `.brickbench.json`, or load the sample cottage. **File › Copy share link** puts the whole model in a link: whoever opens it gets their own copy, with no server in between (links to big models get too long, and the file is the way to send those).
- **Open models from elsewhere:** LDraw files (`.ldr`, `.mpd`) and BrickLink Studio files (`.io`) open as BrickBench models, built in the model's own order, with a report on any parts that couldn't come in. Use File › Open, or drop a file on the window. See [Opening LDraw and Studio files](opening-files.md).
- **Building instructions:** a printable PDF booklet with a cover, the parts list, then one page per step showing the parts to add and the model so far, the new parts outlined. Steps are planned for you or arranged by hand, with sub-assemblies on pages of their own and a view for any step. **File › Copy build-along link** shows the same steps in 3D instead, one at a time, to whoever opens the link on a phone or tablet beside their bricks. See [Building instructions](instructions.md).
- **Time-lapse video:** a video of your model being built, each brick dropping into place while the camera circles, ready to share. See [Time-lapse video](timelapse.md).
- **Exports:** LDraw (`.ldr`, opens in Studio, LeoCAD and LDView), glTF (`.glb`, at real-world scale for Blender), PNG, a time-lapse video (MP4 or WebM), and a parts list (CSV).
- **Light that looks real.** Ambient occlusion darkens the seams and corners where bricks meet, in the view, in images and in videos (**Scene › Ambient occlusion**; on unless the computer draws 3D without a graphics card). **File › Photo (.png)…** path traces a still of the view: light bounces between the bricks, shadows soften and transparent bricks turn to glass, in seconds to minutes depending on quality and size.
- **Accounts and a gallery (not on app.brickbench.app yet):** sign in with GitHub or Google to keep models online and open them on any computer, and publish them to a gallery where anyone can browse, open a copy and build on it. See [Accounts and the gallery](accounts.md).

## Desktop app and AI agents

- **A desktop app** for macOS, Windows and Linux, with the parts library inside, a native menu, and LDraw and Studio files opened from Finder or Explorer. See [Desktop app](desktop.md).
- **Build with an AI agent:** in the desktop app, ask Claude Code, GPT, Grok or a model on your own computer, from a chat panel (or Claude Code and other agents from your terminal), to build or change the model. It places, paints and moves bricks while you watch (the ones you selected, when you say "these"), checks its work with pictures of the model, and one undo takes back a whole request. See [Building with an AI agent](agents.md).
