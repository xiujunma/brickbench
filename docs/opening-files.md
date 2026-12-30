# Opening LDraw and Studio files

**File › Open…**, or **Open a file** when BrickBench asks where you'd like to start, also opens models made elsewhere: LDraw files (`.ldr`, `.mpd`) from LeoCAD, MLCad or the [LDraw model repository](https://library.ldraw.org/omr) of official sets, and BrickLink Studio files (`.io`), old and new.

- Submodels are built where the model puts them, in their colours.
- Parts come in in the model's own order, so a time-lapse of an opened model follows its building steps.
- Its steps (`0 STEP`) and submodels become the steps of its instructions too: each use of a submodel with two or more parts is a sub-assembly, built on pages of its own and added at the step that uses it. A submodel inside another is built as part of it, without its own steps.
- An LDraw file you save has no steps or submodels yet: it is one flat list of parts. BrickBench's own files (`.brickbench.json`) keep the instructions.

On an iPhone or iPad you can pick any file, because iOS greys out kinds it doesn't know, such as `.io`. If it isn't a model, BrickBench says so.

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
