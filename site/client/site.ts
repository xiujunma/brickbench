/**
 * The website's only script, and everything works without it: it points the
 * download button at the visitor's own system's installer, shows copy buttons
 * on commands, and plays the time-lapse while it is in view. It also shows the
 * cookie banner, and on brickbench.app starts Google Analytics once the visitor
 * accepts it (consent.ts).
 */
import { askAboutAnalytics } from './consent';

type Platform = 'mac' | 'windows' | 'linux';

/** The visitor's system, as far as the browser says: null for phones, tablets and anything unclear. */
export function platformOf(description: string): Platform | null {
  const text = description.toLowerCase();
  if (/android|iphone|ipad|ipod/.test(text)) return null;
  if (text.includes('mac')) return 'mac';
  if (text.includes('win')) return 'windows';
  if (text.includes('linux') || text.includes('x11')) return 'linux';
  return null;
}

function visitorPlatform(): Platform | null {
  const nav = navigator as Navigator & { readonly userAgentData?: { readonly platform?: string; readonly mobile?: boolean } };
  if (nav.userAgentData?.mobile === true) return null;
  return platformOf(`${nav.userAgentData?.platform ?? ''} ${navigator.platform} ${navigator.userAgent}`);
}

function pointDownloadButtons(): void {
  const platform = visitorPlatform();
  if (!platform) return;
  for (const link of document.querySelectorAll<HTMLAnchorElement>('a[data-download]')) {
    const url = link.getAttribute(`data-url-${platform}`);
    const label = link.getAttribute(`data-label-${platform}`);
    const text = link.querySelector('[data-label]');
    if (!url || !label || !text) continue;
    link.href = url;
    text.textContent = label;
  }
}

function showCopyButtons(): void {
  for (const button of document.querySelectorAll<HTMLButtonElement>('button[data-copy]')) {
    const source = document.getElementById(button.dataset['copy'] ?? '');
    const label = button.querySelector('span');
    if (!source || !label || !navigator.clipboard) continue;
    button.hidden = false;
    button.addEventListener('click', () => {
      navigator.clipboard.writeText(source.textContent ?? '').then(
        () => {
          label.textContent = 'Copied';
        },
        () => {
          label.textContent = 'Select the text to copy it';
        },
      );
      window.setTimeout(() => {
        label.textContent = 'Copy';
      }, 2500);
    });
  }
}

/** Plays a video while it is in view, until the visitor pauses it themselves; never for visitors who prefer less motion. */
function playVideosInView(): void {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;
  for (const video of document.querySelectorAll<HTMLVideoElement>('video[data-autoplay]')) {
    let pausedByPage = false;
    let pausedByVisitor = false;
    video.addEventListener('pause', () => {
      if (!pausedByPage) pausedByVisitor = true;
      pausedByPage = false;
    });
    video.addEventListener('play', () => {
      pausedByVisitor = false;
    });
    new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        if (entry.isIntersecting && video.paused && !pausedByVisitor) {
          // a browser may refuse to start it; the controls are there to start it by hand
          video.play().catch(() => undefined);
        } else if (!entry.isIntersecting && !video.paused) {
          pausedByPage = true;
          video.pause();
        }
      },
      { threshold: 0.4 },
    ).observe(video);
  }
}

if (typeof document !== 'undefined') {
  pointDownloadButtons();
  showCopyButtons();
  playVideosInView();
  askAboutAnalytics(window);
}
