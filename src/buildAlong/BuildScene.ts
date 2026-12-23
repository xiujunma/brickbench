import { Spherical, Vector3 } from 'three';
import type { Vec3 } from '../core/grid';
import { viewingDistance } from '../core/instructions/camera';
import type { SceneSettings } from '../core/io/modelFile';
import type { Brick } from '../core/model/types';
import type { PartLookup } from '../core/parts/types';
import { BrickBatches } from '../engine/brickBatches';
import { GeometryCache } from '../engine/geometryCache';
import { Ground } from '../engine/ground';
import type { Bounds3 } from '../engine/lighting';
import { MaterialLibrary } from '../engine/materials';
import type { MeshSource } from '../engine/meshStore';
import { updateStepBatches } from '../engine/stepBatches';
import { Viewport } from '../engine/viewport';
import { worldBounds } from '../state/selectors';

/** Half the editor's, which takes a quarter of the memory: phones have little, and a small screen shows no difference. */
const SHADOW_MAP_SIZE = 2048;
/** Outlines stay about this many pixels wide, near or far. */
const OUTLINE_PIXELS = 3;
/** Each width of outline has a material of its own, so widths go in steps this far apart. */
const WIDTH_STEP = 1.25;
/** Least the camera frames, in world units across: the first brick should not fill the screen. */
const LEAST_FRAMED = 7;
/** How far above its place a new part starts, and how long it and the camera take to get there. */
const DROP = 1.8;
const MOVE_MS = 450;
/** Moves less than this, as a fraction of the camera's distance, are the controls settling, not somebody's doing. */
const STILL = 0.01;
/** Straight down is where a camera loses its heading. */
const STEEPEST = 0.05;
const FROM_ABOVE = Math.PI / 2 - 0.03;

/** What the view shows: a step, or the whole model on the cover and at the end. */
export interface Shot {
  /** What it is of: the camera keeps its place from one shot to the next of the same subject. */
  readonly subject: string;
  /** What stands already. */
  readonly built: readonly Brick[];
  /** What a step adds, outlined. */
  readonly added: readonly Brick[];
  /** On the model's ground, rather than in the hand, as a sub-assembly is built. */
  readonly grounded: boolean;
  /** The direction it is seen along, if it has one of its own. */
  readonly view?: Vec3 | undefined;
}

export interface BuildSceneOptions {
  readonly lookup: PartLookup;
  readonly meshes: MeshSource;
  readonly settings: SceneSettings;
  /** Every brick of the finished model: what the light has to reach. */
  readonly bricks: readonly Brick[];
  /** The direction the model is seen along until it is turned. */
  readonly view: Vec3;
  /** The browser took the graphics memory away: nothing is drawn from now on, and a new scene has to be made. */
  readonly onLost: () => void;
}

/** Where the camera stands: what it looks at, from how far, along which direction. */
interface Pose {
  readonly target: Vector3;
  readonly distance: number;
  readonly direction: Vector3;
}

const vector = ({ x, y, z }: Vec3): Vector3 => new Vector3(x, y, z);

/** The box to frame: the bricks', but never so small that a brick or two fill the screen. */
function roomAround(bounds: Bounds3): Bounds3 {
  const widen = (min: number, max: number): [number, number] => {
    const short = Math.max(0, LEAST_FRAMED - (max - min)) / 2;
    return [min - short, max + short];
  };
  const [x0, x1] = widen(bounds.min.x, bounds.max.x);
  const [z0, z1] = widen(bounds.min.z, bounds.max.z);
  return { min: { x: x0, y: bounds.min.y, z: z0 }, max: { x: x1, y: bounds.max.y, z: z1 } };
}

/**
 * The 3D view of a build: what stands so far, with the parts the step adds
 * outlined and dropping into place. The camera frames each step, whatever
 * the screen's shape, until it is moved by hand; from then on it stays put
 * for as long as the new parts are in sight.
 */
export class BuildScene {
  private readonly viewport: Viewport;
  private readonly geometries: GeometryCache;
  private readonly materials = new MaterialLibrary();
  private readonly built: BrickBatches;
  private readonly added: BrickBatches;
  private readonly ground: Ground;
  private readonly home: Vector3;
  private readonly cleanups: (() => void)[] = [];
  private shot: Shot | null = null;
  /** Where the camera was last sent. */
  private aim: Pose | null = null;
  /** The animation frame of a move under way. */
  private moving = 0;
  private meshRefresh = 0;

  constructor(
    private readonly container: HTMLElement,
    private readonly options: BuildSceneOptions,
  ) {
    const { lookup, meshes, settings } = options;
    this.home = vector(options.view).normalize();
    this.viewport = new Viewport(container, SHADOW_MAP_SIZE);
    // the light stands still, so shadows are only drawn again when bricks move: turning the model takes half the work
    this.viewport.renderer.shadowMap.autoUpdate = false;
    let geometries: GeometryCache | null = null;
    try {
      geometries = new GeometryCache(lookup, meshes);
      this.geometries = geometries;
      this.built = new BrickBatches(geometries, this.materials, lookup);
      this.added = new BrickBatches(geometries, this.materials, lookup, 'highlight');
      this.ground = new Ground(geometries, this.materials);
      this.ground.setBaseplate(settings.baseplateSize, settings.baseplateColor);
      this.viewport.world.add(this.ground.group, this.built.group, this.added.group);
      const whole = worldBounds(options.bricks, lookup);
      if (whole) this.viewport.fitShadows(whole);
      this.listen(geometries);
    } catch (error: unknown) {
      // leave no WebGL context or listener behind
      for (const cleanup of this.cleanups) cleanup();
      geometries?.dispose();
      this.viewport.dispose();
      throw error;
    }
  }

  private listen(geometries: GeometryCache): void {
    const { controls, renderer } = this.viewport;
    const resized = new ResizeObserver(() => this.reframe());
    // made after the viewport's own, so the camera knows the new shape by the time this runs
    resized.observe(this.container);
    const onGrab = (): void => this.settle();
    const onLook = (): void => this.sizeOutlines();
    controls.addEventListener('start', onGrab);
    controls.addEventListener('change', onLook);
    renderer.domElement.addEventListener('webglcontextlost', this.options.onLost);
    this.cleanups.push(
      () => resized.disconnect(),
      () => controls.removeEventListener('start', onGrab),
      () => controls.removeEventListener('change', onLook),
      () => renderer.domElement.removeEventListener('webglcontextlost', this.options.onLost),
      // library meshes land one by one: draw again once a frame, however many came
      geometries.onChange(() => {
        this.meshRefresh ||= requestAnimationFrame(() => {
          this.meshRefresh = 0;
          this.built.refreshParts();
          this.added.refreshParts();
          this.redraw();
        });
      }),
    );
  }

  /** Draws the bricks again, and their shadows. */
  private redraw(): void {
    this.viewport.renderer.shadowMap.needsUpdate = true;
    this.viewport.requestRender();
  }

  /** Shows a shot, its new parts dropping into place if it is a step on from the last. */
  show(shot: Shot, forward = true): void {
    const last = this.shot;
    if (shot === last) return;
    this.shot = shot;
    updateStepBatches({ built: this.built, added: this.added }, shot.built, shot.added, this.options.lookup);
    this.ground.group.visible = shot.grounded;
    this.redraw();
    this.viewport.controls.maxPolarAngle = shot.grounded ? FROM_ABOVE : Math.PI - STEEPEST;

    const goesOn = last !== null && last.subject === shot.subject && !last.view && !shot.view;
    const drops = forward && last !== null && shot.added.length > 0;
    if (goesOn && this.movedByHand() && this.sees(shot.added)) this.move(null, drops);
    else this.move(this.poseFor(shot, shot.view ? vector(shot.view) : goesOn ? this.direction() : this.home), drops, last !== null);
  }

  /** Back to the shot as it was first framed. */
  resetView(): void {
    if (this.shot) this.move(this.poseFor(this.shot, this.shot.view ? vector(this.shot.view) : this.home), false);
  }

  /** The direction the camera looks along, or is on its way to. */
  private direction(): Vector3 {
    if (this.moving && this.aim) return this.aim.direction;
    return vector(this.viewport.viewDirection());
  }

  /** Where the camera sees all of a shot from, looking along a direction. */
  private poseFor(shot: Shot, direction: Vector3): Pose {
    const { camera, controls } = this.viewport;
    const bounds = worldBounds([...shot.built, ...shot.added], this.options.lookup);
    if (!bounds) return { target: controls.target.clone(), distance: camera.position.distanceTo(controls.target), direction };
    const framed = roomAround(bounds);
    const distance = viewingDistance(framed, direction, { fov: (camera.fov * Math.PI) / 180, aspect: camera.aspect });
    controls.maxDistance = Math.max(controls.maxDistance, distance);
    return { target: vector(framed.min).add(vector(framed.max)).multiplyScalar(0.5), distance: Math.max(controls.minDistance, distance), direction: direction.clone().normalize() };
  }

  /** Whether the camera was zoomed or moved along since it was last sent somewhere; turning it around the model is neither. */
  private movedByHand(): boolean {
    if (this.moving || !this.aim) return false;
    const { camera, controls } = this.viewport;
    const { target, distance } = this.aim;
    return controls.target.distanceTo(target) > distance * STILL || Math.abs(camera.position.distanceTo(controls.target) - distance) > distance * STILL;
  }

  /** Whether all of these bricks are on the screen. */
  private sees(bricks: readonly Brick[]): boolean {
    const bounds = worldBounds(bricks, this.options.lookup);
    if (!bounds) return true;
    const { camera } = this.viewport;
    camera.updateMatrixWorld();
    for (const x of [bounds.min.x, bounds.max.x]) {
      for (const y of [bounds.min.y, bounds.max.y]) {
        for (const z of [bounds.min.z, bounds.max.z]) {
          const corner = new Vector3(x, y, z).project(camera);
          if (Math.abs(corner.x) > 1 || Math.abs(corner.y) > 1 || corner.z > 1) return false;
        }
      }
    }
    return true;
  }

  /** The screen changed shape: a shot still framed as it was sent is framed again. */
  private reframe(): void {
    if (this.shot && !this.movedByHand()) this.move(this.poseFor(this.shot, this.direction()), false, false);
    else this.sizeOutlines();
  }

  /** Takes the camera to a pose, or leaves it be, and drops the new parts into place. */
  private move(to: Pose | null, drops: boolean, animated = true): void {
    cancelAnimationFrame(this.moving);
    this.moving = 0;
    if (to) this.aim = to;
    const from = to && this.stand();
    const draw = (t: number): void => {
      if (from && to) this.place(from, to, t);
      this.raise(drops ? DROP * (1 - t) : 0);
      this.viewport.requestRender();
    };
    if (!animated || this.viewport.softwareRendering || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      draw(1);
      return;
    }
    const start = performance.now();
    const tick = (now: number): void => {
      const t = Math.min(1, Math.max(0, (now - start) / MOVE_MS));
      this.moving = t < 1 ? requestAnimationFrame(tick) : 0;
      draw(1 - (1 - t) ** 3);
    };
    this.moving = requestAnimationFrame(tick);
    draw(0);
  }

  /** Somebody took hold of the model: a move under way stops where it is, with the new parts in place. */
  private settle(): void {
    if (!this.moving) return;
    cancelAnimationFrame(this.moving);
    this.moving = 0;
    this.raise(0);
  }

  /** Holds the new parts this far above their place. */
  private raise(height: number): void {
    if (this.added.group.position.y === height) return;
    this.added.group.position.y = height;
    this.redraw();
  }

  /** Where the camera stands now. */
  private stand(): Pose {
    const { camera, controls } = this.viewport;
    const offset = camera.position.clone().sub(controls.target);
    return { target: controls.target.clone(), distance: offset.length(), direction: offset.normalize().negate() };
  }

  /** Puts the camera part of the way from one pose to another, going around the model rather than through it. */
  private place(from: Pose, to: Pose, t: number): void {
    const { camera, controls } = this.viewport;
    const [a, b] = [from, to].map((pose) => new Spherical().setFromVector3(pose.direction.clone().negate())) as [Spherical, Spherical];
    const turn = Math.atan2(Math.sin(b.theta - a.theta), Math.cos(b.theta - a.theta));
    const at = new Spherical(from.distance * (to.distance / from.distance) ** t, a.phi + (b.phi - a.phi) * t, a.theta + turn * t);
    controls.target.lerpVectors(from.target, to.target, t);
    camera.position.setFromSpherical(at).add(controls.target);
    controls.update();
    this.sizeOutlines();
  }

  /** Keeps the outlines as wide on the screen as before, now that the camera is nearer or further. */
  private sizeOutlines(): void {
    const { camera, controls } = this.viewport;
    const visible = 2 * camera.position.distanceTo(controls.target) * Math.tan((camera.fov * Math.PI) / 360);
    const width = (OUTLINE_PIXELS * visible) / Math.max(1, this.container.clientHeight);
    this.added.setOutlineWidth(WIDTH_STEP ** Math.round(Math.log(width) / Math.log(WIDTH_STEP)));
    this.viewport.requestRender();
  }

  dispose(): void {
    cancelAnimationFrame(this.moving);
    cancelAnimationFrame(this.meshRefresh);
    for (const cleanup of this.cleanups) cleanup();
    this.built.dispose();
    this.added.dispose();
    this.ground.dispose();
    this.geometries.dispose();
    this.materials.dispose();
    this.viewport.dispose();
  }
}
