import { buildButton, button, downloadButton, FIGURE_SIZES, picture, type SiteContext } from '../lib/components';
import { ABOUT, DEFINITION, LICENCE_URL, MAINTAINER_NAME, MAINTAINER_URL, NEW_ISSUE_URL, REPO_URL, SITE_URL, X_URL } from '../lib/config';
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
  ['/open-files/', 'Open Studio and LDraw files', 'Open BrickLink Studio .io files and LDraw models in your browser, then save LDraw, glTF for Blender, pictures and parts lists.'],
  ['/download/', 'A desktop app', 'For macOS, Windows and Linux, with the parts library inside, so it works offline.'],
];

/** What people ask before they start, answered plainly and linked to the page that says more. */
const FAQ: readonly (readonly [string, Html])[] = [
  [
    'What is BrickBench?',
    html`${DEFINITION}. Build models from over ${thousands(FACTS.allParts)} parts in ${FACTS.colours} colours in your browser or in the desktop app for macOS, Windows and Linux, then make <a href="/features/#instructions">building instructions</a>, <a href="/features/#time-lapse">time-lapse videos</a> and LDraw files.`,
  ],
  [
    'Is BrickBench free?',
    html`Yes. BrickBench is free and open source under the <a href="${LICENCE_URL}">MIT licence</a>. The browser app needs nothing installed and no account, and the <a href="/download/">desktop app</a> is a free download for macOS, Windows and Linux.`,
  ],
  [
    'Can BrickBench open BrickLink Studio files?',
    html`Yes. It opens BrickLink Studio (<code>.io</code>) and LDraw (<code>.ldr</code>, <code>.mpd</code>) files, and saves LDraw files that Studio, LeoCAD and LDView open. It also saves glTF for Blender, pictures, time-lapse videos and parts lists. <a href="/open-files/">How to open a file</a>`,
  ],
  [
    'Does BrickBench run on Linux?',
    html`Yes. It runs in any up-to-date browser that draws 3D (WebGL 2), and the <a href="/download/">desktop app</a> comes as a 64-bit AppImage for Linux.`,
  ],
  [
    'Can BrickBench make building instructions?',
    html`Yes. <strong>File › Building instructions</strong> makes a printable PDF booklet: a cover, the parts list, then one page per step with the new parts outlined. Steps hold 3 to 40 parts, on A4 or US Letter, up to 400 pages. <strong>File › Copy build-along link</strong> shows the same steps in 3D on a phone or tablet. <a href="/features/#instructions">How instructions work</a>`,
  ],
  [
    'Which AI agents can build in BrickBench?',
    html`In the <a href="/download/">desktop app</a>, Claude Code builds with you by default. Other coding agents connect over the Agent Client Protocol, models behind your own API key too, and local models through Ollama or LM Studio. <a href="/agents/">Every agent and setting</a>`,
  ],
  [
    'Does BrickBench have an MCP server?',
    html`Yes. The desktop app runs its own MCP server, so Claude Code or any other MCP client can build in your model while you watch. It offers tools such as <code>find_parts</code>, <code>place_bricks</code>, <code>paint_bricks</code> and <code>look</code>, and no shell or files. One undo takes back a whole request. <a href="/agents/#tools">The tools agents get</a>`,
  ],
  [
    'Which BrickBench is this?',
    html`This is BrickBench, the 3D brick builder at brickbench.app. Other projects share the name: an AI benchmark for agentic brick design and a map editor for LEGO video games. <a href="/features/">What this one does</a>`,
  ],
];

/** The two screenshots' descriptions, said once for the pictures and for the structured data. */
const EDITOR_ALT =
  'The BrickBench editor: the parts panel on the left, a garden cottage on a green baseplate in the middle, and the colours on the right.';
const AGENT_PANEL_ALT =
  'BrickBench with the Agent panel open: Claude Code has put a white picket fence round the cottage’s garden and painted the roof bricks the user selected dark blue.';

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
      <p class="lede">${DEFINITION}. Choose from over ${thousands(FACTS.allParts)} parts in ${FACTS.colours} colours and snap them together stud by stud, then turn your model into building instructions, a time-lapse video or a file for BrickLink Studio.</p>
      <div class="actions">${buildButton(context)}${downloadButton(context)}</div>
      <p class="fine">Nothing to install, and no account needed.</p>
    </div>
    <div class="hero-media">
      ${picture(context, {
        sources: [
          [720, 'media/editor-720.webp'],
          [960, 'media/editor-960.webp'],
          [1600, 'media/editor-1600.webp'],
        ],
        width: 1600,
        height: 1000,
        alt: EDITOR_ALT,
        // it runs on past the page's right edge on wide windows: about half the window
        sizes: '(min-width: 960px) 52vw, calc(100vw - 32px)',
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
        <li>Or a link that shows each step in 3D, on a phone or tablet beside the bricks</li>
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
          [720, 'media/agent-panel-720.webp'],
          [960, 'media/agent-panel-960.webp'],
          [1440, 'media/agent-panel-1440.webp'],
        ],
        width: 1440,
        height: 900,
        alt: AGENT_PANEL_ALT,
        sizes: FIGURE_SIZES,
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

<section class="feature faq" id="faq" aria-labelledby="faq-heading">
  <div class="wrap">
    <div class="section-head">
      <h2 id="faq-heading">Questions, answered.</h2>
      <p class="lede">What people ask before they start. Each answer links to the page that says more.</p>
    </div>
    <div class="rows">
      ${FAQ.map(([question, answer]) => html`<div class="row"><h3>${question}</h3><p>${answer}</p></div>`)}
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

/** What search engines read about BrickBench on the home page. The ids are addresses on the site, so the three can refer to one another. */
const SOFTWARE_ID = `${SITE_URL}/#software`;
const WEBSITE_ID = `${SITE_URL}/#website`;
const ORGANIZATION_ID = `${SITE_URL}/#organization`;
const MAINTAINER_ID = `${SITE_URL}/#maintainer`;
/** "brickbench.app": a second name for Google's site-name system to fall back on. */
const SITE_DOMAIN = new URL(SITE_URL).host;

type JsonLd = Readonly<Record<string, unknown>>;

function screenshot(context: SiteContext, key: string, caption: string, width: number, height: number): JsonLd {
  const src = `${SITE_URL}${context.asset(key)}`;
  return { '@type': 'ImageObject', url: src, contentUrl: src, encodingFormat: 'image/webp', width, height, caption };
}

function softwareNode(context: SiteContext): JsonLd {
  // the latest release, as the page names it; before the first release there is none
  const published = context.downloads?.published;
  const latest = context.downloads
    ? {
        softwareVersion: context.downloads.version,
        releaseNotes: context.downloads.notesUrl,
        ...(published && /^\d{4}-\d{2}-\d{2}/.test(published) ? { dateModified: published.slice(0, 10) } : {}),
      }
    : {};
  return {
    '@type': ['SoftwareApplication', 'WebApplication'],
    '@id': SOFTWARE_ID,
    name: 'BrickBench',
    url: `${SITE_URL}/`,
    description: `${DEFINITION}: build from the LDraw parts library in your browser or on your desktop, then make building instructions, time-lapse videos and LDraw files.`,
    // other projects share the name, so say which BrickBench this is
    disambiguatingDescription: `The free 3D brick builder at ${SITE_DOMAIN}, for the browser and the desktop.`,
    applicationCategory: 'DesignApplication',
    operatingSystem: 'Web browser, macOS, Windows, Linux',
    browserRequirements: 'Requires an up-to-date browser with WebGL 2.',
    softwareRequirements:
      'macOS 13 Ventura or later; Windows 10 or 11, 64-bit; 64-bit Linux with FUSE 2 for the AppImage; graphics that can draw WebGL 2.',
    ...latest,
    downloadUrl: `${SITE_URL}/download/`,
    installUrl: context.appUrl,
    codeRepository: REPO_URL,
    image: `${SITE_URL}/og.jpg`,
    screenshot: [
      screenshot(context, 'media/editor-1600.webp', EDITOR_ALT, 1600, 1000),
      screenshot(context, 'media/agent-panel-1440.webp', AGENT_PANEL_ALT, 1440, 900),
    ],
    featureList: [
      `Build from over ${thousands(FACTS.allParts)} LDraw parts in ${FACTS.colours} colours`,
      'Snap parts sideways, upside down, and with Technic pins and hinges',
      'Make PDF building instructions',
      'Share building steps as a link that shows them in 3D on a phone',
      'Make time-lapse videos',
      'Open BrickLink Studio .io and LDraw files',
      'Desktop app for macOS, Windows and Linux that works offline',
      'Optional AI agents in the desktop app through its MCP server',
    ],
    isAccessibleForFree: true,
    license: 'https://opensource.org/license/MIT',
    offers: { '@type': 'Offer', price: 0, url: `${SITE_URL}/download/`, availability: 'https://schema.org/InStock' },
    sameAs: [REPO_URL, X_URL],
    maintainer: { '@id': MAINTAINER_ID },
    publisher: { '@id': ORGANIZATION_ID },
  };
}

function maintainerNode(): JsonLd {
  return { '@type': 'Person', '@id': MAINTAINER_ID, name: MAINTAINER_NAME, url: MAINTAINER_URL };
}

function webSiteNode(): JsonLd {
  return { '@type': 'WebSite', '@id': WEBSITE_ID, url: `${SITE_URL}/`, name: 'BrickBench', alternateName: SITE_DOMAIN, inLanguage: 'en-GB', publisher: { '@id': ORGANIZATION_ID } };
}

function organizationNode(): JsonLd {
  return {
    '@type': 'Organization',
    '@id': ORGANIZATION_ID,
    name: 'BrickBench',
    alternateName: SITE_DOMAIN,
    // what the footer says of it
    description: ABOUT,
    disambiguatingDescription: `The free 3D brick builder at ${SITE_DOMAIN}, for the browser and the desktop.`,
    url: `${SITE_URL}/`,
    logo: {
      '@type': 'ImageObject',
      url: `${SITE_URL}/apple-touch-icon.png`,
      contentUrl: `${SITE_URL}/apple-touch-icon.png`,
      encodingFormat: 'image/png',
      width: 180,
      height: 180,
    },
    sameAs: [REPO_URL, X_URL],
  };
}

export const homePage: Page = {
  path: '/',
  file: 'index.html',
  title: 'BrickBench: free 3D brick builder for browser and desktop',
  description: `Build 3D brick models in your browser from over ${thousands(FACTS.allParts)} parts, then make building instructions and time-lapse videos. Free, open source, no account needed.`,
  structuredData: (context) => ({
    '@context': 'https://schema.org',
    '@graph': [softwareNode(context), webSiteNode(), organizationNode(), maintainerNode()],
  }),
  body,
};
