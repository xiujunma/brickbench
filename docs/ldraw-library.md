# The LDraw parts library

`bun run ldraw` turns the [LDraw parts library](https://library.ldraw.org) into files the app can load quickly, in `public/ldraw/` (not committed; `bun run build` makes it whenever it is missing, incomplete or partial):

- `index.json` lists every part: its name, category, keywords, author, how it sits on the grid, the studs on its sides and underside and, when it leaves some of its box empty, which cells it fills. Printed and stickered parts say so, with the plain part each decorates when the library has it (3068b for 3068bp80). It also lists the part numbers LDraw moved or merged, each with the part it now is (4073 is 6141), so parts lists that use the old numbers still match.
- `parts/<number>.bin` holds one mesh per part: gzip-compressed, 16-bit positions and 8-bit normals, with its triangles in runs by colour when the part fixes colours of its own. A 2 × 4 brick is under 5 kB.
- `CREDITS.txt` names the author of every part and of every primitive it uses, and copies of the LDraw licence files sit alongside.
- `build.json` says the build is complete and, for downloads, records the archive's SHA-256. `complete.zip` always holds the latest LDraw release; keep a copy and pass `--library` to pin one.

A build is written to `public/ldraw.partial/` and swapped in only when it has finished, so an interrupted run leaves the previous library in place. The tool only ever deletes folders it built itself.

```bash
bun run ldraw                                # download complete.zip into .ldraw-cache/ and convert everything
bun run ldraw --library /path/to/ldraw       # or LDRAW_DIR=…: use a library you already have
bun run ldraw --only 3001,3003,3040b         # just these parts, handy while developing (a partial build)
bun run ldraw --limit 200                    # the first 200 parts (also partial)
bun run ldraw --fetch-only                   # just download and unpack it into .ldraw-cache/ldraw
```

## The converter

The converter (`scripts/ldraw/`):

- follows each part's sub-files and primitives, honouring LDraw's back-face rules (winding, inverted and mirrored references, double-sided sections);
- drops edge lines and smooths curved surfaces;
- moves the part so its body stands centred on its footprint with the top studs over cell centres;
- keeps the colours that parts drawn in several colours fix, such as a wheel's tyre, read from LDraw's colour table (`LDConfig.ldr`), apart from the part's own;
- keeps printed and stickered parts, whose prints LDraw draws as coloured shapes;
- leaves out stickers on their own (sheets to stick on parts, which BrickBench cannot do), obsolete and alias files and third-party parts, and the two twisted strings whose meshes run past 200,000 vertices.

That leaves about 17,500 parts, some 9,800 of them printed or stickered, and 320 MB of meshes in as many files.

## Library parts in the app

In the app, library parts are ordinary parts with ids like `ldraw:3001`.

### On the grid

- Each sits in the smallest box of whole cells that holds its body (a fifth of a stud may stick out on a side), placed so its top studs sit over cell centres, so it stacks and collides like any brick.
- Within that box it fills only the cells its shape takes up: the missing corner of a corner plate, the opening of an arch, window or door frame, and the space under a bracket's overhang stay free for other parts. A cell counts as filled when the part reaches two LDraw units or more into it, or when the part closes it in on every side and from above, as it does the hollow underside of a brick.
- A stud LDraw draws without a stud primitive is a stud all the same, not body: the stubs a door frame's, a window's or a gate's hinges turn in, cylinders a stud wide and a stud tall on its top, on its studs' grid, so a 1 × 4 × 6 door frame is six bricks tall and what is built on it sits on it.
- A baseplate, thinner than a plate, sits with its top at the top of its one plate of cells, so what is built on its studs sits on it too.
- The recessed studs on the four ledges of the octagonal cockpit (2618) stay out of the collision grid. A brick on any of those ledges reaches the rim exactly.
- Jumper plates keep their half-stud offset, and the index says which way their stud sits between cells, so what goes on it sits half a stud over.

### Studs and connections

- **Side and bottom studs.** The index lists the studs on a part's sides and underside, where each stands and which way it faces, so parts can be built facing out from them.
- **Technic and click hinges.** It lists the Technic and click-hinge connections LDraw's primitives draw (pin and axle holes, pins, axles, and hinges' fingers and forks), with where each runs, which way and how far, so parts plug into each other. The primitives for a hole's two faces join into one hole through the part, and an axle is told from an axle hole drawn with the same primitive by which way its surfaces face. A Technic primitive drawn more than 15% off its size (a hinge plate's small pivot is drawn with a pin's) is not taken for a Technic connection.
- **Minifigure joints** (neck and head, waist and hips, the hips' axle and legs, shoulders and arms, wrists and hands) are set on the LDraw files every variant of those parts is drawn from (`scripts/ldraw/minifigJoints.ts`), where LDraw's own assembled minifigures put the parts, so printed torsos, heads and legs have them too. So do the other arms, legs and torsos LDraw puts on classic ones (long arms and legs, wings, flippers, robot arms), heads of other moulds, by where their neck hole opens, and Friends figures' heads, arms, torsos and hips, whose joints fit only each other.
- **Other figures and mechanical parts.** A moulded head rests where its neck opening meets the torso, even when ears or hair hang below it. The small baby's neck peg takes a baby head. A ghost and a genie have the same pair of hip studs as ordinary hips, drawn without base edges. Big figures use axle holes at the shoulders and pin holes at the wrists. Mechanical arms have blind holes for rods. Each of the drone's four arms has a smaller hole for a propeller pin.
- **Older hinge plates and turntable snaps.** The older hinge plates' fingers have primitives (`h1`, `h2`) like the click hinges', and so does the snap under a round plate, a round brick or a gear plate that turns on a flat turntable base (`stud18a`), which goes up into the ring on the base's top.
- **Pivots.** The pivots of hinge bricks, swivelling and folding hinge plates, turntables (the rings of the flat bases among them), car roofs, canopies and hinged panels with their holders, control sticks and 1 × 8 hinge bricks are set on their parts' files (`scripts/ldraw/hingeJoints.ts`), and so are hinges that fit only their own other half, each a kind of its own: a hinge plate's wide finger and the two at the edges of its other half, the male and female halves of an articulated joint, the rod and hooks of a 2 × 2 plate with hinges, and the rods of digger arms and bucket holders with the seats that go on them (a 2 × 4 hinge plate's, buckets'). Forklift rails are drawn with an older hinge plate's three fingers, twice over. LDraw draws both halves of most about one origin, so the pivot is the same line in both, checked against where each part's round surfaces are centred and against LDraw's assembled hinges and turntables. The way a pivot points says how its half goes onto the other at rest: the two point the same way in LDraw's assembled ones, where the second half of a 1 × 8 hinge brick is turned half round; LDraw draws an articulated joint's halves the same way round, pivot and all, so the one that goes on is turned half round about the pin, in line with the other. A roof's four fingers are told from its holder's five by where along the pivot each part is drawn as a rod.
- **Octagonal canopy.** The common drawing for 2598 and its prints carries two hinge tops, each matching a 3937 base. A brick on the cockpit's rear ledge puts the bases' pivots 14 LDU above the rim. That's the distance from the canopy's pivots to its lower edge. See [how to build it](connections.md#what-plugs-into-what).
- **Clips, handles and bars.** Clips and handles come from LDraw's clip and handle primitives, the holes bars stand in from its open-stud primitives, and bars from any whole cylinder of a bar's radius (4 LDU) and at least 8 LDU long that LDraw draws open at its ends (`4-4cyli`, `4-4cylo`), outside the cylinders studs are drawn with.
- **Clips found by their shape.** A clip drawn with plain shapes is found by its shape too: arcs of a bar's radius, inside out, that together go five eighths of the way round a bar and are 5 to 10 LDU long, as on a 1 × 1 tile with a clip or a droid's arm.
- **Clips set by hand.** Half a turn is a groove and three quarters the slot of a pin's hollow end as often as a clip, so clips of those shapes, and clips drawn face by face, are set on their parts' files (`scripts/ldraw/clipJoints.ts`): a bar with a clip, a droid's legs, a ladder, a horse's saddle, a trap door's frame, a bar with two clips, a wheelbarrow's axle seats, a winch's bearings, an old door, the clip containers' doors hang by, a trailer's ramp. So are a droid's shoulders and a super battle droid's hips, bars LDraw draws as closed cylinders, which the arms and legs of an assembled droid take, and a Fabuland ladder's pivots, closed cylinders 4 LDU long: a bar set by hand is kept whole where it is bare from end to end, however short. Two parts named with a clip have none: a fishing rod's slit ring goes nearly all the way round, so a bar goes through it as through a hole (which the build finds where the ring is closed), and a long wavy hair piece's clip is a hair clip. Each is checked against its part's shape: the inside of a clip goes half to three quarters of the way round its line, a bar's radius from it, from one end of the clip to the other and no further.
- **Ball joints.** A ball is found by the sphere primitives LDraw draws it with, whole or in pieces, of a towball's radius (8 LDU, a Ball Joint-8's too) or a Technic ball joint's (12.81 LDU, Bionicle and Constraction ones too), where its part draws more than a dome of it: a little over half the sphere (55%) or more (`scripts/ldraw/balls.ts`). It points along its stem, towards what of its part lies just outside its surface, or, where nothing does, towards the mouth of a hole into it; where the part holds it on two opposite sides, as a fork does or a hole through the ball, along the line of those two, the same way along it wherever the same ball is drawn, though the faces about it lean a hair. Balls LDraw draws with plain shapes, and balls of 16.5 mm, 18 mm and 19 mm, are set on their files. Sockets have no primitive, so they are set by hand on their parts' files (`scripts/ldraw/ballJoints.ts`) at the middle of the ball each holds, pointing out of its mouth. For a cavity, the checks measure where the ball meets the socket, what stops it going further in and whether the mouth is clear.
- **Other ball fittings.** The beam (98577) has a pin hole and two supports through its middle ball, leaving just under 55% of the sphere visible. Its shared drawing gives the line through both supports. The socket shared by nine shells clips over the ball from the side, with room for the supports at either end. The street sweeper's holder (2578a) grips a towball between pierced prongs. The mesh shows the prongs at rest, so the checks use their opposed holes and the back stop. For the 16.5 mm Bionicle spheres, the checks fit one in the shooter and three in the magazine, touching in a row around the bend.
- **Joints inside a part.** Connections a part's own pieces plug into each other are left out, as in LDraw's ready-made assemblies: both halves of a complete hinge brick's or turntable's joint, the shoulders and wrists of a torso with its arms and hands on, a pin's end in its hole. A hole, an axle or a bar that goes on past what it holds stays.
- **Room on bars and axles.** A bar is kept only where a clip's jaws have room round it: nothing of its part between its surface and 6.5 LDU from its line, in ten of the sixteen ways round it in a row; such a stretch counts down to 5 LDU long, as long as the shortest clip (a pom pom's handle, the ball round the rest of it). An axle is left out where its part shuts it in, in twelve of the sixteen ways out of its line within 30 LDU at every place along it (a pneumatic cylinder's bore, a wind-up motor's housing), or where a spring is wound round it. Each bar and axle is listed with how far past each of its ends a part on it may hang off it: as far as its line runs on with that room round it, up to a face of its part across the line or a hole of its own the axle runs on into, and no further than 12 LDU past a bar's end (more than any clip is long) or 40 past an axle's (two studs).

[Connections](connections.md) says what the app does with them.

### Colours and loading

- A part drawn in several colours takes the colour you choose wherever LDraw draws it in the part's own colour; the colours it fixes are drawn as the palette's version of that colour when there is one, and as LDraw defines them otherwise.
- While a mesh loads, a plain box of the right size stands in; parts that fail to load are retried when the connection comes back.
- Opening a model, or BrickBench itself with your last one, loads the library index first. If bricks still cannot be restored, say because the library is unreachable or a rebuilt library gave a part a different size, the whole model stays in **File › Your models**, to open again later. Where the browser keeps no saved models, **File › Recover earlier session** opens it instead.

## Checking the conversion

Opt-in tests convert real parts. One checks that every built-in part's LDraw file comes out with exactly the built-in footprint, height and origin (and is not an outdated "moved" file). Another spot-checks meshes, skipped parts and connections, and a third checks that figures go together where LDraw's own assembled ones put their parts. Placement tests build the cockpit, loaded shooter and figures, then check their joints after saving and reopening in BrickBench and importing the LDraw export in either part order. Run the checks with an unpacked library.

```bash
LDRAW_DIR=.ldraw-cache/ldraw bun test verify
```

[Checking LDraw mappings](development.md#checking-ldraw-mappings) covers the built-in parts' LDraw numbers and origins.
