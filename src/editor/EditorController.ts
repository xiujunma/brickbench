import type { StoreApi } from 'zustand/vanilla';
import { isOpaqueColor } from '../core/colors';
import { PLATE_HEIGHT, type Vec3 } from '../core/grid';
import { brickCellBox, brickOrigin, cellBoxToAabb } from '../core/model/geometry';
import { allStuds, visibleStuds } from '../core/model/studs';
import { getBricks } from '../core/model/model';
import type { Brick, Model } from '../core/model/types';
import type { PartLookup } from '../core/parts/types';
import { materialize, payloadFromPart, reuseIds, type Payload } from '../core/placement/payload';
import { pickBricks, type Hit } from '../core/placement/ray';
import { GROUND_GRIDS, gridsOf, offsetPhase } from '../core/placement/grids';
import { attachToStuds } from '../core/placement/attach';
import { attachToConnector, nextDepth, nextLean, nextWay, type ConnectTurn, type PlugDepths, type PlugLeans, type PlugWays } from '../core/placement/connect';
import { solvePlacement, type PlacementResult } from '../core/placement/solver';
import { BrickBatches } from '../engine/brickBatches';
import { exportGlb } from '../engine/exporters';
import { GeometryCache } from '../engine/geometryCache';
import { Ground } from '../engine/ground';
import { HoverBox } from '../engine/hoverBox';
import { MaterialLibrary } from '../engine/materials';
import type { MeshSource } from '../engine/meshStore';
import { castsNoOcclusion } from '../engine/occlusionMark';
import { Viewport, type Bounds3 } from '../engine/viewport';
import { bricksFit, bricksOf, buildTurn, selectedBricks, spatialIndexFor, worldBounds } from '../state/selectors';
import { shownStep } from '../state/stepEditor';
import type { EditorState, StepEditor } from '../state/types';
import type { ViewPreferences } from '../state/viewPreferences';
import { attachPartDrop } from './dragAndDrop';
import { attachKeyboard } from './keyboard';
import { PointerInput } from './PointerInput';

const HOVER_COLORS = { select: '#ff6b2c', paint: '#2f6fed', erase: '#e5484d' } as const;
const SHADOW_STEP = 8;

function ghostIds(): () => string {
  let n = 0;
  return () => `ghost-${n++}`;
}

/** The bricks but those with `ids`: the ones being dragged are not in their own way. */
function* without(bricks: Iterable<Brick>, ids: ReadonlySet<string>): Generator<Brick> {
  for (const brick of bricks) {
    if (!ids.has(brick.id)) yield brick;
  }
}

/** Rounds bounds outwards so the shadow camera does not jitter with every new brick. */
function quantize(bounds: Bounds3): Bounds3 {
  const down = (v: number) => Math.floor(v / SHADOW_STEP) * SHADOW_STEP;
  const up = (v: number) => Math.ceil(v / SHADOW_STEP) * SHADOW_STEP;
  return {
    min: { x: down(bounds.min.x), y: 0, z: down(bounds.min.z) },
    max: { x: up(bounds.max.x), y: up(bounds.max.y), z: up(bounds.max.z) },
  };
}

/** The model at a step: built already, added by the step, and still to come; and all three, for the pointer to reach. */
interface StepLayers {
  readonly before: readonly Brick[];
  readonly added: readonly Brick[];
  readonly after: readonly Brick[];
  readonly shown: readonly Brick[];
}

/**
 * Where a payload would land; and where it plugs into a connection, the
 * ways it could plug in there, how far in it goes, and on a ball joint how
 * far it leans (see attachToConnector).
 */
type Solved = PlacementResult & { readonly ways?: PlugWays; readonly depths?: PlugDepths; readonly leans?: PlugLeans };

/** Bricks being dragged go on as they fit best until R, C, D or T hold them otherwise. */
const AS_IT_FITS: ConnectTurn = { spin: 0, flipped: false };

/**
 * Connects the store to the 3D scene: keeps the instanced model, selection,
 * previews and ground in sync with state, and turns pointer and keyboard
 * input into store actions.
 */
export class EditorController {
  readonly viewport: Viewport;
  readonly geometries: GeometryCache;
  readonly materials = new MaterialLibrary();
  private readonly batches: BrickBatches;
  private readonly selection: BrickBatches;
  private readonly ghosts: BrickBatches;
  /** With the step editor open: the bricks the step on show adds, outlined, and those later steps add, faint. */
  private readonly stepAdded: BrickBatches;
  private readonly stepLater: BrickBatches;
  private readonly hoverBox = new HoverBox();
  private readonly ground: Ground;
  private readonly pointer: PointerInput;
  private readonly cleanups: (() => void)[] = [];
  private lastPointer: { x: number; y: number } | null = null;
  private dragging = false;
  /** The step layers last worked out, for the model and step they show: picking asks for them at every pointer move. */
  private layers: { readonly model: Model; readonly editor: StepEditor; readonly layers: StepLayers } | null = null;
  private previewSuspended = false;
  private meshRefresh: number | null = null;

  constructor(
    container: HTMLElement,
    readonly store: StoreApi<EditorState>,
    readonly lookup: PartLookup,
    meshes: MeshSource | null = null,
    view: StoreApi<ViewPreferences> | null = null,
  ) {
    this.viewport = new Viewport(container);
    let geometries: GeometryCache | null = null;
    try {
      geometries = new GeometryCache(lookup, meshes);
      this.geometries = geometries;
      this.cleanups.push(geometries.onChange(() => this.scheduleMeshRefresh()));
      this.batches = new BrickBatches(this.geometries, this.materials, lookup);
      this.selection = new BrickBatches(this.geometries, this.materials, lookup, 'selected');
      this.ghosts = new BrickBatches(this.geometries, this.materials, lookup, 'ghost');
      this.stepAdded = new BrickBatches(this.geometries, this.materials, lookup, 'highlight');
      this.stepLater = new BrickBatches(this.geometries, this.materials, lookup, 'ghost');
      this.ground = new Ground(this.geometries, this.materials);
      this.viewport.world.add(
        this.ground.group,
        this.batches.group,
        this.selection.group,
        this.ghosts.group,
        this.stepAdded.group,
        this.stepLater.group,
        this.hoverBox.object,
      );
      // the preview, steps still to come and the hover box are not really there: they darken nothing
      castsNoOcclusion(this.ghosts.group);
      castsNoOcclusion(this.stepLater.group);
      castsNoOcclusion(this.hoverBox.object);
      if (view) {
        const apply = (preferences: ViewPreferences): void => this.viewport.setAmbientOcclusion(preferences.ambientOcclusion);
        apply(view.getState());
        this.cleanups.push(view.subscribe(apply));
      }

      this.syncGround();
      this.syncModel();
      this.cleanups.push(store.subscribe((state, previous) => this.onStateChange(state, previous)));
      this.pointer = new PointerInput(container, this);
      this.cleanups.push(() => this.pointer.dispose(), attachKeyboard(this), attachPartDrop(container, this));
      const onCameraChange = (): void => this.refreshPreview();
      this.viewport.controls.addEventListener('change', onCameraChange);
      this.cleanups.push(() => this.viewport.controls.removeEventListener('change', onCameraChange));
    } catch (error: unknown) {
      // don't leave a live WebGL context, render loop or listeners behind
      for (const cleanup of this.cleanups) cleanup();
      // the cache listens to the shared mesh store until disposed
      geometries?.dispose();
      this.viewport.dispose();
      throw error;
    }
  }

  /** Whether the 3D view draws ambient occlusion now. */
  get ambientOcclusion(): boolean {
    return this.viewport.ambientOcclusion;
  }

  private get state(): EditorState {
    return this.store.getState();
  }

  /** Library meshes land one by one; redraw once per frame however many arrived. */
  private scheduleMeshRefresh(): void {
    if (this.meshRefresh !== null) return;
    this.meshRefresh = requestAnimationFrame(() => {
      this.meshRefresh = null;
      for (const batches of [this.batches, this.selection, this.ghosts, this.stepAdded, this.stepLater]) batches.refreshParts();
      this.viewport.requestRender();
    });
  }

  private onStateChange(state: EditorState, previous: EditorState): void {
    const modelChanged = state.history.present !== previous.history.present;
    if (modelChanged || state.selection !== previous.selection || state.stepEditor !== previous.stepEditor) this.syncModel();
    if (state.settings !== previous.settings) this.syncGround();
    const buildChanged =
      state.tool !== previous.tool ||
      state.activePartId !== previous.activePartId ||
      state.activeColorId !== previous.activeColorId ||
      state.buildRotation !== previous.buildRotation ||
      state.buildVia !== previous.buildVia ||
      state.buildDepth !== previous.buildDepth ||
      state.buildLean !== previous.buildLean ||
      state.buildSide !== previous.buildSide ||
      state.pastePayload !== previous.pastePayload ||
      state.pasteTurn !== previous.pasteTurn;
    if (modelChanged || buildChanged) this.refreshPreview();
  }

  private syncGround(): void {
    const { baseplateSize, baseplateColor } = this.state.settings;
    this.ground.setBaseplate(baseplateSize, baseplateColor);
    this.syncShadows();
    this.viewport.requestRender();
  }

  /** With the step editor open, the model at the step on show: built, added now, and still to come; null otherwise. */
  private stepLayers(state: EditorState): StepLayers | null {
    const editor = state.stepEditor;
    if (!editor) return null;
    const model = state.history.present;
    if (this.layers?.model === model && this.layers.editor === editor) return this.layers.layers;
    const { view } = shownStep(model, editor, this.lookup);
    const [before, added, after] = [view.before, view.current, view.after].map((ids) => getBricks(model, ids)) as [Brick[], Brick[], Brick[]];
    const layers: StepLayers = { before, added, after, shown: [...before, ...added, ...after] };
    this.layers = { model, editor, layers };
    return layers;
  }

  /** The bricks the pointer can reach: all of them, or with the step editor open, those on show. */
  private reachable(): readonly Brick[] {
    return this.stepLayers(this.state)?.shown ?? bricksOf(this.state.history.present);
  }

  /**
   * Rebuilds the instanced model; selected bricks are drawn separately so
   * they can move freely. With the step editor open, only what the step
   * shows: the bricks it adds outlined and those of later steps faint.
   */
  syncModel(): void {
    const state = this.state;
    const model = state.history.present;
    const selection = state.selection;
    const unselected = (bricks: readonly Brick[]): readonly Brick[] => (selection.size === 0 ? bricks : bricks.filter((b) => !selection.has(b.id)));
    const layers = this.stepLayers(state);
    if (layers) {
      // studs are drawn all: those under a brick still to come show at this step
      for (const [batches, bricks] of [
        [this.batches, unselected(layers.before)],
        [this.stepAdded, unselected(layers.added)],
        [this.stepLater, unselected(layers.after)],
      ] as const) {
        batches.update(bricks, allStuds(bricks, this.lookup));
      }
    } else {
      const bricks = bricksOf(model);
      const index = spatialIndexFor(model, this.lookup);
      const isOpaque = (id: string): boolean => isOpaqueColor(model.bricks.get(id)?.colorId ?? -1);
      this.batches.update(unselected(bricks), visibleStuds(bricks, index, this.lookup, isOpaque, selection));
      this.stepAdded.clear();
      this.stepLater.clear();
    }
    if (!this.dragging) {
      const shown = layers ? new Set(layers.shown.map((b) => b.id)) : null;
      this.showSelection(shown ? selectedBricks(state).filter((b) => shown.has(b.id)) : selectedBricks(state));
    }
    this.syncShadows();
    this.viewport.requestRender();
  }

  private showSelection(bricks: readonly Brick[]): void {
    this.selection.setLook('selected');
    this.selection.update(bricks, allStuds(bricks, this.lookup));
  }

  private syncShadows(): void {
    const half = this.state.settings.baseplateSize / 2;
    const model = worldBounds(bricksOf(this.state.history.present), this.lookup);
    const plate: Bounds3 = { min: { x: -half, y: 0, z: -half }, max: { x: half, y: 1, z: half } };
    const merged: Bounds3 = model
      ? {
          min: { x: Math.min(model.min.x, plate.min.x), y: 0, z: Math.min(model.min.z, plate.min.z) },
          max: { x: Math.max(model.max.x, plate.max.x), y: model.max.y, z: Math.max(model.max.z, plate.max.z) },
        }
      : plate;
    this.viewport.fitShadows(quantize(merged));
  }

  pick(clientX: number, clientY: number, options: { ground: boolean; exclude?: ReadonlySet<string> }): Hit | null {
    const ray = this.viewport.rayFromClient(clientX, clientY);
    return pickBricks(ray, this.reachable(), this.lookup, {
      groundY: options.ground ? 0 : null,
      groundBounds: this.ground.bounds(),
      exclude: options.exclude,
    });
  }

  /** The payload the build tool would place: a pasted group or the active part. */
  buildPayload(): Payload | null {
    const state = this.state;
    if (state.pastePayload) return state.pastePayload;
    const part = this.lookup(state.activePartId);
    return part ? payloadFromPart(part, state.activeColorId, state.buildRotation) : null;
  }

  /**
   * Solves where a payload would land under the cursor. Pass the ids of bricks
   * being dragged: they are ignored for collisions and keep their grab point
   * under the cursor. Where it plugs into a connection it is held as
   * `turned` has it; without, the part being built or the pasted copy as R,
   * T, C and D have it (buildTurn), and bricks being dragged as they fit best.
   */
  solveAt(clientX: number, clientY: number, payload: Payload, ids: readonly string[] | null, turned?: ConnectTurn): Solved | null {
    const moving = new Set(ids ?? []);
    const hit = this.pick(clientX, clientY, { ground: true, exclude: moving });
    if (!hit) return null;
    const model = this.state.history.present;
    const ray = ids ? this.viewport.rayFromClient(clientX, clientY) : undefined;
    const under = hit.brickId === null ? undefined : model.bricks.get(hit.brickId);
    // at a pin, hole, axle or hinge under the cursor, a part with one to match plugs into it, where no other part already is: held
    // as R, T, C and D have it
    const held = turned ?? (ids ? AS_IT_FITS : buildTurn(this.state));
    const plugged = under ? attachToConnector(hit, under, payload, held, this.lookup, without(model.bricks.values(), moving)) : null;
    if (plugged) {
      const bricks = materialize(plugged.payload, plugged.offset, ids ? reuseIds(ids) : ghostIds());
      const valid = plugged.free && bricksFit(model, bricks, this.lookup, moving);
      return { offset: plugged.offset, payload: plugged.payload, valid, ways: plugged.ways, depths: plugged.depths, leans: plugged.leans };
    }
    // on studs facing out of the face under the cursor, sideways or down, the payload turns to meet them
    const attached = under ? attachToStuds(hit, under, payload, this.lookup) : null;
    if (attached) {
      const bricks = materialize(attached.payload, attached.offset, ids ? reuseIds(ids) : ghostIds());
      return { offset: attached.offset, payload: attached.payload, valid: bricksFit(model, bricks, this.lookup, moving) };
    }
    // on a jumper plate's stud, or against a brick half a stud over, the payload lines up with it
    const grids = under ? gridsOf(under, this.lookup) : GROUND_GRIDS;
    return solvePlacement(
      hit,
      payload,
      (offset) => bricksFit(model, materialize(payload, offset, ids ? reuseIds(ids) : ghostIds()), this.lookup, moving),
      { ray, phase: { stack: offsetPhase(payload, grids.top), side: offsetPhase(payload, grids.body) } },
    );
  }

  updatePointer(clientX: number, clientY: number): void {
    this.lastPointer = { x: clientX, y: clientY };
    this.refreshPreview();
  }

  pointerLeft(): void {
    this.lastPointer = null;
    this.refreshPreview();
  }

  /** Hides the build preview while the camera is being dragged around. */
  suspendPreview(suspended: boolean): void {
    if (this.previewSuspended === suspended) return;
    this.previewSuspended = suspended;
    this.refreshPreview();
  }

  refreshPreview(): void {
    if (this.dragging) return;
    const state = this.state;
    const pointer = this.lastPointer;
    if (!pointer || this.previewSuspended) {
      this.clearPreview();
      return;
    }
    if (state.tool === 'build') {
      this.hoverBox.show(null);
      state.setHover(null);
      const payload = this.buildPayload();
      const result = payload ? this.solveAt(pointer.x, pointer.y, payload, null) : null;
      if (!payload || !result) {
        this.ghosts.clear();
        state.setPlacementValid(null);
        state.setPlugChoice(null);
        state.setDepthChoice(null);
        state.setLeanChoice(null);
        state.setCursor(null);
      } else {
        const ghostBricks = materialize(result.payload ?? payload, result.offset, ghostIds());
        this.ghosts.setLook(result.valid ? 'ghost' : 'ghost-invalid');
        this.ghosts.update(ghostBricks, allStuds(ghostBricks, this.lookup));
        state.setPlacementValid(result.valid);
        // which way it plugs in, C's to choose, how far into a hole an axle goes, D's, and how far it leans on a ball joint, T's
        this.showChoices(result.ways, result.depths, result.leans);
        state.setCursor(result.offset);
      }
    } else {
      this.ghosts.clear();
      state.setPlacementValid(null);
      state.setPlugChoice(null);
      state.setDepthChoice(null);
      state.setLeanChoice(null);
      const hit = this.pick(pointer.x, pointer.y, { ground: false });
      const brick = hit?.brickId ? this.state.history.present.bricks.get(hit.brickId) : undefined;
      this.showHover(brick ?? null);
    }
    this.viewport.requestRender();
  }

  private showHover(brick: Brick | null): void {
    const state = this.state;
    state.setHover(brick?.id ?? null);
    if (!brick) {
      this.hoverBox.show(null);
      state.setCursor(null);
      return;
    }
    const tool = state.tool === 'build' ? 'select' : state.tool;
    this.hoverBox.show(cellBoxToAabb(brickCellBox(brick, this.lookup)), HOVER_COLORS[tool]);
    state.setCursor({ x: brick.x, y: brick.y, z: brick.z });
  }

  clearPreview(): void {
    this.ghosts.clear();
    this.hoverBox.show(null);
    const state = this.state;
    state.setHover(null);
    state.setPlacementValid(null);
    state.setPlugChoice(null);
    state.setDepthChoice(null);
    state.setLeanChoice(null);
    state.setCursor(null);
    this.viewport.requestRender();
  }

  /** Places the build payload where the cursor points, if it fits. */
  buildAt(clientX: number, clientY: number): void {
    const payload = this.buildPayload();
    const result = payload ? this.solveAt(clientX, clientY, payload, null) : null;
    if (!result) return;
    if (!result.valid) {
      this.state.toast('There is no room for that there.', 'error');
      return;
    }
    this.state.placePayload(result.offset, result.payload);
  }

  beginDrag(): void {
    this.dragging = true;
    this.ghosts.clear();
    this.hoverBox.show(null);
  }

  /**
   * Shows bricks being dragged where they would go; plugged in, the ways
   * they could plug in there, how far into a hole and how far they lean on a
   * ball joint, C's, D's and T's to choose from.
   */
  showDragPreview(bricks: readonly Brick[], valid: boolean, ways?: PlugWays, depths?: PlugDepths, leans?: PlugLeans): void {
    this.selection.setLook(valid ? 'selected' : 'invalid');
    this.selection.update(bricks, allStuds(bricks, this.lookup));
    this.state.setCursor(bricks[0] ? { x: bricks[0].x, y: bricks[0].y, z: bricks[0].z } : null);
    this.showChoices(ways, depths, leans);
    this.viewport.requestRender();
  }

  /**
   * Tells the status bar which of the ways a preview could plug in it shows,
   * which of the places in a hole, and how far it leans on a ball joint;
   * nothing where it plugs into none.
   */
  private showChoices(ways: PlugWays | undefined, depths: PlugDepths | undefined, leans: PlugLeans | undefined): void {
    this.state.setPlugChoice(ways ? { at: ways.at, of: ways.plugs.length } : null);
    this.state.setDepthChoice(depths ? { at: depths.at, of: depths.of } : null);
    this.state.setLeanChoice(leans ? { at: leans.at, of: leans.of } : null);
    this.state.setSideChoice(leans ? { at: leans.side, of: leans.of } : null);
  }

  endDrag(): void {
    this.dragging = false;
    this.showSelection(selectedBricks(this.state));
    this.refreshPreview();
    this.viewport.requestRender();
  }

  cancelGesture(): boolean {
    return this.pointer.cancel();
  }

  rotateGesture(dir: 1 | -1): boolean {
    return this.pointer.rotate(dir);
  }

  /** Plugs the bricks being dragged in by another of their connections (C); false when nothing is being dragged. */
  connectGesture(back: boolean): boolean {
    return this.pointer.stepConnection(back);
  }

  /** Pushes the bricks being dragged, an axle, further into a hole (D); false when nothing is being dragged. */
  depthGesture(back: boolean): boolean {
    return this.pointer.stepDepth(back);
  }

  /** Leans the bricks being dragged a step further on the ball joint they snap into (T); false when nothing is being dragged. */
  leanGesture(back: boolean): boolean {
    return this.pointer.stepLean(back);
  }

  /** Leans them toward their other side (Y); false when nothing is being dragged. */
  sideGesture(back: boolean): boolean {
    return this.pointer.stepSide(back);
  }

  /** Ids of bricks whose centre projects inside a screen rectangle. */
  bricksInRect(left: number, top: number, right: number, bottom: number): string[] {
    const ids: string[] = [];
    for (const brick of this.reachable()) {
      const origin = brickOrigin(brick, this.lookup);
      const part = this.lookup(brick.partId);
      const centre: Vec3 = { x: origin.x, y: origin.y + ((part?.h ?? 1) * PLATE_HEIGHT) / 2, z: origin.z };
      const screen = this.viewport.worldToClient(centre);
      if (screen && screen.x >= left && screen.x <= right && screen.y >= top && screen.y <= bottom) ids.push(brick.id);
    }
    return ids;
  }

  frameSelection(): void {
    const selected = selectedBricks(this.state);
    if (selected.length === 0) {
      this.frameAll();
      return;
    }
    const bounds = worldBounds(selected, this.lookup);
    if (bounds) this.viewport.frame3(bounds);
  }

  frameAll(): void {
    const bounds = worldBounds(bricksOf(this.state.history.present), this.lookup);
    if (bounds) this.viewport.frame3(bounds);
    else this.resetView();
  }

  resetView(): void {
    this.viewport.resetView();
  }

  /** Captures the view as a PNG without previews, hover outlines or selection highlights. */
  capturePng(): Promise<Blob> {
    this.ghosts.group.visible = false;
    this.hoverBox.object.visible = false;
    this.selection.setLook('resting');
    return this.viewport.capturePng().finally(() => {
      this.ghosts.group.visible = true;
      this.selection.setLook('selected');
      this.refreshPreview();
    });
  }

  async exportGlb(name: string): Promise<Blob> {
    const bricks = bricksOf(this.state.history.present);
    const failed = await this.geometries.preload(bricks.map((b) => b.partId));
    if (failed.length > 0) throw new Error(`${failed.length} library part${failed.length === 1 ? '' : 's'} could not be loaded`);
    return exportGlb(name, bricks, this.lookup, this.geometries, this.materials);
  }

  /** Where the camera is looking, so exports can match the current view. */
  viewDirection(): Vec3 {
    return this.viewport.viewDirection();
  }

  /** Where the camera is and what it looks at, for a photo of the view as it is. */
  viewCamera(): { readonly position: Vec3; readonly target: Vec3; readonly fov: number; readonly aspect: number } {
    const { camera, controls } = this.viewport;
    const { x, y, z } = camera.position;
    const target = controls.target;
    return { position: { x, y, z }, target: { x: target.x, y: target.y, z: target.z }, fov: camera.fov, aspect: camera.aspect };
  }

  /** Turns the camera to look along a direction, as a step of the instructions is drawn from. */
  lookAlong(direction: Vec3): void {
    this.viewport.lookAlong(direction);
  }

  /** Camera direction flattened onto the ground, for camera-relative nudges. */
  groundForward(): { x: number; z: number } {
    return this.viewport.groundForward();
  }

  /**
   * Tips the part to build over a quarter turn, its top away from the
   * viewer (towards them with `back`), about the level axis across the view.
   */
  tipBuild(back: boolean): void {
    const forward = this.groundForward();
    const alongX = Math.abs(forward.x) > Math.abs(forward.z);
    const ahead = Math.sign(alongX ? forward.x : forward.z) || 1;
    const away = back ? -1 : 1;
    // a turn about X takes the top towards +Z; one about Z, towards -X
    if (alongX) this.state.tipBuild('z', (-ahead * away) as 1 | -1);
    else this.state.tipBuild('x', (ahead * away) as 1 | -1);
  }

  /**
   * Plugs the part to build (or the pasted copy) in by the next of the ways
   * it could plug in at the connection under the cursor (C), or the one
   * before (`back`), each by another of its own connections; says why not
   * where there is no other.
   */
  stepConnection(back: boolean): void {
    const pointer = this.lastPointer;
    const payload = this.buildPayload();
    const next = this.chooseWay(pointer && payload ? this.solveAt(pointer.x, pointer.y, payload, null)?.ways : undefined, back);
    if (next !== null) this.state.setBuildVia(next);
  }

  /**
   * Pushes the axle to build (or the pasted copy) half a stud further into
   * the hole under the cursor (D), or pulls it half a stud back out
   * (`back`), round from as far as it goes to a stud in; says why not where
   * it goes in only so far.
   */
  stepDepth(back: boolean): void {
    const pointer = this.lastPointer;
    const payload = this.buildPayload();
    const next = this.chooseDepth(pointer && payload ? this.solveAt(pointer.x, pointer.y, payload, null)?.depths : undefined, back);
    if (next !== null) this.state.setBuildDepth(next);
  }

  /**
   * Leans the part to build (or the pasted copy) a step further on the ball
   * joint under the cursor (T), or a step back (`back`), round from as far
   * as it leans to straight out of the socket; false where it is on no ball
   * joint, for T to do what it does elsewhere.
   */
  leanBuild(back: boolean): boolean {
    const pointer = this.lastPointer;
    const payload = this.buildPayload();
    const leans = pointer && payload ? this.solveAt(pointer.x, pointer.y, payload, null)?.leans : undefined;
    if (!leans) return false;
    this.state.setBuildLean(nextLean(leans.at, leans.of, back));
    return true;
  }

  /**
   * Leans the part to build (or the pasted copy) toward its other side on
   * the ball joint under the cursor (Y), or a step back (`back`); false
   * where it is on no ball joint.
   */
  sideBuild(back: boolean): boolean {
    const pointer = this.lastPointer;
    const payload = this.buildPayload();
    const leans = pointer && payload ? this.solveAt(pointer.x, pointer.y, payload, null)?.leans : undefined;
    if (!leans) return false;
    this.state.setBuildSide(nextLean(leans.side, leans.of, back));
    return true;
  }

  /** Of the ways a part on a ball joint could lean (T), the next, or the one before (`back`); null, having said why, where it is on none. */
  chooseLean(leans: PlugLeans | undefined, back: boolean): number | null {
    if (!leans) {
      this.state.toast('Point it at a ball joint it snaps into, then press T to lean it.');
      return null;
    }
    return nextLean(leans.at, leans.of, back);
  }

  /** Of the ways it could lean toward its other side (Y), the next, or the one before (`back`); null, having said why, where it is on none. */
  chooseSide(leans: PlugLeans | undefined, back: boolean): number | null {
    if (!leans) {
      this.state.toast('Point it at a ball joint it snaps into, then press Y to lean it to the side.');
      return null;
    }
    return nextLean(leans.side, leans.of, back);
  }

  /** Of the ways a part could plug in where it is (C), the connection to plug in by next, or before (`back`); null, having said why, where there is no other. */
  chooseWay(ways: PlugWays | undefined, back: boolean): number | null {
    if (!ways) {
      this.state.toast('Point the part at a pin, hole, axle, bar, clip, hinge or joint it plugs into, then press C.');
      return null;
    }
    const next = nextWay(ways, back);
    if (next === null) this.state.toast('It plugs in there only one way.');
    return next;
  }

  /** Of the places an axle could go to in the hole it is in (D), the next, or the one before (`back`); null, having said why, where there is no other. */
  chooseDepth(depths: PlugDepths | undefined, back: boolean): number | null {
    if (!depths) {
      this.state.toast('Point an axle at a hole it goes into, then press D.');
      return null;
    }
    const next = nextDepth(depths, back);
    if (next === null) this.state.toast('It goes in no further there.');
    return next;
  }

  dispose(): void {
    for (const cleanup of this.cleanups) cleanup();
    if (this.meshRefresh !== null) cancelAnimationFrame(this.meshRefresh);
    this.batches.dispose();
    this.selection.dispose();
    this.ghosts.dispose();
    this.stepAdded.dispose();
    this.stepLater.dispose();
    this.hoverBox.dispose();
    this.ground.dispose();
    this.geometries.dispose();
    this.materials.dispose();
    this.viewport.dispose();
  }
}
