/**
 * The mesh of a spline track (a coaster): two steel I-section rails (a bright head, a blue-grey web) bolted by tie plates to painted steel ties across them, joints with fish plates,
 * and a chain between the rails along a chain lift. Boxes with baked shade and the game's steel shading (boxmesh.js): the sun glints on the rail heads and the sky shows in them,
 * and the day's light dims the colours and the shine together. Square pixels, no round tubes.
 * Palette: steel (bright head, blue-grey web), dark steel plates and bolts, ties painted blue, a dark chain.
 */
import * as THREE from "three";
import {vec} from "../rails/track.js";
import {addBox, buildTrackMesh, newParts} from "./boxmesh.js";

/** Colours: rail head, rail web, tie plate, bolt head, fish plate, painted tie, chain. */
export const COLOUR = {head: 0xd2dae6, web: 0x8795ab, plate: 0x5b6676, bolt: 0xf0f4fa, fish: 0xb4c0d2, tie: 0x35557f, chain: 0x4b505d};
/**
 * Rail gauge (half distance between rails) and the rail's section, all in blocks: head (width, height), web (width, height), the tie plate (width across, thickness, length along), a bolt's size and
 * where the four bolts of a plate sit (across the rail's middle, along the tie), the fish plate (width, height, length) and the blocks between two joints. The rail's top is the track point.
 * The foot of the web and the plate end at the tie's top (TIE drop minus half its thickness), so ties and the clearance of the body (themepark/coaster.js BODY) are as before.
 * SEMANTIC BINDING: coaster-body (trackmesh.js TIE and RAIL; tests/coherence/coaster.mjs CLEARANCE).
 */
export const RAIL = {half: 0.42, head: [0.16, 0.05], web: [0.05, 0.05], plate: [0.26, 0.02, 0.2], bolt: 0.035, boltAt: [0.095, 0.07], fish: [0.04, 0.04, 0.3], jointGap: 4};
/** Tie size (length across, thickness, width along), spacing, chain link size and spacing, all in blocks, and the drop of a tie's centre under the track point. */
export const TIE = {length: 1.3, thick: 0.1, wide: 0.24, gap: 1, drop: 0.17}, LINK = {size: 0.16, gap: 0.5};

/** Pure function. A hex colour as [r, g, b] in 0..1 (sRGB converted to the linear working space of the vertex colours). @example rgbOf(0xffffff) // [1, 1, 1] */
export const rgbOf = hex => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };

/** Pure function. A point `v` blocks along an axis from a centre. @example along([1, 2, 3], [0, 1, 0], -0.5) // [1, 1.5, 3] */
const along = (c, axis, v) => c.map((x, k) => x + axis[k] * v);

/**
 * Command. One piece of rail, `len` half length: its head on top (level with the track point at `top`), under it the web down to the plate.
 *
 * @param {ReturnType<typeof newParts>} parts @param {number[]} top - the track point over the rail's middle
 * @param {number[][]} axes - [S, U, T] across, up, along @param {number} len - half length of the piece
 * @param {{head: number[], web: number[]}} [rgb] - colours of the head and the web
 */
export function addSteelRail(parts, top, [S, U, T], len, rgb = {head: rgbOf(COLOUR.head), web: rgbOf(COLOUR.web)}) {
  const [hw, hh] = RAIL.head, [ww, wh] = RAIL.web;
  addBox(parts.steel, along(top, U, -hh / 2), [S, U, T], [hw / 2, hh / 2, len], rgb.head);
  addBox(parts.steel, along(top, U, -hh - wh / 2), [S, U, T], [ww / 2, wh / 2, len], rgb.web);
}

/** Command. The plate under a rail at a tie, with its four bolts. `top` is the track point over the rail's middle. */
export function addTiePlate(parts, top, [S, U, T]) {
  const [pw, pt, pl] = RAIL.plate, y = RAIL.head[1] + RAIL.web[1], [bx, bz] = RAIL.boltAt, b = RAIL.bolt / 2;
  addBox(parts.steel, along(top, U, -y - pt / 2), [S, U, T], [pw / 2, pt / 2, pl / 2], rgbOf(COLOUR.plate));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) addBox(parts.steel, along(along(along(top, U, -y + b), S, sx * bx), T, sz * bz), [S, U, T], [b, b, b], rgbOf(COLOUR.bolt));
}

/** Command. The fish plate of a joint: a bar on each side of the web, with a bolt head on each. */
export function addFishPlate(parts, top, [S, U, T]) {
  const [fw, fh, fl] = RAIL.fish, y = RAIL.head[1] + fh / 2, b = RAIL.bolt / 2;
  for (const side of [-1, 1]) {
    const at = along(top, S, side * (RAIL.web[0] / 2 + fw / 2));
    addBox(parts.steel, along(at, U, -y), [S, U, T], [fw / 2, fh / 2, fl / 2], rgbOf(COLOUR.fish));
    for (const sz of [-1, 1]) addBox(parts.steel, along(along(along(at, S, side * (fw / 2 + b)), T, sz * fl * 0.3), U, -y), [S, U, T], [b, b, b], rgbOf(COLOUR.bolt));
  }
}

/**
 * Query. The mesh of a track.
 *
 * @param {import("../rails/track.js").Track} track
 * @returns {{mesh: THREE.Group, setBright: (k: number) => void, dispose: () => void}}
 */
export function trackMesh(track) {
  const parts = newParts(), [tie, chain] = [COLOUR.tie, COLOUR.chain].map(rgbOf);
  const frame = i => { const T = track.T[i], U = track.U[i]; return {T, U, S: vec.cross(T, U), p: track.P[i]}; };
  const per = Math.max(1, Math.round(0.5 / track.h)), tieEvery = Math.max(1, Math.round(TIE.gap / track.h)), linkEvery = Math.max(1, Math.round(LINK.gap / track.h)), jointEvery = per * 2 * RAIL.jointGap;
  const onChain = s => track.zones.some(z => z.kind === "chain" && s >= z.from && s <= z.to);
  for (let i = 0; i + per < track.n; i += per) {
    const a = frame(i), b = frame(i + per), T = vec.unit(vec.sub(b.p, a.p)), len = vec.len(vec.sub(b.p, a.p)) / 2 + 0.02;
    const U = vec.unit(vec.lerp3(a.U, b.U, 0.5)), S = vec.unit(vec.cross(T, U)), mid = vec.lerp3(a.p, b.p, 0.5);
    for (const side of [-1, 1]) {
      const top = along(mid, S, side * RAIL.half);
      addSteelRail(parts, top, [S, U, T], len);
      if (i % jointEvery === 0) addFishPlate(parts, top, [S, U, T]);
    }
  }
  for (let i = 0; i < track.n; i += tieEvery) {
    const f = frame(i), axes = [f.S, f.U, f.T];
    addBox(parts.painted, along(f.p, f.U, -TIE.drop), axes, [TIE.length / 2, TIE.thick / 2, TIE.wide / 2], tie);
    for (const side of [-1, 1]) addTiePlate(parts, along(f.p, f.S, side * RAIL.half), axes);
  }
  for (let i = 0; i < track.n; i += linkEvery) {
    if (!onChain(i * track.h)) continue;
    const f = frame(i);
    addBox(parts.steel, along(f.p, f.U, -(TIE.drop - TIE.thick)), [f.S, f.U, f.T], [LINK.size / 2, LINK.size / 2, LINK.size / 2], chain);
  }
  return buildTrackMesh(parts);
}
