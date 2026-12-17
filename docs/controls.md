# Controls

Mouse and keyboard in the editor. The same list is in the app under **Help (?)**. The [README](../README.md) links here.

| Action | Mouse | Keyboard |
| --- | --- | --- |
| Place a part (Build) | Click, or drag a part tile onto the scene | |
| Orbit | Right-drag, Alt-drag, or left-drag in Build/Paint/Erase | |
| Pan / zoom | Middle-drag or Shift + right-drag / scroll or pinch | |
| Select | Click, Shift-click to add, drag a box on empty space | `⌘A` all |
| Move selection | Drag a selected brick | Arrows; `⇧↑` / `⇧↓` for one plate up or down |
| Rotate | | `R` (`⇧R` turns back) |
| Tip over, on a side or upside down; lean on a ball joint | | `T` (`⇧T` back, or on a ball joint the other way) |
| Lean a ball joint toward its other side | | `Y` (`⇧Y` the other way) |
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

- **`R`** turns the part a quarter turn. On its side, it spins the part about its top; plugged into a connection, about that. A selection on a hinge, turntable, pin, axle, bar or ball joint swings 15°.
- **`T`** tips the part you build away from you. On a ball joint it leans the part instead, toward one side of itself, 15° further each time up to 45°, then straight again; `⇧T` leans it the other way. `R` turns the way it leans round the socket. The status bar shows how far it leans, below 0° the other way.
- **`Y`** leans a part on a ball joint toward its other side, the same 15° steps, and `⇧Y` the other way. `R` turns that lean round the socket too. Elsewhere `Y` does nothing.
- **`C`** plugs the part in by another of its connections: another hole of a beam onto a pin, the other clip of a droid's arm. The status bar shows which of how many.
- **`D`** pushes an axle half a stud further each time, as far as the hole's far face or the axle's own end. The status bar shows how far of how far it could go.
- `R`, `C` and `D` work the same for a pasted copy, and for a part you're dragging into place while you hold it; `T` and `Y` lean those on a ball joint.
- A pasted copy or a selection you drag of several parts plugs in as one, by any of its connections not already plugged into another of its parts, and its parts stay as they were.
