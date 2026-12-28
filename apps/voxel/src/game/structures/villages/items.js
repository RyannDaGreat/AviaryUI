/**
 * The things a village lot can hold besides a home: barn, crop field, well, market stall, kitchen garden, wood pile, haystack, a bench with a
 * lamp. Each item is {kind, hw, d, margins, ...}; `itemSpec` makes one from a kind and a random stream, `drawItem` draws it on its pad.
 * Every item stands on a lot like a house (front row v = -1, body v = 0 .. d - 1, u across), so lots treat them all the same.
 */
import {ID} from "../../blocks.js";
import {pick} from "../kit.js";
import {furnId} from "../../furniture/place.js";
import {SHOP_KEYS} from "../../trades.js";
import {drawWell, drawLamp, drawFarm} from "../buildings.js";
import {frontSpec, drawFront} from "../../shops/fronts.js";
import {drawHome, homeFrame, offsetFrame, B} from "./homes.js";
import {drawChurch, drawForge, drawMill} from "./landmarks.js";
import {weather} from "./age.js";
import {drawMound} from "./mound.js";
import {homeSpec} from "./spec.js";
import {padRect} from "./pads.js";
import {lotOf} from "./lots.js";
import {archSpec, drawArch, ARCH_HW, ARCH_D} from "./arch.js";

/** Cells of clear air above a pad that holds a home: storeys of four blocks, the roof and a margin for trees. */
const HOME_CLEAR_BASE = 8, ROOF_CLEAR_PER_HW = 1, ITEM_CLEAR = 12;
/** Canopy colours of market stalls. */
export const CANOPIES = [["red", "white"], ["blue", "white"], ["yellow", "orange"], ["green", "white"], ["teal", "yellow"]];
/** Garden crop pairs: rows alternate between the two. */
const CROP_ROWS = [[ID.sprout_a, ID.sprout_b], [ID.flower_sunpoppy, ID.sprout_b], [ID.berry_bush, ID.sprout_a], [ID.flower_bluebell, ID.flower_pinkwhorl]];
/** Sizes (half width, depth) of the fixed items. */
/** Bit shift of the seed that picks the stall's shop theme (the low bit already decides whether the stall is manned). */
const STALL_SHOP_SHIFT = 3;
const SIZES = {hearth: [2, 3], barn: [3, 9], field: [4, 7], well: [1, 3], stall: [2, 3], garden: [2, 4], woodpile: [1, 2], haystack: [1, 3], bench: [1, 2], church: [2, 11], forge: [2, 5], mill: [2, 5], arch: [ARCH_HW, ARCH_D]};
/** Cells of clear air above the pad of the tall landmarks (the church tower, the mill's sails). */
const LANDMARK_CLEAR = 20;
/** Margins the landmarks want: the church tower behind the nave, the mill's sails beside and in front of it. */
const CHURCH_MARGINS = {l: 0, r: 0, f: 0, b: 3}, MILL_MARGINS = {l: 2, r: 2, f: 1, b: 0};

/**
 * Pure function. The ground size {hw, d} an item of a kind has by default.
 *
 * @example itemSize("well") // {hw: 1, d: 3}
 */
export const itemSize = kind => ({hw: SIZES[kind][0], d: SIZES[kind][1]});

/**
 * Pure function of the random stream. An item of a kind.
 *
 * @param {string} kind - "barn", "field", "well", "stall", "garden", "woodpile", "haystack", "bench", "church", "forge", "mill"
 * @param {() => number} rnd - random floats
 * @param {object} v - the style's vocabulary (barns take its roofs and beams)
 * @returns {object} {kind, hw, d, margins, ...detail}
 */
export function itemSpec(kind, rnd, v) {
  const [hw, d] = SIZES[kind];
  const base = {kind, hw, d, margins: {l: 0, r: 0, f: 0, b: 0}, seed: Math.floor(rnd() * 4294967296)};
  if (kind === "barn") {
    const family = v.barnRoofs ? pick(v.barnRoofs, Math.floor(rnd() * 100)) : "thatch";
    return {...base, d: d - Math.floor(rnd() * 3), walls: [pick(v.barnWalls ?? ["logwall_oak"], Math.floor(rnd() * 100))], beam: v.beams[0], floor: "gravel", pane: v.panes[0], door: "door_barn",
      roof: {kind: "gable", family}, storeys: 1, variant: 0, interior: false, spawns: 0};
  }
  if (kind === "arch") return archSpec(rnd, v); // v: the vocabulary of its street (walls, roofs, doors)
  if (kind === "church" || kind === "forge" || kind === "mill") return landmarkSpec(kind, base, rnd, v);
  if (kind === "field") return {...base, crop: Math.floor(rnd() * 3), margins: {l: 0, r: 0, f: 0, b: 0}};
  if (kind === "stall") return {...base, canopy: pick(CANOPIES, Math.floor(rnd() * 100)), margins: {l: 0, r: 0, f: 1, b: 1}};
  if (kind === "garden") return {...base, crops: pick(CROP_ROWS, Math.floor(rnd() * 100))};
  return base;
}

/** Pure function of the random stream. The spec of a church, forge or mill: its materials from the palette (landmarks.js draws it). */
function landmarkSpec(kind, base, rnd, v) {
  const stone = v.bases[0], family = pick(v.barnRoofs, Math.floor(rnd() * 100)), door = pick(v.doors, Math.floor(rnd() * 100)), beam = v.beams[0];
  if (kind === "church") return {...base, wall: stone, roof: family, door, beam, margins: CHURCH_MARGINS};
  if (kind === "forge") return {...base, wall: v.bases[v.bases.length - 1], beam};
  return {...base, wall: "plaster_white", roof: "thatch", door, beam, margins: MILL_MARGINS};
}

/**
 * Pure function of the random stream. A home item from a size and a vocabulary.
 *
 * @param {() => number} rnd
 * @param {{hw: number, d: number}} size
 * @param {object} v - vocabulary (spec.homeSpec)
 */
export const homeItem = (rnd, size, v) => ({kind: "home", ...homeSpec(rnd, {...size, L: 0}, v)});

/**
 * Command. Levels the pad of an item (its lot without the gaps) to its floor height, then draws it.
 *
 * @param {object} b - column builder
 * @param {object} h - placed item: kind, ox, oz, rot, hw, d, L, margins, lot
 */
export function drawItem(b, h) {
  const rect = h.padRect ?? lotOf(h, 0); // a house of a row of attached houses levels only the columns it owns
  const clear = h.kind === "home" ? HOME_CLEAR_BASE + h.storeys * 4 + h.hw * ROOF_CLEAR_PER_HW : h.kind === "church" || h.kind === "mill" ? LANDMARK_CLEAR : ITEM_CLEAR;
  if (h.pad !== false) padRect(b, rect, h.L, {clear}); // a turf home is dug into the land as it is
  const f = homeFrame(b, h.ox, h.oz, h.rot);
  switch (h.kind) {
    case "home": drawHome(f, h); return weather(f, h);
    case "arch": return drawArch(f, h);
    case "church": return drawChurch(f, h);
    case "forge": return drawForge(f, h);
    case "mill": return drawMill(f, h);
    case "barn": return drawBarnItem(f, h);
    case "burrow": return drawMound(f, h);
    case "hearth": return drawHearth(f, h);
    case "field": return drawFarm(offsetFrame(f, 0, 0), h.L, h.hw, h.d, h.crop);
    case "well": return drawWell(offsetFrame(f, 0, 1), h.L);
    case "stall": return drawFront(offsetFrame(f, 0, 0), h.L, frontSpec(pick(SHOP_KEYS, h.seed >>> STALL_SHOP_SHIFT), h.seed, "village"), {keeper: !!(h.seed & 1)}); // half the stalls are manned
    case "garden": return drawGarden(f, h);
    case "woodpile": return drawWoodpile(f, h);
    case "haystack": return drawHaystack(f, h);
    case "bench": return drawBench(f, h);
    default: throw new Error(`villages: unknown item kind "${h.kind}"`);
  }
}

/** Command. A hearth: a ring of stones round a campfire with log seats, where neighbours sit in the evening. */
function drawHearth(f, h) {
  const {L} = h;
  for (const [u, v] of [[-1, 0], [1, 0], [0, 1], [-1, 2], [1, 2], [0, 2], [-1, 1], [1, 1]]) f.set(u, L + 1, v, B("stone_wall"));
  f.set(0, L + 1, 1, ID.campfire); f.set(0, L, 1, ID.gravel);
  f.set(-2, L + 1, 1, B("oak_log_z")); f.set(2, L + 1, 1, B("oak_log_z"));
}

/** Command. A barn: a plain house shell with no rooms, a door to the lane, hay bales stacked inside and a few outside. */
function drawBarnItem(f, h) {
  drawHome(f, {...h, interior: false});
  const {L, hw, d} = h;
  f.fill(-hw + 1, L + 1, d - 3, hw - 1, L + 1, d - 2, ID.hay_bale);
  f.fill(-hw + 1, L + 2, d - 2, 0, L + 2, d - 2, ID.hay_bale);
  f.set(hw - 1, L + 1, 2, ID.barrel); f.set(-hw + 1, L + 1, 2, ID.crate);
  f.set(hw + 1, L + 1, -1, ID.hay_bale);
  if (h.seed & 2) f.set(hw + 1, L + 2, -1, ID.hay_bale);
}

/** Command. A kitchen garden: a fenced bed with two crop rows, a gate gap in front. */
function drawGarden(f, h) {
  const {L, hw, d, crops} = h;
  f.fill(-hw, L, 0, hw, L, d - 1, ID.dirt);
  for (const [u0, v0, u1, v1] of [[-hw, 0, hw, 0], [-hw, d - 1, hw, d - 1], [-hw, 0, -hw, d - 1], [hw, 0, hw, d - 1]]) f.fill(u0, L + 1, v0, u1, L + 1, v1, ID.fence);
  for (let v = 1; v < d - 1; v++) for (let u = -hw + 1; u <= hw - 1; u++) f.set(u, L + 1, v, crops[(u + v + 4) % 2]);
  f.set(0, L + 1, 0, 0);
  if (d >= 3) f.set(hw - 1, L + 1, 1, furnId("planter_box", f.face(0))); // the gardener's bed: a planter box in the fenced corner (occupations/)
  f.spawn("gnome", 0, L + 1, -1);
}

/** Command. A wood pile: three rows of logs along u, two high, and a chopping block with a stump. */
function drawWoodpile(f, h) {
  const {L, d} = h;
  for (let v = 1; v < d; v++) { f.fill(-1, L + 1, v, 1, L + 1, v, B("oak_log_x")); if (v < d - 1 || h.seed & 1) f.fill(-1, L + 2, v, 0, L + 2, v, B("oak_log_x")); }
  f.set(1, L + 1, 0, B("oak_log"));
  f.set(-1, L + 1, 0, ID.anvil); // a tinker's anvil beside the chopping block (occupations/)
  f.spawn("gnome", 0, L + 1, -1);
}

/** Command. A haystack: a stepped heap of hay bales with a plank board against it. */
function drawHaystack(f, h) {
  const {L, d} = h;
  f.fill(-1, L + 1, 0, 1, L + 1, d - 1, ID.hay_bale);
  f.fill(-1, L + 2, 1, 0, L + 2, d - 2, ID.hay_bale);
  f.set(0, L + 3, 1, ID.hay_bale);
}

/** Command. A bench with a lamp post beside it: somewhere to sit and look at the lane. */
function drawBench(f, h) {
  const {L} = h;
  f.set(0, L + 1, 1, ID.bench_oak);
  drawLamp(f, 1, L, 1);
}
