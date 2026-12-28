/**
 * Places entries of the world finds: one row for every kind of wonder, vault and working place, for the festive towns, for the sky traffic and
 * for the fireworks. A row names what to look for (`site`); `nearestSite` finds the nearest real instance in the world for a seed, and the
 * Places menu teleports there. Rows have the shape the other Places rows use: {id, name, kind, blurb, site, approach, time, kit, day?}.
 *
 * The shared registry (places.js) registers the wonder, vault and working kinds itself from the structure registries; its festive_town, festival_night and
 * sky_traffic kinds use `nearestSite` from here. `FIND_PLACES` stays as the list the finds tests walk.
 */
import {planAt} from "../structures.js";
import {NATURAL} from "../structures/kinds.js";
import {WONDERS} from "../structures/finds/wonders.js";
import {VAULTS} from "../structures/finds/vaults.js";
import {WORKS} from "../structures/finds/works.js";
import {festiveOf} from "../structures/finds/festive.js";
import {laneOf, regionHasTraffic} from "./skyships.js";
import {airless} from "../space/air.js";
import {FESTIVAL_EVERY} from "./festive/show.js";

/** Largest search radius in cells of a kind's grid, so a search always ends. A kind that does not exist in this world reports null. */
const SEARCH_CELLS = 16;
/** Blocks south of a find's middle where a visitor stands (looking north at it), and the sky cell size the traffic search uses (blocks). */
const APPROACH = 38, SKY_CELL = 1536;
/** Time of day of a visit: morning light for the land, a night for lights and fireworks. */
const MORNING = 0.3, FESTIVAL_TIME = 0.63;
/** What a visitor carries to a place: the map, light and coins. */
const VISIT_KIT = [["wayfarer_map", 1], ["torch", 16], ["lantern", 2], ["rope", 12], ["iron_pickaxe", 1], ["gnome_coin", 8]];

/** Pure function. A row for one registry type. */
const rowOf = (kind, label, t) => ({id: `${kind}_${t.key}`, name: t.name, kind: "find", blurb: `${label}: ${t.name}.`, site: {kind, type: t.key}, approach: APPROACH, time: MORNING, kit: VISIT_KIT});

/** The Places rows of the world finds. */
export const FIND_PLACES = [
  ...WONDERS.map(t => rowOf("wonder", "A wonder", t)),
  ...VAULTS.map(t => rowOf("vault", t.pure ? "A ruin with nothing to solve" : "A vault with treasure", t)),
  ...WORKS.map(t => rowOf("works", "A working place", t)),
  {id: "festive_town", name: "Festive Town", kind: "find", blurb: "A town with fairy lights, a lit tree and wreaths.", site: {festive: true}, approach: 30, time: 0.58, kit: VISIT_KIT},
  {id: "fireworks_night", name: "Festival Night", kind: "find", blurb: "A decorated town on a festival night, a few minutes before its fireworks show.", site: {festive: true}, approach: 30, time: FESTIVAL_TIME - 0.03, day: FESTIVAL_EVERY - 1, kit: [...VISIT_KIT, ["firework_rocket", 12]]},
  {id: "sky_traffic", name: "Sky Traffic", kind: "find", blurb: "A region where airships and starships circle high above.", site: {sky: true}, approach: 0, time: MORNING, kit: VISIT_KIT},
];

/**
 * Query. The nearest instance of what a row looks for.
 *
 * @param {object} gen - terrain generator (seed)
 * @param {{kind?: string, type?: string, festive?: boolean, sky?: boolean}} site
 * @param {number} x @param {number} z - where the search starts
 * @returns {null|{x: number, z: number, name: string}}
 */
export function nearestSite(gen, site, x, z) {
  if (site.sky) return nearestSky(gen, x, z);
  const kind = site.festive ? "town" : site.kind, cell = cellOf(kind), ix0 = Math.floor(x / cell), iz0 = Math.floor(z / cell);
  let best = null;
  for (let r = 0; r <= SEARCH_CELLS; r++) {
    for (let iz = iz0 - r; iz <= iz0 + r; iz++) for (let ix = ix0 - r; ix <= ix0 + r; ix++) {
      if (Math.max(Math.abs(ix - ix0), Math.abs(iz - iz0)) !== r) continue;
      const plan = planAt(gen, kind, ix, iz);
      if (!plan || (site.type && plan.type !== site.type) || (site.festive && !festiveOf(gen, plan.centre[0], plan.centre[1]))) continue;
      const d = Math.hypot(plan.centre[0] - x, plan.centre[1] - z);
      if (!best || d < best.d) best = {d, x: plan.centre[0], z: plan.centre[1], name: plan.name ?? "Town"};
    }
    if (best && best.d <= r * cell) break;
  }
  return best && {x: best.x, z: best.z, name: best.name};
}

/** Query. The size of a grid cell of a natural kind (the kinds table is in structures/kinds.js). */
const cellOf = kind => NATURAL.find(k => k.name === kind).cell;

/** Query. The nearest sky cell that holds a ship: the spot under its circle. A world without air has no ships to look at (its probes hang too high to visit). */
function nearestSky(gen, x, z) {
  if (airless(gen)) return null;
  const c0x = Math.floor(x / SKY_CELL), c0z = Math.floor(z / SKY_CELL);
  for (let r = 0; r <= SEARCH_CELLS; r++) for (let cz = c0z - r; cz <= c0z + r; cz++) for (let cx = c0x - r; cx <= c0x + r; cx++) {
    if (Math.max(Math.abs(cx - c0x), Math.abs(cz - c0z)) !== r) continue;
    const mx = (cx + 0.5) * SKY_CELL, mz = (cz + 0.5) * SKY_CELL, region = gen.regionAt(mx, mz).region;
    if (regionHasTraffic(gen.seed, region.id) && laneOf(gen.seed, cx, cz, region.id)) return {x: mx, z: mz, name: "Sky Traffic"};
  }
  return null;
}
