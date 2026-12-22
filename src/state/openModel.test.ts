import { describe, expect, it } from 'bun:test';
import { cottageSample } from '../samples/cottage';
import { getPart } from '../core/parts/catalog';
import { contentOf, createOpenModel, isSettled, settleOpenModel, startsAnotherModel } from './openModel';
import { ONLINE_COPY_KEY, readOnlineCopy } from './onlineCopy';
import { createEditorStore } from './store';

const COPY = { id: 'abcdefghjkmnpqrs', revision: 2, owner: 'ownerownerowner1' };

function newStore() {
  let n = 0;
  return createEditorStore({ lookup: getPart, nextId: () => `id${n++}` });
}

describe('the open model', () => {
  it('is settled until it changes, and again once the change is undone', () => {
    const store = newStore();
    const open = createOpenModel();
    const settled = (): boolean => isSettled(open.getState(), contentOf(store.getState(), open.getState().online));
    store.getState().placePayload({ x: 0, y: 0, z: 0 });
    expect(settled()).toBe(false);
    settleOpenModel(store, open);
    expect(settled()).toBe(true);
    store.getState().placePayload({ x: 4, y: 0, z: 0 });
    expect(settled()).toBe(false);
    store.getState().undo();
    expect(settled()).toBe(true);
    store.getState().setName('Mine now');
    expect(settled()).toBe(false);
    settleOpenModel(store, open);
    open.setState({ online: COPY });
    expect(settled()).toBe(false);
  });

  it('is settled while nothing is built, unless it is a saved model that had bricks', () => {
    const store = newStore();
    const open = createOpenModel();
    const settled = (): boolean => isSettled(open.getState(), contentOf(store.getState(), open.getState().online));
    expect(settled()).toBe(true);
    store.getState().setName('Nothing yet');
    expect(settled()).toBe(true);
    store.getState().placePayload({ x: 0, y: 0, z: 0 });
    settleOpenModel(store, open);
    open.setState({ follows: { page: 'now', count: 1 } });
    store.getState().undo();
    expect(settled()).toBe(false);
  });

  it('changes when a model is opened or started, not as it is built, undone and redone', () => {
    const store = newStore();
    const others: boolean[] = [];
    store.subscribe((state, previous) => others.push(startsAnotherModel(state.history, previous.history)));
    store.getState().placePayload({ x: 0, y: 0, z: 0 });
    store.getState().undo();
    store.getState().redo();
    store.getState().setName('Renamed');
    expect(others).not.toContain(true);
    store.getState().loadDocument(cottageSample(() => crypto.randomUUID()));
    expect(others.at(-1)).toBe(true);
    store.getState().newModel();
    expect(others.at(-1)).toBe(true);
    // even from one empty model to the next
    store.getState().newModel();
    expect(others.at(-1)).toBe(true);
  });
});

describe('the online copy kept before there were several saved models', () => {
  const kept = (text: string | null) => readOnlineCopy({ getItem: (key) => (key === ONLINE_COPY_KEY ? text : null) });

  it('is read back, and anything damaged counts as none', () => {
    expect(kept(JSON.stringify(COPY))).toEqual(COPY);
    for (const damaged of [null, '{', '"text"', '{"id":"a","owner":"b","revision":0}', '{"id":"a","owner":"b"}']) expect(kept(damaged)).toBeNull();
  });

  it('counts as none where storage is blocked', () => {
    const blocked = {
      getItem: () => {
        throw new Error('blocked');
      },
    };
    expect(readOnlineCopy(blocked)).toBeNull();
  });
});
