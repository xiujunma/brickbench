/**
 * A measured drawing of a 2 × 4 brick, in the isometric view BrickBench's
 * instructions use, drawn from LDraw's units: 20 to a stud, 24 to a brick,
 * 8 to a plate, a stud 12 across and 4 high. One LDraw unit is 0.4 mm.
 */
import { raw, type Html } from './html';

const SCALE = 2.6; // px per LDraw unit
const COS30 = Math.cos(Math.PI / 6);
const SIN30 = 0.5;

const LENGTH = 80; // x: four studs
const WIDTH = 40; // z: two studs
const HEIGHT = 24; // y: a brick
const PLATE = 8;
const STUD_RADIUS = 6;
const STUD_HEIGHT = 4;

interface Point {
  readonly x: number;
  readonly y: number;
}

/** LDraw units to the drawing's plane: x runs down to the right, z down to the left, y up. */
function project(x: number, y: number, z: number): Point {
  return { x: (x - z) * COS30 * SCALE, y: ((x + z) * SIN30 - y) * SCALE };
}

const fmt = (value: number): string => value.toFixed(1).replace(/\.0$/, '');
const pt = (p: Point): string => `${fmt(p.x)} ${fmt(p.y)}`;

function polygon(points: readonly Point[], className: string): string {
  return `<path class="${className}" d="M${points.map(pt).join(' L')} Z"/>`;
}

function line(a: Point, b: Point, className: string): string {
  return `<path class="${className}" d="M${pt(a)} L${pt(b)}"/>`;
}

function stud(cx: number, cz: number): string {
  const rx = STUD_RADIUS * SCALE * Math.SQRT2 * COS30;
  const ry = STUD_RADIUS * SCALE * Math.SQRT2 * SIN30;
  const top = project(cx, HEIGHT + STUD_HEIGHT, cz);
  const base = project(cx, HEIGHT, cz);
  const side =
    `<path class="drawing-stud-side" d="M${fmt(top.x - rx)} ${fmt(top.y)} L${fmt(base.x - rx)} ${fmt(base.y)} ` +
    `A${fmt(rx)} ${fmt(ry)} 0 0 0 ${fmt(base.x + rx)} ${fmt(base.y)} L${fmt(top.x + rx)} ${fmt(top.y)} Z"/>`;
  return `${side}<ellipse class="drawing-stud-top" cx="${fmt(top.x)}" cy="${fmt(top.y)}" rx="${fmt(rx)}" ry="${fmt(ry)}"/>`;
}

/** A dimension line between two points, pushed out by `offset` (in the drawing's plane), with end ticks and a label. */
function dimension(a: Point, b: Point, offset: Point, label: string, anchor: 'start' | 'middle' | 'end', labelShift: Point): string {
  const a2 = { x: a.x + offset.x, y: a.y + offset.y };
  const b2 = { x: b.x + offset.x, y: b.y + offset.y };
  const tick = (p: Point, q: Point): string => line(p, q, 'drawing-extension');
  const mid = { x: (a2.x + b2.x) / 2 + labelShift.x, y: (a2.y + b2.y) / 2 + labelShift.y };
  return (
    tick(a, a2) +
    tick(b, b2) +
    line(a2, b2, 'drawing-dimension') +
    `<circle class="drawing-dimension-end" cx="${fmt(a2.x)}" cy="${fmt(a2.y)}" r="2.2"/>` +
    `<circle class="drawing-dimension-end" cx="${fmt(b2.x)}" cy="${fmt(b2.y)}" r="2.2"/>` +
    `<text class="drawing-label" x="${fmt(mid.x)}" y="${fmt(mid.y)}" text-anchor="${anchor}">${label}</text>`
  );
}

export function brickDrawing(): Html {
  const c = (x: number, y: number, z: number): Point => project(x, y, z);
  const top = [c(0, HEIGHT, 0), c(LENGTH, HEIGHT, 0), c(LENGTH, HEIGHT, WIDTH), c(0, HEIGHT, WIDTH)];
  const right = [c(LENGTH, HEIGHT, 0), c(LENGTH, HEIGHT, WIDTH), c(LENGTH, 0, WIDTH), c(LENGTH, 0, 0)];
  const front = [c(0, HEIGHT, WIDTH), c(LENGTH, HEIGHT, WIDTH), c(LENGTH, 0, WIDTH), c(0, 0, WIDTH)];

  const studs: [number, number][] = [];
  for (const x of [10, 30, 50, 70]) for (const z of [10, 30]) studs.push([x, z]);
  studs.sort((a, b) => a[0] + a[1] - (b[0] + b[1]));

  const plateLines = [PLATE, PLATE * 2]
    .map((y) => line(c(0, y, WIDTH), c(LENGTH, y, WIDTH), 'drawing-plate-line') + line(c(LENGTH, y, WIDTH), c(LENGTH, y, 0), 'drawing-plate-line'))
    .join('');

  const parts = [
    polygon(front, 'drawing-face drawing-face-front'),
    polygon(right, 'drawing-face drawing-face-right'),
    polygon(top, 'drawing-face drawing-face-top'),
    plateLines,
    studs.map(([x, z]) => stud(x, z)).join(''),
    // the brick's height, down its nearest corner
    dimension(c(0, HEIGHT, WIDTH), c(0, 0, WIDTH), { x: -26, y: 0 }, '9.6 mm', 'end', { x: -10, y: 5 }),
    // a plate, on the far right edge
    dimension(c(LENGTH, PLATE, 0), c(LENGTH, 0, 0), { x: 26, y: 0 }, '3.2 mm', 'start', { x: 10, y: 5 }),
    // four studs along the front
    dimension(c(0, 0, WIDTH), c(LENGTH, 0, WIDTH), { x: -16, y: 28 }, '32 mm', 'middle', { x: -22, y: 26 }),
    // two studs across
    dimension(c(LENGTH, 0, WIDTH), c(LENGTH, 0, 0), { x: 18, y: 28 }, '16 mm', 'middle', { x: 22, y: 26 }),
  ].join('');

  // fit the view round everything drawn, with room for the labels
  const all = [...top, ...right, ...front];
  const minX = Math.min(...all.map((p) => p.x)) - 120;
  const maxX = Math.max(...all.map((p) => p.x)) + 110;
  const minY = Math.min(...all.map((p) => p.y)) - 30;
  const maxY = Math.max(...all.map((p) => p.y)) + 90;
  const viewBox = `${fmt(minX)} ${fmt(minY)} ${fmt(maxX - minX)} ${fmt(maxY - minY)}`;
  return raw(
    `<svg class="drawing" viewBox="${viewBox}" role="img" aria-labelledby="drawing-title"><title id="drawing-title">A 2 × 4 brick: 32 mm long, 16 mm wide and 9.6 mm tall, three plates of 3.2 mm each</title>${parts}</svg>`,
  );
}
