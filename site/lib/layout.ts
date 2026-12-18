/** The frame every page shares: the document head, the header and the footer. */
import { brandMark, buildButton, icon, type SiteContext } from './components';
import { ABOUT, doc, ISSUES_URL, LICENCE_URL, MAINTAINER_NAME, MAINTAINER_URL, PATTERNS_URL, readme, REPO_URL, SITE_URL, X_URL } from './config';
import { html, raw, type Html } from './html';

export type NavKey = 'features' | 'agents' | 'download';

export interface Page {
  /** The address, such as "/features/". */
  readonly path: string;
  /** The file it is written to, such as "features/index.html". */
  readonly file: string;
  /** The document title, also used when the page is shared. */
  readonly title: string;
  readonly description: string;
  readonly nav?: NavKey;
  /** Left out of the sitemap and of search engines, as the "not found" page is. */
  readonly hidden?: boolean;
  /** Structured data for search engines, if any. */
  readonly structuredData?: (context: SiteContext) => Readonly<Record<string, unknown>>;
  readonly body: (context: SiteContext) => Html;
}

export interface Shell {
  readonly stylesheet: string;
  readonly script: string;
}

const NAV: readonly (readonly [NavKey, string, string])[] = [
  ['features', '/features/', 'Features'],
  ['agents', '/agents/', 'AI agents'],
  ['download', '/download/', 'Download'],
];

/** BrickBench in two colours; the second half is coloured, not stressed, so it is no <em>. */
function wordmark(): Html {
  return html`<span class="wordmark">Brick<span class="wordmark-bench">Bench</span></span>`;
}

function header(page: Page, context: SiteContext): Html {
  const links = NAV.map(
    ([key, href, label]) => html`<li><a href="${href}"${page.nav === key ? html` aria-current="page"` : ''}>${label}</a></li>`,
  );
  return html`<header class="site-header">
  <div class="wrap header-row">
    <a class="brand" href="/"${page.path === '/' ? html` aria-current="page"` : ''}>${brandMark()}${wordmark()}</a>
    <nav class="site-nav" aria-label="Site">
      <ul>${links}<li><a href="${REPO_URL}">${icon('github')}<span>GitHub</span></a></li></ul>
    </nav>
    <div class="header-action">${buildButton(context)}</div>
  </div>
</header>`;
}

/**
 * The cookie banner, which the page's script shows until the visitor accepts or
 * rejects analytics cookies (client/consent.ts). The two answers look alike, so
 * rejecting is as easy as accepting. It waits in a template at the end of the
 * page, so that what reads the page without its script (a search engine's
 * summary, an AI tool) starts with the page's own words; the script puts it
 * first after the skip link, where keyboards and screen readers reach it early,
 * though it shows at the foot of the window. Search engines that run the script
 * see it first too, so data-nosnippet keeps it out of their summaries.
 *
 * On a phone or in a short window it says less, to cover less of the page:
 * the CSS hides consent-detail, and the heading and consent-long show to
 * screen readers only. Each button then shows its first word, which starts
 * its name, as voice control needs.
 */
function consentTemplate(): Html {
  return html`<template id="consent-template"><section class="consent" id="consent" aria-labelledby="consent-title" tabindex="-1" data-nosnippet hidden>
  <h2 id="consent-title">Cookies on brickbench.app</h2>
  <p>May brickbench.app use cookies to count your visit with Google Analytics?<span class="consent-detail"> It sets two, and tells Google which pages you open.</span> More on <a href="/privacy/#site">the privacy page</a>.</p>
  <div class="consent-actions">
    <button type="button" class="button button-secondary" data-consent="granted"><span>Accept<span class="consent-long"> analytics cookies</span></span></button>
    <button type="button" class="button button-secondary" data-consent="denied"><span>Reject<span class="consent-long"> analytics cookies</span></span></button>
  </div>
</section></template>`;
}

function footer(context: SiteContext): Html {
  const column = (title: string, links: readonly (readonly [string, string])[], more: Html | '' = ''): Html =>
    html`<div class="footer-column"><h2>${title}</h2><ul>${links.map(([href, label]) => html`<li><a href="${href}">${label}</a></li>`)}${more}</ul></div>`;
  // brings the cookie banner back; the script shows it, since nothing is asked without the script
  const cookieSettings = html`<li><button type="button" class="footer-button" data-consent-open hidden>Cookie settings</button></li>`;
  return html`<footer class="site-footer">
  <div class="wrap">
    <div class="footer-grid">
      <div class="footer-about">
        <a class="brand" href="/">${brandMark()}${wordmark()}</a>
        <p>${ABOUT}</p>
        <p>BrickBench is built in the open by <a href="${MAINTAINER_URL}">${MAINTAINER_NAME.replaceAll(' ', '\u00a0')}</a>. Source, issues and releases are on <a href="${REPO_URL}">GitHub</a>.</p>
      </div>
      ${column('BrickBench', [
        [context.appUrl, 'Build in your browser'],
        ['/features/', 'Features'],
        ['/open-files/', 'Open Studio files'],
        ['/agents/', 'AI agents'],
        ['/download/', 'Download'],
      ])}
      ${column('Learn', [
        ['/#faq', 'Questions and answers'],
        [readme('getting-started'), 'Run it from source'],
        [doc('controls.md'), 'Mouse and keys'],
        [PATTERNS_URL, 'Part patterns'],
        [doc('agents.md'), 'Agent set-up in detail'],
      ])}
      ${column('Project', [
        [REPO_URL, 'Source on GitHub'],
        [X_URL, 'Follow on X'],
        [ISSUES_URL, 'Report a problem'],
        [LICENCE_URL, 'MIT licence'],
        ['/privacy/', 'Privacy'],
      ], cookieSettings)}
    </div>
    <p class="footer-legal">LEGO® is a trademark of the LEGO Group, which does not sponsor, authorise or endorse this site. LDraw™ is a trademark of the Estate of James Jessiman; BrickBench’s library parts come from the <a href="https://www.ldraw.org">LDraw</a> Parts Library, made by its contributors and shared under <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a> (older parts <a href="https://creativecommons.org/licenses/by/2.0/">CC BY 2.0</a>). Other names are trademarks of their owners.</p>
  </div>
</footer>`;
}

/** Writes JSON for a script element, so that no "</script>" in it can end the element early. */
function jsonForScript(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

/** The whole HTML document for a page. */
export function documentFor(page: Page, context: SiteContext, shell: Shell): string {
  const canonical = `${SITE_URL}${page.path}`;
  const structured = page.structuredData?.(context);
  const image = `${SITE_URL}/og.jpg`;
  const imageAlt = 'BrickBench: a garden cottage built from bricks in the BrickBench editor';
  const document = html`<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${page.title}</title>
<meta name="description" content="${page.description}">
${page.hidden ? html`<meta name="robots" content="noindex">` : html`<link rel="canonical" href="${canonical}">`}
<meta name="theme-color" content="#f1ede5">
<meta property="og:type" content="website">
<meta property="og:site_name" content="BrickBench">
<meta property="og:locale" content="en_GB">
<meta property="og:title" content="${page.title}">
<meta property="og:description" content="${page.description}">
<meta property="og:url" content="${canonical}">
<meta property="og:image" content="${image}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${imageAlt}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${page.title}">
<meta name="twitter:description" content="${page.description}">
<meta name="twitter:image" content="${image}">
<meta name="twitter:image:alt" content="${imageAlt}">
<link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preload" href="${context.asset('fonts/bricolage-grotesque.woff2')}" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${shell.stylesheet}">
<script type="module" src="${shell.script}"></script>
${structured ? html`<script type="application/ld+json">${raw(jsonForScript(structured))}</script>` : ''}
</head>
<body>
<a class="skip-link" href="#main">Skip to the content</a>
${header(page, context)}
<main id="main">
${page.body(context)}
</main>
${footer(context)}
${consentTemplate()}
</body>
</html>
`;
  return document.value;
}
