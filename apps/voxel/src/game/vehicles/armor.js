/**
 * Vehicle armour: what a bullet, a shell or a blast does to a vehicle. A vehicle has health and an armour number per kind of harm (models.js): a bullet is divided by `armor` (a rifle
 * does next to nothing to a tank), a blast by `blastArmor`. Glass is the weak part: a pane takes `glassHits` hits, then it is gone and the next bullet reaches the driver. At zero health the
 * vehicle is wrecked (it blows, the crew die, it burns, nobody drives it again). A crewed vehicle that falls under BAIL_SHARE of its health loses its crew first: they jump out and you can take it.
 * The shot ray (assembly/damage.js `rayShot`) already stops every bullet on a vehicle's blocks; this file is what happens next.
 */
import {blocks} from "../blocks.js";
import {seatHitIndex, heldSeats} from "../hijack/index.js";

/** A crewed vehicle under this share of its health lets its crew bail out. */
export const BAIL_SHARE = 0.35;
/** Seconds a wreck burns and smokes, and how far (blocks) its blast reaches per block of the vehicle's longest side. */
export const WRECK_BURN = 25, WRECK_BLAST_PER_SIDE = 0.35;
/** Sparks of a hit on armour: count and speed. */
const SPARKS = 4, SPARK_SPEED = 3;
/** Pieces thrown when a pane breaks. */
const SHARDS = 8;

/**
 * Pure function. The damage that gets through armour.
 *
 * @param {{armor: number, blastArmor: number}} spec - vehicle spec (models.js)
 * @param {number} damage - harm before armour
 * @param {"bullet"|"blast"} kind
 * @returns {number}
 *
 * @example through({armor: 25, blastArmor: 1}, 5, "bullet") // 0.2 (a rifle bullet on a tank)
 * @example through({armor: 25, blastArmor: 1}, 30, "blast") // 30 (a shell on a tank)
 */
export const through = (spec, damage, kind) => damage / (kind === "blast" ? spec.blastArmor : spec.armor);

/** Pure function. Whether a block key is a window. @example isWindow({key: "glass_red"}) // true @example isWindow({key: "tread"}) // false */
export const isWindow = def => /glass|window|pane/.test(def.key);

/** Pure function. Whether a pane that has taken `hits` hits is broken. @example paneBreaks(2, {glassHits: 2}) // true @example paneBreaks(1, {glassHits: 60}) // false */
export const paneBreaks = (hits, spec) => hits >= spec.glassHits;

/**
 * Command. A bullet or shell hit a vehicle's block: sparks on armour, a crack and then a break for glass, the damage through armour. Called with the hit record of `rayShot`.
 *
 * @param {object} g - game @param {object} asm - the vehicle assembly (controller from drive.js)
 * @param {{lx: number, ly: number, lz: number, id: number, x: number, y: number, z: number}} hit - the hit cell in the assembly's frame and the world cell
 * @param {number} damage @param {number[]} point - world point of the hit
 * @param {"bullet"|"blast"} [kind]
 */
export function hitVehicle(g, asm, hit, damage, point, kind = "bullet") {
  const c = asm.controller;
  if (!c?.hurt) return;
  const def = blocks[hit.id];
  if (def && isWindow(def) && !c.wrecked) {
    const key = `${hit.lx},${hit.ly},${hit.lz}`, hits = (c.panes.get(key) ?? 0) + 1;
    c.panes.set(key, hits);
    if (paneBreaks(hits, c.spec)) { c.panes.delete(key); asm.setBlock(hit.lx, hit.ly, hit.lz, 0); g.sound("break_glass", point[0], point[1], point[2], {volume: 0.7}); g.particles.burst(point, [0.8, 0.92, 0.96], SHARDS, 2.5, 0.06, 0.6, 8); }
    else g.sound("hit_glass", point[0], point[1], point[2], {volume: 0.5});
  } else {
    g.particles.burst(point, [1, 0.85, 0.4], SPARKS, SPARK_SPEED, 0.04, 0.25, 6);
    g.sound("mil_metal_hit", point[0], point[1], point[2], {volume: 0.45, pitch: 0.9 + Math.random() * 0.4});
  }
  const crewed = !!c.crew;
  c.hurt(damage, kind);
  if (crewed && c.crew && kind === "bullet" && seatHitIndex(heldSeats(asm), point) >= 0) c.bail(); // a bullet at the driver: the crew jump out and the vehicle stays (hijack/index.js)
}

/**
 * Command. A blast near a vehicle: harm falls with the distance from the middle of the blast to the hull.
 *
 * @param {object} asm - vehicle assembly @param {number} damage - harm at the middle of the blast
 * @param {number} distance - from the blast to the vehicle's nearest block (0 inside) @param {number} radius - blast radius
 */
export function blastVehicle(asm, damage, distance, radius) {
  const c = asm.controller;
  if (c?.hurt) c.hurt(damage * Math.max(0, 1 - distance / (radius * 2)), "blast");
}
