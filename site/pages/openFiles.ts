import { button, downloadButton, FIGURE_SIZES, picture, sectionNav, type SiteContext } from '../lib/components';
import { DEFINITION, doc } from '../lib/config';
import { html, type Html } from '../lib/html';
import type { Page } from '../lib/layout';

const FORMATS: readonly (readonly [string, string, string, string])[] = [
  ['BrickLink Studio', '.io', 'Yes', 'As LDraw (.ldr), which Studio opens'],
  ['LDraw', '.ldr, .mpd, MLCad’s .l3b and .dat', 'Yes', '.ldr'],
  ['BrickBench model', '.brickbench.json', 'Yes', 'Yes, with File › Save to file'],
  ['glTF', '.glb', '', 'At real size, for Blender'],
  ['Picture', '.png', '', 'The view as it is, or a path-traced photo'],
  ['LEGO Digital Designer', '.lxf', 'Not directly', ''],
];

const QUESTIONS: readonly (readonly [string, Html])[] = [
  [
    'Do I need BrickLink Studio to open a .io file?',
    html`No. A Studio .io file is a ZIP archive holding the model as LDraw, and BrickBench reads it directly. Choose <strong>File › Open…</strong>, or drop the file on the window.`,
  ],
  [
    'Can I save back to .io?',
    html`No. BrickBench writes LDraw (<code>.ldr</code>), which Studio, LeoCAD and LDView open. It also writes glTF for Blender, pictures and parts lists.`,
  ],
  [
    'Does BrickBench keep the model’s steps and submodels?',
    html`In BrickBench, mostly. Lines that mark steps (<code>0 STEP</code>) become <a href="/features/#instructions">instruction steps</a>, and each use of a submodel with two or more parts becomes a sub-assembly on pages of its own. A submodel inside another is built as part of it, without its own steps. An LDraw file saved from BrickBench has no steps or submodels yet: it is one flat list of parts. <strong>File › Save to file</strong> keeps the instructions, in a BrickBench file (<code>.brickbench.json</code>).`,
  ],
  [
    'What happens to parts that can’t come in?',
    html`The report, <strong>What came in</strong>, says how many parts came in and lists the rest with the reason: a part the LDraw library doesn’t have, a mirror image, a drawing shape, or a submodel kept in another file.`,
  ],
  [
    'Is my file uploaded?',
    html`No. The browser app reads the file in the tab, and the desktop app reads it on your computer. Your model stays there; the <a href="/privacy/">privacy page</a> says what the site measures.`,
  ],
];

function body(context: SiteContext): Html {
  const steps: readonly (readonly [string, Html])[] = [
    [
      'Open BrickBench',
      html`In your browser at <a href="${context.appUrl}">${new URL(context.appUrl).host}</a>, or in the <a href="/download/">desktop app</a>.`,
    ],
    [
      'Choose File › Open…',
      html`Pick the .io file, or drop it on the window. The desktop app also opens it from Finder or Explorer.`,
    ],
    [
      'Read what came in',
      html`The report says how many parts came in, and lists any that stayed out and why: a part the library doesn’t have, a mirror image, a drawing shape, or a submodel kept in another file.`,
    ],
    [
      'Edit it, then export',
      html`Move, paint and add parts, then <strong>File › Export › LDraw model (.ldr)</strong>, <strong>3D model (.glb)</strong> or <strong>Image (.png)</strong>.`,
    ],
  ];
  return html`
<section class="page-hero page-hero-media">
  <div class="wrap feature-grid">
    <div class="feature-text">
      <h1 class="display">Open BrickLink Studio and LDraw files in your browser.</h1>
      <p class="lede">${DEFINITION} that opens BrickLink Studio .io and LDraw (.ldr, .mpd) files in your browser. Edit the model and save LDraw or glTF; files stay on your computer.</p>
      <div class="actions">${button(context.appUrl, 'Open BrickBench', 'primary', 'browser')}${downloadButton(context)}</div>
      <p class="fine">Then choose <strong>File › Open…</strong>, or drop the file on the window. No account needed.</p>
    </div>
    <figure class="shot">
      ${picture(context, {
        sources: [
          [800, 'media/building-800.webp'],
          [1200, 'media/building-1200.webp'],
        ],
        width: 1200,
        height: 1125,
        alt: 'Editing a model in BrickBench: a see-through red brick shows where the next part will go on the baseplate.',
        sizes: FIGURE_SIZES,
        className: 'window',
        eager: true,
      })}
    </figure>
  </div>
</section>
${sectionNav('On this page', [
  ['studio', 'Studio files'],
  ['ldraw', 'LDraw files'],
  ['convert', 'Convert'],
  ['formats', 'Formats'],
  ['questions', 'Questions'],
])}

<section class="feature" id="studio" aria-labelledby="studio-heading">
  <div class="wrap">
    <div class="section-head">
      <h2 id="studio-heading">Open a Studio .io file.</h2>
      <p class="lede">A BrickLink Studio .io file is a ZIP archive with the model inside as LDraw. BrickBench reads that model directly, so Studio doesn’t need to be installed, and files from old and new Studio versions both open.</p>
    </div>
    <ol class="steps">
      ${steps.map(([title, text], index) => html`<li class="step"><span class="step-number" aria-hidden="true">${index + 1}</span><h3>${title}</h3><p>${text}</p></li>`)}
    </ol>
  </div>
</section>

<section class="feature" id="ldraw" aria-labelledby="ldraw-heading">
  <div class="wrap">
    <div class="section-head">
      <h2 id="ldraw-heading">View an LDraw file online.</h2>
      <p class="lede">Open .ldr and .mpd models from LeoCAD, MLCad, or the LDraw model repository. BrickBench draws the model in 3D, keeps its colours and places, and turns its steps into building instructions.</p>
    </div>
    <ul class="ticks">
      <li><strong>.ldr and .mpd.</strong> .ldr is one model; .mpd is a multi-part model. Submodels come in where the model puts them, in their colours.</li>
      <li><strong>Steps stay steps.</strong> Lines that mark steps (<code>0 STEP</code>) become instruction steps, and submodels become sub-assemblies on pages of their own. A submodel inside another is built as part of it.</li>
      <li><strong>Prints and colours.</strong> Printed and stickered parts keep their prints, and colours outside BrickBench’s palette come in as the nearest it has.</li>
      <li><strong>A model to try.</strong> The <a href="https://library.ldraw.org/omr">LDraw model repository</a> has official sets as LDraw files.</li>
    </ul>
    <p><a class="text-link" href="/features/#files">More about files in and out</a></p>
  </div>
</section>

<section class="feature" id="convert" aria-labelledby="convert-heading">
  <div class="wrap">
    <div class="section-head">
      <h2 id="convert-heading">Convert .io to .ldr.</h2>
      <p class="lede">Open the .io file, then <strong>File › Export › LDraw model (.ldr)</strong>. The LDraw file opens in BrickLink Studio, LeoCAD and LDView, with the model’s parts, colours and places. BrickBench doesn’t write .io files; LDraw is the format all three open.</p>
    </div>
    <ul class="ticks">
      <li><strong>Stays out:</strong> parts the LDraw library doesn’t have, mirror images of parts, drawing shapes (strings and wires a model draws itself), and submodels kept in other files. The report names each.</li>
      <li><strong>Nearest colours:</strong> colours BrickBench doesn’t have are built in the nearest it does.</li>
      <li><strong>Loose parts:</strong> parts at an angle, and parts that reach into their neighbours (a tyre on its wheel, glass in its frame, a pin in its hole), keep their exact place and angle but don’t collide.</li>
      <li><strong>Lined up:</strong> submodels built a little off the rest are moved up to a quarter stud or half a plate to line up, and submodels standing at an angle for show are turned square.</li>
      <li><strong>Steps and submodels:</strong> BrickBench makes its instructions from them, but the .ldr it saves is one flat list of parts. <strong>File › Save to file</strong> keeps the instructions, in a BrickBench file (<code>.brickbench.json</code>).</li>
      <li><strong>Everything else</strong> keeps its part, colour, place and angle.</li>
    </ul>
    <p><a class="text-link" href="${doc('opening-files.md')}">Every detail of opening a file</a></p>
  </div>
</section>

<section class="feature" id="formats" aria-labelledby="formats-heading">
  <div class="wrap">
    <div class="section-head">
      <h2 id="formats-heading">What opens, and what saves.</h2>
      <p class="lede">The formats BrickBench reads and writes, and what each is for.</p>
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
    <p class="fine">BrickBench doesn’t open LEGO Digital Designer’s .lxf files directly; it opens LDraw and Studio files. Files are read on your computer, not uploaded.</p>
  </div>
</section>

<section class="feature" id="questions" aria-labelledby="questions-heading">
  <div class="wrap">
    <div class="section-head">
      <h2 id="questions-heading">Questions about opening files.</h2>
      <p class="lede">Short answers, with the page that says more.</p>
    </div>
    <div class="rows">
      ${QUESTIONS.map(([question, answer]) => html`<div class="row"><h3>${question}</h3><p>${answer}</p></div>`)}
    </div>
  </div>
</section>`;
}

export const openFilesPage: Page = {
  path: '/open-files/',
  file: 'open-files/index.html',
  title: 'Open .io and LDraw files online, free | BrickBench',
  description:
    'Open BrickLink Studio (.io) and LDraw (.ldr, .mpd) files in your browser, edit the model, and save LDraw or glTF. Free and open source, no account needed.',
  body,
};
