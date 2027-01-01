/**
 * Draws the crop cycle (farming.js) on the field lots of a live town: the soil and plants of every cell for its stage, the furrows between the rows, a blight's withered plants and
 * the winter's snow. A field is repainted only when its picture changes (a sim day), through the live world's repaint queue (live.js), and a repaint writes about thirty blocks.
 * The generator draws the plain year-100 field (paint.js); this paints over it.
 *
 * Glossary: look = the ground block and the block above it of one cell; override = a cell the farmers have already worked today (the picture of the morning plus the work done since).
 * Every look here is invented, not approved by owner.
 */
import {townOf} from "./townof.js";
import {GROUND_Y, levelOf, idOf, groundTop, wildCover} from "./paint.js";
import {WORK_FROM, RETIRED_AGE} from "./schedule.js";
import {cellsOf, furrowsOf, fieldState, farmersPerField, CROP_STAGES, isWinter} from "./farming.js";

/** Ground and plant block keys of each stage; null above = nothing grows there. */
export const LOOKS = {
  fallow: {ground: "grass", above: "grass_tall"},
  stubble: {ground: "grass", above: "grass_short"}, // the cut field is green stubble: the plough then turns it to bare brown earth, which is the change the eye can see
  ploughed: {ground: "dirt", above: null},
  sown: {ground: "tilled", above: null},
  sprout: {ground: "tilled", above: "crop_wheat_sprout"},
  young: {ground: "tilled", above: "crop_wheat_young"},
  ripe: {ground: "tilled", above: "crop_wheat"},
};
/** What a blight leaves standing where a crop grew, and the block of snow that lies on bare ground in winter. */
const WITHERED = "dry_brush", SNOW = "snow_layer_1";
/** Sim biomes whose ground does not lie under snow in winter (sand). Invented. */
const NO_SNOW_BIOMES = new Set(["desert", "coast"]);

/**
 * Pure function. The ground block and the block above of a cell or furrow.
 * @param {string|null} stage - a farming.js stage id; null = a furrow @param {{blight: boolean, snow: boolean}} o
 * @returns {{ground: string, above: string|null}} block keys
 * @example lookOf("ripe", {blight: false, snow: false}).above // "crop_wheat"
 * @example lookOf("young", {blight: true, snow: false}).above // "dry_brush"
 * @example lookOf("stubble", {blight: false, snow: true}).above // "snow_layer_1"
 * @example lookOf(null, {blight: false, snow: false}) // {ground: "dirt", above: null}
 */
export function lookOf(stage, {blight, snow, biome}) {
  if (stage === null) return {ground: "dirt", above: snow ? SNOW : null};
  const look = inBiome(LOOKS[stage], biome);
  if (blight && CROP_STAGES.has(stage)) return {ground: look.ground, above: WITHERED};
  if (snow && (stage === "stubble" || stage === "ploughed" || stage === "sown")) return {ground: look.ground, above: SNOW};
  return look;
}

/**
 * Pure function. A look with the grass of the plain fields replaced by what the town's own ground grows: grass stays grass on a grass biome; on sand the ground is the biome's sand and the cover is
 * what grows there (dry brush in a desert, nothing on a coast or in snow); the dirt and the crops are untouched (the farmers' soil). No biome: unchanged.
 * @param {{ground: string, above: string|null}} look @param {string} [biome]
 * @returns {{ground: string, above: string|null}}
 * @example inBiome({ground: "grass", above: "grass_tall"}, "desert") // {ground: "sand", above: "dry_brush"}
 * @example inBiome({ground: "grass", above: "grass_tall"}, "plains") // {ground: "grass", above: "grass_tall"}
 * @example inBiome({ground: "tilled", above: "crop_wheat"}, "desert") // {ground: "tilled", above: "crop_wheat"}
 */
export function inBiome(look, biome) {
  if (!biome || look.ground !== "grass") return look;
  return {ground: groundTop(biome), above: look.above === null ? null : groundTop(biome) === "grass" ? look.above : wildCover(biome)};
}

/**
 * Pure function. The two blocks of one crop cell in a stage (the ground, and what stands on it).
 * @param {{x: number, z: number}} cell - farming.js cellsOf row @param {string} stage - a stage id, or "fallow" @param {{blight: boolean, snow: boolean}} look @param {number} [level] - y of the ground block (the lot's levelOf; default the flat GROUND_Y)
 * @returns {Array<[number, number, number, string|null]>} [x, y, z, block key or null for air]
 * @example cellBlocks({x: 5, z: 6}, "ploughed", {blight: false, snow: false}) // [[5, 40, 6, "dirt"], [5, 41, 6, null]]
 */
export function cellBlocks(cell, stage, look, level = GROUND_Y) {
  const l = stage === "fallow" ? inBiome(LOOKS.fallow, look.biome) : lookOf(stage, look);
  return [[cell.x, level, cell.z, l.ground], [cell.x, level + 1, cell.z, l.above]];
}

/**
 * Pure function. Every block a field's picture sets: the cells by stage, the furrows; air where the old picture had a block (the yard stack of the plain field; the sheaves are stacked by the gate now, on the rig, farmplans.js).
 *
 * @param {{x0: number, z0: number, x1: number, z1: number}} lot
 * @param {{fallow: boolean, blight: boolean, stages: string[]}} state - farming.js fieldState (with any override already applied)
 * @param {{snow: boolean}} o
 * @returns {Array<[number, number, number, string|null]>} [x, y, z, block key or null for air]
 * @example fieldBlocks({x0: 0, z0: 0, x1: 6, z1: 6}, {fallow: false, blight: false, stages: Array(10).fill("ripe")}, {snow: false}).length // 68
 */
export function fieldBlocks(lot, state, {snow, biome}) {
  const G = levelOf(lot), out = [], look = {blight: state.blight, snow, biome};
  for (const c of cellsOf(lot)) out.push(...cellBlocks(c, state.fallow ? "fallow" : state.stages[c.k], look, G));
  for (const [x, z] of furrowsOf(lot)) { const l = lookOf(null, look); out.push([x, G, z, l.ground], [x, G + 1, z, l.above], [x, G + 2, z, null]); }
  out.push([lot.x0 + 1, G + 1, lot.z0 + 1, null], [lot.x0 + 1, G + 2, lot.z0 + 1, null]); // the plain field's hay stack stood where a farmer stands
  return out;
}

/**
 * Command. Writes a field's picture through `put`.
 * @param {Function} put - (x, y, z, id) @param {object} lot @param {object} state - farming.js fieldState @param {{snow: boolean}} o
 */
export function paintField(put, lot, state, o) {
  for (const [x, y, z, key] of fieldBlocks(lot, state, o)) put(x, y, z, key === null ? 0 : idOf(key));
}

/**
 * Pure function. Whether the ground of a town lies under snow on a sim day: winter, in a biome that has snow.
 * @param {number} day @param {string} biome @returns {boolean}
 * @example snowLies(10, "plains") // true
 * @example snowLies(4, "plains") // false
 * @example snowLies(10, "desert") // false
 */
export const snowLies = (day, biome) => isWinter(day) && !NO_SNOW_BIOMES.has(biome);

/**
 * Pure function. The farmers of working age each field lot of a town has.
 * @param {object} town - plan town @param {Array<{job: string, age: number}>} people - the town's residents @returns {Map<object, number>} field lot -> farmers
 * @example fieldFarmers({lots: [{kind: "workplace:farmer"}]}, [{job: "farmer", age: 30}, {job: "farmer", age: 5}]).get(0) // 1
 */
export function fieldFarmers(town, people) {
  const fields = town.lots.filter(l => l.kind === "workplace:farmer"), n = people.filter(p => p.job === "farmer" && p.age >= WORK_FROM && p.age < RETIRED_AGE).length;
  return new Map(farmersPerField(fields.length, n).map((count, i) => [i, count]));
}

/**
 * Pure function. The repaint items (live.js) of every field of a live plan on a sim day.
 *
 * @param {{towns: object[]}} plan - layout.js worldPlan @param {{day: number, towns: Array<{blightUntil?: number}>}} snap - the sim's snapshot @param {Object<number, object[]>} people - residents by town id
 * @param {Map<string, Map<number, string>>} [overrides] - field item id -> cell -> stage the farmers have already put it in today
 * @returns {Array<{id: string, sig: string, isBase: false, rect: number[], paint: (put: Function) => void}>}
 * @example fieldItems({towns: [{id: 0, biome: "plains", lots: [{kind: "workplace:farmer", x0: 0, z0: 0, x1: 6, z1: 6, face: "s"}]}]}, {day: 100, towns: [{}]}, {0: [{job: "farmer", age: 30}]}).length // 1
 */
export function fieldItems(plan, snap, people, overrides = new Map()) {
  const items = [];
  for (const town of plan.towns) {
    const fields = town.lots.filter(l => l.kind === "workplace:farmer"), farmers = fieldFarmers(town, people[town.id] ?? []), snow = snowLies(snap.day, town.biome);
    fields.forEach((lot, i) => {
      const id = `field:${lot.x0},${lot.z0}`, state = fieldState(lot, snap.day, farmers.get(i), townOf(snap, town.id).blightUntil ?? -1);
      items.push({id, sig: JSON.stringify([snap.day, state, snow]), isBase: false, rect: [lot.x0 - 1, lot.z0 - 1, lot.x1 + 1, lot.z1 + 1],
        paint: put => paintField(put, lot, {...state, stages: state.stages.map((s, k) => overrides.get(id)?.get(k) ?? s)}, {snow, biome: town.biome})});
    });
  }
  return items;
}
