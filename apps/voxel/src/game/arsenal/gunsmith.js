/**
 * Real 3D voxel models of the guns (the military guns and the first six), with named points: where the barrel ends (`muzzle`), where a
 * spent case leaves (`port`), the height of the sight line (`sight`: the top of the front and rear sights, or the middle of a scope) and
 * where the rear sight is (`rear`, grid x: raised, it sits a hand's width in front of the eye and a stock behind it reaches past the cheek).
 * Effects use these points, so a muzzle flash sits on the barrel's tip and a case flies from the port, in first and third person; shots
 * start there and converge on the point under the crosshair.
 *
 * Boxes are on the 16-unit grid of an item (x from the back to the muzzle, y from the top down, z across the gun, centred). `B(x0, y0, x1,
 * y1, width, colour, zCentre)` is one box; width runs across the gun.
 */
import * as THREE from "three";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {shadedBox} from "../animals.js";
import {ARSENAL_GUNS} from "./models.js"; // the arsenal weapons (models.js)
import {WEAPON_MODELS} from "../weapons/models.js"; // the front-line guns (weapons/models.js)
import {LEGEND_BASES} from "../weapons/legend.js"; // the named guns hold the model of their base gun
import {liftedBoxes} from "../zfight/lift16.js";

/** Grid units per side of an item (one icon pixel). */
const GRID = 16;
/** Spent cases: speed out of the port (blocks per second, sideways and up), colour, size (blocks), life (seconds), gravity. */
const CASE_SIDE = 1.6, CASE_UP = 1.2, CASE_RGB = [0.9, 0.7, 0.25], CASE_SIZE = 0.025, CASE_LIFE = 0.6, CASE_GRAVITY = 14;
/** On the sights the muzzle is right on the target: the flash shrinks by this share there, so it does not hide what was shot. */
const SIGHT_FLASH_SHRINK = 0.5;
/** Muzzle smoke puff: grey, count, speed, size, life. */
const SMOKE_RGB = [0.7, 0.7, 0.72], SMOKE_COUNT = 3, SMOKE_SPEED = 0.8, SMOKE_SIZE = 0.06, SMOKE_LIFE = 0.5;

const INK = "#2a2e36", STEEL = "#8a8e98", WOOD_DARK = "#5a3a20", BONE = "#e8e0c8";

/** Pure function. One box: x and y extents on the grid, `w` units across the gun centred on `z`. @example B(0, 1, 2, 3, 2, "#000") // [0, 1, -1, 2, 3, 1, "#000"] */
export const B = (x0, y0, x1, y1, w, color, z = 0) => [x0, y0, z - w / 2, x1, y1, z + w / 2, color];
/** Pure function. A rear sight: two posts with a notch between, `top` their top. */
const rear = (x, top, color, gap = 0.5) => [B(x, top, x + 0.7, top + 0.7, 0.45, color, -gap), B(x, top, x + 0.7, top + 0.7, 0.45, color, gap)];

/**
 * Pure function. The models of the guns, by item key. c1 and c2 are the gun's two colours (items.js and military/data.js).
 * @returns {Record<string, {boxes: Array, muzzle: number[], port: number[]|null, sight: number, rear: number}>}
 */
function gunModels() {
  return {
    // a slim automatic: slide over a frame, a grip with panels, a guard, a notch and a post on top
    pocket_pistol: {rear: 4.3, muzzle: [14.8, 5.2], port: [10, 4.4], sight: 3.3, boxes: [
      B(4, 4, 14, 6.5, 2.2, "#6a6e78"), B(14, 4.6, 14.8, 5.8, 1.2, INK), B(5, 6.5, 13, 7.5, 2, "#3a3d46"), B(4.5, 7.5, 7.5, 13, 2, "#3a3d46"),
      B(4.8, 8, 7.2, 12.5, 2.3, "#3a3026"), B(7.5, 7.5, 10, 8, 0.8, "#3a3d46"), B(9.5, 8, 10, 9.5, 0.8, "#3a3d46"), B(7.5, 9.5, 10, 10, 0.8, "#3a3d46"),
      B(8.3, 7.5, 8.8, 9, 0.5, INK), B(13, 3.3, 13.7, 4, 0.5, INK), ...rear(4.3, 3.3, INK), B(9, 4.3, 11, 5.3, 0.3, INK, 1.15), B(4.5, 13, 7.5, 13.6, 2.2, INK)]},
    // a long barrel over a lug, a fat fluted cylinder, a hammer, a curved wooden grip
    marshal_revolver: {rear: 3.6, muzzle: [16, 4.8], port: null, sight: 3.2, boxes: [
      B(8, 4, 16, 5.6, 1.4, "#b8bcc4"), B(8, 5.6, 14, 6.4, 1.2, "#b8bcc4"), B(5.5, 4.2, 8.5, 7.6, 2.8, "#b8bcc4"), B(6, 4.5, 8, 7.3, 2.95, "#7a7e88"),
      B(3.5, 4, 5.5, 7.5, 2, "#b8bcc4"), B(3.5, 3.6, 8.5, 4.2, 1.6, "#b8bcc4"), B(2.5, 3, 3.6, 4.4, 0.8, INK), B(2.5, 7, 5, 10, 2.2, "#8a6a3e"),
      B(1.8, 10, 4.4, 13, 2.2, "#8a6a3e"), B(5, 7.5, 8, 8, 0.8, "#b8bcc4"), B(7.5, 8, 8, 9.5, 0.8, "#b8bcc4"), B(6, 7.5, 6.5, 9, 0.5, INK),
      B(15, 3.2, 15.6, 4, 0.5, INK), ...rear(3.6, 3.2, INK, 0.45)]},
    // a pump gun: barrel over a magazine tube, a wooden pump, a receiver, a stock, a bead on a rib
    scatter_gun: {rear: 3.2, muzzle: [16, 5.7], port: [5.5, 5.6], sight: 4.4, boxes: [
      B(5, 5, 16, 6.4, 1.4, "#4a4e58"), B(6, 6.4, 15, 7.4, 1.3, "#4a4e58"), B(9, 6.2, 13, 8, 2, "#7a5a3a"), B(3, 5, 7, 8, 2, "#4a4e58"),
      B(0, 6, 3, 9.5, 1.8, "#7a5a3a"), B(0, 9.5, 2, 11, 1.8, "#7a5a3a"), B(2.5, 7.5, 4, 10, 1.6, "#7a5a3a"), B(4, 8, 6, 8.5, 0.8, "#4a4e58"),
      B(5, 4.7, 16, 5, 0.6, "#4a4e58"), B(15.2, 4.4, 15.8, 5, 0.6, BONE), ...rear(3.2, 4.4, "#4a4e58", 0.4)]},
    // a bolt rifle: barrel, wooden forend and stock, receiver with a bolt handle, a magazine, sights level front and back
    ranger_rifle: {rear: 5, muzzle: [16, 5.7], port: [7, 5], sight: 4.2, boxes: [
      B(8, 5.2, 16, 6.2, 1.1, "#5a5e68"), B(4, 5.8, 12, 7.6, 1.8, "#6a5a3a"), B(4, 4.8, 8.5, 6.2, 1.6, "#5a5e68"), B(6.5, 5, 7.2, 5.6, 0.6, "#5a5e68", 1.3),
      B(0, 6, 4, 9.5, 1.8, "#6a5a3a"), B(3, 7.6, 5, 10, 1.6, "#6a5a3a"), B(5.5, 7.6, 7.5, 9.6, 1.2, INK), B(5, 7.6, 6.5, 8.2, 0.8, "#5a5e68"),
      B(15, 4.2, 15.6, 5.2, 0.4, INK), ...rear(5, 4.2, INK)]},
    // a stubby buzz gun: boxy body, shroud and tip, a long magazine, a wire stock
    buzz_smg: {rear: 4.5, muzzle: [16, 6], port: [9, 4.8], sight: 3.8, boxes: [
      B(4, 4.5, 12, 7.5, 2.2, "#4a4e58"), B(12, 5, 15, 7, 1.8, "#8a8e98"), B(15, 5.5, 16, 6.5, 1, INK), B(8, 7.5, 10, 13, 1.4, INK),
      B(4.5, 7.5, 6.5, 11.5, 1.8, "#4a4e58"), B(0, 5, 4, 5.6, 0.6, "#8a8e98"), B(0, 5.6, 0.6, 9, 0.6, "#8a8e98"), B(6.5, 7.5, 8, 8, 0.7, "#4a4e58"),
      B(11.5, 3.8, 12.1, 4.5, 0.5, "#8a8e98"), ...rear(4.5, 3.8, "#8a8e98", 0.6)]},
    // a sniper: long thin barrel, a full stock, a scope with a front bell, an eyepiece and a lens; the sight line runs through the scope
    longeye_sniper: {rear: 3.5, muzzle: [16, 6], port: [7.5, 5.2], sight: 3.7, boxes: [
      B(8, 5.6, 16, 6.4, 1, "#9aa4b4"), B(0, 6, 9, 8, 1.8, "#3a4a3a"), B(0, 8, 3, 10.5, 1.8, "#3a4a3a"), B(4, 8, 6, 10.5, 1.6, "#3a4a3a"),
      B(5, 5, 9, 6.4, 1.6, "#9aa4b4"), B(4, 3, 10.5, 4.4, 1.4, INK), B(9.5, 2.6, 11, 4.8, 1.8, INK), B(3.5, 2.8, 4.5, 4.6, 1.6, INK),
      B(10.95, 3, 11.1, 4.4, 1.2, "#7fb0d0"), B(5.5, 4.4, 6.2, 5, 0.8, "#9aa4b4"), B(8.5, 4.4, 9.2, 5, 0.8, "#9aa4b4"), B(6, 8, 7.5, 9.5, 1.2, INK)]},
    // a flare pistol: a fat orange barrel and grip, a steel breech and hammer, a steel ring at the mouth
    flare_pistol: {rear: 4.3, muzzle: [15.4, 5.3], port: null, sight: 3.4, boxes: [
      B(7, 4, 15, 6.6, 2.6, "#d85a4a"), B(4, 4, 7, 7, 2.2, "#c4c8cc"), B(4, 7, 7, 12.5, 2, "#d85a4a"), B(7, 7, 9.5, 7.5, 0.8, "#d85a4a"),
      B(9, 7.5, 9.5, 9, 0.8, "#d85a4a"), B(3, 3.3, 4.2, 4.6, 0.8, "#c4c8cc"), B(14, 3.4, 14.6, 4, 0.5, "#c4c8cc"), ...rear(4.3, 3.4, "#c4c8cc"),
      B(14.6, 3.8, 15.4, 6.8, 2.9, "#c4c8cc")]},
    // a grenade launcher: fat barrel and mouth ring, receiver over a revolving drum, stock, fore grip, a ladder sight
    thump_launcher: {rear: 8, muzzle: [16, 6], port: null, sight: 2.6, boxes: [
      B(7, 4, 15, 8, 3, "#4a5a3a"), B(14.5, 3.7, 16, 8.3, 3.3, "#8a8e98"), B(3, 4.5, 7, 8.5, 2.6, "#8a8e98"), B(5, 8, 9, 11, 3.2, "#8a8e98"),
      B(3, 8.5, 5, 12.5, 2, INK), B(0, 5, 3, 9, 1.8, "#4a5a3a"), B(10, 8, 11.5, 11, 1.6, INK), B(8, 2.6, 8.8, 4, 0.6, "#8a8e98"), B(14, 2.6, 14.6, 3.7, 0.5, "#8a8e98")]},
    // a rocket tube: long tube with a ring and a rear flare, two grips, a sight box and a post, the rocket's nose at the front
    rocket_tube: {rear: 5, muzzle: [16.4, 6.5], port: null, sight: 3, boxes: [
      B(1, 4.5, 16, 8.5, 3.6, "#5a6a4a"), B(15, 4.2, 16, 8.8, 3.9, "#d4d8dc"), B(0, 4.2, 1.5, 8.8, 3.9, "#3a4030"), B(6, 8.5, 7.8, 12, 1.6, INK),
      B(10, 8.5, 11.5, 11, 1.6, INK), B(5, 3, 7.5, 4.5, 1, INK), B(7.4, 3.4, 7.6, 4.1, 0.6, "#7fb0d0"), B(12, 3, 12.6, 4.5, 0.5, INK), B(15.5, 5.3, 16.4, 7.7, 2.2, "#d4d8dc")]},
    // a six-barrel spinner: barrels in clamps, a motor housing, an ammunition box and belt, a carry handle to sight over
    hornet_gun: {rear: 4, muzzle: [16, 5.8], port: [6, 8.6], sight: 2, boxes: [
      B(8, 4.5, 16, 5.5, 1, STEEL, -0.9), B(8, 4.5, 16, 5.5, 1, STEEL, 0.9), B(8, 6.2, 16, 7.2, 1, STEEL, -0.9), B(8, 6.2, 16, 7.2, 1, STEEL, 0.9),
      B(8, 5.4, 16, 6.3, 1, STEEL, 0), B(14, 4, 14.8, 7.7, 3, "#3a3e48"), B(9, 4, 9.8, 7.7, 3, "#3a3e48"), B(3, 3.5, 8, 8.5, 3.4, "#3a3e48"),
      B(3, 8.5, 7, 12, 3, "#c88a3a"), B(7, 8, 9, 9, 1, "#c88a3a"), B(4, 2, 7, 2.6, 0.8, "#3a3e48"), B(4, 2.6, 4.6, 3.5, 0.8, "#3a3e48"),
      B(6.4, 2.6, 7, 3.5, 0.8, "#3a3e48"), B(1, 5, 3, 10, 1.6, INK)]},
    // an air pistol that fires pebbles: steel barrel over a pump lever, a wooden body and grip
    pebble_pistol: {rear: 3.3, muzzle: [15, 5.25], port: null, sight: 3.8, boxes: [
      B(6, 4.5, 15, 6, 1.4, "#c4c8cc"), B(3, 4, 8, 7, 2, "#8a6a3e"), B(3.5, 7, 6.5, 12, 2, "#8a6a3e"), B(6, 6, 12, 6.8, 1, "#c4c8cc"),
      B(6, 7, 8, 7.5, 0.8, "#c4c8cc"), B(14, 3.8, 14.6, 4.5, 0.5, "#c4c8cc"), ...rear(3.3, 3.8, "#c4c8cc")]},
    // a spore blunderbuss: a flared mouth, a glowing canister on its side, a purple body and grip
    spore_popper: {rear: 3, muzzle: [15.5, 5.5], port: null, sight: 3.8, boxes: [
      B(7, 4.5, 13, 6.5, 2, "#8a5ac8"), B(13, 3.8, 15.5, 7.2, 3, "#8a5ac8"), B(4, 3, 7, 5, 1.6, "#c9a0f0", 1.6), B(2.5, 4.5, 7, 7.5, 2.2, "#5a3a7a"),
      B(3, 7.5, 5.5, 12, 2, "#5a3a7a"), ...rear(3, 3.8, "#8a5ac8")]},
    // a light crossbow: stock and grip, a rail, a wide steel bow, the string and a bolt laid on the rail
    bolt_slinger: {rear: 4, muzzle: [14.5, 6.1], port: null, sight: 5.8, boxes: [
      B(1, 7, 11, 8.6, 1.6, "#8a6a3e"), B(0, 7, 2, 10.5, 1.6, "#8a6a3e"), B(4, 8.6, 6, 11.5, 1.6, "#8a6a3e"), B(5, 6.4, 13, 7, 1, "#d4d8dc"),
      B(12, 6.4, 13, 7.6, 10, "#9aa0a8"), B(8, 6.4, 8.6, 6.8, 9, BONE), B(4, 5.8, 14.5, 6.4, 0.5, "#d4d8dc"), B(4, 5.8, 5.5, 6.4, 1, "#c84a3a")]},
    // a hand cannon: a thick barrel with orange bands and a mouth ring, a breech knob with a glowing fuse, wooden grips
    cinder_cannon: {rear: 5.5, muzzle: [16, 5.75], port: null, sight: 3, boxes: [
      B(6, 3.5, 15, 8, 4, "#4a4a52"), B(8, 3.3, 9, 8.2, 4.2, "#ff6a2a"), B(12, 3.3, 13, 8.2, 4.2, "#ff6a2a"), B(14.5, 3, 16, 8.5, 4.5, "#4a4a52"),
      B(4, 4.5, 6, 7, 3, "#4a4a52"), B(5.5, 3.6, 6.3, 4.4, 0.8, "#ffb06a"), B(5, 8, 7.5, 12.5, 2, WOOD_DARK), B(10, 8, 11.5, 11, 1.6, WOOD_DARK)]},
    // a frost sprayer: a blue body, a pale nozzle, a frost cell under it like a magazine, fins
    frost_spitter: {rear: 3.5, muzzle: [16, 6], port: null, sight: 4, boxes: [
      B(3, 4.5, 11, 7.5, 2.4, "#3a9ab8"), B(11, 5.2, 15, 6.8, 1.4, "#bfe9ff"), B(15, 5.4, 16, 6.6, 1, "#e0f8ff"), B(5, 7.5, 9, 10, 2.2, "#bfe9ff"),
      B(3.5, 7.5, 5.5, 11.5, 2, "#3a9ab8"), B(7, 4.3, 8, 4.5, 3, "#bfe9ff"), B(10.5, 4, 11, 4.5, 0.5, "#bfe9ff"), ...rear(3.5, 4, "#bfe9ff", 0.6)]},
    // a coil gun: a grey body, three copper coils on a rod, a glowing ball at the tip, a spark cell
    zap_coil: {rear: 3.3, muzzle: [15.7, 6], port: null, sight: 4, boxes: [
      B(3, 4.5, 9, 7.5, 2.2, "#5a5e68"), B(9, 4, 9.8, 8, 3, "#b86a3a"), B(10.6, 4, 11.4, 8, 3, "#b86a3a"), B(12.2, 4, 13, 8, 3, "#b86a3a"),
      B(9, 5.6, 15, 6.4, 1, "#b86a3a"), B(14.5, 5.2, 15.7, 6.8, 1.6, "#ffe27a"), B(3.5, 7.5, 5.5, 11.5, 2, "#3a2e26"), B(5.5, 7.5, 8, 9.5, 1.6, "#ffe27a"), ...rear(3.3, 4, "#b86a3a", 0.6)]},
  };
}

/** Round, shell and cell shapes the off hand carries (grid units around its fingertip). */
const SHELL = [B(-1.2, -0.5, 1.2, 0.5, 1, "#c8463a"), B(-1.6, -0.55, -1.2, 0.55, 1.1, "#c8a040")];
const SPEED_LOADER = [B(-1.2, -1.4, 0.4, 1.4, 2.8, "#c8a040"), B(-1.6, -0.6, -1.2, 0.6, 1, INK)];

/**
 * The moving parts of each gun (box indices; `extra` boxes are added to the model first), their hinges (`pivots`, grid), the reload rig
 * (arsenal/rig.js, at the shares of the reload sounds in sfx/gunwire.js) and what moves right after a shot (`after`, seconds). A rig's
 * `hold` turns the gun while it reloads (camera-space blocks and degrees added to the hold pose) so the hand's work faces the eye above the
 * hotbar: found by projecting the rig's hand path to the screen (agents/.scratchpad/voxel_combat/hold_search.mjs).
 */
const RIGGING = {
  pocket_pistol: {extra: [B(4.9, 8, 7.1, 13, 1.6, INK)], parts: {slide: [0, 9, 10, 11, 12], mag: [13, 14]},
    rig: {hold: {pos: [0.06, 0.2, -0.08], rot: [50, -30, -50]}, kind: "mag", out: 0.13, in: 0.64, rack: {part: "slide", at: 0.84, d: [-2.5, 0, 0], empty: true}}, after: {part: "slide", from: 0, to: 0.08, d: [-2, 0, 0]}},
  marshal_revolver: {parts: {cyl: [2, 3]}, rig: {hold: {pos: [0, 0.08, 0.02], rot: [50, 0, 50]}, kind: "revolver", open: 0.1, in: 0.6, close: 0.84}, carry: SPEED_LOADER},
  scatter_gun: {parts: {pump: [2]}, rig: {hold: {pos: [0, 0.2, -0.08], rot: [50, 0, -50]}, kind: "shells", load: [5.5, 8]}, carry: SHELL, after: {part: "pump", from: 0.36, to: 0.62, d: [-2.5, 0, 0]}},
  ranger_rifle: {parts: {bolt: [3], mag: [6]}, rig: {hold: {pos: [0.06, 0.2, -0.08], rot: [50, -50, -50]}, kind: "mag", out: 0.2, in: 0.6, open: {part: "bolt", at: 0.08, close: 0.84, d: [-2, 0, 0]}},
    after: {part: "bolt", from: 0.15, to: 0.45, d: [-2, 0, 0]}},
  buzz_smg: {extra: [B(9.5, 4.1, 10.5, 4.5, 0.6, INK, 1.3)], parts: {mag: [3], bolt: [11]},
    rig: {hold: {pos: [0.06, 0.2, -0.08], rot: [50, -50, -50]}, kind: "mag", out: 0.14, in: 0.62, rack: {part: "bolt", at: 0.84, d: [-2, 0, 0], empty: true}}},
  longeye_sniper: {extra: [B(7.5, 5.4, 8.2, 6, 0.6, STEEL, 1.2)], parts: {bolt: [12], mag: [11]},
    rig: {hold: {pos: [0, 0.2, -0.08], rot: [50, 0, -50]}, kind: "mag", out: 0.2, in: 0.6, open: {part: "bolt", at: 0.08, close: 0.84, d: [-2, 0, 0]}}, after: {part: "bolt", from: 0.62, to: 0.95, d: [-2, 0, 0]}},
  flare_pistol: {parts: {barrel: [0, 6, 9]}, pivots: {barrel: [7, 6.6]}, rig: {hold: {pos: [0, 0.14, -0.08], rot: [50, -40, 0]}, kind: "breech", open: 0.15, in: 0.5, close: 0.8, angle: -35},
    carry: [B(-1.5, -0.9, 1.5, 0.9, 1.8, "#d85a4a"), B(-1.9, -1, -1.5, 1, 2, "#c8a040")]},
  thump_launcher: {parts: {barrel: [0, 1, 8]}, pivots: {barrel: [7, 8]}, rig: {hold: {pos: [0.06, 0.14, -0.08], rot: [50, -50, 0]}, kind: "breech", open: 0.15, in: 0.5, close: 0.8, angle: -30},
    carry: [B(-1.6, -1.4, 1.6, 1.4, 2.6, "#587a3a"), B(-2, -1.4, -1.6, 1.4, 2.6, "#c8a040")]},
  rocket_tube: {parts: {nose: [8]}, rig: {hold: {pos: [0.06, 0.2, 0.02], rot: [50, -50, 0]}, kind: "tube", in: 0.5, axis: 6.5, length: 8},
    carry: [B(0, -1, 7, 1, 2, "#5a6a4a"), B(7, -1, 8.4, 1, 1.6, "#d4d8dc")]},
  hornet_gun: {extra: [B(3, 3.1, 8, 3.5, 3, "#3a3e48")], parts: {mag: [8, 9], cover: [14]}, pivots: {cover: [8, 3.3]},
    rig: {hold: {pos: [0.06, 0.2, -0.08], rot: [50, -20, -50]}, kind: "mag", out: 0.2, in: 0.62, open: {part: "cover", at: 0.12, close: 0.8, r: [0, 0, 40]}}},
};

/** Pure function. A model with its rigging: extra boxes added, parts, hinges, rig, after-shot motion and carried shape. */
const rigged = (m, r) => r ? {...m, boxes: [...m.boxes, ...(r.extra ?? [])], parts: r.parts, pivots: r.pivots ?? {}, rig: r.rig, after: r.after ?? null, carry: r.carry ?? null} : m;

/** @type {Record<string, {boxes: Array, muzzle: number[], port: number[]|null, sight: number, rear: number, parts?: object, rig?: object}>} */
export const GUN_MODELS = Object.fromEntries(Object.entries(gunModels()).map(([k, m]) => [k, rigged(m, RIGGING[k])]));

/** Models by item key (an arsenal weapon by its `arsenal` key). */
const ARMORY = {...GUN_MODELS};
Object.assign(ARMORY, ARSENAL_GUNS); // the arsenal weapons (models.js)
Object.assign(ARMORY, WEAPON_MODELS); // the front-line guns (weapons/models.js)
for (const [key, base] of Object.entries(LEGEND_BASES)) if (ARMORY[base]) ARMORY[key] = ARMORY[base];

/** Query. The voxel model of a held item, or null (only guns and the arsenal weapons have one). @example gunModelOf(items[ITEM.pocket_pistol]).muzzle // [14.8, 5.2] */
export const gunModelOf = it => ARMORY[it?.arsenal ?? it?.key] ?? null;

/**
 * Pure function. The sight line of a model in the format of sights.js `sightLine`: the sight height, the rear sight (else the back end) and
 * the front end.
 * @example sightOf({boxes: [[0, 6, -1, 12, 9, 1, "#000"]], sight: 4.2, rear: 5}) // {top: 4.2, rear: 5, front: 12}
 * @example sightOf({boxes: [[0, 6, -1, 12, 9, 1, "#000"]], sight: 4.2}) // {top: 4.2, rear: 0, front: 12}
 */
export const sightOf = m => ({top: m.sight, rear: m.rear ?? Math.min(...m.boxes.map(b => b[0])), front: Math.max(...m.boxes.map(b => b[3]))});

/**
 * Command (allocates). Boxes as one shaded mesh, `size` blocks per 16 grid units, the grip (share of the grid, x from the back, y from the
 * top) at the origin, laid out like an extruded icon (barrel toward +x, up +y).
 *
 * @param {Array} boxes - [x0, y0, z0, x1, y1, z1, colour] on the grid
 * @param {number} size - blocks per GRID units
 * @param {number[]} grip - [gx, gy] shares
 * @returns {{obj: THREE.Mesh, tints: Array<{mat: THREE.Material, shade: number}>}}
 */
export function buildBoxes(boxes, size, grip) {
  const mat = new THREE.MeshBasicMaterial({vertexColors: true});
  return {obj: new THREE.Mesh(boxesGeometry(apart(boxes), size, grip, [0, 0, 0]), mat), tints: [{mat, shade: 1}]};
}

/** Query. A gun's boxes with the faces that share a plane (and differ in colour) moved a hair apart (zfight/lift16.js). */
const apart = boxes => liftedBoxes(boxes, b => b[6]);

/** Command (allocates). The merged geometry of boxes, shifted by -`origin` (model space, blocks) so it turns about that point. */
function boxesGeometry(boxes, size, grip, origin) {
  const s = size / GRID, parts = boxes.map(([x0, y0, z0, x1, y1, z1, color]) => {
    const g = shadedBox([(x1 - x0) * s, (y1 - y0) * s, (z1 - z0) * s], color), [x, y] = gridToLocal([(x0 + x1) / 2, (y0 + y1) / 2], {size, grip});
    g.translate(x - origin[0], y - origin[1], (z0 + z1) / 2 * s - origin[2]);
    return g;
  });
  const geometry = mergeGeometries(parts);
  for (const g of parts) g.dispose();
  return geometry;
}

/**
 * Command (allocates). A gun model for the hand and the penguins: the fixed body as one mesh and each moving part (gun model `parts`) as a
 * mesh of its own named after it, placed on its hinge (`pivots`, else its middle) so it can slide and turn (applyParts). The `glow` part
 * has a material of its own (tint entry `glow: true`) so it can shine brighter than the light round it.
 *
 * @param {object} m - gun model (boxes, parts, pivots)
 * @param {number} size - blocks per GRID units
 * @param {number[]} grip - [gx, gy] shares
 * @returns {{obj: THREE.Group, tints: Array<{mat: THREE.Material, shade: number, glow?: boolean}>, parts: Record<string, THREE.Mesh>}}
 */
export function buildGun(m, size, grip) {
  const owner = new Map(), obj = new THREE.Group(), mat = new THREE.MeshBasicMaterial({vertexColors: true}), tints = [{mat, shade: 1}], parts = {};
  for (const [name, idx] of Object.entries(m.parts ?? {})) for (const i of idx) owner.set(i, name);
  const groups = {body: []};
  apart(m.boxes).forEach((b, i) => (groups[owner.get(i) ?? "body"] ??= []).push(b));
  for (const [name, boxes] of Object.entries(groups)) {
    const b = boxes, hinge = m.pivots?.[name] ?? [(Math.min(...b.map(x => x[0])) + Math.max(...b.map(x => x[3]))) / 2, (Math.min(...b.map(x => x[1])) + Math.max(...b.map(x => x[4]))) / 2];
    const home = name === "body" ? [0, 0, 0] : [...gridToLocal(hinge, {size, grip}).slice(0, 2), 0];
    const own = name === "glow" ? new THREE.MeshBasicMaterial({vertexColors: true}) : mat;
    if (own !== mat) tints.push({mat: own, shade: 1, glow: true});
    const mesh = new THREE.Mesh(boxesGeometry(boxes, size, grip, home), own);
    mesh.name = name; mesh.position.set(...home); mesh.userData.home = home;
    obj.add(mesh);
    if (name !== "body") parts[name] = mesh;
  }
  return {obj, tints, parts};
}

/** Query. The moving part meshes of a built gun or of a copy of one (by name), for applyParts. */
export function partsOf(obj) {
  const parts = {};
  for (const c of obj.children) if (c.name && c.name !== "body") parts[c.name] = c;
  return parts;
}

/**
 * Command. Moves a gun's parts to a rig frame (arsenal/rig.js): each part slides by `d` grid units (y down), turns by `r` degrees and shows
 * or hides; a part the frame does not name goes back to rest.
 *
 * @param {Record<string, THREE.Mesh>} parts - from buildGun or partsOf
 * @param {Record<string, {d: number[], r: number[], show: boolean}>} frame
 * @param {number} size - blocks per GRID units (the model's)
 */
export function applyParts(parts, frame, size) {
  const s = size / GRID;
  for (const [name, mesh] of Object.entries(parts)) {
    const f = frame[name], home = mesh.userData.home;
    mesh.position.set(home[0] + (f?.d[0] ?? 0) * s, home[1] - (f?.d[1] ?? 0) * s, home[2] + (f?.d[2] ?? 0) * s);
    mesh.rotation.set(...(f?.r ?? [0, 0, 0]).map(v => v * Math.PI / 180));
    mesh.visible = f?.show ?? true;
  }
}

/**
 * Pure function. A grid point of a model in the model's own space (built at `size` blocks per 16 units with its grip at the origin).
 * @example gridToLocal([16, 8], {size: 0.5, grip: [0.25, 0.5]}) // [0.375, 0, 0]
 */
export const gridToLocal = (pt, pose) => [(pt[0] / GRID - pose.grip[0]) * pose.size, (pose.grip[1] - pt[1] / GRID) * pose.size, 0];

/**
 * Query. Where a named point of the gun in hand is this frame: on the first-person model, or on the penguin's gun in third person. Null when
 * the item has no such point or no gun is drawn (a scope view hides the hand).
 *
 * @param {object} game - needs hand and selfView
 * @param {object} it - held item definition
 * @param {"muzzle"|"port"} which
 * @returns {{world: number[], inHand: number[]|null}|null} world [x, y, z]; inHand: the same point in hand.group space (first person only)
 */
export function heldPoint(game, it, which) {
  const hand = game.hand, model = hand.model, pt = model?.points?.[which];
  if (!pt || !it || hand.itemId !== it.id) return null;
  const local = new THREE.Vector3(...gridToLocal(pt, hand.poses[model.category])), me = game.selfView?.me;
  if (me?.model.group.visible) {
    if (!me.heldObj?.visible) return null;
    me.heldObj.updateWorldMatrix(true, false);
    return {world: me.heldObj.localToWorld(local).toArray(), inHand: null};
  }
  if (!hand.group.visible) return null;
  hand.group.updateMatrixWorld(true);
  return {world: hand.pivot.localToWorld(local.clone()).toArray(), inHand: local.applyMatrix4(hand.pivot.matrix).toArray()};
}

/**
 * Command. The look of a shot at the gun in hand: the flash on the muzzle (in the hand scene in first person, in the world facing the camera
 * in third person), a puff of smoke there, and a spent case out of the port when `cased`. Returns where the shot leaves (world), or null.
 *
 * @param {object} game - needs hand, selfView, particles, renderer.camera
 * @param {object} fx - military/fx.js GunFx (owns the flash)
 * @param {object} it - held item definition
 * @param {number} flash - flash size (blocks)
 * @param {{right: number[], up: number[]}} axes - view axes, for the case's flight
 * @param {boolean} cased - throws a spent case
 * @returns {number[]|null}
 */
export function shotLook(game, fx, it, flash, axes, cased) {
  const at = heldPoint(game, it, "muzzle");
  if (!at) return null;
  if (at.inHand) fx.muzzleFlash(game.hand.group, at.inHand, flash * (1 - SIGHT_FLASH_SHRINK * game.hand.raised()));
  else fx.muzzleFlash(fx.group, at.world, flash, game.renderer.camera.quaternion);
  game.particles.burst(at.world, SMOKE_RGB, SMOKE_COUNT, SMOKE_SPEED, SMOKE_SIZE, SMOKE_LIFE, -1);
  const port = cased && heldPoint(game, it, "port");
  if (port) game.particles.add(port.world, axes.right.map((v, i) => v * (CASE_SIDE + Math.random()) + axes.up[i] * CASE_UP), CASE_RGB, CASE_SIZE, CASE_LIFE, CASE_GRAVITY);
  return at.world;
}
