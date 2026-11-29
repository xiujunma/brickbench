import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { windowFrame } from './windowFrame';

/** How tall the Mac's window buttons are. */
const MAC_BUTTON_HEIGHT = 14;

describe('windowFrame', () => {
  it('puts the window buttons in the page on a Mac, as far in from the left as from the top', () => {
    const frame = windowFrame('darwin');
    expect(frame).toMatchObject({ titleBarStyle: 'hidden', titleBarOverlay: true });
    expect(frame.trafficLightPosition?.x).toBe(frame.trafficLightPosition?.y);
  });

  it('puts them in the middle of the top bar’s height, as the page’s styles set it', () => {
    const tokens = readFileSync(join(import.meta.dir, '..', 'src', 'app', 'styles', 'tokens.css'), 'utf8');
    const topBar = Number(/--topbar-h:\s*(\d+)px/.exec(tokens)?.[1]);
    expect(topBar).toBeGreaterThan(0);
    expect(windowFrame('darwin').trafficLightPosition?.y).toBe((topBar - MAC_BUTTON_HEIGHT) / 2);
  });

  it('keeps the system’s own title bar on Windows and Linux', () => {
    expect(windowFrame('win32')).toEqual({});
    expect(windowFrame('linux')).toEqual({});
  });
});
