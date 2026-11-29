import type { BrowserWindowConstructorOptions } from 'electron';

/** The top bar's height in the page (--topbar-h in src/app/styles/tokens.css). */
const TOP_BAR_HEIGHT = 52;
/** How tall the Mac's window buttons are. */
const BUTTON_HEIGHT = 14;
/** As far from the window's left edge as from its top, for the buttons. */
const BUTTON_INSET = (TOP_BAR_HEIGHT - BUTTON_HEIGHT) / 2;

/**
 * The window's frame. On a Mac, the page's top bar is the title bar: the
 * window's buttons sit in its left end, in the middle of its height, and the
 * page hears where they are through the Window Controls Overlay (see
 * src/desktop/titleBar.ts), so it can leave room for them and move the
 * window when its top bar is dragged. Windows and Linux keep the system's
 * own title bar.
 */
export function windowFrame(platform: NodeJS.Platform): Pick<BrowserWindowConstructorOptions, 'titleBarStyle' | 'titleBarOverlay' | 'trafficLightPosition'> {
  if (platform !== 'darwin') return {};
  return { titleBarStyle: 'hidden', titleBarOverlay: true, trafficLightPosition: { x: BUTTON_INSET, y: BUTTON_INSET } };
}
