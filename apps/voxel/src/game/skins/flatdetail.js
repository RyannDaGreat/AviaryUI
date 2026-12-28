/**
 * Flat detail: finds parts of a box model that are surface detail built as geometry (an eye box on a face, a spot box on a flank, a belt strip
 * on a body) and turns them into paint on the part they sit on (owner, Sat: "using geometry to make what could have been and should have been a texture").
 *
 * THE RULE (written down once; tests/flat_detail.mjs enforces it):
 *  - Geometry stays where it changes the SILHOUETTE or has real volume: a part whose box sticks out of the surface it sits on by more than
 *    one texel (snouts, muzzles, ears, horns, beaks, tails, hats, limbs, a nose of a person, the rounded eyeball of a frog or an insect).
 *  - Texture is where it only changes colour or pattern at the surface: a part that touches a bigger part and sticks out of it, in no direction,
 *    by more than BUMP_ABS blocks (one texel at the blocks' 16 texels per block) or BUMP_REL of the host's smallest side (so on a tiny creature the
 *    allowance is smaller). That covers a flush decal and an accent bump. Eyes of mammals, spots, patches, stripes, nostrils, mouths, buttons, belts,
 *    belly panels. Such a part is `flat`: it is not drawn as a box, the part it sits on gets a `decals` entry, and the skin painter (skins/paint.js
 *    mark `decal`) paints the colour onto the faces it touched.
 *  - A part that swings about its pivot (its box middle is not at its pivot: a limb, a wing, a jaw) is a limb, not a marking. A glowing part is drawn
 *    unlit and bright; a texture is lit and cannot glow, so a glowing part stays geometry. A part marked `solid: "reason"` stays geometry (the code
 *    shows, hides or scales it at run time: it is not a marking any more).
 *
 * Everything here is pure: it reads a part list (animals.js `part`: name, parent, size, pivot, offset, rot) in its rest pose.
 */
import * as THREE from "three";

/** Blocks. One texel of the skin atlas at the blocks' density (TEXELS_PER_BLOCK 16): a bump that sticks out by less than this is below what a texel can show as relief. */
export const BUMP_ABS = 1 / 16;
/** Share of the host's smallest side: on a small creature a bump must be smaller than one texel's worth of the host (a finch's head is 0.12 wide). */
export const BUMP_REL = 0.2;
/** Blocks. A candidate whose outer side stops more than this short of the host's surface does not touch it (it is buried inside the host and cannot be seen). */
const TOUCH = 0.004;
/** A candidate turned by more than this many radians against its host is not a flat marking (an ear, a fin): it is shaped. */
const ALIGNED = 0.15;
/** Blocks. A part whose box middle is farther than this from its pivot swings about the pivot (a limb, a wing, a jaw): it moves against the surface, so it is not a marking. */
const SWING = 0.002;
/** Blocks. A marking whose second largest side is below half a texel is below what the skin can show (a glint 0.025 across; a mouth 0.03 thick still shows): it is left out, not painted as a whole texel. */
const MIN_SIDE = 0.028;
/** Face names by axis (0 x, 1 y, 2 z) and sign: skins/paint.js FACE_NAMES, the front of a creature is -z. */
const FACE_OF = [["left", "right"], ["bottom", "top"], ["front", "back"]];

const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), tmpV = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1);

/**
 * Pure function (a fresh result each call). Every part's box in the rest pose: the matrix of the box frame (origin at the box's middle, axes of the part, no scale)
 * in model space, and its half sizes. A parent that is not in the list (root) is the model frame.
 *
 * @param {object[]} parts - parent first, animals.js `part` records
 * @returns {Map<string, {m: THREE.Matrix4, half: number[], node: THREE.Matrix4}>} node: the part's pivot frame (children hang on it)
 * @example restBoxes([{name: "a", parent: "root", size: [1, 2, 1], pivot: [0, 1, 0], offset: [0, 0.5, 0]}]).get("a").m.elements[13] // 1.5
 */
export function restBoxes(parts) {
  const out = new Map();
  for (const p of parts) {
    const parent = out.get(p.parent)?.node ?? new THREE.Matrix4();
    const node = parent.clone().multiply(tmpM.compose(tmpV.set(...p.pivot), tmpQ.setFromEuler(tmpE.set(...(p.rot ?? [0, 0, 0]))), ONE));
    const m = node.clone().multiply(new THREE.Matrix4().makeTranslation(...p.offset));
    out.set(p.name, {m, node, half: p.size.map(s => s / 2)});
  }
  return out;
}

/** Pure function. The angle (radians) between two boxes' frames, folded by quarter turns (a box turned 90 degrees is the same box). */
function misalignment(host, box) {
  const q = new THREE.Quaternion().setFromRotationMatrix(host.m.clone().invert().multiply(box.m));
  const fold = 2 * Math.acos(Math.min(1, Math.abs(q.w))) % (Math.PI / 2);
  return Math.min(fold, Math.PI / 2 - fold);
}

/** Pure function. The most a bump may stick out of a host to count as flat. @example bumpLimit([0.28, 0.27, 0.26]) // 0.0625 */
export const bumpLimit = hostSize => Math.min(BUMP_ABS, BUMP_REL * Math.min(...hostSize));

/**
 * Pure function. Whether box `c` is a flat marking on host `h`: how it sits, or null. Its extent along each host axis is found in the host's frame; it may
 * stick out of the host by at most the bump limit in every direction, and must reach the surface on at least one side (a part that floats a few hundredths off
 * the face, a glint on an eye, counts: it lies within the texel of the surface).
 *
 * @returns {{out: number, lo: number[], hi: number[], faces: string[]}|null} out: the most it sticks out (blocks); lo, hi: its extent as shares of the host box
 *   (x from the left side, y from the bottom, z from the front: skins/paint.js voxelOf), faces: the faces of the host it reaches
 */
function sitsOn(hostBox, hostSize, cBox) {
  const toHost = hostBox.m.clone().invert().multiply(cBox.m), lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    const v = new THREE.Vector3(sx * cBox.half[0], sy * cBox.half[1], sz * cBox.half[2]).applyMatrix4(toHost);
    for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], v.getComponent(a)); hi[a] = Math.max(hi[a], v.getComponent(a)); }
  }
  const limit = bumpLimit(hostSize), faces = [];
  let out = 0;
  for (let a = 0; a < 3; a++) {
    const h = hostBox.half[a];
    out = Math.max(out, hi[a] - h, -h - lo[a]);
    if (lo[a] > h + limit || hi[a] < -h - limit) return null; // beside the host or farther off its surface than a texel: not on it
    if (hi[a] >= h - TOUCH) faces.push(FACE_OF[a][1]);
    if (lo[a] <= -h + TOUCH) faces.push(FACE_OF[a][0]);
  }
  if (out > limit || !faces.length) return null;
  const share = (v, a) => Math.min(1, Math.max(0, (v + hostBox.half[a]) / (2 * hostBox.half[a])));
  return {out, faces, lo: lo.map(share), hi: hi.map(share)};
}

/**
 * Pure function. The flat markings of a model and what each sits on: parts the rule at the top of this file makes paint. A marking is only counted when the part
 * it sits on stays a box of its own (a glint on an eye that is itself a marking is painted on the head the eye sits on).
 *
 * @param {object[]} parts - parent first, animals.js `part` records ({name, parent, size, pivot, offset, rot?, hex, glow?, hidden?, plain?, solid?})
 * @returns {Array<{part: string, host: string, faces: string[], out: number, lo: number[], hi: number[], size: number[], hex: string, glow: boolean, seen: boolean}>}
 *   in part order; glow parts are listed (glow: true) but are never made paint; seen: whether the paint is big enough to show (a second side of at least half a texel)
 * @example flatDetails([{name: "head", parent: "root", size: [0.3, 0.3, 0.3], pivot: [0, 1, 0], offset: [0, 0, 0], hex: "#fff"}, {name: "eyeL", parent: "head", size: [0.06, 0.06, 0.03], pivot: [-0.08, 0, -0.15], offset: [0, 0, 0], hex: "#000"}])[0].faces // ["front"]
 */
export function flatDetails(parts) {
  const boxes = restBoxes(parts), byName = new Map(parts.map(p => [p.name, p]));
  const volume = p => p.size[0] * p.size[1] * p.size[2];
  const descends = (p, ancestor) => { for (let q = byName.get(p.parent); q; q = byName.get(q.parent)) if (q === ancestor) return true; return false; };
  const drawn = p => !p.hidden && !p.glow && !p.plain;
  const candidate = p => !p.hidden && !p.solid && !p.plain && p.offset.every(v => Math.abs(v) <= SWING);
  /** The best host for candidate `c` among the parts `hostOk` accepts: the one it sticks out of least, then the smaller one. */
  const findHost = (c, hostOk) => {
    let best = null;
    for (const h of parts) {
      if (h === c || !drawn(h) || !hostOk(h) || volume(h) <= volume(c) || descends(h, c) || misalignment(boxes.get(h.name), boxes.get(c.name)) > ALIGNED) continue;
      const on = sitsOn(boxes.get(h.name), h.size, boxes.get(c.name));
      if (on && (!best || on.out < best.on.out || (on.out === best.on.out && volume(h) < volume(best.h)))) best = {h, on};
    }
    return best;
  };
  const flat = new Map(); // candidate name -> {h, on}
  for (const c of parts) if (candidate(c)) { const hit = findHost(c, () => true); if (hit) flat.set(c.name, hit); }
  // a marking must sit on a part that stays a box: where its host is a marking too, look again among the others; where there is none, it stays a box
  for (let changed = true; changed;) {
    changed = false;
    for (const [name, {h}] of [...flat]) {
      if (!flat.has(h.name)) continue;
      const hit = findHost(byName.get(name), other => !flat.has(other.name));
      if (hit) flat.set(name, hit); else flat.delete(name);
      changed = true;
    }
  }
  return parts.filter(p => flat.has(p.name)).map(p => {
    const hit = flat.get(p.name);
    return {part: p.name, host: hit.h.name, faces: hit.on.faces, out: hit.on.out, lo: hit.on.lo, hi: hit.on.hi, size: p.size, hex: p.hex, glow: !!p.glow, seen: showsAsPaint(p.size)};
  });
}

/**
 * Pure function. A box as shares of a host box: where a part of the given size and middle lies in the host (x from the left side, y from the bottom, z from the front, each 0 to 1,
 * clamped). Both middles are in the same frame (the host's node), the boxes have the same axes.
 *
 * @param {number[]} hostSize @param {number[]} hostMiddle @param {number[]} size @param {number[]} middle
 * @returns {{lo: number[], hi: number[]}}
 * @example shareOf([0.4, 0.4, 0.4], [0, 0, 0], [0.1, 0.1, 0.04], [0.1, 0, -0.2]) // {lo: [0.625, 0.375, 0], hi: [0.875, 0.625, 0.05]} (an eye on the front face)
 */
export function shareOf(hostSize, hostMiddle, size, middle) {
  const at = (v, a) => Math.min(1, Math.max(0, (v - hostMiddle[a] + hostSize[a] / 2) / hostSize[a]));
  return {lo: size.map((s, a) => at(middle[a] - s / 2, a)), hi: size.map((s, a) => at(middle[a] + s / 2, a))};
}

/** Pure function. Whether a part of this size is big enough to show as paint: its second largest side is at least MIN_SIDE. @example showsAsPaint([0.05, 0.06, 0.03]) // true @example showsAsPaint([0.025, 0.025, 0.02]) // false */
export const showsAsPaint = size => [...size].sort((a, b) => b - a)[1] >= MIN_SIDE;

/** Result cache of `flatten` by the model's shape (the same model is built for every copy of a creature). */
const FLATTENED = new Map();

/** Pure function. A key that is the same for two part lists that draw the same boxes. */
const shapeKey = parts => parts.map(p => `${p.name}|${p.parent}|${p.size}|${p.pivot}|${p.offset}|${p.rot ?? ""}|${p.hex}|${+!!p.glow}${+!!p.hidden}${+!!p.plain}${p.solid ? 1 : 0}${p.deco ? 1 : 0}${p.decal ? 1 : 0}${p.decalKey ?? ""}`).join(";");

/**
 * Query (cached by the model's shape). The model with its flat markings turned into paint: each such part comes back marked `flat: true` (a node with no box), and the
 * part each sits on carries `decals`, a list of `{lo, hi, c}` (`lo`, `hi` the painted block as shares of its host box, `c` the colour) in part order, with `decalKey`
 * (one string for the list, for the skin cache). Parts that stay boxes are returned as they were. The list is marked `flattened`, so a second call returns it as is.
 *
 * @param {object[]} parts - parent first; a part authored with `decal: true` must turn out flat (this throws when it does not)
 * @returns {object[]} new part records; `flattened` is true on the array
 * @example flatten([{name: "b", parent: "root", size: [1, 1, 1], pivot: [0, 1, 0], offset: [0, 0, 0], hex: "#fff"}, {name: "s", parent: "b", size: [1.02, 0.4, 0.4], pivot: [0, 0, 0], offset: [0, 0, 0], hex: "#000"}]).map(p => p.flat ?? false) // [false, true]
 */
export function flatten(parts) {
  if (parts.flattened) return parts;
  const key = shapeKey(parts);
  if (!FLATTENED.has(key)) {
    const marks = flatDetails(parts).filter(f => !f.glow), by = new Map(marks.map(f => [f.part, f]));
    for (const p of parts) if (p.decal && !by.has(p.name)) throw new Error(`flatten: ${p.name} is marked decal but is not a flat marking: it sticks out of every part it touches by more than a texel, touches none, swings, glows or is turned (skins/flatdetail.js)`);
    const decals = new Map();
    for (const f of marks) if (f.seen) decals.set(f.host, [...(decals.get(f.host) ?? []), {lo: f.lo.map(round3), hi: f.hi.map(round3), c: f.hex}]);
    const out = parts.map(p => {
      const mine = decals.get(p.name);
      return {...p, ...(by.has(p.name) ? {flat: true} : {}), ...(mine ? {decals: mine, decalKey: JSON.stringify(mine)} : {})};
    });
    out.flattened = true;
    FLATTENED.set(key, out);
  }
  return FLATTENED.get(key);
}

/** Pure function. A number to three places, for stable cache keys. @example round3(0.123456) // 0.123 */
const round3 = v => Math.round(v * 1000) / 1000;

/**
 * Pure function. What a flat part is, from its name: eye, spot, stripe, mouth, clothing, patch, or other. For the report's grouping only; the rule above does not read it.
 * @example detailClass("eyeL") // "eye"
 * @example detailClass("spot2") // "spot"
 * @example detailClass("nostrilR") // "mouth"
 * @example detailClass("zzz") // "other"
 */
export function detailClass(name) {
  const n = name.toLowerCase();
  if (/^(eye|pup|iris|glint|lens|brow|lid)/.test(n)) return "eye";
  if (/(spot|blot|speck|freckle|dapple|patch|splotch|fleck|mottle|dot\d|wart)/.test(n)) return "spot";
  if (/(stripe|band|ring|bar\d|streak|mark|seam|rib\d)/.test(n)) return "stripe";
  if (/(nose|nostril|mouth|lip|tongue|tooth|teeth|fang|gum|smile|grin|maw)/.test(n)) return "mouth";
  if (/(belt|button|buckle|strap|stitch|sash|pocket|badge|rivet|bolt|trim|hem|cuff|collar|apron|scarf|boot|shirt|placket|knee)/.test(n)) return "clothing";
  if (/(belly|chest|bib|front|panel|blaze|sock|face|cheek|throat|breast|underside|saddle|cover|skin|back)/.test(n)) return "patch";
  return "other";
}
