import { buildButton, downloadButton, FIGURE_SIZES, picture, sectionNav, type SiteContext } from '../lib/components';
import { APP_HAS_ACCOUNTS, INSTALLERS_SIGNED, PATTERNS_URL, readme, SIGNING_ISSUE_URL } from '../lib/config';
import { FACTS, thousands } from '../lib/facts';
import { html, type Html } from '../lib/html';
import type { Page } from '../lib/layout';
import { booklet, timelapseFilm } from './shared';

const FORMATS: readonly (readonly [string, string, string, string])[] = [
  ['BrickBench model', '.brickbench.json', 'Yes', 'Yes'],
  ['LDraw', '.ldr, .mpd', 'Yes', '.ldr, for Studio, LeoCAD and LDView'],
  ['BrickLink Studio', '.io', 'Yes', 'As LDraw, which Studio opens'],
  ['glTF', '.glb', '', 'At real size, for Blender'],
  ['Picture', '.png', '', 'The view as it is, or a path-traced photo'],
  ['Time-lapse video', '.mp4, .webm', '', 'Yes'],
  ['Parts list', '.csv', '', 'With what you have and what is missing'],
  ['Shopping list', '.xml, .csv', '', 'A BrickLink wanted list or a Rebrickable parts list'],
];

function body(context: SiteContext): Html {
  return html`
<section class="page-hero">
  <div class="wrap">
    <h1 class="display">Everything in the workshop.</h1>
    <p class="lede">Find parts, build with them the way real bricks go together, and turn the model into instructions, videos and files. Here is what BrickBench does, part by part.</p>
    <div class="actions">${buildButton(context)}${downloadButton(context)}</div>
  </div>
</section>
${sectionNav('On this page', [
  ['building', 'Building'],
  ['parts', 'Parts'],
  ['your-parts', 'Your parts'],
  ['instructions', 'Instructions'],
  ['time-lapse', 'Time-lapse'],
  ['files', 'Files'],
  ['desktop', 'Desktop app'],
  ['not-done-yet', 'Not done yet'],
])}

<section class="feature" id="building" aria-labelledby="building-heading">
  <div class="wrap feature-grid">
    <div class="feature-text">
      <h2 id="building-heading">Bricks that behave like bricks.</h2>
      <p class="lede">Point at a top to stack, at a side to build beside, or underneath to hang below. Parts never overlap: the preview turns red when there is no room.</p>
      <ul class="ticks">
        <li><strong>Sideways and upside down (SNOT).</strong> Build on the studs on a part’s side, as on a bracket, and under studs that face down. <kbd>R</kbd> turns a part and <kbd>T</kbd> tips it over.</li>
        <li><strong>Plugged in.</strong> Technic pins go into holes, axles through gears and wheels, bars into clips, and hinges, turntables and minifigures go together where their connections fit.</li>
        <li><strong>Half a stud over.</strong> A part on a jumper plate sits between the studs, and what you build against it lines up with it.</li>
        <li><strong>Tools you know.</strong> Build, select and move, paint and erase, with copy and paste, 200 steps of undo and autosave.</li>
        <li><strong>Light that looks real.</strong> Shadow gathers where bricks meet, and File › Photo renders a path-traced photo of the model.</li>
      </ul>
      <p><a class="text-link" href="${readme('controls')}">Every mouse action and key</a></p>
    </div>
    <figure class="shot">
      ${picture(context, {
        sources: [
          [800, 'media/building-800.webp'],
          [1200, 'media/building-1200.webp'],
        ],
        width: 1200,
        height: 1125,
        alt: 'Building beside the cottage: a see-through red 2 × 4 brick shows where the next brick will go on the baseplate.',
        sizes: FIGURE_SIZES,
        className: 'window',
      })}
      <figcaption>The preview shows where a part will go before you click, and turns red where there is no room.</figcaption>
    </figure>
  </div>
</section>

<section class="feature feature-flip" id="parts" aria-labelledby="parts-heading">
  <div class="wrap feature-grid">
    <div class="feature-text">
      <h2 id="parts-heading">Every part in one search.</h2>
      <p class="lede">${FACTS.basicParts} basic parts generated in code, hollow underneath as real bricks are, and over ${thousands(FACTS.libraryParts)} more from the LDraw community library, over ${thousands(FACTS.printedParts)} of them printed or stickered.</p>
      <ul class="ticks">
        <li><strong>Type it any way.</strong> “2x4”, “2 by 4” and “two by four” find the same parts; so do nicknames such as “cheese”, “jumper”, “macaroni” and “SNOT”, US spellings and part numbers, BrickLink’s too.</li>
        <li><strong>Name a colour</strong> (“red 2x4 brick”) and the part is built in it, from ${FACTS.colours} solid, transparent and metallic colours.</li>
        <li><strong>Filters</strong> for size, height and shape narrow thousands of parts to a handful.</li>
        <li><strong>Part patterns</strong> say exactly which parts you mean, stud by stud: <code>S45[oo/..]</code> is a 45° slope with its studs at the back.</li>
        <li><strong>The Mine tab</strong> keeps your favourites, your recent picks and the parts already in your model.</li>
      </ul>
      <p><a class="text-link" href="${PATTERNS_URL}">The part pattern language</a></p>
    </div>
    <figure class="parts-figure">
      <dl class="queries">
        <div><dt><code>2 by 4</code></dt><dd>2 × 4 bricks, plates, tiles and slopes</dd></div>
        <div><dt><code>cheese</code></dt><dd>Slope 30° 1 × 1 × 2/3, the hobby’s “cheese slope”</dd></div>
        <div><dt><code>red 2x4 brick</code></dt><dd>Brick 2 × 4, built in red</dd></div>
        <div><dt><code>3001</code></dt><dd>The part by its number</dd></div>
        <div><dt><code>P1x2 +clip</code></dt><dd>1 × 2 plates with a clip</dd></div>
      </dl>
      <figcaption>Searches that work in the parts panel. Press <kbd>/</kbd> to start one.</figcaption>
    </figure>
  </div>
</section>

<section class="feature" id="your-parts" aria-labelledby="your-parts-heading">
  <div class="wrap feature-grid">
    <div class="feature-text">
      <h2 id="your-parts-heading">Build with the parts you own.</h2>
      <p class="lede">Add the parts lists of the sets you own, from Rebrickable or BrickLink, and BrickBench counts how many of each part you have left as you build.</p>
      <ul class="ticks">
        <li>Rebrickable CSV, BrickLink XML and BrickStore files, with as many copies of a set as you have</li>
        <li>Counts on every part tile, which turn red when the model uses more than you have</li>
        <li>A parts list with what you have and what is missing, and the missing parts as a BrickLink wanted list or a Rebrickable list</li>
        <li>Checked against Rebrickable’s lists for 3,145 sets from 2018 on, about 98% of the parts matched before printed parts joined the library, and most of the rest were prints; what is left is listed, with the reason</li>
      </ul>
      <p><a class="text-link" href="${readme('building-with-the-parts-you-own')}">How parts lists are matched</a></p>
    </div>
    <figure class="ledger-figure">
      <table class="ledger">
        <caption>What a parts list adds up</caption>
        <thead><tr><th scope="col">Part</th><th scope="col">Uses</th><th scope="col">Have</th><th scope="col">Missing</th></tr></thead>
        <tbody>
          <tr><td>Brick 1 × 2, White</td><td>6</td><td>8</td><td></td></tr>
          <tr><td>Slope 45° 2 × 4, Dark Red</td><td>12</td><td>10</td><td class="missing">2</td></tr>
          <tr><td>Plate 4 × 4, Green</td><td>1</td><td>3</td><td></td></tr>
          <tr><td>Tile 2 × 2, Tan</td><td>3</td><td>0</td><td class="missing">3</td></tr>
        </tbody>
      </table>
      <figcaption>An example of the Have and Missing columns, for the sample cottage.</figcaption>
    </figure>
  </div>
</section>

<section class="feature feature-flip" id="instructions" aria-labelledby="instructions-heading">
  <div class="wrap feature-grid">
    <div class="feature-text">
      <h2 id="instructions-heading">Building instructions.</h2>
      <p class="lede">A printable booklet for your own models (MOCs, as the hobby calls them): a cover, the parts list, then one page per step showing the parts to add and the model so far, with the new parts outlined.</p>
      <ul class="ticks">
        <li><strong>Planned for you.</strong> “Bottom up” builds layer by layer so every step can be built; “As you built it” follows your order.</li>
        <li><strong>Or arranged by hand.</strong> Move bricks between steps, make sub-assemblies with pages of their own, and give a step its own view.</li>
        <li><strong>Your view, every page.</strong> Turn the model to its best side first: the model grows in place from page to page.</li>
        <li>3 to 40 parts a step, A4 or US Letter, up to 400 pages: enough for about 15,000 bricks.</li>
      </ul>
    </div>
    ${booklet(context)}
  </div>
</section>

<section class="feature" id="time-lapse" aria-labelledby="time-lapse-heading">
  <div class="wrap feature-grid">
    <div class="feature-text">
      <h2 id="time-lapse-heading">Time-lapse videos.</h2>
      <p class="lede">A video of your model going together, each brick dropping into place while the camera circles, ready to share.</p>
      <ul class="ticks">
        <li>As you built it, or bottom up, in 5 to 60 seconds</li>
        <li>Landscape, square or portrait for phones, at 1080p or 720p</li>
        <li>A brick count in the corner as the bricks arrive, if you like</li>
        <li>An MP4, or a WebM where the browser can’t make MP4, made on your computer</li>
      </ul>
    </div>
    ${timelapseFilm(context)}
  </div>
</section>

<section class="feature" id="files" aria-labelledby="files-heading">
  <div class="wrap">
    <div class="section-head">
      <h2 id="files-heading">Files in and out.</h2>
      <p class="lede">Models from BrickLink Studio, LeoCAD and the LDraw model repository open in BrickBench, built in their own order, with a report on any part that couldn’t come in. File › Copy share link puts a whole model in a link.</p>
    </div>
    <div class="table-scroll">
      <table class="table">
        <thead><tr><th scope="col">Format</th><th scope="col">Files</th><th scope="col">Opens</th><th scope="col">Saves</th></tr></thead>
        <tbody>
          ${FORMATS.map(
            ([name, files, opens, saves]) =>
              html`<tr><th scope="row">${name}</th><td><code>${files}</code></td><td data-label="Opens">${opens}</td><td data-label="Saves">${saves}</td></tr>`,
          )}
        </tbody>
      </table>
    </div>
    <p><a class="text-link" href="/open-files/">How to open a Studio or LDraw file</a></p>
  </div>
</section>

<section class="feature band-sheet" id="desktop" aria-labelledby="desktop-heading">
  <div class="wrap open-grid">
    <div>
      <h2 id="desktop-heading">The desktop app.</h2>
      <p class="lede">The same BrickBench for macOS, Windows and Linux, with the parts library inside, so it works offline.</p>
      <div class="actions">${downloadButton(context, 'primary')}</div>
    </div>
    <ul class="ticks">
      <li>Opens LDraw and Studio files from Finder or Explorer, or dropped on its window</li>
      <li>A native menu, and saving where you choose</li>
      <li>Keeps your work in its own storage, apart from your browser’s</li>
      <li>Where AI agents build: from its Agent panel, or from your terminal. <a href="/agents/">About agents</a></li>
    </ul>
  </div>
</section>
${notDoneYet(context)}`;
}

/** The biggest things BrickBench can't do yet, as far as they still hold, at the app's own host; the README has the rest. */
function notDoneYet(context: SiteContext): Html {
  const host = new URL(context.appUrl).host;
  return html`
<section class="feature" id="not-done-yet" aria-labelledby="not-done-yet-heading">
  <div class="wrap open-grid">
    <div>
      <h2 id="not-done-yet-heading">Not done yet.</h2>
      <p class="lede">What BrickBench can’t do yet, so you know before you start.</p>
      <p><a class="text-link" href="${readme('not-done-yet')}">More of what isn’t done, in the README</a></p>
    </div>
    <ul class="ticks">
      <li><strong>Every connection.</strong> Ball joints, and a few hinges and clips, don’t plug in yet: LDraw draws their connections with plain shapes, which BrickBench can’t find.</li>
      <li><strong>Plugging in a group.</strong> Parts plug into pins, axles and hinges one at a time, not a selected group at once.</li>
      ${APP_HAS_ACCOUNTS ? '' : html`<li><strong>Accounts.</strong> ${host} has no accounts or gallery yet, and the desktop app shares models by file.</li>`}
      <li><strong>Updating itself.</strong> The desktop app tells you when a new version is out, but doesn’t install it: download it from the <a href="/download/">download page</a>.</li>
      ${INSTALLERS_SIGNED ? '' : html`<li><strong>Signed installers.</strong> Until they are (<a href="${SIGNING_ISSUE_URL}">issue 13</a>), your system asks before it opens the desktop app the first time.</li>`}
    </ul>
  </div>
</section>`;
}

export const featuresPage: Page = {
  path: '/features/',
  file: 'features/index.html',
  title: `BrickBench features: ${thousands(FACTS.allParts)} parts, instructions and LDraw files`,
  description: `Snap together over ${thousands(FACTS.allParts)} parts, sideways and upside down, plug in Technic pins and hinges, then make PDF instructions, time-lapse videos and LDraw files.`,
  nav: 'features',
  body,
};
