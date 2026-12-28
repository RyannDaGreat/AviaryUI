/**
 * Great coasters, the rails of the new styles (main thread; the older styles use themepark/trackmesh.js): merged geometries of boxes with vertex colours and the game's steel shading
 * (themepark/boxmesh.js), dimmed by a single multiplier for the light of the day, like the park's coaster. The styles differ in their look (a `LOOK`): a wooden coaster's rails are stacked
 * timber with a steel strap on top (that glints) and its ties are dark oak; an inverted coaster's rails and ties are drawn `hang` blocks over the cart's path along the up vector, hung from
 * a painted beam by steel stems (the gantries of supports.js hold the beam); a launch coaster's rails are the park's steel I-rails and its ties along the boost zone are bright blue and white
 * (the magnets). `greatMesh` gives the same object as `trackMesh`: {mesh, setBright, dispose}.
 */
import {vec} from "../rails/track.js";
import {trackMesh, TIE, LINK, RAIL, rgbOf, addSteelRail, addTiePlate, addFishPlate} from "../themepark/trackmesh.js";
import {addBox, buildTrackMesh, newParts, MATT} from "../themepark/boxmesh.js";
import {HANG_BEAM, railHang} from "./body.js";

/** The beam over an inverted coaster's rails (half width, half height) and the stems from the rails up to it (half size, blocks between two stems). */
const BEAM = {half: 0.2, high: 0.15}, STEM = {half: 0.05, gap: 2};
/** The strap of iron on a wooden rail: half width and height over the rail's top. */
const STRAP = {half: 0.06, high: 0.03};

/**
 * Colours and sections by style. `rail` and `tie`: colours; `railSize`: [width, height] of a rail; `strap`: a timber rail (with this colour of steel strap on it); `steel`: the park's I-rails
 * instead; `boost`: colours of the two kinds of tie in a boost zone (alternating), if any.
 */
const LOOK = {
  wooden: {rail: 0x8a6a42, tie: 0x4a3322, railSize: [0.2, 0.2], strap: 0xc4ccd8},
  inverted: {rail: 0x5a6578, tie: 0x2c3a52, railSize: [0.14, 0.14], beam: 0x4a6a9a, stem: 0x8795ab},
  launch: {tie: 0x35557f, steel: true, boost: [0x2fb4e8, 0xe8f4ff]},
};
/** Colour of the chain. */
const CHAIN = 0x4b505d;

/**
 * Query. The mesh of a great coaster's track in a style: the park's track mesh for the older styles, `LOOK` for wooden, inverted and launch.
 *
 * @param {import("../rails/track.js").Track} track @param {string} style
 * @returns {{mesh: import("three").Group, setBright: (k: number) => void, dispose: () => void}}
 */
export function greatMesh(track, style) {
  const look = LOOK[style];
  if (!look) return trackMesh(track);
  const parts = newParts(), hang = railHang(style), timber = !!look.strap;
  const frame = i => { const T = track.T[i], U = track.U[i]; return {T, U, S: vec.cross(T, U), p: track.P[i].map((v, k) => v + U[k] * hang)}; }; // the rails, over the cart's path on an inverted coaster
  const per = Math.max(1, Math.round(0.5 / track.h)), tieEvery = Math.max(1, Math.round(TIE.gap / track.h)), linkEvery = Math.max(1, Math.round(LINK.gap / track.h)), stemEvery = Math.max(1, Math.round(STEM.gap / track.h)), jointEvery = per * 2 * RAIL.jointGap;
  const inZone = (kind, s) => track.zones.some(z => z.kind === kind && s >= z.from && s <= z.to);
  const [rail, tie, chain, strap, beam, stem] = [look.rail, look.tie, CHAIN, look.strap, look.beam, look.stem ?? look.rail].map(c => c === undefined ? null : rgbOf(c)), boost = look.boost?.map(rgbOf);
  const [railW, railH] = look.railSize ?? [0, 0], railPart = parts[timber ? MATT : "steel"], tiePart = parts[timber ? MATT : "painted"];
  for (let i = 0; i + per < track.n; i += per) {
    const a = frame(i), b = frame(i + per), T = vec.unit(vec.sub(b.p, a.p)), len = vec.len(vec.sub(b.p, a.p)) / 2 + 0.02;
    const U = vec.unit(vec.lerp3(a.U, b.U, 0.5)), S = vec.unit(vec.cross(T, U)), mid = vec.lerp3(a.p, b.p, 0.5);
    for (const side of [-1, 1]) {
      const top = mid.map((v, k) => v + S[k] * side * RAIL.half);
      if (look.steel) { addSteelRail(parts, top, [S, U, T], len); if (i % jointEvery === 0) addFishPlate(parts, top, [S, U, T]); continue; }
      const at = top.map((v, k) => v - U[k] * railH / 2); // the rail hangs from the track point: its top is level with it
      addBox(railPart, at, [S, U, T], [railW / 2, railH / 2, len], rail);
      if (timber) addBox(parts.steel, at.map((v, k) => v + U[k] * (railH / 2 + STRAP.high)), [S, U, T], [STRAP.half, STRAP.high, len], strap);
    }
    if (look.beam) addBox(parts.painted, mid.map((v, k) => v + U[k] * HANG_BEAM), [S, U, T], [BEAM.half, BEAM.high, len], beam);
  }
  for (let i = 0, n = 0; i < track.n; i += tieEvery, n++) {
    const f = frame(i), magnet = boost && inZone("boost", i * track.h);
    addBox(tiePart, f.p.map((v, k) => v - f.U[k] * TIE.drop), [f.S, f.U, f.T], [TIE.length / 2, TIE.thick / 2, TIE.wide / 2], magnet ? boost[n & 1] : tie);
    if (look.steel) for (const side of [-1, 1]) addTiePlate(parts, f.p.map((v, k) => v + f.S[k] * side * RAIL.half), [f.S, f.U, f.T]);
  }
  if (look.beam) for (let i = 0; i < track.n; i += stemEvery) {
    const f = frame(i);
    addBox(parts.steel, f.p.map((v, k) => v + f.U[k] * HANG_BEAM / 2), [f.S, f.U, f.T], [STEM.half, HANG_BEAM / 2, STEM.half], stem);
  }
  for (let i = 0; i < track.n; i += linkEvery) {
    if (!inZone("chain", i * track.h)) continue;
    const f = frame(i);
    addBox(parts.steel, f.p.map((v, k) => v - f.U[k] * (TIE.drop - TIE.thick)), [f.S, f.U, f.T], [LINK.size / 2, LINK.size / 2, LINK.size / 2], chain);
  }
  return buildTrackMesh(parts);
}
