// Kyoto (src/game/kyoto/): the district's numbers, era gating, the demo start, and one generated district: a thousand gates and a thousand people (same-sex couples among them) and a few dozen geisha.
// Run: node tests/kyoto.mjs     Exit code 1 on a failure. Generating one district takes about half a minute.
import {createTerrain} from "../src/game/terrain.js";
import {planAt} from "../src/game/structures.js";
import {GenWorld} from "../src/game/genworld.js";
import {ID, blocks} from "../src/game/blocks.js";
import {ERA_KYOTO, CURRENT_ERA} from "../src/game/world/era.js";
import {HALF_U, V_BACK, V_FRONT, TOTAL_GATES, GATE_ROWS, gatesOfRow, ROW0_V} from "../src/game/kyoto/layout.js";
import {PEOPLE_TOTAL, GEISHA_TOTAL, crowdSpots} from "../src/game/kyoto/folk.js";
import {KYOTO_DEMOS} from "../src/game/kyoto/demos.js";
import {rotateOffset} from "../src/game/structures/kit.js";
import {checkDemoStart} from "../src/game/arrival.js";
import {PLAYER} from "../src/game/player.js";
import {LiteWorld, landY} from "./lite_world.mjs";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

/** The cells of the survey, as the planner indexes them. */
const CELLS = Array.from({length: 64}, (_, i) => [(i % 8) - 4, Math.floor(i / 8) - 4]);
const SEED = "penguin";
/** The gate cap of a gate is 5 cells wide (hill.js drawGate: black slab over the vermilion lintel). */
const CAP_CELLS_PER_GATE = 5;
/** Blocks around the demo start that must be generated for the start checker (it looks up the street and sideways). */
const START_REACH = 80;

// layout: a thousand gates and a thousand people, as numbers
check(TOTAL_GATES === 1000 && Array.from({length: GATE_ROWS}, (_, k) => gatesOfRow(k).length).reduce((a, b) => a + b, 0) === 1000, "layout: 20 rows of gates add up to 1000");
const spots = crowdSpots(114647032), people = spots.filter(s => s.zone !== "geisha");
check(PEOPLE_TOTAL === 1000 && people.length === 1000 && spots.length === 1000 + GEISHA_TOTAL, `folk: ${people.length} spots for the people and ${spots.length - people.length} for the geisha`);
check(new Set(spots.map(s => `${s.u},${s.v}`)).size === spots.length, "folk: no two people share a cell");
const couples = Map.groupBy(people.filter(s => s.couple !== null), s => s.couple);
check(couples.size > 100 && [...couples.values()].every(c => c.length === 2 && c[0].presentation === c[1].presentation && Math.abs(c[0].u - c[1].u) === 1 && c[0].v === c[1].v), `folk: ${couples.size} same-sex couples side by side`);
check(people.filter(s => s.zone === "row").length === 600, "folk: 600 of the people stand in the gate rows");

// era gating: no district in an older world, the district in a world of its era; the same plan twice
const old = createTerrain(SEED, ERA_KYOTO - 1), now = createTerrain(SEED, ERA_KYOTO);
check(CELLS.every(([ix, iz]) => planAt(old, "kyoto", ix, iz) === null), "era: no Kyoto plan in any of 64 cells of an era before Kyoto");
const plans = CELLS.map(([ix, iz]) => planAt(now, "kyoto", ix, iz)).filter(Boolean);
check(plans.length > 0 && CURRENT_ERA >= ERA_KYOTO, `era: ${plans.length} plans in 64 cells of an era ${ERA_KYOTO} world`);
const again = planAt(createTerrain(SEED, ERA_KYOTO), "kyoto", ...CELLS.find(([ix, iz]) => planAt(now, "kyoto", ix, iz)));
check(JSON.stringify(again.spec) === JSON.stringify(plans[0].spec), "era: the plan is the same on a second run");

// the demo's site is a real plan, and its start passes the start checker in an Kyoto era
const demo = KYOTO_DEMOS[0], p = demo.spec.player;
const site = plans.find(pl => Math.abs(pl.view.x - p.x) < 1 && Math.abs(pl.view.z - p.z) < 1);
check(!!site && site.L === demo.spec.player.y - 1, "demo: a plan stands at the demo's site with its ground height");
if (site) {
  const world = new LiteWorld(demo.spec.seed, [], demo.spec.era);
  const ground = landY(world, p.x, p.y, p.z);
  const r = checkDemoStart({getBlock: (a, b, c) => world.getBlock(a, b, c), blocks, feet: [p.x, ground, p.z], eyeHeight: PLAYER.eye, yaw: p.yaw, pitch: p.pitch, flying: false, subject: demo.subject, fov: 75, aspect: 1280 / 720});
  check(r.problems.length === 0 && Math.abs(ground - p.y) <= 1.5, `demo: start is clean (${r.problems.join("; ") || "no problems"}), ground ${ground}`);
}

// one generated district
const plan = plans[0], {x, z, rot, L} = plan.spec;
const gen = createTerrain(SEED, ERA_KYOTO), w = new GenWorld(gen, []);
const t0 = Date.now(), spawns = [];
for (let cx = plan.rect[0] >> 4; cx <= plan.rect[2] >> 4; cx++) for (let cz = plan.rect[1] >> 4; cz <= plan.rect[3] >> 4; cz++) {
  const col = gen.generateColumn(cx, cz, []);
  w.columns.set(`${cx},${cz}`, col.blocks); spawns.push(...col.spawns);
}
console.log(`generated the district in ${Date.now() - t0} ms`);
const kimono = spawns.filter(s => s.kind === "gnome" && s.role === "kimono"), crowd = spawns.filter(s => s.kind === "gnome" && s.ages);
check(crowd.length === 1000 && kimono.length === GEISHA_TOTAL, `district: ${crowd.length} people and ${kimono.length} geisha spawn points`);
let caps = 0;
for (let u = -HALF_U; u <= HALF_U; u++) for (let v = V_BACK; v <= V_FRONT; v++) {
  const [du, dv] = rotateOffset(u, v, rot);
  for (let y = L; y < L + 60; y++) if (w.getBlock(x + du, y, z + dv) === ID.plaster_black_slab && w.getBlock(x + du, y - 1, z + dv) === ID.plaster_red) caps++;
}
check(caps >= TOTAL_GATES * CAP_CELLS_PER_GATE, `district: ${caps} gate cap cells = ${(caps / CAP_CELLS_PER_GATE).toFixed(0)} gates (at least 1000)`);
const feet = [...crowd, ...kimono].filter(s => { const g = w.getBlock(Math.floor(s.x), Math.floor(s.y) - 1, Math.floor(s.z)); return g !== 0 && blocks[g].solid; });
check(feet.length === crowd.length + kimono.length, `district: all ${crowd.length + kimono.length} folk stand on a solid block (${feet.length})`);
void ROW0_V;
console.log(failed ? `${failed} failed` : "kyoto: ok");
process.exit(failed ? 1 : 0);
