import { createStore, type StoreApi } from 'zustand/vanilla';
import { DEFAULT_COLOR_ID, getColor } from '../core/colors';
import type { Vec3 } from '../core/grid';
import { compose, quarterTurn } from '../core/orientation';
import { createHistory, pushHistory, redo, squashSince, undo } from '../core/history';
import { clampRef } from '../core/instructions/plan';
import { DEFAULT_STEP_OPTIONS } from '../core/instructions/steps';
import { DEFAULT_SCENE } from '../core/io/modelFile';
import { holdOf } from '../core/model/connections';
import { rotateGroup, turnBricksAbout } from '../core/model/geometry';
import type { IdFactory } from '../core/model/ids';
import { addBricks, emptyModel, recolorBricks, removeBricks, replaceBricks } from '../core/model/model';
import type { Model } from '../core/model/types';
import { DEFAULT_PART_ID } from '../core/parts/catalog';
import type { PartLookup } from '../core/parts/types';
import type { ConnectTurn } from '../core/placement/connect';
import { materialize, payloadFromBricks, payloadFromPart, rotatePayload, type Payload } from '../core/placement/payload';
import { bricksFit, heldAs, selectedBricks } from './selectors';
import { planContext, resolvedPlan, selectionOnShow } from './stepEditor';
import type { DialogId, EditorData, EditorState, SelectMode, ToastTone } from './types';

/** How far R swings parts on a hinge, pin or axle: 15°, so quarter turns and eighths come round. */
const JOINT_STEP = Math.PI / 12;

export const DEFAULT_NAME = 'Untitled model';
const MAX_NAME_LENGTH = 120;
const MAX_TOASTS = 4;
const EMPTY_SELECTION: ReadonlySet<string> = new Set();

/** The report on an opened file is about the model it opened: another model closes it. */
function closeImportReport(dialog: DialogId | null): DialogId | null {
  return dialog === 'import-report' ? null : dialog;
}

/** A part held where it plugs in as it fits best, by whichever of its connections, a stud into a hole. */
const STRAIGHT: ConnectTurn = { spin: 0, flipped: false };

export interface StoreDeps {
  readonly lookup: PartLookup;
  readonly nextId: IdFactory;
}

export function initialData(): EditorData {
  return {
    name: DEFAULT_NAME,
    settings: DEFAULT_SCENE,
    history: createHistory(emptyModel()),
    selection: EMPTY_SELECTION,
    tool: 'build',
    activePartId: DEFAULT_PART_ID,
    activeColorId: DEFAULT_COLOR_ID,
    buildRotation: 0,
    buildVia: null,
    buildDepth: 0,
    buildLean: 0,
    buildSide: 0,
    clipboard: null,
    pastePayload: null,
    pasteTurn: STRAIGHT,
    cursor: null,
    hoverBrickId: null,
    placementValid: null,
    plugChoice: null,
    depthChoice: null,
    leanChoice: null,
    sideChoice: null,
    toasts: [],
    dialog: null,
    lastSavedAt: null,
    stepEditor: null,
  };
}

function sameSet(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  if (a.size !== b.size) return false;
  for (const id of a) if (!b.has(id)) return false;
  return true;
}

/** Drops selected ids that no longer exist in the model. */
function pruneSelection(selection: ReadonlySet<string>, model: Model): ReadonlySet<string> {
  const kept = [...selection].filter((id) => model.bricks.has(id));
  if (kept.length === selection.size) return selection;
  return kept.length === 0 ? EMPTY_SELECTION : new Set(kept);
}

function applySelection(current: ReadonlySet<string>, ids: readonly string[], mode: SelectMode): ReadonlySet<string> {
  if (mode === 'replace') return new Set(ids);
  const next = new Set(current);
  for (const id of ids) {
    if (mode === 'toggle' && next.has(id)) next.delete(id);
    else next.add(id);
  }
  return next;
}

function sameVec(a: Vec3 | null, b: Vec3 | null): boolean {
  return a === b || (a !== null && b !== null && a.x === b.x && a.y === b.y && a.z === b.z);
}

export function createEditorStore(deps: StoreDeps, initial: Partial<EditorData> = {}): StoreApi<EditorState> {
  const { lookup, nextId } = deps;
  let toastCounter = 0;

  return createStore<EditorState>()((set, get) => {
    const model = (): Model => get().history.present;

    /** Records a new model snapshot (if it changed) together with any other state. */
    const commit = (next: Model, extra: Partial<EditorData> = {}): void => {
      const state = get();
      const changed = next !== state.history.present;
      if (!changed && Object.keys(extra).length === 0) return;
      const selection = pruneSelection(extra.selection ?? state.selection, next);
      set({
        ...extra,
        ...(changed ? { history: pushHistory(state.history, next) } : {}),
        selection,
      });
    };

    const toast = (message: string, tone: ToastTone = 'info'): void => {
      toastCounter += 1;
      const entry = { id: toastCounter, message, tone };
      set((s) => ({ toasts: [...s.toasts, entry].slice(-MAX_TOASTS) }));
    };

    const buildPayload = (): Payload | null => {
      const state = get();
      if (state.pastePayload) return state.pastePayload;
      const part = lookup(state.activePartId);
      return part ? payloadFromPart(part, state.activeColorId, state.buildRotation) : null;
    };

    return {
      ...initialData(),
      ...initial,

      setTool: (tool) =>
        set((s) =>
          s.tool === tool
            ? s
            : {
                tool,
                pastePayload: tool === 'build' ? s.pastePayload : null,
                hoverBrickId: null,
                placementValid: null,
                // the step editor works with the selection; another tool goes back to building
                stepEditor: tool === 'select' ? s.stepEditor : null,
              },
        ),

      setActivePart: (partId) => {
        if (!lookup(partId)) return;
        // a connection chosen is one of the last part's, and how far it went into a hole and leant on a ball joint was too
        set({ activePartId: partId, buildVia: null, buildDepth: 0, buildLean: 0, buildSide: 0, tool: 'build', pastePayload: null, stepEditor: null });
      },

      setActiveColor: (colorId) => {
        if (!getColor(colorId)) return;
        const { selection } = get();
        if (selection.size === 0) set({ activeColorId: colorId });
        else commit(recolorBricks(model(), selection, colorId), { activeColorId: colorId });
      },

      rotateBuild: (dir) =>
        set(({ pastePayload, pasteTurn, buildRotation }) =>
          pastePayload
            ? // on the grid about the upright, and where it plugs in about the connection
              { pastePayload: rotatePayload(pastePayload, lookup, dir), pasteTurn: heldAs({ ...pasteTurn, spin: (pasteTurn.spin + dir + 4) % 4 }) }
            : // about the part's own top, whichever way that faces
              { buildRotation: compose(buildRotation, quarterTurn('y', dir)) },
        ),

      tipBuild: (axis, dir) =>
        set((s) => (s.pastePayload ? s : { buildRotation: compose(quarterTurn(axis, dir), s.buildRotation) })),

      // for a pasted copy, its own; the part being built keeps its
      setBuildVia: (via) =>
        set((s) => {
          if (!s.pastePayload) return s.buildVia === via ? s : { buildVia: via };
          const held = heldAs({ ...s.pasteTurn, via });
          return held.via === s.pasteTurn.via ? s : { pasteTurn: held };
        }),
      setBuildDepth: (depth) =>
        set((s) => {
          if (!s.pastePayload) return s.buildDepth === depth ? s : { buildDepth: depth };
          const held = heldAs({ ...s.pasteTurn, deeper: depth });
          return held.deeper === s.pasteTurn.deeper ? s : { pasteTurn: held };
        }),
      setBuildLean: (lean) =>
        set((s) => {
          if (!s.pastePayload) return s.buildLean === lean ? s : { buildLean: lean };
          const held = heldAs({ ...s.pasteTurn, lean });
          return held.lean === s.pasteTurn.lean ? s : { pasteTurn: held };
        }),
      setBuildSide: (side) =>
        set((s) => {
          if (!s.pastePayload) return s.buildSide === side ? s : { buildSide: side };
          const held = heldAs({ ...s.pasteTurn, side });
          return held.side === s.pasteTurn.side ? s : { pasteTurn: held };
        }),

      placePayload: (offset, turned) => {
        const payload = turned ?? buildPayload();
        if (!payload) return false;
        const bricks = materialize(payload, offset, nextId);
        if (!bricksFit(model(), bricks, lookup)) {
          toast('There is no room for that there.', 'error');
          return false;
        }
        const next = addBricks(model(), bricks);
        if (get().pastePayload) {
          commit(next, { selection: new Set(bricks.map((b) => b.id)), pastePayload: null, tool: 'select' });
        } else {
          commit(next);
        }
        return true;
      },

      select: (ids, mode) =>
        set((s) => {
          const known = ids.filter((id) => model().bricks.has(id));
          const selection = applySelection(s.selection, known, mode);
          return sameSet(selection, s.selection) ? s : { selection };
        }),

      clearSelection: () => set((s) => (s.selection.size === 0 ? s : { selection: EMPTY_SELECTION })),

      selectAll: () =>
        set((s) => {
          const all = new Set(s.history.present.bricks.keys());
          // inside a sub-assembly, all of it
          const selection = s.stepEditor ? selectionOnShow(all, s.history.present, s.stepEditor, lookup) : all;
          return { selection, tool: 'select', pastePayload: null };
        }),

      deleteSelection: () => {
        const { selection } = get();
        if (selection.size > 0) commit(removeBricks(model(), selection), { selection: EMPTY_SELECTION });
      },

      eraseBrick: (id) => commit(removeBricks(model(), [id])),

      paintBrick: (id) => commit(recolorBricks(model(), [id], get().activeColorId)),

      eyedrop: (id) => {
        const brick = model().bricks.get(id);
        if (!brick) return;
        set({
          activePartId: brick.partId,
          activeColorId: brick.colorId,
          buildRotation: brick.r,
          buildVia: null,
          buildDepth: 0,
          buildLean: 0,
          buildSide: 0,
          tool: 'build',
          pastePayload: null,
        });
      },

      moveSelection: (delta) => {
        const state = get();
        const selected = selectedBricks(state);
        if (selected.length === 0) return false;
        const moved = selected.map((b) => ({ ...b, x: b.x + delta.x, y: b.y + delta.y, z: b.z + delta.z }));
        if (!bricksFit(model(), moved, lookup, state.selection)) return false;
        commit(replaceBricks(model(), moved));
        return true;
      },

      rotateSelection: (dir) => {
        const state = get();
        const selected = selectedBricks(state);
        if (selected.length === 0) return false;
        // hanging on a hinge, pin or axle, the selection swings about it: up, where it hangs to one side of a hinge; else the way the world's axes point
        const hold = holdOf(selected, model().bricks.values(), lookup);
        if (hold.kind === 'joint') {
          const swung = turnBricksAbout(selected, lookup, hold.axis, dir * JOINT_STEP, hold.pivot);
          // not down through the ground, nor off the edge of the build area
          if (!bricksFit(model(), swung, lookup, state.selection)) return false;
          commit(replaceBricks(model(), swung));
          return true;
        }
        const turned = rotateGroup(selected, lookup, dir);
        if (!bricksFit(model(), turned, lookup, state.selection)) return false;
        commit(replaceBricks(model(), turned));
        return true;
      },

      applyBricks: (bricks) => {
        if (bricks.length === 0 || bricks.some((b) => !model().bricks.has(b.id))) return false;
        if (!bricksFit(model(), bricks, lookup, new Set(bricks.map((b) => b.id)))) return false;
        commit(replaceBricks(model(), bricks));
        return true;
      },

      copySelection: () => {
        const selected = selectedBricks(get());
        if (selected.length === 0) return false;
        set({ clipboard: payloadFromBricks(selected, lookup) });
        return true;
      },

      cutSelection: () => {
        if (!get().copySelection()) return false;
        get().deleteSelection();
        return true;
      },

      paste: () => {
        const { clipboard } = get();
        if (!clipboard) return false;
        set({ pastePayload: clipboard, pasteTurn: STRAIGHT, tool: 'build', selection: EMPTY_SELECTION });
        return true;
      },

      duplicateSelection: () => get().copySelection() && get().paste(),

      undo: () =>
        set((s) => {
          const history = undo(s.history);
          return history === s.history ? s : { history, selection: pruneSelection(s.selection, history.present) };
        }),

      redo: () =>
        set((s) => {
          const history = redo(s.history);
          return history === s.history ? s : { history, selection: pruneSelection(s.selection, history.present) };
        }),

      commitModel: (next) => commit(next),
      squashHistorySince: (snapshot) => set((s) => ({ history: squashSince(s.history, snapshot) })),
      newModel: () =>
        set((s) => ({
          history: createHistory(emptyModel()),
          name: DEFAULT_NAME,
          settings: DEFAULT_SCENE,
          selection: EMPTY_SELECTION,
          pastePayload: null,
          lastSavedAt: null,
          dialog: closeImportReport(s.dialog),
          stepEditor: null,
        })),

      loadDocument: (doc) =>
        set((s) => ({
          history: createHistory(doc.model),
          name: doc.name.trim() || DEFAULT_NAME,
          settings: doc.settings,
          selection: EMPTY_SELECTION,
          pastePayload: null,
          dialog: closeImportReport(s.dialog),
          stepEditor: null,
        })),

      setName: (name) => {
        const clean = name.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME_LENGTH);
        set({ name: clean || DEFAULT_NAME });
      },

      setBaseplate: (size, colorId) =>
        set((s) => ({
          settings: { baseplateSize: size, baseplateColor: getColor(colorId) ? colorId : s.settings.baseplateColor },
        })),

      setCursor: (cursor) => set((s) => (sameVec(s.cursor, cursor) ? s : { cursor })),
      setHover: (brickId) => set((s) => (s.hoverBrickId === brickId ? s : { hoverBrickId: brickId })),
      setPlacementValid: (valid) => set((s) => (s.placementValid === valid ? s : { placementValid: valid })),
      setPlugChoice: (choice) => set((s) => (s.plugChoice?.at === choice?.at && s.plugChoice?.of === choice?.of ? s : { plugChoice: choice })),
      setDepthChoice: (choice) => set((s) => (s.depthChoice?.at === choice?.at && s.depthChoice?.of === choice?.of ? s : { depthChoice: choice })),
      setLeanChoice: (choice) => set((s) => (s.leanChoice?.at === choice?.at && s.leanChoice?.of === choice?.of ? s : { leanChoice: choice })),
      setSideChoice: (choice) => set((s) => (s.sideChoice?.at === choice?.at && s.sideChoice?.of === choice?.of ? s : { sideChoice: choice })),

      toast,
      dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
      openDialog: (dialog) => set({ dialog }),
      closeDialog: (dialog) => set((s) => (s.dialog === null || (dialog && s.dialog !== dialog) ? s : { dialog: null })),
      markSaved: (at) => set({ lastSavedAt: at }),

      editSteps: (auto = DEFAULT_STEP_OPTIONS) =>
        set({ stepEditor: { at: { assembly: null, index: 0 }, auto }, tool: 'select', pastePayload: null, hoverBrickId: null, placementValid: null }),
      closeSteps: () => set((s) => (s.stepEditor ? { stepEditor: null } : s)),
      goToStep: (at) =>
        set((s) => {
          if (!s.stepEditor) return s;
          const model = s.history.present;
          const stepEditor = { ...s.stepEditor, at: clampRef(resolvedPlan(model, lookup, s.stepEditor.auto), at) };
          return { stepEditor, selection: selectionOnShow(s.selection, model, stepEditor, lookup) };
        }),
      editPlan: (edit) => {
        const state = get();
        if (!state.stepEditor) return;
        const current = state.history.present;
        const plan = resolvedPlan(current, lookup, state.stepEditor.auto);
        const edited = edit(plan, planContext(current, lookup, state.stepEditor.auto));
        const stepEditor = { ...state.stepEditor, at: edited.at };
        if (edited.plan === plan) {
          set({ stepEditor, selection: selectionOnShow(state.selection, current, stepEditor, lookup) });
          return;
        }
        const next = { ...current, plan: edited.plan };
        commit(next, { stepEditor, selection: selectionOnShow(state.selection, next, stepEditor, lookup) });
      },
    };
  });
}
