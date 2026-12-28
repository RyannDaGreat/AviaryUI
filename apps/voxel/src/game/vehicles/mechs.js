/**
 * Walker suits ("mechs", owner msg 295: "increasingly bigger mecha suits that I can steal and get bigger and bigger, like exponential growth"). Three sizes, each twice the size of the last, so
 * each has about eight times the mass and four times the health, and a bigger gun. The body is a hollow box of blocks with a closed cab (armour to the chest, a glass band, a roof, a floor), standing
 * on two legs that are parts of boxes (they swing as it walks); a gun turret sits on the roof. Same controller as the tank (drive.js, a spec with `turret`), so the same hull, glass, health, crew and
 * ramming rules apply; enemy crews drive them (crew.js) and bail out of a beaten one, and then you can take it.
 */
import {ID} from "../blocks.js";
import {HULL} from "../military/blockdefs.js";

/** How many sizes there are. Sizes are a table, not a limit: add a row to MECH_ROWS for a bigger one. */
export const MECH_ROWS = [
  // name; hw, hl: half width and half length of the body (cells); legLen: blocks of leg under the floor; roof: height of the body (floor to roof layer inclusive); top speed, turn rate;
  // health, armor; shell: harm of a player's shell and its blast radius; enemy: harm and blast of a crew's shell; reload (seconds); gun: barrel half thickness and length
  {name: "Scout Walker", hw: 1, hl: 2, legLen: 2, tall: 4, top: 7, turn: 1.4, health: 250, armor: 8, shell: {damage: 30, blast: 2.6}, enemy: {damage: 10, blast: 2.6}, reload: 1.6, barrel: [0.15, 3]},
  {name: "Hauler Walker", hw: 3, hl: 4, legLen: 5, tall: 8, top: 6, turn: 1, health: 1000, armor: 20, shell: {damage: 90, blast: 4.5}, enemy: {damage: 25, blast: 4.5}, reload: 2.2, barrel: [0.35, 7]},
  {name: "Siege Walker", hw: 6, hl: 8, legLen: 10, tall: 14, top: 5, turn: 0.7, health: 4000, armor: 40, shell: {damage: 270, blast: 7}, enemy: {damage: 60, blast: 7}, reload: 3, barrel: [0.7, 14]},
];

/** The gunner's hatch of a walker's turret is never wider or longer than this (half sizes, blocks): a hatch fits a gnome, a bigger turret has the same small hatch. */
const HATCH_MAX = [0.5, 0.45];

/** People a cell of body weighs (the walker's mass is its width cubed times this). */
const MASS_PER_CELL = 0.75;

/** Kind key of a size (1 is the smallest): "mech1", "mech2", ... */
export const mechKind = tier => `mech${tier}`;

/**
 * Pure function. The vehicle spec (models.js VEHICLES fields) of a walker of a size. Mass grows with the cube of the width, `step` with the legs (a big walker strides over what stops a tank).
 *
 * @param {number} tier - 1.. (a row of MECH_ROWS)
 * @returns {object}
 *
 * @example Math.round(mechSpec(1).mass) // 20
 * @example mechSpec(3).health / mechSpec(2).health // 4
 * @example mechSpec(2).stand // [0, 6, -2]
 */
export function mechSpec(tier) {
  const r = MECH_ROWS[tier - 1], width = 2 * r.hw + 1, step = r.legLen / 2 + 0.05;
  const stand = [0, r.legLen + 1, -r.hl + 2], consoleAt = [0, r.legLen + 1, -r.hl + 1], roofY = r.legLen + r.tall - 1;
  return {
    name: r.name, halfLen: r.hl + 0.5, halfWid: r.hw + 0.5, height: step + 2, step, top: r.top, back: r.top / 2, accel: r.top, turn: r.turn, tracked: true, fuel: 0, stand, console: consoleAt, sound: "tank_tick", tick: 0.45 + 0.1 * tier,
    mass: width ** 3 * MASS_PER_CELL, health: r.health, armor: r.armor, blastArmor: 1 + (tier - 1) * 0.75, glassHits: 20 * 3 ** (tier - 1), cover: 0.3, walker: {legLen: r.legLen, hw: r.hw, thick: Math.max(1, r.hw * 0.6)},
    turret: {pivot: [0.5, roofY + 1, 0.5 - Math.floor(r.hl / 2)], body: [r.hw * 0.7, r.tall * 0.2, r.hl * 0.45], barrelFrom: [0, r.tall * 0.12, -r.hl * 0.4], barrelLen: r.barrel[1], barrelHalf: r.barrel[0],
      shell: r.shell, enemy: r.enemy, reload: r.reload, rounds: false, mgSide: r.hw * 0.5 + 0.3,
      hatch: {at: [0, r.hl * 0.45 * 0.5], half: [Math.min(HATCH_MAX[0], r.hw * 0.7 * 0.7), Math.min(HATCH_MAX[1], r.hl * 0.45 * 0.4)], lip: 0.3}},
  };
}

/**
 * Pure function. Blocks of a walker's body of a size: a hollow box on legs' height (the legs are parts, `drive.js addLegs`): a solid floor, armour to the chest all round, a glass band at eye level
 * (every wall), a roof, the console in the front of the cab and the standing cell behind it.
 *
 * @param {number} tier @param {string} [palette] - "forest", "desert" or "snow" (hull colour)
 * @returns {number[][]} [x, y, z, id] cells
 *
 * @example mechBlocks(1).some(b => b[3] === ID.driver_console) // true
 * @example mechBlocks(1).filter(b => b[3] === ID.glass).length // 8
 */
export function mechBlocks(tier, palette = "forest") {
  const r = MECH_ROWS[tier - 1], hull = ID[HULL[palette]], out = [], L = r.legLen, top = L + r.tall - 1, eye = L + 2;
  const shell = (x, z) => Math.abs(x) === r.hw || Math.abs(z) === r.hl;
  for (let y = L; y <= top; y++) for (let z = -r.hl; z <= r.hl; z++) for (let x = -r.hw; x <= r.hw; x++) {
    if (y === L || y === top) { out.push([x, y, z, hull]); continue; }
    if (!shell(x, z)) continue;
    const glass = y >= eye && y <= eye + (tier > 1 ? tier : 0) && y < top; // a band of glass: one row on the scout, more on the big ones
    out.push([x, y, z, glass && !(Math.abs(x) === r.hw && Math.abs(z) === r.hl) ? ID.glass : hull]); // the corner posts stay armour
  }
  const at = new Map(out.map(b => [`${b[0]},${b[1]},${b[2]}`, b]));
  at.set(`0,${L + 1},${-r.hl + 1}`, [0, L + 1, -r.hl + 1, ID.driver_console]);
  return [...at.values()];
}
