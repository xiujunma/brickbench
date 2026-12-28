import { describe, expect, it } from 'bun:test';
import { getPart } from '../core/parts/catalog';
import { cottageSample } from '../samples/cottage';
import { closeStartScreen, createStartScreen, showAfterLink, showStartScreen, whileOpening } from './startScreen';
import { createEditorStore } from './store';

function newEditor() {
  let n = 0;
  return createEditorStore({ lookup: getPart, nextId: () => `id${n++}` });
}

function asking() {
  const editor = newEditor();
  const screen = createStartScreen();
  showStartScreen(editor, screen);
  return { editor, screen, isOpen: () => screen.getState().open };
}

describe('the start screen', () => {
  it('asks over the empty baseplate until something is built, and does not come back when that is undone', () => {
    const { editor, isOpen } = asking();
    expect(isOpen()).toBe(true);
    editor.getState().placePayload({ x: 0, y: 0, z: 0 });
    expect(isOpen()).toBe(false);
    editor.getState().undo();
    expect(editor.getState().history.present.bricks.size).toBe(0);
    expect(isOpen()).toBe(false);
  });

  it('goes when a model is opened, or a new one started', () => {
    const opened = asking();
    opened.editor.getState().loadDocument(cottageSample(() => crypto.randomUUID()));
    expect(opened.isOpen()).toBe(false);

    const started = asking();
    started.editor.getState().newModel();
    expect(started.isOpen()).toBe(false);
  });

  it.each([
    ['another part', (editor: ReturnType<typeof newEditor>) => editor.getState().setActivePart('plate-2x2')],
    ['another colour', (editor: ReturnType<typeof newEditor>) => editor.getState().setActiveColor(1)],
    ['another way round', (editor: ReturnType<typeof newEditor>) => editor.getState().rotateBuild(1)],
    ['another tool', (editor: ReturnType<typeof newEditor>) => editor.getState().setTool('select')],
    ['another baseplate', (editor: ReturnType<typeof newEditor>) => editor.getState().setBaseplate(16, 1)],
    ['a name for the model', (editor: ReturnType<typeof newEditor>) => editor.getState().setName('Castle')],
  ])('goes once someone begins without it, by choosing %s', (_, begin) => {
    const { editor, isOpen } = asking();
    begin(editor);
    expect(isOpen()).toBe(false);
  });

  it('stays while they look about: the cursor on the baseplate, a message, a dialog', () => {
    const { editor, isOpen } = asking();
    const state = editor.getState();
    state.setCursor({ x: 1, y: 0, z: 1 });
    state.setPlacementValid(true);
    state.toast('Hello');
    state.openDialog('help');
    state.closeDialog('help');
    state.markSaved(1);
    expect(isOpen()).toBe(true);
  });

  it('does not ask over a model', () => {
    const editor = newEditor();
    const screen = createStartScreen();
    editor.getState().placePayload({ x: 0, y: 0, z: 0 });
    showStartScreen(editor, screen);
    expect(screen.getState().open).toBe(false);
  });

  it('closes when told to, with the model as it was', () => {
    const { editor, screen, isOpen } = asking();
    const before = editor.getState();
    closeStartScreen(screen);
    expect(isOpen()).toBe(false);
    expect(editor.getState()).toBe(before);
  });

  it('asks after a link that opened nothing, even one that failed', async () => {
    const editor = newEditor();
    const screen = createStartScreen();
    let finish: () => void = () => undefined;
    const shown = showAfterLink(new Promise<void>((resolve) => (finish = resolve)), editor, screen);
    editor.getState().toast('That link is cut short.', 'error');
    expect(screen.getState().open).toBe(false);
    finish();
    await shown;
    expect(screen.getState().open).toBe(true);

    const other = createStartScreen();
    await expect(showAfterLink(Promise.reject(new Error('offline')), editor, other)).rejects.toThrow('offline');
    expect(other.getState().open).toBe(true);
  });

  it.each([
    ['the link opened a model', (editor: ReturnType<typeof newEditor>) => editor.getState().loadDocument(cottageSample(() => crypto.randomUUID()))],
    ['they picked a part meanwhile', (editor: ReturnType<typeof newEditor>) => editor.getState().setActivePart('plate-2x2')],
    [
      'they built meanwhile, and undid it',
      (editor: ReturnType<typeof newEditor>) => {
        editor.getState().placePayload({ x: 0, y: 0, z: 0 });
        editor.getState().undo();
      },
    ],
  ])('does not ask after a link when %s', async (_, meanwhile) => {
    const editor = newEditor();
    const screen = createStartScreen();
    let finish: () => void = () => undefined;
    const shown = showAfterLink(new Promise<void>((resolve) => (finish = resolve)), editor, screen);
    meanwhile(editor);
    finish();
    await shown;
    expect(screen.getState().open).toBe(false);
  });

  it('says which file is being opened, until that is done', async () => {
    const { screen } = asking();
    let finish: (value: string) => void = () => undefined;
    const opened = whileOpening('whale.io', () => new Promise<string>((resolve) => (finish = resolve)), screen);
    expect(screen.getState()).toEqual({ open: true, opening: ['whale.io'] });
    finish('done');
    expect(await opened).toBe('done');
    expect(screen.getState()).toEqual({ open: true, opening: [] });
  });

  it.each([
    ['whale.io', 'wall.ldr'],
    ['wall.ldr', 'whale.io'],
  ])('with two files being opened, goes on saying so when %s fails', async (failing, other) => {
    const { screen } = asking();
    const fail: Record<string, (error: Error) => void> = {};
    const opened = Object.fromEntries(
      ['whale.io', 'wall.ldr'].map((name) => [name, whileOpening(name, () => new Promise<never>((_, reject) => (fail[name] = reject)), screen)]),
    );
    expect(screen.getState().opening).toEqual(['whale.io', 'wall.ldr']);
    fail[failing]?.(new Error('unreadable'));
    await expect(opened[failing]).rejects.toThrow('unreadable');
    expect(screen.getState().opening).toEqual([other]);
  });

  it('goes on saying so for a file dropped twice until both are open', async () => {
    const { screen } = asking();
    let finish: () => void = () => undefined;
    const first = whileOpening('whale.io', () => new Promise<void>((resolve) => (finish = resolve)), screen);
    void whileOpening('whale.io', () => new Promise<never>(() => undefined), screen);
    finish();
    await first;
    expect(screen.getState().opening).toEqual(['whale.io']);
  });

  it('asks again when a file could not be opened', async () => {
    const { screen } = asking();
    const failed = whileOpening('whale.io', () => Promise.reject(new Error('unreadable')), screen);
    await expect(failed).rejects.toThrow('unreadable');
    expect(screen.getState()).toEqual({ open: true, opening: [] });
  });
});
