import { describe, expect, it } from 'bun:test';
import { followTitleBar, TITLE_BAR_ATTRIBUTE, windowControlsOverlay, type TitleBarOverlay } from './titleBar';

/** A stand-in for navigator.windowControlsOverlay: the window's buttons over the page, or not (in full screen). */
class FakeOverlay extends EventTarget implements TitleBarOverlay {
  constructor(public visible: boolean) {
    super();
  }

  change(visible: boolean): void {
    this.visible = visible;
    this.dispatchEvent(new Event('geometrychange'));
  }
}

/** A stand-in for the page's root element: the attributes it has. */
function fakeRoot() {
  const attributes = new Set<string>();
  return {
    attributes,
    toggleAttribute: (name: string, force: boolean): boolean => {
      if (force) attributes.add(name);
      else attributes.delete(name);
      return force;
    },
  };
}

describe('followTitleBar', () => {
  it('marks the page while the window’s buttons are over it, and not in full screen, which hides them', () => {
    const overlay = new FakeOverlay(true);
    const root = fakeRoot();
    followTitleBar(overlay, root);
    expect(root.attributes.has(TITLE_BAR_ATTRIBUTE)).toBe(true);

    overlay.change(false);
    expect(root.attributes.has(TITLE_BAR_ATTRIBUTE)).toBe(false);
    overlay.change(true);
    expect(root.attributes.has(TITLE_BAR_ATTRIBUTE)).toBe(true);
  });

  it('leaves a page with no buttons over it as it is: in a browser, or in a window with the system’s title bar', () => {
    const hidden = new FakeOverlay(false);
    const root = fakeRoot();
    followTitleBar(hidden, root);
    expect(root.attributes.has(TITLE_BAR_ATTRIBUTE)).toBe(false);

    const without = fakeRoot();
    followTitleBar(undefined, without)();
    expect(without.attributes.size).toBe(0);
  });

  it('stops following when told to', () => {
    const overlay = new FakeOverlay(true);
    const root = fakeRoot();
    const stop = followTitleBar(overlay, root);
    stop();
    overlay.change(false);
    expect(root.attributes.has(TITLE_BAR_ATTRIBUTE)).toBe(true);
  });
});

describe('windowControlsOverlay', () => {
  it('is the page’s own overlay where there is one, and nothing where there is none, as here', () => {
    expect(windowControlsOverlay()).toBeUndefined();
    const overlay = new FakeOverlay(true);
    Object.defineProperty(navigator, 'windowControlsOverlay', { value: overlay, configurable: true });
    try {
      expect(windowControlsOverlay()).toBe(overlay);
    } finally {
      Reflect.deleteProperty(navigator, 'windowControlsOverlay');
    }
  });
});
