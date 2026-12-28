// Ancient ring gates on the cube worlds (space/gatesite.js, gates289 part 4) without a browser: how many a world holds and where, that each one builds from the real
// generator (createCubeTerrain) in every chart turn with a complete ring (the gate finder reads it), open inside, solid floor, a level plaza, nothing floating, nothing
// growing into the ring, the dialer reachable on foot; the World Profile (which worlds hold gates, the home planner's gate ruin still denied outside home), the
// Moon's own hardware plan untouched, the Places row, and what the sites cost to generate.
// Run: node apps/voxel/tests/gate_sites.mjs     Exit code 1 when a check fails.
import {createTerrain} from "../src/game/terrain.js";
import {makeChart, place, chartToExtra} from "../src/game/space/cube.js";
import {HARDWARE_KINDS, SITE_KINDS, siteKindAt, siteReach} from "../src/game/space/moonsites.js";
import {GATE_KIND, GATE_ONE_IN, rollsGate} from "../src/game/space/gatesite.js";
import {findGate, gateStatus} from "../src/game/gates/frame.js";
import {SITES_PER_FACE} from "../src/game/space/pedestals.js";
import {blocks, FACING_STEP} from "../src/game/blocks.js";
import {CS, colIndex} from "../src/game/constants.js";
import {PLACES} from "../src/game/space/places.js";
import {allows, worldIds} from "../src/game/universe/profiles.js";
import {CUBE_WORLDS} from "../src/game/space/worlds.js";
import {seedToInt} from "../src/game/noise.js";

let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };

const FACES = 6, SEEDS = ["penguin", "other", "third", "fourth", "fifth", "sixth", "seventh", "eighth"], WORLDS = CUBE_WORLDS.map(w => w.id);
const terrainOf = (id, seed) => createTerrain(`age:${id}:${seed}`);
const sitesOf = t => [...Array(FACES).keys()].flatMap(face => t.hardwareSites(face).map(s => ({...s, face})));
const gatesOf = t => sitesOf(t).filter(s => s.kind === GATE_KIND);

/* ---------- the profile ---------- */
check("profile: every cube world holds gate sites, the station and the Ages do not, and the home planner's own gate_ruin stays home only",
  WORLDS.every(id => allows(id, "structure:gate_site")) && !allows("station", "structure:gate_site") && worldIds().filter(id => !WORLDS.includes(id) && id !== "home").every(id => !allows(id, "structure:gate_site"))
  && worldIds().filter(id => id !== "home").every(id => !allows(id, "structure:gate_ruin")));
check("sites: the gate has a size (flat, blend, range) like every hardware kind, and is not Moon hardware (no Moon Places row)", HARDWARE_KINDS[GATE_KIND].flat > 0 && !SITE_KINDS[GATE_KIND] && !PLACES.some(p => p.id === "space:moon_gate"));
check("places: one row for the ancient ring gate, in the Space group", PLACES.filter(p => p.id === "space:gate_site").length === 1);

/* ---------- how many, where ---------- */
const terrains = new Map(WORLDS.flatMap(id => SEEDS.map(seed => [`${id}:${seed}`, terrainOf(id, seed)])));
const perWorld = Object.fromEntries(WORLDS.map(id => [id, 0]));
for (const [key, t] of terrains) {
  const id = key.split(":")[0], gates = gatesOf(t), all = sitesOf(t);
  perWorld[id] += gates.length;
  check(`${key}: a few gates at most, never wallpaper (a roll of 1 in ${GATE_ONE_IN} per quarter)`, gates.length <= FACES * SITES_PER_FACE / 2, `${gates.length}`);
  check(`${key}: every gate stands in a quarter that rolled one`, gates.every(g => rollsGate(seedToInt(`${key.split(":")[1]}:${id}`), g.face, quarterOf(g, t.cube?.N ?? CUBE_WORLDS.find(w => w.id === id).N))));
  const overlap = all.some((a, i) => all.some((b, j) => j > i && a.face === b.face && Math.max(Math.abs(a.u - b.u), Math.abs(a.v - b.v)) < siteReach(a) + siteReach(b)));
  check(`${key}: no two sites touch`, !overlap);
  const pedestals = [...Array(FACES).keys()].flatMap(face => t.pedestalSites(face).map(s => ({...s, face})));
  check(`${key}: clear of every portal pedestal`, !gates.some(a => pedestals.some(p => p.face === a.face && Math.max(Math.abs(a.u - p.u), Math.abs(a.v - p.v)) < a.flat + a.blend + 20)));
}
/** The quarter (0..3) of a face point: the plan's own numbering (pedestals.js siteAnchors: row-major quarters). */
function quarterOf(site, N) { return (site.v >= N / 2 ? 2 : 0) + (site.u >= N / 2 ? 1 : 0); }
check("every world but the airless Moon gets gates over eight seeds (Tide is mostly sea and holds fewer)", ["garden", "tide", "ember", "frost"].every(id => perWorld[id] >= 1), JSON.stringify(perWorld));
check("the Moon: a gate takes only a quarter its hardware plan leaves empty, and every other site is the plan's own",
  SEEDS.every(seed => { const t = terrains.get(`moon:${seed}`), s = seedToInt(`${seed}:moon`); return sitesOf(t).every(site => site.kind === GATE_KIND ? siteKindAt(s, site.face, quarterOf(site, 2048)) === null : site.kind === siteKindAt(s, site.face, quarterOf(site, 2048))); }));

/* ---------- build every gate from the real generator, in every chart turn ---------- */
/** A grid of a world's blocks round a site, read from generated columns on a chart. */
function gridOf(t, chart, site, N) {
  const p = place(chart, site.face, site.u + 0.5, site.v + 0.5), cx = Math.floor(p.x), cz = Math.floor(p.z), cols = new Map();
  const col = (x, z) => {
    const k = `${Math.floor(x / CS)},${Math.floor(z / CS)}`;
    if (!cols.has(k)) cols.set(k, t.generateColumn(Math.floor(x / CS), Math.floor(z / CS), [chartToExtra(chart)]));
    return cols.get(k);
  };
  const at = (x, y, z) => blocks[col(x, z).blocks[colIndex(((x % CS) + CS) % CS, y, ((z % CS) + CS) % CS)]];
  const kindAt = (x, y, z) => { const b = at(x, y, z); return b.key === "gate_ring" ? "ring" : b.liquid ? "liquid" : b.solid ? "solid" : "open"; };
  return {at, kindAt, cx, cz, rot: p.rot, spawns: () => [...cols.values()].flatMap(c => c.spawns)};
}
/** Chart faces that turn the site's face by each quarter turn: {rot -> chart}. */
function chartsByRot(site, N) {
  const charts = new Map();
  for (let face = 0; face < FACES; face++) { const chart = makeChart(N, face), {rot} = place(chart, site.face, site.u + 0.5, site.v + 0.5); if (!charts.has(rot)) charts.set(rot, chart); }
  return charts;
}
const FEET = 1, SCAN_UP = 14;
/** Cells a walker can reach from a start cell (feet cells with air for feet and head and floor below; up one, down three). */
function reachable(g, start, half) {
  const ok = ([x, y, z]) => Math.abs(x - g.cx) <= half && Math.abs(z - g.cz) <= half && !g.at(x, y, z).solid && !g.at(x, y + 1, z).solid && g.at(x, y - 1, z).solid;
  const seen = new Set([start.join(",")]), queue = [start];
  while (queue.length) {
    const [x, y, z] = queue.pop();
    for (const [dx, dz] of FACING_STEP) for (const dy of [0, 1, -1, -2, -3]) { const c = [x + dx, y + dy, z + dz]; if (!seen.has(c.join(",")) && ok(c)) { seen.add(c.join(",")); queue.push(c); } }
  }
  return seen;
}

let built = 0;
for (const id of WORLDS) {
  const N = CUBE_WORLDS.find(w => w.id === id).N, sample = SEEDS.flatMap(seed => gatesOf(terrains.get(`${id}:${seed}`)).map(s => ({t: terrains.get(`${id}:${seed}`), s})))[0];
  if (!sample) { console.log(`skip ${id}: no gate in these seeds`); continue; }
  const {t, s: site} = sample, half = site.flat;
  for (const [rot, chart] of chartsByRot(site, N)) {
    const g = gridOf(t, chart, site, N), tag = `${id} gate (site turn ${site.f}, chart turn ${rot})`;
    built++;
    // find the dialer in the flat part, then the gate it reads
    let dialer = null;
    for (let z = g.cz - half; z <= g.cz + half && !dialer; z++) for (let x = g.cx - half; x <= g.cx + half && !dialer; x++) for (let y = site.h; y <= site.h + 3 && !dialer; y++) if (g.at(x, y, z).key === "gate_dialer") dialer = [x, y, z];
    check(`${tag}: it has a dialer`, !!dialer);
    if (!dialer) continue;
    const gate = findGate(g.kindAt, dialer);
    check(`${tag}: the dialer reads a complete ring (13 ring blocks, 15 open inside, 3 solid floor)`, !!gate && gate.status.complete, JSON.stringify(gate?.status));
    if (!gate?.status.complete) continue;
    check(`${tag}: the ring's floor row is the plaza, at the site's level`, gate.origin[1] === site.h, `${gate.origin[1]} vs ${site.h}`);
    // the plaza is level: every paved cell of the flat part is at the site's height
    let paved = 0, off = 0;
    for (let z = g.cz - 7; z <= g.cz + 7; z++) for (let x = g.cx - 7; x <= g.cx + 7; x++) { const b = g.at(x, site.h, z).key; if (["stone_brick", "mossy_brick", "polished"].includes(b)) { paved++; if (!g.at(x, site.h - 1, z).solid) off++; } }
    check(`${tag}: a paved plaza (many cells) with ground under every one`, paved > 150 && off === 0, `${paved} paved, ${off} without ground`);
    // nothing grows into the ring's box (trees keep clear of a site) and no plants stand on the plaza
    const grown = [];
    for (let z = g.cz - 7; z <= g.cz + 7; z++) for (let x = g.cx - 7; x <= g.cx + 7; x++) for (let y = site.h + 1; y <= site.h + SCAN_UP; y++) { const b = g.at(x, y, z); if (/leaves|_log$/.test(b.key)) grown.push(`${x},${y},${z}:${b.key}`); }
    check(`${tag}: no tree over the plaza`, grown.length === 0, grown.slice(0, 3).join(" "));
    // a walker reaches the dialer from the corner of the flat part
    const start = [g.cx + half, site.h + FEET, g.cz + half];
    let top = site.h; for (let y = site.h + 6; y > site.h - 6; y--) if (g.at(start[0], y, start[2]).solid) { top = y; break; }
    start[1] = top + FEET;
    const seen = reachable(g, start, half + 2);
    check(`${tag}: a walker reaches a cell beside the dialer`, FACING_STEP.some(([dx, dz]) => [0, 1, -1].some(dy => seen.has([dialer[0] + dx, dialer[1] + dy, dialer[2] + dz].join(",")))));
    const horizon = [gate.origin[0], gate.origin[1] + 2, gate.origin[2]];
    check(`${tag}: both sides of the ring open on level floor (a walker can step through)`, [-1, 1].every(side => { const d = gate.axis === "x" ? [0, side * 2] : [side * 2, 0]; return g.at(horizon[0] + d[0], gate.origin[1], horizon[2] + d[1]).solid && !g.at(horizon[0] + d[0], gate.origin[1] + 1, horizon[2] + d[1]).solid; }));
  }
}
check("built at least one gate in four chart turns", built >= 4, `${built} builds`);

/* ---------- the cost ---------- */
{
  const t = createTerrain("age:garden:cost"), t0 = performance.now();
  for (let face = 0; face < FACES; face++) t.hardwareSites(face);
  const first = performance.now() - t0, t1 = performance.now();
  for (let face = 0; face < FACES; face++) t.hardwareSites(face);
  console.log(`     hardware sites of six faces: ${first.toFixed(1)} ms the first time, ${(performance.now() - t1).toFixed(3)} ms cached`);
}

console.log(failed ? `${failed} check(s) FAILED` : "all gate site checks passed");
process.exit(failed ? 1 : 0);
