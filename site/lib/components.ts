/** Pieces the pages share: buttons, pictures, code with a copy button, the brand mark. */
import { INSTALLERS_SIGNED } from './config';
import { html, raw, type Fragment, type Html } from './html';
import type { DownloadFile, Downloads, Platform } from './release';

/** What every page is rendered with. */
export interface SiteContext {
  /** The hashed address of a file under site/, such as "media/editor-1600.webp". */
  readonly asset: (key: string) => string;
  /** The browser app's address. */
  readonly appUrl: string;
  /** The latest release's installers, or null before the first release. */
  readonly downloads: Downloads | null;
}

/** The BrickBench mark: a small isometric brick, as in the app's top bar. */
export function brandMark(className = 'brand-mark'): Html {
  return html`<svg class="${className}" viewBox="0 0 32 32" aria-hidden="true" focusable="false">${raw(
    '<path d="M16 7 28 13 16 19 4 13Z" fill="currentColor" opacity="0.42"/>' +
      '<path d="M4 13 16 19v8.5L4 21.5Z" fill="currentColor" opacity="0.78"/>' +
      '<path d="M28 13 16 19v8.5l12-6Z" fill="currentColor"/>' +
      '<path d="M10 10.6v-2a3 1.5 0 0 0 6 0v2a3 1.5 0 0 1-6 0Z" fill="currentColor"/>' +
      '<ellipse cx="13" cy="8.6" rx="3" ry="1.5" fill="currentColor" opacity="0.42"/>' +
      '<path d="M16 13.6v-2a3 1.5 0 0 0 6 0v2a3 1.5 0 0 1-6 0Z" fill="currentColor"/>' +
      '<ellipse cx="19" cy="11.6" rx="3" ry="1.5" fill="currentColor" opacity="0.42"/>',
  )}</svg>`;
}

const ICONS = {
  download: '<path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 19h14"/>',
  browser: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M3.5 9h17M7 7h.01M9.5 7h.01"/>',
  github:
    '<path d="M9 19c-4.3 1.4-4.3-2.5-6-3m12 5v-3.5c0-1 .1-1.4-.5-2 2.8-.3 5.5-1.4 5.5-6a4.6 4.6 0 0 0-1.3-3.2 4.2 4.2 0 0 0-.1-3.2s-1.1-.3-3.5 1.3a12.3 12.3 0 0 0-6.2 0C6.5 2.8 5.4 3.1 5.4 3.1a4.2 4.2 0 0 0-.1 3.2A4.6 4.6 0 0 0 4 9.5c0 4.6 2.7 5.7 5.5 6-.6.6-.6 1.2-.5 2V21"/>',
  copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5"/>',
} as const;

export type IconName = keyof typeof ICONS;

export function icon(name: IconName): Html {
  return html`<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${raw(ICONS[name])}</svg>`;
}

export type ButtonKind = 'primary' | 'secondary' | 'ghost';

export function button(href: string, label: Fragment, kind: ButtonKind = 'primary', leading?: IconName): Html {
  return html`<a class="button button-${kind}" href="${href}">${leading ? icon(leading) : ''}<span>${label}</span></a>`;
}

/** The main way into the app, named the same everywhere it appears. */
export function buildButton(context: SiteContext, kind: ButtonKind = 'primary'): Html {
  return button(context.appUrl, 'Build in your browser', kind, 'browser');
}

const PLATFORM_NAMES: Readonly<Record<Platform, string>> = { mac: 'Mac', windows: 'Windows', linux: 'Linux' };

/**
 * The installer a platform's download button can start by itself: the one for
 * every processor, or the platform's only one. When each processor has its own
 * (Macs in 0.1.0, with Apple silicon and Intel builds), there is none: a
 * browser can't reliably tell the processors apart, so the button leads to the
 * list of installers, which says how to tell. Nor is there one while the
 * installers are unsigned (#13): each then needs steps to open it the first
 * time, and the list is where they are.
 */
export function directFile(files: readonly DownloadFile[], platform: Platform, signed: boolean = INSTALLERS_SIGNED): DownloadFile | undefined {
  if (!signed) return undefined;
  const own = files.filter((file) => file.platform === platform);
  return own.find((file) => file.arch === 'universal') ?? (own.length === 1 ? own[0] : undefined);
}

/** The download button's label until the script names the visitor's system, and the longest it can be. */
const DOWNLOAD_LABEL = 'Download the desktop app';

/**
 * The desktop app's download button. Before the first release it leads to the
 * download page; after it, the page's script points it at the visitor's own
 * system's installer (data-url-windows and so on) where there is one to start
 * (directFile), and otherwise, or without the script, it leads to the list of
 * installers.
 */
export function downloadButton(context: SiteContext, kind: ButtonKind = 'secondary', signed: boolean = INSTALLERS_SIGNED): Html {
  if (!context.downloads) return button('/download/', 'Get the desktop app', kind, 'download');
  const { files } = context.downloads;
  const targets = (['mac', 'windows', 'linux'] as const).flatMap((platform) => {
    const file = directFile(files, platform, signed);
    return file ? [html` data-url-${platform}="${file.url}" data-label-${platform}="Download for ${PLATFORM_NAMES[platform]}"`] : [];
  });
  // nothing for the script to change: a plain link to the list, named once
  if (targets.length === 0) return button('/download/#installers', DOWNLOAD_LABEL, kind, 'download');
  // the label the script picks (data-label) is shorter than this one, which stays behind it, unseen, to keep the
  // button's width: a narrower button could pull the next one up beside it and move everything below
  return html`<a class="button button-${kind}" href="/download/#installers" data-download${targets}>${icon('download')}<span class="label-stack"><span data-label>${DOWNLOAD_LABEL}</span><span class="label-sizer" aria-hidden="true">${DOWNLOAD_LABEL}</span></span></a>`;
}

export interface Picture {
  /** Asset keys by width, smallest first, such as [[960, "media/editor-960.webp"], [1600, …]]. */
  readonly sources: readonly (readonly [number, string])[];
  readonly width: number;
  readonly height: number;
  readonly alt: string;
  readonly sizes: string;
  readonly className?: string;
  /** The picture the page opens on: loaded first rather than when scrolled to. */
  readonly eager?: boolean;
}

/**
 * How wide a picture beside a feature's text is drawn, for srcset to pick from:
 * the page less its margins on phones, about half the window from 960px, and
 * 660px at most (measured at widths from 360 to 1920).
 */
export const FIGURE_SIZES = '(min-width: 1280px) 660px, (min-width: 960px) 51vw, calc(100vw - 32px)';

export function picture(context: SiteContext, image: Picture): Html {
  const largest = image.sources[image.sources.length - 1];
  if (!largest) throw new Error(`A picture needs a source: ${image.alt}`);
  const srcset = image.sources.map(([width, key]) => `${context.asset(key)} ${width}w`).join(', ');
  const loading = image.eager ? html` fetchpriority="high"` : html` loading="lazy"`;
  return html`<img${image.className ? html` class="${image.className}"` : ''} src="${context.asset(largest[1])}" srcset="${srcset}" sizes="${image.sizes}" width="${image.width}" height="${image.height}" alt="${image.alt}" decoding="async"${loading}>`;
}

/** A command to copy, with a button the page's script shows (it stays hidden without the script). */
export function codeBlock(id: string, code: string, label: string): Html {
  return html`<div class="code-block"><pre aria-label="${label}"><code id="${id}">${code}</code></pre><button type="button" class="copy-button" data-copy="${id}" hidden>${icon('copy')}<span>Copy</span></button></div>`;
}

/** The sub-navigation of a long page: links to its sections. */
export function sectionNav(label: string, links: readonly (readonly [string, string])[]): Html {
  return html`<nav class="section-nav" aria-label="${label}"><div class="wrap"><ul>${links.map(([id, text]) => html`<li><a href="#${id}">${text}</a></li>`)}</ul></div></nav>`;
}
