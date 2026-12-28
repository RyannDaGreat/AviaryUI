// Fishing piers (structures/pier.js), without a browser.
//  1. The pure helpers: the local frame, the yard grade, post cells, lantern rows, rail gaps, boat entities.
//  2. Plans over several seeds: piers exist, each stands on a shore (land at the root, water under the head), stays inside its grid cell, and keeps clear of every other plan.
//  3. The drawn pier (the real generator): a plank deck over water, posts that reach the bed, a stall keeper selling fish, fishers with tanks, boats in water.
//  4. The coherence rules (tests/coherence/piers.mjs): zero violations on real piers, and they do fire on a cut post and a cut walkway.
// Run: node tests/pier.mjs      Exit code 1 when a check fails.
import {createTerrain} from "../src/game/terrain.js";
import {planAt, plansOverlapping} from "../src/game/structures.js";
import {NATURAL} from "../src/game/structures/kinds.js";
import {rectsOverlap, rotateOffset} from "../src/game/structures/kit.js";
import {toLocal, padTarget, postCells, lampRows, railGaps, boatEntity, REACH} from "../src/game/structures/pier.js";
import {SEA} from "../src/game/constants.js";
import {blocks, ID} from "../src/game/blocks.js";
import {tradesFor} from "../src/game/trades.js";
import {CohWorld, columnsOfRect} from "./coherence/world.mjs";
import {checkPiers} from "./coherence/piers.mjs";

let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Seeds searched and the rings of grid cells around the origin searched for piers. A pier needs a shore of a lake or the sea, so some cells hold none. */
const SEEDS = ["penguin", "alpha", "beta", "coh-a"], RINGS = 14;
/** Piers drawn per seed (each draw generates a few chunk columns, about a second). */
const DRAWN_PER_SEED = 2;
/** Half width of the walkway deck, rails included (pier.js DECK_HALF). */
const WALK_HALF = 2;

// 1. pure helpers
for (let rot = 0; rot < 4; rot++) check(`toLocal inverts rotateOffset (rot ${rot})`, same(toLocal(...rotateOffset(2, -5, rot), rot), [2, -5]));
check("padTarget: level inside the yard", padTarget(0, 0, 0, 40)(0, 3, 45) === 40);
check("padTarget: untouched on the water side", padTarget(0, 0, 0, 40)(0, -2, 45) === null);
check("padTarget: untouched far away", padTarget(0, 0, 0, 40)(100, 3, 45) === null);
check("postCells: rail line rows", same(postCells(10).filter(([u, v]) => u === 2 && v > -10).map(([, v]) => v), [-1, -4, -7]));
check("postCells: head line", same(postCells(10).filter(([, v]) => v === -10).map(([u]) => u), [-4, -2, 0, 2, 4]));
check("lampRows", same(lampRows(12), [-3, -7, -11]));
check("railGaps: a slot leaves a bollard and an open cell", same([...railGaps([{side: 1, v: -5}])], [["2,-5", "bollard"], ["2,-6", "open"]]));
check("REACH fits in the grid cell margin", REACH < 40, `REACH ${REACH}`);
const probe = boatEntity({x: 100, z: 50, rot: 0}, {side: -1, v: -5}, 0);
check("boatEntity: an adoptable boat entity on the water", probe.act === "boat" && probe.y === SEA + 1 && probe.z === 50 - 5 + 0.5, JSON.stringify(probe));

// 2. plans over seeds
const kind = NATURAL.find(k => k.name === "pier");
check("pier is a registered natural kind", !!kind);
const found = [];
for (const seed of SEEDS) {
  const gen = createTerrain(seed), plans = [];
  for (let r = 0; r <= RINGS; r++) for (let ix = -r; ix <= r; ix++) for (let iz = -r; iz <= r; iz++) {
    if (Math.max(Math.abs(ix), Math.abs(iz)) !== r) continue;
    const p = planAt(gen, "pier", ix, iz);
    if (p) plans.push({seed, gen, ix, iz, plan: p});
  }
  check(`${seed}: piers found in ${(2 * RINGS + 1) ** 2} cells`, plans.length > 0, `${plans.length}`);
  for (const q of plans) {
    const {x, z, rot, len, P} = q.plan.spec, at = (u, v) => { const [dx, dz] = rotateOffset(u, v, rot); return [x + dx, z + dz]; }, tag = `${seed} ${q.ix},${q.iz}`;
    const [rx, rz] = at(0, 0), [hx, hz] = at(0, -len - 1), [mx, mz] = at(0, -len / 2 | 0);
    if (!(gen.surfaceY(rx, rz) >= SEA && gen.surfaceY(hx, hz) < SEA && gen.surfaceY(mx, mz) < SEA)) check(`${tag}: land at the root, water under the walkway and head`, false, `${gen.surfaceY(rx, rz)} ${gen.surfaceY(mx, mz)} ${gen.surfaceY(hx, hz)}`);
    const cell = kind.cell, [cx0, cz0] = [q.ix * cell, q.iz * cell];
    if (!(q.plan.rect[0] >= cx0 && q.plan.rect[1] >= cz0 && q.plan.rect[2] < cx0 + cell && q.plan.rect[3] < cz0 + cell)) check(`${tag}: inside its grid cell`, false, q.plan.rect.join(","));
    const clash = NATURAL.filter(k => k.name !== "pier").flatMap(k => plansOverlapping(gen, k.name, q.plan.rect).filter(o => !o.parts?.length || o.parts.some(a => q.plan.parts.some(b => rectsOverlap(a.rect, b.rect)))).map(() => k.name));
    if (clash.length) check(`${tag}: keeps clear of other plans`, false, clash.join(","));
    if (!q.plan.entities.every(e => gen.surfaceY(Math.floor(e.x), Math.floor(e.z)) < SEA - 1)) check(`${tag}: boats float in water at least two deep`, false);
  }
  found.push(...plans);
}
check("no plan broke a plan rule (see FAIL lines above)", failed === 0);

// 3 and 4. drawn piers
const worlds = new Map();
for (const seed of SEEDS) {
  const own = found.filter(q => q.seed === seed).slice(0, DRAWN_PER_SEED);
  for (const q of own) {
    const world = worlds.get(seed) ?? worlds.set(seed, new CohWorld(seed)).get(seed), {x, z, rot, len, P} = q.plan.spec, tag = `${seed} ${q.ix},${q.iz}`;
    for (const part of q.plan.parts) for (const [cx, cz] of columnsOfRect(part.rect)) world.surface(cx, cz);
    const at = (u, v) => { const [dx, dz] = rotateOffset(u, v, rot); return [x + dx, z + dz]; };
    const deck = [...Array(len).keys()].every(i => { const [wx, wz] = at(0, -1 - i); return [ID.oak_planks, ID.pine_planks].includes(world.getBlock(wx, P, wz)); });
    check(`${tag}: plank deck along the walkway at y=${P}`, deck);
    const spawns = new Set(q.plan.parts.flatMap(p => columnsOfRect(p.rect).flatMap(([cx, cz]) => world.spawnsOf(cx, cz)))), gnomes = [...spawns].filter(s => s.kind === "gnome");
    const keeper = gnomes.filter(s => s.shop === "fishmonger"), fishers = gnomes.filter(s => !s.shop);
    check(`${tag}: one fishmonger keeper and two fishers`, keeper.length === 1 && fishers.length === 2, `${keeper.length}/${fishers.length}`);
    check(`${tag}: the fishmonger sells and buys fish at catalog prices`, tradesFor(1, "fishmonger").some(t => t.get[0] === "raw_fish") && tradesFor(1, "fishmonger").some(t => t.give[0] === "raw_fish" || t.give[0] === "kelp"));
    let tanks = 0;
    for (let v = -len - 1; v >= -len - 1; v--) for (let u = -4; u <= 4; u++) { const [wx, wz] = at(u, v); if (blocks[world.getBlock(wx, P + 1, wz)].key.startsWith("fish_tank")) tanks++; }
    check(`${tag}: a fish tank at each fisher's side`, tanks === 2, `${tanks}`);
    const lamps = [...Array(8).keys()].some(i => { const [wx, wz] = at(2, -3 - i); return world.getBlock(wx, P + 3, wz) === ID.lantern; });
    check(`${tag}: lanterns stand on rail posts`, lamps);
    const violations = [];
    checkPiers(world, [{name: "pier", plan: q.plan}], v => violations.push(v));
    check(`${tag}: coherence piers rules hold`, violations.length === 0, violations.map(v => `${v.kind} ${v.note}`).join("; "));
    if (q === own[0]) { // the rules must fire on a broken pier
      const [px, pz] = at(2, -1), real = world.getBlock.bind(world);
      world.getBlock = (a, y, b) => (a === px && b === pz && y === P - 2) ? 0 : real(a, y, b);
      const cut = []; checkPiers(world, [{name: "pier", plan: q.plan}], v => cut.push(v.kind));
      check(`${tag}: a cut post is reported`, cut.includes("piers.post_floating"), cut.join(","));
      const cutRow = -len / 2 | 0; // local row of the cut: every plank and rail of the walkway at that row
      world.getBlock = (a, y, b) => { const [u, v] = toLocal(a - x, b - z, rot); return (v === cutRow && Math.abs(u) <= WALK_HALF && y >= P && y <= P + 1) ? 0 : real(a, y, b); };
      const gap = []; checkPiers(world, [{name: "pier", plan: q.plan}], v => gap.push(v.kind));
      check(`${tag}: a missing deck plank (the walkway is cut) is reported`, gap.includes("piers.unreachable"), gap.join(","));
      world.getBlock = real;
    }
  }
}

console.log(failed ? `${failed} CHECKS FAILED` : "all checks passed");
process.exit(failed ? 1 : 0);
