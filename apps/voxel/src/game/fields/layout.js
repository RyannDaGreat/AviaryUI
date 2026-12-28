/**
 * The strip field: a field drawn the way real fields lie. Long strips of different crops side by side (strip farming, the open fields of a medieval
 * village), a ditch between each pair that carries water from a pond through a header ditch, a headland with a gate where the cart turns, a sown-in-turns
 * gradient along each strip (ripe, young, sprout, bare earth), a scarecrow, haystacks and a tool shed, all inside a fence. Era 3 worlds draw it instead of
 * the four identical plots (structures/farms.js `drawFields`, which era 1 and 2 keep).
 *
 * Local frame (structures/kit.js): u across, v deep. Strips run along v. The ground is level at L.
 * Why these numbers: the plateau of a field plan is a disc of radius 12 (farms.js PLATEAU) and the fence ring must stay on it: corner (8, 8) is 11.3 from the middle.
 */
import {ID} from "../blocks.js";
import {offsetFrame, drawGableRoof} from "../structures/townparts.js";
import {emitFarmer} from "../structures/finds/common.js";
import {stripsOf} from "./rules.js";

/** Half side of the fence ring, and where the crop rows lie along v: the headland (cart turning strip) is at HEAD_V, the header ditch at DITCH_V, the yard beyond it. */
const RING = 8, ROW_FROM = -6, ROW_TO = 2, HEAD_V = -7, DITCH_V = 3;
/** Field width in blocks (u -7..7) and the strip width patterns it is cut into (each fills the width exactly: 4+1+2+1+4+1+2, 3+1+3+1+3+1+3, 2+1+4+1+2+1+4). */
const FIELD_HALF = 7, WIDTHS = [[4, 2], [3, 3], [2, 4]];
/** What a strip grows: staged crops (the farmer works them) and two for show. */
const STRIP_CROPS = ["crop_wheat", "crop_wheat", "crop_carrot", "crop_potato", "pumpkins", "sunflowers"];
/** Stage of a section of rows, in the order a farmer sows a strip: ripe where sown first, bare where the plough has not been back yet. */
const STAGES = ["", "_young", "_sprout", null];
/** Shed: half width, depth (v), wall height. */
const SHED_HW = 2, SHED_D = 4, SHED_H = 3;

/**
 * Pure function. The stage suffix of a row of a strip: sections of `len` rows, one stage each, cycling from `start`.
 *
 * @param {number} row - 0 at the strip's first row
 * @param {number} len - rows per section
 * @param {number} start - the stage the strip starts at (0..3)
 * @returns {string|null} "" ripe, "_young", "_sprout", or null for bare soil
 *
 * @example stageOfRow(0, 3, 0) // "" (ripe)
 * @example stageOfRow(3, 3, 0) // "_young"
 * @example stageOfRow(6, 3, 0) // "_sprout"
 * @example stageOfRow(9, 3, 0) // null
 * @example stageOfRow(0, 3, 2) // "_sprout"
 */
export const stageOfRow = (row, len, start) => STAGES[(start + Math.floor(row / len)) % STAGES.length];

/** Command. A pile of bales turned alternately along x and z, `side` bales wide and tall (a stack of 2 is 2x2 then 1 on top). */
function haystack(f, L, u, v, side) {
  for (let layer = 0; layer < side; layer++) for (let du = 0; du < side - layer; du++) for (let dv = 0; dv < side - layer; dv++) {
    f.set(u + du, L + 1 + layer, v + dv, (du + dv + layer) % 2 ? ID.hay_bale_z : ID.hay_bale_x);
  }
}

/** Command. A scarecrow: a post, a crosspiece of straw and a head (a pumpkin or a bundle of orange straw). */
function scarecrow(f, L, u, v, pumpkin) {
  f.fill(u, L + 1, v, u, L + 2, v, ID.fence);
  f.set(u - 1, L + 2, v, ID.fluff_yellow); f.set(u + 1, L + 2, v, ID.fluff_yellow);
  f.set(u, L + 3, v, pumpkin ? ID.pumpkin : ID.fluff_orange);
}

/** Command. A tool shed with a barn door facing the field, hay and tools inside, and a gabled red roof. `f` is the shed's own frame (u -hw..hw, v 0..d-1, front at v = 0). */
function shed(f, L) {
  f.fill(-SHED_HW, L, 0, SHED_HW, L, SHED_D - 1, ID.oak_planks);
  f.fill(-SHED_HW, L + 1, 0, SHED_HW, L + SHED_H, SHED_D - 1, ID.oak_planks); f.fill(-SHED_HW + 1, L + 1, 1, SHED_HW - 1, L + SHED_H, SHED_D - 2, 0);
  for (const [u, v] of [[-SHED_HW, 0], [SHED_HW, 0], [-SHED_HW, SHED_D - 1], [SHED_HW, SHED_D - 1]]) f.fill(u, L + 1, v, u, L + SHED_H, v, ID.oak_log);
  f.mb("door_barn", -1, L + 1, 0, 0, {corner: true}); f.fill(-2, L + 3, 0, 2, L + 3, 0, ID.oak_log);
  f.set(SHED_HW, L + 2, 2, ID.glass);
  f.fill(-SHED_HW, L + SHED_H + 1, 0, SHED_HW, L + SHED_H + 1, SHED_D - 1, ID.oak_planks); // a ceiling under the roof: the lantern hangs from it
  drawGableRoof(f, {y0: L + SHED_H + 1, hw: SHED_HW, d: SHED_D, family: "shingle_red", wall: "oak_planks"});
  f.set(-1, L + 1, SHED_D - 2, ID.hay_bale_x); f.set(0, L + 1, SHED_D - 2, ID.hay_bale_x); f.set(1, L + 1, SHED_D - 2, ID.crate); f.set(1, L + 2, SHED_D - 2, ID.barrel);
  f.set(0, L + SHED_H, 1, ID.hang_lantern);
}

/**
 * Command. Draws a strip field into a frame (see the file comment). Emits one farmer prop whose crop cells are the first column of every staged strip.
 *
 * @param {object} f - frame (structures/kit.js makeFrame)
 * @param {number} L - ground level
 * @param {() => number} r - seeded random 0..1
 */
export function drawStripFields(f, L, r) {
  const side = r() < 0.5 ? -1 : 1; // which side the shed stands; the pond and the haystacks go to the other
  const widths = WIDTHS[Math.floor(r() * WIDTHS.length)], strips = stripsOf(2 * FIELD_HALF + 1, widths);
  f.fill(-RING - 1, L + 1, -RING - 1, RING + 1, L + 10, RING + 1, 0, id => id !== 0);
  f.fill(-RING, L, -RING, RING, L, RING, ID.grass);
  f.fill(-FIELD_HALF, L, HEAD_V, FIELD_HALF, L, HEAD_V, ID.gravel);
  f.fill(-FIELD_HALF, L, ROW_FROM, FIELD_HALF, L, ROW_TO, ID.tilled);

  const crops = [], ditches = [];
  strips.forEach(([u0, w], i) => {
    const a = u0 - FIELD_HALF, crop = STRIP_CROPS[Math.floor(r() * STRIP_CROPS.length)], start = Math.floor(r() * STAGES.length), len = 2 + Math.floor(r() * 3);
    if (i < strips.length - 1) ditches.push(a + w); // the ditch to the strip's east
    for (let row = 0; row <= ROW_TO - ROW_FROM; row++) {
      const v = ROW_FROM + (i % 2 ? ROW_TO - ROW_FROM - row : row); // neighbouring strips are sown in opposite directions
      const stage = stageOfRow(row, len, start);
      for (let k = 0; k < w; k++) {
        const u = a + k;
        if (crop === "pumpkins") { if (stage === "" && (u + v) % 2 === 0) f.set(u, L + 1, v, r() < 0.5 ? ID.pumpkin : (i % 2 ? ID.watermelon_x : ID.watermelon_z)); }
        else if (crop === "sunflowers") f.set(u, L + 1, v, ID.crop_sunflower);
        else if (stage !== null) f.set(u, L + 1, v, ID[crop + stage]);
        if (k === 0 && crop.startsWith("crop_") && crop !== "crop_sunflower") crops.push([u, v, ID[crop]]);
      }
    }
  });
  // water: a ditch between each pair of strips, a header ditch across their north ends, a pond in the yard that feeds it
  for (const u of ditches) f.fill(u, L, ROW_FROM, u, L, ROW_TO, ID.water_8);
  f.fill(-FIELD_HALF, L, DITCH_V, FIELD_HALF, L, DITCH_V, ID.water_8);
  const pondU = -side * 6;
  f.fill(pondU - 1, L, DITCH_V + 1, pondU + 1, L, DITCH_V + 2, ID.water_8);
  for (const [u, v] of [[pondU - 2, DITCH_V + 1], [pondU + 2, DITCH_V + 2], [pondU, DITCH_V + 3]]) f.set(u, L + 1, v, ID.cattail);
  // the farmyard: a shed on one side, haystacks on the other
  shed(offsetFrame(f, side * 5, DITCH_V + 1), L);
  const big = 2 + Math.floor(r() * 2);
  haystack(f, L, -side * 2 - (side < 0 ? big - 1 : 0), DITCH_V + 2, big); f.set(-side * 4, L + 1, DITCH_V + 4, ID.hay_bale_z);
  for (const u of [-side * 5, -side * 6]) f.set(u, L + 1, HEAD_V, ID.hay_bale_x); f.set(-side * 5, L + 2, HEAD_V, ID.hay_bale_z); // the farm's stack on the headland, where the farmer puts the harvest down
  // a scarecrow in a strip
  const sc = strips[Math.floor(r() * strips.length)];
  scarecrow(f, L, sc[0] - FIELD_HALF + Math.floor(sc[1] / 2), ROW_FROM + 3 + Math.floor(r() * 3), r() < 0.5);
  // the fence ring, with a gate on the headland side
  for (let k = -RING; k <= RING; k++) for (const e of [-RING, RING]) { f.set(k, L + 1, e, ID.fence); f.set(e, L + 1, k, ID.fence); }
  f.mb("gate_oak", 0, L + 1, -RING, 0);
  // the farmer works the first column of every staged strip from the headland and puts the harvest down by the stack there
  emitFarmer(f, L, {home: [side * 3, HEAD_V], stack: [-side * 3, HEAD_V], crops: crops.map(([u, v, id]) => [u, v, L + 1, id])});
}
