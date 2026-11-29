import { buildButton, button, downloadButton, picture, type SiteContext } from '../lib/components';
import { NEW_ISSUE_URL, REPO_URL, SITE_URL } from '../lib/config';
import { brickDrawing } from '../lib/drawing';
import { FACTS, thousands } from '../lib/facts';
import { html, type Html } from '../lib/html';
import type { Page } from '../lib/layout';
import { longDate } from '../lib/release';
import { booklet, timelapseFilm } from './shared';

const STEPS: readonly (readonly [string, string])[] = [
  ['Find the part', 'One search covers every part. Type a size, a nickname such as “cheese”, or a part number.'],
  ['Snap it on', 'Parts go onto studs, beside other bricks and underneath them, and never overlap.'],
  ['Make the instructions', 'A PDF booklet, with the steps planned for you and the parts each one needs.'],
  ['Share it', 'Send a link, film a time-lapse, or save an LDraw file for Studio and LeoCAD.'],
];

const MORE: readonly (readonly [string, string, string])[] = [
  [
    '/features/#parts',
    'The LDraw parts library',
    `Over ${thousands(FACTS.allParts)} parts, from Technic beams and hinges to minifigure accessories, over ${thousands(FACTS.printedParts)} of them printed or stickered.`,
  ],
  ['/features/#building', 'Sideways, upside down and plugged in', 'Build on studs on a part’s side, hang parts underneath, push pins into holes and click hinges together.'],
  ['/features/#your-parts', 'The parts you own', 'Add your sets from Rebrickable or BrickLink and see how many of each part you have left as you build.'],
  ['/features/#files', 'Files in and out', 'Open LDraw and BrickLink Studio files. Save LDraw, glTF for Blender, pictures and parts lists.'],
  ['/download/', 'A desktop app', 'For macOS, Windows and Linux, with the parts library inside, so it works offline.'],
];

function release(context: SiteContext): Html {
  const latest = context.downloads;
  if (!latest) {
    return html`<p>The browser app is always the newest BrickBench: it updates with every change to the code. Desktop installers come with the first release.</p>`;
  }
  const when = latest.published ? html`, out ${longDate(latest.published)}` : '';
  return html`<p>The browser app is always the newest BrickBench. The desktop app’s latest release is ${latest.version}${when}. <a href="${latest.notesUrl}">What’s new in ${latest.version}</a></p>`;
}

function body(context: SiteContext): Html {
  return html`
<section class="hero">
  <div class="wrap hero-grid">
    <div class="hero-text">
      <h1 class="display">Build brick models in your browser.</h1>
      <p class="lede">Choose from over ${thousands(FACTS.allParts)} parts in ${FACTS.colours} colours and snap them together stud by stud. Then turn your model into building instructions, a time-lapse video or a file for BrickLink Studio.</p>
      <div class="actions">${buildButton(context)}${downloadButton(context)}</div>
      <p class="fine">Free and open source. Nothing to install, and no account needed.</p>
    </div>
    <div class="hero-media">
      ${picture(context, {
        sources: [
          [960, 'media/editor-960.webp'],
          [1600, 'media/editor-1600.webp'],
        ],
        width: 1600,
        height: 1000,
        alt: 'The BrickBench editor: the parts panel on the left, a garden cottage on a green baseplate in the middle, and the colours on the right.',
        sizes: '(min-width: 960px) 62vw, 100vw',
        className: 'window',
        eager: true,
      })}
    </div>
  </div>
</section>

<section class="steps-band" aria-labelledby="steps-heading">
  <div class="wrap">
    <h2 id="steps-heading" class="visually-hidden">From the first brick to a finished model</h2>
    <ol class="steps">
      ${STEPS.map(([title, text], index) => html`<li class="step"><span class="step-number" aria-hidden="true">${index + 1}</span><h3>${title}</h3><p>${text}</p></li>`)}
    </ol>
  </div>
</section>

<section class="feature" aria-labelledby="instructions-heading">
  <div class="wrap feature-grid">
    <div class="feature-text">
      <h2 id="instructions-heading">Instructions you can build from.</h2>
      <p class="lede">BrickBench plans the steps from the bottom up, so every step can be built, and draws each page from your view of the model, with the new parts outlined.</p>
      <ul class="ticks">
        <li>A cover and a parts list, then a page for every step</li>
        <li>Steps of 3 to 40 parts, or arranged by hand, with sub-assemblies on pages of their own</li>
        <li>A4 or US Letter, made in your browser</li>
      </ul>
      <p><a class="text-link" href="/features/#instructions">More about building instructions</a></p>
    </div>
    ${booklet(context)}
  </div>
</section>

<section class="feature feature-flip" aria-labelledby="film-heading">
  <div class="wrap feature-grid">
    <div class="feature-text">
      <h2 id="film-heading">Film it going together.</h2>
      <p class="lede">Each brick drops into place while the camera circles the model. Choose 5 to 60 seconds, landscape, square or portrait, and BrickBench makes the video in your browser.</p>
      <p><a class="text-link" href="/features/#time-lapse">More about time-lapse videos</a></p>
    </div>
    ${timelapseFilm(context)}
  </div>
</section>

<section class="band-night" aria-labelledby="agent-heading">
  <div class="wrap feature-grid">
    <div class="feature-text">
      <h2 id="agent-heading">Build with an AI agent.</h2>
      <p class="lede">In the desktop app, ask Claude Code, Codex, Gemini CLI or a model on your own computer to build or change your model. It places, paints and moves bricks while you watch, looks at the model to check its work, and one undo takes back a whole request.</p>
      <div class="actions">${button('/agents/', 'How agents build', 'primary')}${button('/agents/#setup', 'Set up an agent', 'ghost')}</div>
      <p class="fine">The agent is optional, and only the desktop app has one: web pages never connect to agents on your computer.</p>
    </div>
    <figure class="shot">
      ${picture(context, {
        sources: [
          [960, 'media/agent-panel-960.webp'],
          [1440, 'media/agent-panel-1440.webp'],
        ],
        width: 1440,
        height: 900,
        alt: 'BrickBench with the Agent panel open: Claude Code has put a white picket fence round the cottage’s garden and painted the roof bricks the user selected dark blue.',
        sizes: '(min-width: 960px) 54vw, 100vw',
        className: 'window',
      })}
    </figure>
  </div>
</section>

<section class="more" aria-labelledby="more-heading">
  <div class="wrap">
    <div class="section-head">
      <h2 id="more-heading">Made for real parts.</h2>
      <p><a class="text-link" href="/features/">See every feature</a></p>
    </div>
    <ul class="rows">
      ${MORE.map(([href, title, text]) => html`<li class="row"><h3><a href="${href}">${title}</a></h3><p>${text}</p></li>`)}
    </ul>
  </div>
</section>

<section class="geometry" aria-labelledby="geometry-heading">
  <div class="wrap feature-grid">
    <figure class="drawing-frame">
      ${brickDrawing()}
      <figcaption>A 2 × 4 brick as BrickBench measures it: 20 LDraw units to a stud, 8 to a plate, 24 to a brick.</figcaption>
    </figure>
    <div class="feature-text">
      <h2 id="geometry-heading">True to the brick.</h2>
      <p class="lede">Every part sits on the grid real bricks use: 8 mm from stud to stud, 3.2 mm to a plate, three plates to a brick.</p>
      <p>Library parts keep the shapes the LDraw community drew for them and take up only the space those shapes fill, so a corner plate leaves its corner free and an arch its opening. Models go out to LDraw files that BrickLink Studio and LeoCAD open, and to Blender at real size.</p>
    </div>
  </div>
</section>

<section class="open" aria-labelledby="open-heading">
  <div class="wrap open-grid">
    <div>
      <h2 id="open-heading">Free, and open source.</h2>
      <p class="lede">BrickBench is MIT-licensed and built in the open. Report a part that won’t connect as it should, suggest what to make next, or send a fix.</p>
      <div class="actions">${button(REPO_URL, 'Source on GitHub', 'secondary', 'github')}${button(NEW_ISSUE_URL, 'Report a problem', 'ghost')}</div>
    </div>
    <div class="release-note">
      <h3>Which version?</h3>
      ${release(context)}
    </div>
  </div>
</section>

<section class="closing" aria-labelledby="closing-heading">
  <div class="wrap closing-row">
    <div>
      <h2 id="closing-heading">Start with a baseplate.</h2>
      <p>BrickBench runs in any up-to-date browser that draws 3D (WebGL 2). Your models stay in your browser.</p>
    </div>
    <div class="actions">${buildButton(context)}${downloadButton(context)}</div>
  </div>
</section>`;
}

export const homePage: Page = {
  path: '/',
  file: 'index.html',
  title: 'BrickBench: build brick models in your browser',
  description: `Build models from over ${thousands(FACTS.allParts)} bricks and parts in your browser, then make building instructions, time-lapse videos and LDraw files. Free and open source, with a desktop app where AI agents can build with you.`,
  structuredData: (context) => ({
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'BrickBench',
    url: `${SITE_URL}/`,
    applicationCategory: 'DesignApplication',
    operatingSystem: 'Web browser, macOS, Windows, Linux',
    description: 'A workshop for brick models: build from the LDraw parts library, then make building instructions, time-lapse videos and LDraw files.',
    isAccessibleForFree: true,
    license: 'https://opensource.org/licenses/MIT',
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    installUrl: context.appUrl,
  }),
  body,
};
