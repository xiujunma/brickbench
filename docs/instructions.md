# Building instructions

A printable PDF booklet of the model, or a [link to build along with](#a-link-to-build-along-with) on a phone or tablet. The [README](../README.md) links here.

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

## A link to build along with

**File › Copy build-along link** copies a link that shows your model being built in 3D, one step at a time. Whoever opens it follows the steps next to their own bricks, on a phone, a tablet or a computer, with nothing to install and no account.

- **What they see:** the finished model and every part it takes, then step by step the parts to find and where they go, outlined. They can turn the model and zoom in. **Back**, **Next** and the slider go from step to step; on a keyboard, so do the arrow keys and `[` and `]`.
- **Which steps:** your own if you arranged them, otherwise "Bottom up" with 6 parts a step. For others, choose the order and the parts per step under **File › Building instructions (.pdf)…** and copy the link there.
- **It opens from your current view,** so turn the model to its best side before you copy the link. Steps you gave a view of their own keep it.
- **It keeps their place.** The screen stays on while they build, where the browser allows it. If they open the link again in the same browser, it offers to go on from the step they had reached.
- **Make your own version** opens a copy of the model in the editor. The model they had open there is kept under **File › Your models**.
- **The model is in the link itself,** so no server keeps it, and the link goes on showing the model as it was when you copied it: after a change, send a new one. A big model gets too long for a link; send its PDF instead.

The desktop app has no address to link to: open the model in the browser app to copy a link.
