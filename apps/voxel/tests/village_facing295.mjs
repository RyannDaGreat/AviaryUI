// Door facing of every settlement kind: over many seeds, per village style and for towns, how the houses' doors face (N/E/S/W) and what share of a
// settlement's houses has the most common facing. Owner R246: "Villages still tend to have all houses facing the same orientation, it's weird and eerie."
// Usage: node apps/voxel/tests/village_facing295.mjs [era=CURRENT] [scan=7]    (prints a table; exit 1 when a check fails)
import {createTerrain} from "../src/game/terrain.js";
import {planAt} from "../src/game/structures.js";
import {CURRENT_ERA, ERA_FACING} from "../src/game/world/era.js";
import {STEP} from "../src/game/structures/kit.js";
import {isStreet, STREET_GAP, STREET_STUB} from "../src/game/structures/town.js";

const SEEDS = ["penguin", "coh-a", "coh-b", "golden-4", "organic-5", "face-6", "face-7", "face-8"];
const era = Number(process.argv[2] ?? CURRENT_ERA), SCAN = Number(process.argv[3] ?? 7);
/** Item kinds of village plans that are somebody's house (a door to a street). */
const HOUSE_KINDS = new Set(["home", "burrow"]);
const NAMES = ["N", "E", "S", "W"];
/** A settlement counts for the modal share only when it has this many houses (a pair always shares). */
const MIN_HOUSES = 10;

/** Pure function. Door facings (0 n, 1 e, 2 s, 3 w) of the houses of a plan, from the tagged parts. */
const housesOf = plan => plan.parts.flatMap(p => (p.item && HOUSE_KINDS.has(p.item.kind) ? [p.item] : p.house ? [p.house] : []));

/** Pure function. {counts: [n, e, s, w], modal: share of houses with the commonest facing}. @example facingStats([{rot: 0}, {rot: 0}, {rot: 2}]) // {counts: [2, 0, 1, 0], modal: 2 / 3} */
export function facingStats(houses) {
  const counts = [0, 0, 0, 0];
  for (const h of houses) counts[h.rot]++;
  return {counts, modal: houses.length ? Math.max(...counts) / houses.length : 0};
}

const byKind = {};
for (const seed of SEEDS) {
  const gen = createTerrain(seed, era);
  for (const kind of ["village", "town"]) for (let ix = -SCAN; ix <= SCAN; ix++) for (let iz = -SCAN; iz <= SCAN; iz++) {
    const plan = planAt(gen, kind, ix, iz);
    if (!plan) continue;
    const houses = housesOf(plan), key = kind === "town" ? "town" : `village:${plan.style}`;
    (byKind[key] ??= []).push({seed, ix, iz, houses: houses.length, ...facingStats(houses)});
  }
}
const mean = a => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN);
console.log(`era ${era}, seeds ${SEEDS.length}, scan ${SCAN}: settlements with at least ${MIN_HOUSES} houses are used for the modal share`);
console.log("kind".padEnd(18), "n".padStart(4), "houses".padStart(7), "big".padStart(4), "modal(mean)".padStart(12), "modal(max)".padStart(11), "N  E  S  W share of all houses");
for (const [key, list] of Object.entries(byKind).sort()) {
  const big = list.filter(s => s.houses >= MIN_HOUSES), total = list.reduce((s, x) => s + x.houses, 0);
  const share = [0, 1, 2, 3].map(i => (list.reduce((s, x) => s + x.counts[i], 0) / (total || 1)).toFixed(2)).join(" ");
  console.log(key.padEnd(18), String(list.length).padStart(4), String(total).padStart(7), String(big.length).padStart(4), mean(big.map(s => s.modal)).toFixed(2).padStart(12), (big.length ? Math.max(...big.map(s => s.modal)) : NaN).toFixed(2).padStart(11), share);
}
if (process.argv.includes("--hist")) for (const [key, list] of Object.entries(byKind).sort()) {
  const big = list.filter(s => s.houses >= MIN_HOUSES), bins = [0, 0, 0, 0, 0, 0];
  for (const s of big) bins[Math.min(5, Math.floor(s.modal * 10) - 2)]++;
  console.log(key.padEnd(18), "modal share bins <0.3 .3 .4 .5 .6 >=.7:", bins.join(" "), "of", big.length);
}

// ---- checks (the numbers come from the table above; exit 1 on a failure) ----
/** Most the mean modal share of a settlement kind (10+ houses) may be in a world of era 20; and the least share each facing must have across all the houses of the kind. */
const MAX_MEAN_MODAL = 0.45, MIN_FACING_SHARE = 0.15;
/** A house whose front path ends within this many cells of the village centre faces the square (the plan's `streets` leave the square out). */
const SQUARE_REACH = 14;
/** Seeds' block scanned by the door checks (grid cells each way). */
const CHECK_SCAN = 4;
let failed = 0;
const check = (ok, msg) => { if (!ok) { failed++; console.log("FAIL", msg); } };

if (era >= ERA_FACING) {
  const towns = byKind.town ?? [], ring = (byKind["village:ring"] ?? []).filter(s => s.houses >= MIN_HOUSES), bigTowns = towns.filter(s => s.houses >= MIN_HOUSES);
  check(mean(bigTowns.map(s => s.modal)) <= MAX_MEAN_MODAL, `towns: mean modal share ${mean(bigTowns.map(s => s.modal)).toFixed(2)} is above ${MAX_MEAN_MODAL}`);
  check(mean(ring.map(s => s.modal)) <= MAX_MEAN_MODAL, `ring villages: mean modal share ${mean(ring.map(s => s.modal)).toFixed(2)} is above ${MAX_MEAN_MODAL}`);
  for (const i of [0, 1, 2, 3]) check(towns.reduce((s, x) => s + x.counts[i], 0) / towns.reduce((s, x) => s + x.houses, 0) >= MIN_FACING_SHARE, `towns: facing ${NAMES[i]} is too rare`);
}
// doors touch the street: every town house's front cell is a street cell; every ring-village house's front is where its door is and its path ends at a lane (or the square)
for (const seed of SEEDS.slice(0, 3)) {
  const gen = createTerrain(seed, era);
  for (let ix = -CHECK_SCAN; ix <= CHECK_SCAN; ix++) for (let iz = -CHECK_SCAN; iz <= CHECK_SCAN; iz++) {
    const town = planAt(gen, "town", ix, iz), village = planAt(gen, "village", ix, iz);
    for (const p of town?.parts ?? []) if (p.house) {
      const [fx, fz] = [p.house.ox + STEP[p.house.rot][0] - town.centre[0], p.house.oz + STEP[p.house.rot][1] - town.centre[1]];
      check(isStreet(fx, fz, (town.K + 0.5) * STREET_GAP + STREET_STUB), `${seed} town ${ix},${iz}: the door of the house at ${p.house.ox},${p.house.oz} (facing ${NAMES[p.house.rot]}) does not open onto a street`);
    }
    if (village?.style !== "ring") continue;
    const streets = new Set(village.streets.map(([x, z]) => `${x},${z}`));
    for (const p of village.parts) if (p.item?.kind === "home") {
      const h = p.item, end = h.spur[h.spur.length - 1];
      check(h.front[0] === h.ox + STEP[h.rot][0] && h.front[1] === h.oz + STEP[h.rot][1], `${seed} village ${ix},${iz}: front cell of the house at ${h.ox},${h.oz} is not in front of its door`);
      const onLane = [-1, 0, 1].some(dz => [-1, 0, 1].some(dx => streets.has(`${end[0] + dx},${end[1] + dz}`)));
      check(onLane || Math.hypot(end[0] - village.centre[0], end[1] - village.centre[1]) <= SQUARE_REACH, `${seed} village ${ix},${iz}: the path of the house at ${h.ox},${h.oz} ends at no lane`);
    }
  }
}
console.log(failed ? `village_facing295: ${failed} checks failed` : "village_facing295: ok");
process.exit(failed ? 1 : 0);
