import type { Vec3 } from '../grid';
import type { CONNECTOR_KINDS } from '../ldraw/format';
import type { Facing } from '../orientation';
/** Built-in categories, plus 'library' for parts from the shipped LDraw library. */
export type PartCategory = 'bricks' | 'plates' | 'tiles' | 'slopes' | 'round' | 'arches' | 'library';

/** Half-open box of grid cells in a part's local frame (x/z in studs, y in plates). */
export interface CellBox {
  readonly x0: number;
  readonly y0: number;
  readonly z0: number;
  readonly x1: number;
  readonly y1: number;
  readonly z1: number;
}

/**
 * Geometry recipe for a part body. Slopes keep their stud rows at -Z and fall
 * towards +Z; `run` is how many studs the sloped section spans. 'mesh' parts
 * come from the LDraw library: their mesh, studs included, loads on demand.
 */
export type PartShape =
  | { readonly kind: 'box' }
  | { readonly kind: 'slope'; readonly run: number; readonly inverted: boolean }
  | { readonly kind: 'round'; readonly profile: 'cylinder' | 'cone' }
  | { readonly kind: 'arch'; readonly span: number; readonly rise: number }
  | { readonly kind: 'mesh' };

export interface LDrawRef {
  /** Part file in the LDraw library, e.g. `3001.dat`. */
  readonly file: string;
  /** Where the LDraw part origin sits in the local frame, in world units. */
  readonly origin: readonly [number, number, number];
}

/**
 * A part in the catalogue. The local frame is centred on the footprint with
 * y = 0 at the bottom: x ∈ [-w/2, w/2], z ∈ [-d/2, d/2], y ∈ [0, h·PLATE_HEIGHT].
 */
export interface PartDef {
  readonly id: string;
  readonly name: string;
  readonly category: PartCategory;
  /** Width along X in studs. */
  readonly w: number;
  /** Depth along Z in studs. */
  readonly d: number;
  /** Height in plates. */
  readonly h: number;
  /** Footprint cells (x, z) carrying a stud on the top face. */
  readonly studs: readonly (readonly [number, number])[];
  /** Cells the part occupies, used for collisions and picking. */
  readonly solids: readonly CellBox[];
  readonly shape: PartShape;
  readonly ldraw?: LDrawRef | undefined;
  readonly keywords: readonly string[];
  /** A printed or stickered library part. */
  readonly printed?: boolean | undefined;
  /**
   * How far off the grid its top studs sit along its own X and Z, in studs:
   * half a stud along a jumper plate, so what goes on it sits half a stud
   * over. Absent, its studs stand on cells.
   */
  readonly studOffset?: readonly [number, number] | undefined;
  /** Studs facing sideways or down, on which parts build facing out (library parts that have them). */
  readonly sideStuds?: readonly SideStud[] | undefined;
  /** Technic pins, holes and axles, and click hinges, where parts plug in (library parts that have them). */
  readonly connectors?: readonly Connector[] | undefined;
  /**
   * For each of its connections, the first of them alike with it: plugged
   * in by either, the part stands the same, however it is turned (a Technic
   * pin's two ends; see LDrawIndexEntry.alike). Absent, none are alike.
   */
  readonly alike?: readonly number[] | undefined;
  /**
   * The box its shape really fills, in world units around its origin, when
   * that is well inside its cells (library parts such as bars): how far it
   * reaches once at an angle.
   */
  readonly extent?: { readonly min: Vec3; readonly max: Vec3 } | undefined;
}

export type ConnectorKind = (typeof CONNECTOR_KINDS)[number];

/** A Technic or click-hinge connection of a part, before the part turns. */
export interface Connector {
  readonly kind: ConnectorKind;
  /** Its middle, in world units from the part's origin. */
  readonly at: Vec3;
  /** The unit axis it runs along: a pin's from its base to its tip. */
  readonly axis: Vec3;
  /** Its length along the axis, in world units. */
  readonly length: number;
  /**
   * For a bar or an axle, how far past each of its ends a part on it may
   * hang off it, in world units: past the end its axis points from, then
   * past the end it points to. Absent, a part hangs off an end its own part
   * reaches no further past, and off no other.
   */
  readonly overhang?: readonly [number, number] | undefined;
}

/** A stud on a part's side or underside: where its base sits, in world units from the part's origin, and which way it faces, both before the part turns. */
export interface SideStud {
  readonly at: Vec3;
  readonly facing: Facing;
}

export type PartLookup = (id: string) => PartDef | undefined;
