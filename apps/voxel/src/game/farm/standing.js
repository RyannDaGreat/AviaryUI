/**
 * Standing crops at the hand-over between the far field (the sim's yield law) and the near field (real blocks): `setStanding` puts a field's crop into the ground as the far side says it stands,
 * `readStanding` reads what stands in the ground for the far side. Stages are spread evenly over sprout, young and ripe (a crop takes 2.0 to 3.9 game days from sowing to ripe, so at any
 * moment a field that has been sown steadily holds all three); the stages are written with `sim.set`, so the ripening timers start as if a farmer had sown them. In winter, or when the
 * growth left before the frost is too short, the cells are tilled and bare. Cells are claimed first (a household's field is what it holds); cells the field cannot take are reported, never put in the ground.
 * Every number here is invented, not approved by owner.
 */
import {ID} from "../blocks.js";
import {CROP} from "./numbers.js";
import {keyAt, takeGround} from "./land.js";

/** The crop blocks from the youngest to the ripe one, and the share of `CROP.daysToRipeDry` of growth each still needs to ripen (a sprout all of it, a young crop half: its stage wait is one of the two). */
const STAGES = [{key: "crop_wheat_sprout", need: 1}, {key: "crop_wheat_young", need: 1 / CROP.stages}, {key: "crop_wheat", need: 0}];
/** The soil a standing crop needs. */
const TILLED = ["tilled", "tilled_wet"];

/**
 * Pure function. The stage of each of `n` cells: spread evenly over sprout, young and ripe by the cell's place in the list; a stage that cannot ripen before the frost with the growth left is bare (null),
 * and with no growth left (winter) every cell is bare.
 *
 * @param {number} n - cells that stand
 * @param {number} growthLeft - growth days before the frost (fields.js growthBeforeFrost; 0 in winter)
 * @returns {Array<string|null>} n block keys, null for bare tilled soil
 *
 * @example standingStages(6, 9) // ["crop_wheat_sprout", "crop_wheat_sprout", "crop_wheat_young", "crop_wheat_young", "crop_wheat", "crop_wheat"]
 * @example standingStages(3, 1.6) // [null, "crop_wheat_young", "crop_wheat"] (too late for a sprout: bare)
 * @example standingStages(3, 0) // [null, null, null] (winter)
 */
export function standingStages(n, growthLeft) {
  return Array.from({length: n}, (_, i) => {
    const stage = STAGES[Math.floor(i * STAGES.length / n)];
    return growthLeft > 0 && growthLeft >= stage.need * CROP.daysToRipeDry ? stage.key : null;
  });
}

/**
 * Query. What stands on a field's cells now: bare tilled soil, sprouts, young crops, ripe crops, and cells that are not ready (not tilled).
 *
 * @param {(x: number, y: number, z: number) => number} getBlock
 * @param {Array<{x: number, y: number, z: number}>} soils - the field's cells (y: the ground)
 * @returns {{cells: number, bare: number, sprout: number, young: number, ripe: number, growing: number, untilled: number}} `growing` = sprout + young
 *
 * @example readStanding(() => 0, [{x: 0, y: 40, z: 0}]) // {cells: 1, bare: 0, sprout: 0, young: 0, ripe: 0, growing: 0, untilled: 1}
 */
export function readStanding(getBlock, soils) {
  const out = {cells: soils.length, bare: 0, sprout: 0, young: 0, ripe: 0, growing: 0, untilled: 0};
  for (const c of soils) {
    const crop = keyAt(getBlock, c.x, c.y + 1, c.z);
    if (crop === "crop_wheat_sprout") out.sprout++;
    else if (crop === "crop_wheat_young") out.young++;
    else if (crop === "crop_wheat") out.ripe++;
    else if (TILLED.includes(keyAt(getBlock, c.x, c.y, c.z))) out.bare++;
    else out.untilled++;
  }
  out.growing = out.sprout + out.young;
  return out;
}

/**
 * Pure function. The growth days (counted at summer speed) the earliest-ripening crop of a field still needs: 0 when one is ripe, half a stage for a young crop, all of it for a sprout; null when nothing stands.
 *
 * @param {{sprout: number, young: number, ripe: number}} standing - readStanding's counts
 * @returns {number|null}
 *
 * @example growthLeftOf({sprout: 5, young: 0, ripe: 0}) // 3 (CROP.daysToRipeDry)
 * @example growthLeftOf({sprout: 5, young: 2, ripe: 0}) // 1.5 (the young ones ripen first)
 * @example growthLeftOf({sprout: 0, young: 0, ripe: 1}) // 0
 * @example growthLeftOf({sprout: 0, young: 0, ripe: 0}) // null
 */
export function growthLeftOf({sprout, young, ripe}) {
  const need = key => STAGES.find(s => s.key === key).need * CROP.daysToRipeDry;
  if (ripe > 0) return 0;
  if (young > 0) return need("crop_wheat_young");
  return sprout > 0 ? need("crop_wheat_sprout") : null;
}

/**
 * Command. Puts `wanted` cells of a field into the ground as standing crops. First the field takes the ground it is short of (land.js takeGround, claims first; with `ctx.outside` it walks out past the
 * town's plan), then the cells are tilled and each gets its stage (standingStages). Cells that already stand a crop count as standing and are left alone. Mutates `field` (new cells), the claims, the
 * world through `sim.set`.
 *
 * @param {object} p
 * @param {object} p.sim - the block sim (Sim.set starts the ripening timers)
 * @param {object} p.ctx - as land.js takeGround (getBlock, claims, holder, field = the field's cell list, closed, opens, outside, near, reach, aroundY)
 * @param {number} p.wanted - cells that should stand
 * @param {number} p.growthLeft - growth days before the frost (0 in winter)
 * @returns {{field: number, standing: number, bare: number, notTaken: number, said: string[]}} `notTaken`: cells wanted that the field could not take (no arable ground within reach); they are not put in the ground
 *
 * @example setStanding({sim, ctx, wanted: 40, growthLeft: 9}) // {field: 40, standing: 40, bare: 0, notTaken: 0, said: []}
 */
export function setStanding({sim, ctx, wanted, growthLeft}) {
  const {field} = ctx, said = [], {getBlock} = ctx;
  while (field.length < wanted) {
    const got = takeGround(ctx, wanted);
    if (!got.took) { said.push(got.said); break; }
  }
  const cells = field.slice(0, wanted), stages = standingStages(cells.length, growthLeft), isCrop = c => keyAt(getBlock, c.x, c.y + 1, c.z)?.startsWith("crop_wheat");
  let standing = 0, bare = 0;
  cells.forEach((c, i) => {
    if (isCrop(c)) { standing++; return; }
    if (!TILLED.includes(keyAt(getBlock, c.x, c.y, c.z))) sim.set(c.x, c.y, c.z, ID.tilled);
    if (stages[i] === null) bare++; else { sim.set(c.x, c.y + 1, c.z, ID[stages[i]]); standing++; }
  });
  return {field: field.length, standing, bare, notTaken: Math.max(0, wanted - field.length), said};
}
