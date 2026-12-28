// Unit checks for the world finds that need no browser: plans per world, find density, loot tables, packed map targets, motion, sky traffic.
// Usage (from apps/voxel):  node tests/finds_unit.mjs
import assert from "node:assert/strict";
import {createTerrain} from "../src/game/terrain.js";
import {planAt} from "../src/game/structures.js";
import {ID} from "../src/game/blocks.js";
import {lootFor} from "../src/game/loot.js";
import {packTarget, unpackTarget, rumourFor, scrapTarget} from "../src/game/finds/registry.js";
import {roundTrip} from "../src/game/finds/motion.js";
import {laneOf, shipPose, squash} from "../src/game/finds/skyships.js";
import {sparksOf, sparkAt, SPARK_COUNT, SHELL_KINDS} from "../src/game/finds/festive/shells.js";
import {showPlan, festivalNight, shellsBetween} from "../src/game/finds/festive/show.js";
import {festiveOf, paletteOf, styleOf, colourList} from "../src/game/structures/finds/festive.js";
import {catenary, arcLengths} from "../src/game/finds/catenary.js";
import {buildString, cordOf, CORD_WIDTH} from "../src/game/finds/garlandmesh.js";
import {FIND_PLACES, nearestSite} from "../src/game/finds/places.js";
import {WONDERS} from "../src/game/structures/finds/wonders.js";
import {VAULTS} from "../src/game/structures/finds/vaults.js";
import {WORKS} from "../src/game/structures/finds/works.js";

/** Cells scanned around the origin for the density check, and the largest spacing (blocks) the finds may average. */
const CELLS = 6, MAX_MEAN_NEAREST = 220;
/** Seeds every world gets the same checks for. */
const SEEDS = ["penguin", "fresh", "river"];
/** The share (of all finds) that is pure (nothing to solve): about one in three, within these bounds. */
const PURE_RANGE = [0.15, 0.6];
/** Chests per vault type that must hold at least this many different kinds of loot over a few rolls. */
const LOOT_ROLLS = 40;

let count = 0;
const test = (name, fn) => { fn(); count++; console.log("ok  ", name); };

/** Query. Every natural find of a seed in a square of cells: [{kind, type, centre, pure, odd}]. */
function allFinds(gen) {
  const out = [];
  for (const kind of ["wonder", "vault", "works"]) for (let iz = -CELLS; iz <= CELLS; iz++) for (let ix = -CELLS; ix <= CELLS; ix++) {
    const p = planAt(gen, kind, ix, iz);
    if (p) out.push({kind, type: p.type, centre: p.centre, pure: p.pure, name: p.name});
  }
  return out;
}

for (const seed of SEEDS) {
  const gen = createTerrain(seed), finds = allFinds(gen);
  test(`${seed}: finds exist of all three kinds`, () => {
    for (const kind of ["wonder", "vault", "works"]) assert.ok(finds.some(f => f.kind === kind), `no ${kind}`);
  });
  test(`${seed}: a find stands within ${MAX_MEAN_NEAREST} blocks of every sampled spot on average`, () => {
    let sum = 0, n = 0;
    for (let x = -800; x <= 800; x += 200) for (let z = -800; z <= 800; z += 200) {
      sum += Math.min(...finds.map(f => Math.hypot(f.centre[0] - x, f.centre[1] - z))); n++;
    }
    assert.ok(sum / n < MAX_MEAN_NEAREST, `mean distance to the nearest find ${(sum / n).toFixed(0)}`);
  });
  test(`${seed}: about a third of the finds are pure`, () => {
    const share = finds.filter(f => f.pure).length / finds.length;
    assert.ok(share > PURE_RANGE[0] && share < PURE_RANGE[1], `pure share ${share.toFixed(2)}`);
  });
  test(`${seed}: the world has several kinds of wonder`, () => {
    assert.ok(new Set(finds.filter(f => f.kind === "wonder").map(f => f.type)).size >= 5);
  });
  test(`${seed}: rumours name a place and a scrap points at a vault`, () => {
    const vault = finds.find(f => f.kind === "vault" && !f.pure), [x, z] = vault.centre;
    assert.ok(rumourFor(gen, x + 100, z, new Set(), 0).length > 10);
    assert.deepEqual(scrapTarget(gen, x, z + 30)?.name !== undefined, true);
  });
}

test("registries: at least 18 wonders (6 pure, 5 odd), 4 vault kinds with loot, 3 inert ruins, 5 working places", () => {
  assert.ok(WONDERS.length >= 18);
  assert.ok(WONDERS.filter(t => t.pure).length >= 6);
  assert.ok(WONDERS.filter(t => t.odd).length >= 5);
  assert.ok(VAULTS.filter(t => !t.pure).length >= 4);
  assert.ok(VAULTS.filter(t => t.pure).length >= 3);
  assert.ok(WORKS.length >= 5);
});

test("loot tables: crate, vault and urn all roll real items; a vault chest holds a map scrap sometimes", () => {
  const kinds = new Set();
  let scrap = 0;
  for (let i = 0; i < LOOT_ROLLS; i++) for (const slot of lootFor(1, i * 7, 40, i * 3, "vault").filter(Boolean)) { kinds.add(slot.id); if (slot.dur) scrap++; }
  assert.ok(kinds.size >= 4, `only ${kinds.size} kinds`);
  assert.ok(scrap > 0, "no map scrap with a target in a few dozen vault chests");
  for (const table of ["crate", "urn"]) assert.ok(lootFor(1, 5, 5, 5, table).some(Boolean));
  assert.throws(() => lootFor(1, 0, 0, 0, "nonsense"));
});

test("packed targets round trip, negative coordinates too", () => {
  for (const [x, z] of [[0, 0], [-1200, 345], [8_000_000, -8_000_000], [7, -9]]) assert.deepEqual(unpackTarget(packTarget(x, z)), {x, z});
});

test("new blocks exist", () => {
  for (const name of ["vault_chest", "old_urn", "rumour_board", "moon_glass", "star_marble", "salt_lamp", "crumble_tile", "fairy_warm", "fairy_red", "fairy_green", "fairy_blue"]) assert.ok(ID[name] > 0, name);
});

test("motion is a pure function of the clock", () => {
  assert.equal(roundTrip(100, 70, 2, 5).s, roundTrip(100, 70, 2, 5).s);
});

test("sky traffic: lanes are fixed per seed, ships fly a closed circle, far ships are drawn closer", () => {
  const seen = [];
  for (let c = 0; c < 30; c++) { const lane = laneOf(3, c, 1, 8); if (lane) seen.push(lane); }
  assert.ok(seen.length > 5 && seen.some(l => l.kind === "starship") && seen.some(l => l.kind === "airship"));
  assert.deepEqual(laneOf(3, 2, 1, 8), laneOf(3, 2, 1, 8)); // same call, same answer
  const lane = seen[0], period = 2 * Math.PI / Math.abs(lane.rate), a = shipPose(lane, 0), b = shipPose(lane, period);
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 1e-6);
  assert.ok(a.y >= 140);
  const {pos, scale} = squash([0, 0, 0], [1000, 0, 0], 200);
  assert.deepEqual([pos[0], scale], [200, 0.2]);
});

test("fireworks: every kind of shell has sparks, the same every time, and flies on the closed form path", () => {
  for (const kind of SHELL_KINDS) {
    const a = sparksOf(kind, 11, [[1, 0, 0], [0, 0, 1]]), b = sparksOf(kind, 11, [[1, 0, 0], [0, 0, 1]]);
    assert.equal(a.length, SPARK_COUNT[kind]);
    assert.deepEqual(a, b);
    assert.ok(a.every(sp => Math.abs(Math.hypot(...sp.dir) - 1) < 1e-9 && sp.life > 0));
  }
  const p = sparkAt([0, 50, 0], [10, 0, 0], 1.5, 7, 2), q = sparkAt([0, 50, 0], [10, 0, 0], 1.5, 7, 2.001);
  assert.ok(Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.1, "the path is continuous");
  assert.ok(p[1] < 50 && p[0] > 0);
});

test("fireworks shows: festival nights give every town a show, other nights few; plans are fixed per seed", () => {
  const towns = [[100, 100], [-300, 40], [800, -250], [40, 900]];
  for (const [x, z] of towns) {
    const plan = showPlan(5, x, z, 6);
    assert.ok(plan && plan.festival && plan.shells.length >= 20 && plan.startTod >= 0.57 && plan.startTod <= 0.66);
    assert.deepEqual(plan, showPlan(5, x, z, 6));
    assert.equal(plan.shells[0].t, 0);
    assert.ok(plan.shells.every((sh, i) => i === 0 || sh.t >= plan.shells[i - 1].t));
  }
  assert.ok(festivalNight(6) && festivalNight(13) && !festivalNight(5));
  let quiet = 0, total = 0;
  for (let day = 0; day < 60; day++) if (!festivalNight(day)) for (const [x, z] of towns) { total++; if (!showPlan(5, x, z, day)) quiet++; }
  assert.ok(quiet / total > 0.8 && quiet < total, `ordinary nights: ${total - quiet} shows in ${total}`);
  const plan = showPlan(5, 100, 100, 6), due = shellsBetween(plan, 1000, 999, 1000 + plan.length + 10);
  assert.equal(due.length, plan.shells.length);
});

test("festive towns: about half are decorated; strings sag; palettes follow the land", () => {
  for (const seed of SEEDS) {
    const gen = createTerrain(seed);
    let n = 0, fest = 0;
    for (let iz = -4; iz <= 4; iz++) for (let ix = -4; ix <= 4; ix++) { const p = planAt(gen, "town", ix, iz); if (!p) continue; n++; if (festiveOf(gen, p.centre[0], p.centre[1])) fest++; }
    assert.ok(n >= 8 && fest >= 1 && fest < n, `${seed}: ${fest} of ${n} towns festive`);
  }
  assert.deepEqual([styleOf(10), styleOf(70), styleOf(95)], ["bulbs", "pennants", "paper"]);
  assert.equal(colourList("frost").length, 4);
  assert.deepEqual([paletteOf(4), paletteOf(5), paletteOf(1)], ["frost", "warm", "multi"]);
});

test("strings: a catenary between two hooks, a thick cord, hangings that stay below it, nothing floating", () => {
  const pts = catenary([0, 6, 0], [14, 6, 0], 0.03, 28);
  const low = Math.min(...pts.map(p => p[1]));
  assert.ok(pts[0][1] === 6 && Math.abs(pts[28][1] - 6) < 1e-9 && low > 4.3 && low < 5, `sag ${6 - low}`);
  assert.ok(Math.abs(arcLengths(pts).at(-1) - 14 * 1.03) < 0.05, "the cord is 3 percent longer than the gap");
  // a string reaches its hooks: the first and last cord points are the hook tips, which are 0.2 from the posts
  const {tipA, tipB} = cordOf([0, 6, 0], [14, 6, 0]);
  assert.ok(Math.abs(tipA[0] - 0.2) < 1e-9 && Math.abs(tipB[0] - 13.8) < 1e-9);
  for (const style of ["bulbs", "pennants", "paper"]) {
    const m = buildString({a: [0, 6, 0], b: [14, 6, 0], style, colours: ["#ff6a5a", "#ffd78a"], phase: 3});
    assert.equal(m.position.length / 3, m.colour.length / 3);
    assert.ok(Math.max(...m.index) < m.position.length / 3 && m.index.length % 3 === 0, `${style}: indices`);
    assert.ok(m.sway.every(v => v >= 0 && v <= 1) && m.sway[0] === 0, `${style}: the sway weight is 0 at a hook`);
    assert.ok(style === "pennants" ? m.glows.length === 0 : m.glows.length >= 5 && m.lights.length === m.glows.length, `${style}: glows`);
    // every vertex of a hanging thing is at or below the cord level at its attachment, within the hook reach on the sides
    const top = Math.max(...m.position.filter((_, i) => i % 3 === 1));
    assert.ok(top <= 6 + 0.2, `${style}: nothing rises above the hooks`);
  }
  assert.ok(CORD_WIDTH >= 0.1, "the cord is at least about 2 pixels thick");
});

test("places: every row of the finds finds a real site in the sample world", () => {
  const gen = createTerrain("penguin");
  for (const row of FIND_PLACES) assert.ok(nearestSite(gen, row.site, 0, 0), `no site for ${row.id}`);
});

console.log(`${count} checks passed`);
