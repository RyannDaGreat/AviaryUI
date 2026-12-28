/**
 * The shape of a linking book: a thick leather-bound book of boxes, one unit a sixteenth of a block. x runs from the spine (0) to the fore
 * edge, y up, z from the head (0, the top of the cover as you read it) to the tail. The cover overhangs the page block on three sides, the
 * spine is stepped (rounded), two corner caps and a clasp are metal, and the page block is a base of pages with two leaves on top.
 * The cover and the two leaves turn about the spine when the book opens (`bookPose`); the rest never moves.
 * Pure code: no three.js. bookrig.js builds meshes from it, itemmesh.js the item model, bookstand.js the pedestal.
 */
import {ATLAS_SIZE, REGIONS} from "./bookart.js";

/** Face order of the game: +x -x +y -y +z -z. */
const FACES = ["+x", "-x", "+y", "-y", "+z", "-z"];
/**
 * Skin of a part: the atlas region of each face. `S` shorthand builds the six names.
 * Face order +x -x +y -y +z -z.
 */
const S = (px, nx, py, ny, pz, nz) => [px, nx, py, ny, pz, nz];
const E = "edge_leather", P = "page_edge", T = "trim";

/**
 * The parts of the closed book. `group` says what moves: "base" stays, "cover" and the leaves turn about the spine line at `pivot`
 * ([x, y] in units; the hinge runs along z). `drop` is how far a turned part sinks while it lands on the left side (units).
 */
export const PARTS = [
  {name: "backBoard", group: "base", box: [2, 0, 0, 11, 1, 14], skin: S(E, E, "endpaper", "cover_back", E, E)},
  {name: "spineCore", group: "base", box: [0, 0, 0, 2, 6, 14], skin: S("spine_cap", "spine_cap", "spine_top", "spine_top", E, E)},
  {name: "spineBulge", group: "base", box: [-1, 1, 0, 0, 5, 14], skin: S("spine_cap", "spine", "spine_top", "spine_top", E, E)},
  {name: "basePages", group: "base", box: [2, 1, 1, 10, 3, 13], skin: S(P, P, "page_right", P, P, P)},
  {name: "leaf1", group: "leaf1", pivot: [2, 3.5], drop: 1, box: [2, 3, 1, 10, 4, 13], skin: S(P, P, "page_blank", "page_left", P, P)},
  {name: "leaf2", group: "leaf2", pivot: [2, 4.5], drop: 3, box: [2, 4, 1, 10, 5, 13], skin: S(P, P, "page_blank", "page_left", P, P)},
  {name: "cover", group: "cover", pivot: [2, 5.5], drop: 5, box: [2, 5, 0, 11, 6, 14], skin: S(E, E, "cover_front", "endpaper", E, E)},
  {name: "capHead", group: "cover", pivot: [2, 5.5], drop: 5, box: [9, 6, 0, 11, 7, 2], skin: S(T, T, T, T, T, T)},
  {name: "capTail", group: "cover", pivot: [2, 5.5], drop: 5, box: [9, 6, 12, 11, 7, 14], skin: S(T, T, T, T, T, T)},
  {name: "clasp", group: "cover", pivot: [2, 5.5], drop: 5, box: [11, 3, 6, 12, 6, 8], skin: S(T, T, T, T, T, T)},
];

/** Closed book size in units: width (x, spine bulge to clasp), height (y), length (z). */
export const SIZE = {w: 13, h: 7, l: 14};
/** Centre of the closed book's footprint in x and z (units, from the spine bulge to the clasp, head to tail). */
export const FOOT = [5.5, 7];
/** Where the right page's top is when the book is open, and the rectangle of the page the picture covers: x0, z0, x1, z1 (units). It is the middle of the right page's gilt frame (bookart.js FRAME_W, FRAME_H: one texel of the page is one unit). */
export const PAGE_TOP = 3, PANEL_RECT = [3, 2, 9, 9];

/**
 * Pure function. The four corners of one face of a box, top-left, bottom-left, bottom-right, top-right as seen from outside (so the
 * quad is counter-clockwise from outside), with the texture's (s, t) of each: s runs right, t runs down as the face is read. On the
 * top face the head (z = 0) is up and the spine side left.
 *
 * @param {number[]} box - [x0, y0, z0, x1, y1, z1]
 * @param {number} face - index in +x -x +y -y +z -z
 * @returns {{p: number[], s: number, t: number}[]}
 *
 * @example faceCorners([0, 0, 0, 2, 3, 4], 2).map(c => c.p) // [[0, 3, 0], [0, 3, 4], [2, 3, 4], [2, 3, 0]]
 * @example faceCorners([0, 0, 0, 2, 3, 4], 0)[0] // {p: [2, 3, 4], s: 0, t: 0}
 */
export function faceCorners([x0, y0, z0, x1, y1, z1], face) {
  const at = (s, t) => ({
    0: {p: [x1, y1 - t * (y1 - y0), z1 - s * (z1 - z0)], s, t},
    1: {p: [x0, y1 - t * (y1 - y0), z0 + s * (z1 - z0)], s, t},
    2: {p: [x0 + s * (x1 - x0), y1, z0 + t * (z1 - z0)], s, t},
    3: {p: [x1 - s * (x1 - x0), y0, z0 + t * (z1 - z0)], s, t},
    4: {p: [x0 + s * (x1 - x0), y1 - t * (y1 - y0), z1], s, t},
    5: {p: [x1 - s * (x1 - x0), y1 - t * (y1 - y0), z0], s, t},
  }[face]);
  return [at(0, 0), at(0, 1), at(1, 1), at(1, 0)];
}

/** Texel inset: a face samples this far inside its region so a nearest lookup at the very edge never lands in the next region. */
const INSET = 0.02;

/**
 * Pure function. The quads of one part, positions in units relative to `origin`, texture coordinates into the 64 x 64 atlas (row 0 at
 * v = 0). Corners counter-clockwise from outside, in the quad format of itemmesh.js.
 *
 * @param {{box: number[], skin: string[]}} part
 * @param {number[]} [origin] - [x, y, z] subtracted from every position
 * @returns {{face: number, corners: number[][], uv: number[][]}[]}
 *
 * @example partQuads(PARTS[0]).length // 6
 * @example partQuads({box: [0, 0, 0, 1, 1, 1], skin: Array(6).fill("trim")})[2].face // 2
 */
export function partQuads({box, skin}, origin = [0, 0, 0]) {
  return skin.map((name, face) => {
    const [rx, ry, rw, rh] = REGIONS[name];
    const corners = faceCorners(box, face);
    return {
      face, corners: corners.map(c => c.p.map((v, a) => v - origin[a])),
      uv: corners.map(c => [(rx + INSET + c.s * (rw - 2 * INSET)) / ATLAS_SIZE, (ry + INSET + c.t * (rh - 2 * INSET)) / ATLAS_SIZE]),
    };
  });
}

/**
 * Pure function. The whole closed book as one list of quads, centred (x, z on the footprint's middle, y on the middle of the height), so an
 * item model is one geometry.
 *
 * @returns {{face: number, corners: number[][], uv: number[][]}[]}
 *
 * @example closedQuads().length // 60: ten boxes of six faces
 * @example Math.max(...closedQuads().flatMap(q => q.corners.map(c => c[1]))) // 3.5: half the height
 */
export function closedQuads() {
  const origin = [FOOT[0], SIZE.h / 2, FOOT[1]];
  return PARTS.flatMap(part => partQuads(part, origin));
}

const clamp01 = x => Math.min(1, Math.max(0, x));
const smooth = x => { const c = clamp01(x); return c * c * (3 - 2 * c); };

/**
 * Pure function. How far each moving part has turned when the book is `open` (0 closed, 1 open) of the way through its opening, as shares
 * 0..1 of a half turn. The cover goes first, the upper leaf follows, then the lower leaf, so the pages riffle over; the panel on the right
 * page fades in last. Closing plays it backwards.
 *
 * @param {number} open - 0..1
 * @returns {{cover: number, leaf2: number, leaf1: number, panel: number}}
 *
 * @example bookPose(0) // {cover: 0, leaf2: 0, leaf1: 0, panel: 0}
 * @example bookPose(1) // {cover: 1, leaf2: 1, leaf1: 1, panel: 1}
 * @example bookPose(0.5).cover // 1: the cover is already flat when the leaves are half way
 */
export function bookPose(open) {
  const span = (a, b) => smooth((open - a) / (b - a));
  return {cover: span(0, 0.5), leaf2: span(0.3, 0.72), leaf1: span(0.42, 0.86), panel: span(0.86, 1)};
}

/**
 * Pure function. Position and angle of a turning part for its share of a half turn: it swings over the top about the spine line, and
 * sinks from the height it started at to where it lands on the left, in the second half of the swing.
 *
 * @param {{pivot: number[], drop: number}} part
 * @param {number} share - 0..1 from bookPose
 * @returns {{angle: number, y: number}} angle about z in radians; y is the pivot height in units
 *
 * @example turnOf({pivot: [2, 5.5], drop: 5}, 0) // {angle: 0, y: 5.5}
 * @example turnOf({pivot: [2, 5.5], drop: 5}, 1) // {angle: Math.PI, y: 0.5}
 */
export function turnOf(part, share) {
  return {angle: Math.PI * share, y: part.pivot[1] - part.drop * smooth((share - 0.5) * 2)};
}
