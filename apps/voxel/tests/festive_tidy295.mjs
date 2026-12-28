// Tidy festival strings (era ERA_FESTIVE_TIDY, src/game/structures/finds/festive.js): a festive town hangs one kind of light, one string straight across each street
// at every pair of lamp posts, no string crosses another, the strings clear the ground and the houses, every lamp post has the festive height, and an older world keeps its strings.
// Run: node tests/festive_tidy295.mjs     Exit code 1 on a failure. Generates two towns (about half a minute).
import {createTerrain} from "../src/game/terrain.js";
import {planAt} from "../src/game/structures.js";
import {ID, blocks} from "../src/game/blocks.js";
import {ERA_FESTIVE_TIDY, CURRENT_ERA} from "../src/game/world/era.js";
import {festiveOf, tidyStrands, streetStrands, tidyStyleOf, TIDY_SPACING} from "../src/game/structures/finds/festive.js";
import {STREET_GAP, BLOCK_HALF, STREET_HALF, isStreet, isLampSpot, lineDistance} from "../src/game/structures/town.js";
import {cordOf, hangingSpacing, STYLES} from "../src/game/finds/garlandmesh.js";
import {LiteWorld} from "./lite_world.mjs";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const SEED = "penguin", CELLS = 4, GEO = {STREET_GAP, BLOCK_HALF, STREET_HALF, isStreet, isLampSpot, lineDistance};
/** Blocks below a cord point that a hanging reaches (a paper lantern is 0.9 tall under its cap). */
const HANG_REACH = 1;

/** Query. The festive towns of a world: [{plan, fest}]. */
const festiveTowns = gen => {
  const out = [];
  for (let iz = -CELLS; iz <= CELLS; iz++) for (let ix = -CELLS; ix <= CELLS; ix++) {
    const plan = planAt(gen, "town", ix, iz), fest = plan && festiveOf(gen, plan.centre[0], plan.centre[1]);
    if (fest) out.push({plan, fest});
  }
  return out;
};

check(CURRENT_ERA >= ERA_FESTIVE_TIDY, "era: new worlds are at least the tidy-strings era");
check(tidyStyleOf(10) === "bulbs" && tidyStyleOf(80) === "paper", "style: a tidy town hangs bulbs or paper lanterns, never bunting");
check(hangingSpacing({style: "bulbs"}) === STYLES.bulbs.spacing && hangingSpacing({style: "bulbs", spacing: 2}) === 2, "spacing: a string's own spacing wins, else its style's");

const old = createTerrain(SEED, ERA_FESTIVE_TIDY - 1), now = createTerrain(SEED, ERA_FESTIVE_TIDY);
const oldTowns = festiveTowns(old), newTowns = festiveTowns(now);
check(oldTowns.length > 0 && oldTowns.every(t => !t.fest.tidy && t.fest.style === null), `era: ${oldTowns.length} festive towns of an older world keep the old strings`);
check(newTowns.length > 0 && newTowns.every(t => t.fest.tidy && ["bulbs", "paper"].includes(t.fest.style)), `era: ${newTowns.length} festive towns of a tidy world, each with one kind of hanging`);
check(JSON.stringify(oldTowns.map(t => t.plan.centre)) === JSON.stringify(newTowns.map(t => t.plan.centre)), "era: the same towns are festive in both (only their strings change)");

const world = new LiteWorld(SEED, [], ERA_FESTIVE_TIDY);
/** Query. Whether two segments (x0, z0, x1, z1) cross in plan. */
const crosses = ([a, b, c, d], [e, f, g, h]) => {
  const side = (px, pz, qx, qz, rx, rz) => Math.sign((qx - px) * (rz - pz) - (qz - pz) * (rx - px));
  return side(a, b, c, d, e, f) * side(a, b, c, d, g, h) < 0 && side(e, f, g, h, a, b) * side(e, f, g, h, c, d) < 0;
};
for (const {plan, fest} of newTowns.slice(0, 2)) {
  const [cx, cz] = plan.centre, L = plan.level, reach = (plan.K + 0.5) * STREET_GAP + 6, name = `town ${cx},${cz} (K${plan.K})`;
  const tidy = tidyStrands(cx, cz, L, reach, GEO), tangled = streetStrands(cx, cz, L, reach, GEO);
  const hangings = (list, spacing) => list.reduce((n, st) => { const len = cordOf(st.from, st.to).lengths.at(-1); return n + Math.max(1, Math.floor(len / spacing)); }, 0);
  const nowHangings = hangings(tidy, TIDY_SPACING[fest.style]), oldHangings = hangings(tangled, STYLES.paper.spacing); // the old strings hang paper lanterns at the widest of the old spacings
  check(tidy.length > 0 && nowHangings * 10 <= oldHangings, `${name}: ${tidy.length} strings and ${nowHangings} hangings against ${tangled.length} strings and at least ${oldHangings} hangings of the old layout`);
  const across = s => (s.from[2] === s.to[2] && s.to[0] - s.from[0] === 2 * STREET_HALF) || (s.from[0] === s.to[0] && s.to[2] - s.from[2] === 2 * STREET_HALF);
  check(tidy.every(s => across(s) && s.from[1] === s.to[1] && s.from[1] === tidy[0].from[1]), `${name}: every string runs straight across one street (as wide as the street) between two posts, all hooks at one height`);
  const segs = tidy.map(s => [s.from[0], s.from[2], s.to[0], s.to[2]]);
  let crossing = 0;
  for (let i = 0; i < segs.length; i++) for (let j = i + 1; j < segs.length; j++) if (crosses(segs[i], segs[j])) crossing++;
  check(crossing === 0, `${name}: no two strings cross in plan`);
  // clearance: no cord point and no hanging below it is inside a solid block (the two posts' own cells hold the hooks, so they do not count)
  let clipped = 0;
  for (const s of tidy) {
    const post = p => [s.from, s.to].some(h => Math.floor(h[0]) === Math.floor(p[0]) && Math.floor(h[2]) === Math.floor(p[2]));
    for (const p of cordOf(s.from, s.to).points) if (!post(p)) for (const dy of [0, -HANG_REACH]) {
      const b = blocks[world.getBlock(Math.floor(p[0]), Math.floor(p[1] + dy), Math.floor(p[2]))];
      if (b && b.solid) clipped++;
    }
  }
  check(clipped === 0, `${name}: ${clipped} cord or hanging points inside a solid block`);
  // the sag leaves room to walk under: the lowest point of the lowest hanging is more than the player's height above the paving
  const lowest = Math.min(...tidy.flatMap(s => cordOf(s.from, s.to).points.map(p => p[1]))) - HANG_REACH - L;
  check(lowest > 2.5, `${name}: the lowest hanging is ${lowest.toFixed(2)} blocks above the paving`);
  // every lamp post of the streets has the festive height: a lantern on top of a fence 5 above the paving
  let lamps = 0, short = 0;
  for (let dx = -reach; dx <= reach; dx++) for (let dz = -reach; dz <= reach; dz++) if (isStreet(dx, dz, reach) && isLampSpot(dx, dz)) {
    lamps++;
    if (world.getBlock(cx + dx, L + 6, cz + dz) !== ID.lantern || world.getBlock(cx + dx, L + 5, cz + dz) !== ID.fence) short++;
  }
  check(lamps > 0 && short === 0, `${name}: ${lamps} lamp posts, ${short} not at the festive height`);
}
console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
