// Sky to Hell and Back (coasters/hell.js, hell_draw.js, vast/hell/kind.js): the course, its zones, its blocks, its plan card, its era gate, the stops and the Return Gate.
// Run: node tests/hellcoaster295.mjs     Exit code 1 when a check fails.
import {terrainFor} from "../src/game/places.js";
import {createTerrain} from "../src/game/terrain.js";
import {UNIVERSE_SEED} from "../src/game/universe/seed.js";
import {forcedPlan} from "../src/game/structures/kinds.js";
import {planAt, structureTop} from "../src/game/structures.js";
import {planCard} from "../src/game/structures/cards.js";
import {segmentData} from "../src/game/coasters/plan.js";
import {GRID, planHellCoaster, planNaturalCoaster} from "../src/game/coasters/plan.js";
import {HELL_REQUEST} from "../src/game/coasters/demos.js";
import {flyHell, stationHeight, HELL} from "../src/game/coasters/hell.js";
import {HellRuntime} from "../src/game/vast/hell/runtime.js";
import {sceneOf} from "../src/game/coasters/hell_draw.js";
import {ERA_HELL} from "../src/game/world/era.js";
import {blocks, ID} from "../src/game/blocks.js";
import {CohWorld} from "./coherence/world.mjs";
import {blocksInTrack} from "./coherence/coaster.mjs";
import {trackOfCourse} from "./course_track.mjs";

/** The clearance check looks at every this many samples of the track (samples are a quarter block apart). */
const CLEARANCE_EVERY = 4;
/** How many rings of grid cells the era scan walks out before it gives up. */
const SCAN_CELLS = 12;
/** How many cells the era scan collects. */
const NATURAL_TRIES = 1;
/** The planner's lookups with no buildings anywhere: no plan near any rectangle, no kinds to keep clear of. */
const NOTHING_NEAR = () => [], NO_KINDS = () => [];
/** A village under every rectangle asked about (the building check of coasters/fit.js sees buildings along the whole course). */
const EVERYWHERE = (kind, rect) => [{rect, parts: [{rect}]}];
let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

/* ---- the pure course on flat ground: a circuit of a few thousand blocks from the sky to the lava sea and back ---- */
{
  const {turtle, marks} = flyHell({x: 0, z: 0, yaw: 0, y: stationHeight(70), ground: () => 70});
  const ys = turtle.pts.map(p => p[1]);
  check("the course starts on the tower and reaches the lava sea", ys[0] > 200 && Math.min(...ys) < -900, `y ${ys[0].toFixed(0)} down to ${Math.min(...ys).toFixed(0)}`);
  check("every mark of the route exists in order", ["station", "crest", "drop", "grotto", "terminal", "launch", "climb", "end"].every(k => marks[k]) && marks.grotto.s < marks.terminal.s && marks.terminal.s < marks.launch.s && marks.launch.s < marks.climb.s && marks.climb.s < marks.end.s);
  const end = turtle.pts.at(-1), back = Math.hypot(end[0], end[2]);
  check("it is a circuit: the arrivals station is near the tower", back < 600, `${back.toFixed(0)} blocks apart`);
  check("the hall is deeper than the glow grotto, which is deeper than the clouds", marks.terminal.p[1] < marks.grotto.p[1] && marks.grotto.p[1] < 0 && marks.crest.p[1] > 224 + 20, `crest ${marks.crest.p[1].toFixed(0)}, grotto ${marks.grotto.p[1].toFixed(0)}, hall ${marks.terminal.p[1].toFixed(0)}`);
}

/* ---- the real plan of the demo request ---- */
const gen = terrainFor(UNIVERSE_SEED), plan = forcedPlan(gen, HELL_REQUEST);
check("the demo request plans a hell coaster of about 5400 blocks", plan?.coaster.style === "hell" && plan.coaster.length > 5000, `${plan?.coaster.length}`);
const {course, ranges} = plan.coaster, track = trackOfCourse(course), segs = ranges.map(([a, b]) => segmentData(course, a, b));
check("segments join end to start", segs.every((s, k) => k === 0 || s.pts[0].every((v, a) => Math.abs(v - segs[k - 1].pts.at(-1)[a]) < 1e-9)));
{
  let worst = 0, worstAt = 0; // the bend between two samples (radians per block): a kink the cart would feel as a jolt
  for (let i = 1; i < track.n; i++) { const a = track.T[i - 1], b = track.T[i], bend = Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))) / track.h; if (bend > worst) { worst = bend; worstAt = i; } }
  const ok = Number.isFinite(worst) && worst < 0.2;
  check("no kink in the rails (the sharpest bend is under 0.2 radians per block)", ok, `${worst.toFixed(3)} rad/block at ${(worstAt * track.h).toFixed(0)}`);
  check("the up vectors are unit and across the tangent", track.U.every((u, i) => Math.abs(Math.hypot(...u) - 1) < 1e-3 && Math.abs(u[0] * track.T[i][0] + u[1] * track.T[i][1] + u[2] * track.T[i][2]) < 1e-2));
}
const named = Object.fromEntries(course.zones.filter(z => z.name).map(z => [z.name, z]));
check("two stops with a name (the Glow Grotto and the Emberdeep hall) wait for a rider who gets out", named.grotto?.park && named.terminal?.park);
check("a launch boost lifts the cart out of the hall", course.zones.some(z => z.kind === "boost" && z.accel > 0));
check("the first column of the tower is tall enough for it (structureTop, forced request)", structureTop(gen, Math.floor(plan.hell.frames.tower.cx / 16) * 16, Math.floor(plan.hell.frames.tower.cz / 16) * 16, [HELL_REQUEST]) > plan.hell.frames.tower.L);

/* ---- the plan card: only plain data ---- */
{
  const card = structuredClone(planCard(plan));
  check("the hell data survives a structured clone", card.hell.frames.tower.L === plan.hell.frames.tower.L && card.hell.residents.length === 5);
}

/* ---- the era: natural hell coasters only in worlds of the era of this feature (a cell's plan is slow to make, so the scan asks the hell planner alone) ---- */
{
  const now = createTerrain("penguin", ERA_HELL), old = createTerrain("penguin", ERA_HELL - 1), span = GRID.cell - 2 * GRID.margin;
  const cells = [];
  for (let r = 0; r <= SCAN_CELLS && cells.length < NATURAL_TRIES; r++) for (let ix = -r; ix <= r; ix++) for (let iz = -r; iz <= r; iz++) {
    if (Math.max(Math.abs(ix), Math.abs(iz)) !== r) continue;
    const x0 = ix * GRID.cell + GRID.margin, z0 = iz * GRID.cell + GRID.margin;
    if (planHellCoaster(now, ix, iz, NOTHING_NEAR, () => 0, [x0, z0, x0 + span, z0 + span], NO_KINDS)) cells.push([ix, iz]);
  }
  check("natural hell coasters exist in a world of the hell era", cells.length > 0, `cells ${JSON.stringify(cells)}`);
  const [ix, iz] = cells[0], x0 = ix * GRID.cell + GRID.margin, z0 = iz * GRID.cell + GRID.margin, box = [x0, z0, x0 + span, z0 + span];
  const natural = gen => planNaturalCoaster(gen, ix, iz, NOTHING_NEAR, [], NO_KINDS); // no buildings anywhere
  check("with the land clear, that cell's natural plan is a hell coaster in the new era", natural(now)?.coaster.style === "hell");
  check("the same cell of an older world has no hell coaster", natural(old)?.coaster.style !== "hell");
  check("a course never runs through a building: with villages everywhere there is no hell coaster (the check of coasterfit295, coasters/fit.js)", planHellCoaster(now, ix, iz, EVERYWHERE, () => 0, box, () => ["village"]) === null);
}

/* ---- the blocks ---- */
{
  const world = new CohWorld(UNIVERSE_SEED, [HELL_REQUEST]), t0 = performance.now();
  const at = (x, y, z) => blocks[world.getBlock(Math.floor(x), Math.floor(y), Math.floor(z))].key;
  const {tower, hall, grotto, arrivals} = plan.hell.frames, g = plan.hell.gate;
  check("the tower platform is planks, with chalk brick legs down to the ground", at(tower.cx - 3, tower.L, tower.cz + 4) === "oak_planks" && at(tower.cx - 7, tower.L - 20, tower.cz - 7) === "chalk_brick");
  check("the Return Gate: a ring of gate blocks in the hall", [-1, 0, 1].some(d => g.axis === "x" ? at(g.origin[0], g.origin[1] + 2, g.origin[2] + d) === "gate_ring" : at(g.origin[0] + d, g.origin[1] + 2, g.origin[2]) === "gate_ring") || (() => { let n = 0; for (let x = g.origin[0] - 6; x <= g.origin[0] + 6; x++) for (let y = g.origin[1]; y <= g.origin[1] + 8; y++) for (let z = g.origin[2] - 6; z <= g.origin[2] + 6; z++) if (world.getBlock(x, y, z) === ID.gate_ring) n++; return n >= 8; })());
  const around = (f, r, h, key) => { for (let x = f.cx - r; x <= f.cx + r; x++) for (let y = f.L; y <= f.L + h; y++) for (let z = f.cz - r; z <= f.cz + r; z++) if (at(x, y, z) === key) return true; return false; };
  check("the Glow Grotto has a chest and fairy lights", around(grotto, 12, 9, "vault_chest") && around(grotto, 12, 9, "fairy_warm"));
  check("the Emberdeep hall has its forge, anvil and chest", around(hall, 15, 6, "forge") && around(hall, 15, 6, "anvil") && around(hall, 15, 6, "vault_chest"));
  check("the arrivals station has a deck of planks", around(arrivals, 8, 0, "oak_planks") || at(arrivals.cx, arrivals.L - 1, arrivals.cz) === "oak_planks");
  const thin = every => ({...track, n: Math.ceil(track.n / every), h: track.h * every, P: track.P.filter((_, i) => i % every === 0), T: track.T.filter((_, i) => i % every === 0), U: track.U.filter((_, i) => i % every === 0)}); // every 4th sample (one per block): the full 21000 take over ten minutes of deep slabs
  const hit = blocksInTrack(world, thin(CLEARANCE_EVERY)), solid = [...hit.values()].filter(h => blocks[h.id].solid && !/oak_log|chalk_brick|oak_planks|snow_layer|icemound/.test(blocks[h.id].key));
  const where = solid.slice(0, 5).map(h => `${(h.sample * track.h).toFixed(0)}:${blocks[h.id].key}`).join(" ");
  if (process.env.HELL_DEBUG) for (const [k, h] of [...hit].filter(([, h]) => blocks[h.id].key === "moonlamp").slice(0, 4)) { const [x, y, z] = k.split(",").map(Number); let best = 0, bd = Infinity; for (let j = 0; j < track.n; j++) { const d = Math.hypot(x + 0.5 - track.P[j][0], y + 0.5 - track.P[j][1], z + 0.5 - track.P[j][2]); if (d < bd) { bd = d; best = j; } } const P = track.P[best], T = track.T[best], U = track.U[best], S = [T[1] * U[2] - T[2] * U[1], T[2] * U[0] - T[0] * U[2], T[0] * U[1] - T[1] * U[0]], d = [x + 0.5 - P[0], y + 0.5 - P[1], z + 0.5 - P[2]], dot = v => d[0] * v[0] + d[1] * v[1] + d[2] * v[2]; console.log("moonlamp", k, "nearest sample", best, "s", best * track.h, "dist", bd.toFixed(2), "along S", dot(S).toFixed(2), "U", dot(U).toFixed(2), "T", dot(T).toFixed(2)); }
  check("the rails run clear of rock the whole way (the bore is carved, sealed and lined)", solid.length === 0, `${solid.length} solid cells in the rail clearance of ${track.n / CLEARANCE_EVERY | 0} samples (every ${CLEARANCE_EVERY}th) ${where}; ${((performance.now() - t0) / 1000).toFixed(0)} s`);
}

/* ---- the runtime: residents near a stop, and the Return Gate takes a rider to the tower ---- */
{
  const said = [], player = {body: {x: 0, y: 0, z: 0}, teleport(x, y, z) { Object.assign(this.body, {x, y, z}); }, yaw: 0, pitch: 0};
  const game = {player, say: t => said.push(t), needsGround: true, loading: false, park: {coasters: {nearPlans: () => [plan]}}};
  const rt = new HellRuntime({g: game}), g = plan.hell.gate;
  player.body = {x: g.origin[0], y: g.origin[1], z: g.origin[2]};
  check("near the Emberdeep hall its smith and gate keeper are wanted", rt.wanted().map(r => r.id).sort().join() === "hell_gate,hell_smith");
  check("a ring block of another gate is not the Return Gate", rt.use({id: ID.gate_ring, x: g.origin[0] + 300, y: g.origin[1], z: g.origin[2]}) === false && !game.loading);
  check("a right click on the Return Gate takes the rider to the tower deck", rt.use({id: ID.gate_ring, x: g.origin[0], y: g.origin[1] + 2, z: g.origin[2]}) && Math.hypot(player.body.x - plan.hell.sky.x, player.body.y - plan.hell.sky.y, player.body.z - plan.hell.sky.z) < 1e-9 && game.loading && game.needsGround === false, said.join(" "));
}

/* ---- light along the ride (R276): lamps at a spacing from the light falloff, hoops ---- */
{
  const {lampSpacing, lightBore, drawHoops, hoopSamples, ringCells, blockLight, READABLE_LIGHT, inLook, apart, BORE_LAMP_LOOK, HOOP_LOOK} = await import("../src/game/coasters/glow.js");
  const BORE_E = inLook(ID.emberlamp, BORE_LAMP_LOOK), HOOP_E = inLook(ID.emberlamp, HOOP_LOOK), HOOP_L = inLook(ID.lumen, HOOP_LOOK); // the blocks the generators really place (glow.js looks)
  const {Track} = await import("../src/game/rails/track.js");
  const fake = () => { const cells = new Map(); return {cells, x0: -64, x1: 64, z0: -8, z1: 120, inside: (x, z) => x >= -64 && x <= 64 && z >= -8 && z <= 120, get: (x, y, z) => cells.get(`${x},${y},${z}`) ?? 0, set: (x, y, z, id) => cells.set(`${x},${y},${z}`, id)}; };
  const line = Track && new Track({pts: Array.from({length: 101}, (_, i) => [0.5, 10, i + 0.5]), ups: Array.from({length: 101}, () => [0, 1, 0]), zones: [], id: "line", flags: {}});
  check("lampSpacing: the level midway between two lamps is the readable floor", ID.emberlamp && blockLight(ID.emberlamp) === 13 && lampSpacing(blocks[ID.emberlamp].light, 2) === 2 * (blocks[ID.emberlamp].light - READABLE_LIGHT - 2) && lampSpacing(13, 2) === 8 && lampSpacing(15, 2) === 12 && lampSpacing(4, 2) === 1);
  const roofed = fake(); for (let z = -8; z <= 120; z++) for (let x = -4; x <= 4; x++) roofed.set(x, 14, z, ID.stone_brick);
  const rocky = fake(); for (let z = -8; z <= 120; z++) rocky.set(0, 13, z, ID.stone); lightBore(rocky, line, ID.emberlamp, 2);
  check("lightBore: rock or clouds over the rails are not a bore's roof", rocky.cells.size === 120 + 8 + 1 - 0 || [...rocky.cells.values()].every(id => id === ID.stone));
  lightBore(roofed, line, ID.emberlamp, 2);
  const lamps = [...roofed.cells].filter(([, id]) => id === BORE_E).map(([k]) => +k.split(",")[2]).sort((a, b) => a - b);
  check("lightBore: a lamp under the roof every lampSpacing blocks, none without a roof", lamps.length >= 12 && lamps.every((z, i) => i === 0 || Math.abs(z - lamps[i - 1] - lampSpacing(blockLight(BORE_E), 2)) <= line.h + 1e-9) && [...roofed.cells].every(([k, id]) => id !== BORE_E || k.split(",")[1] === "14" || k.split(",")[1] === "13"), lamps.join(","));
  const open = fake(); lightBore(open, line, ID.emberlamp, 2);
  check("lightBore: nothing in the open air over the ground (no roof, rails above openBelow)", open.cells.size === 0);
  lightBore(open, line, ID.emberlamp, 2, 100);
  check("lightBore: with openBelow the lamps hang under the rails instead", open.cells.size >= 12 && [...open.cells.keys()].every(k => k.split(",")[1] === "8"));
  const hoops = fake(); hoops.set(3, 10, 13, ID.stone); // a cell of the ring at z 13 is rock
  drawHoops(hoops, line, {from: 5, count: 3, gap: 8, radius: 3, blocks: [ID.emberlamp, ID.lumen]});
  const ring = z => [...hoops.cells].filter(([k]) => +k.split(",")[2] === z);
  check("drawHoops: a ring at each of three places, the colours running, rock not replaced", ring(5).length === (HOOP_LOOK === "lamp" ? apart : c => c)(ringCells([0.5, 10, 5.5], [0, 0, 1], [0, 1, 0], 3)).length && ring(5).every(([, id]) => id === HOOP_E) && ring(13).some(([, id]) => id === HOOP_L) && hoops.get(3, 10, 13) === ID.stone && ring(21).every(([, id]) => id === HOOP_E), `${ring(5).length} ${ring(13).length} ${ring(21).length}`);
  check("hoopSamples: one every gap blocks", hoopSamples({n: 100, h: 2}, {from: 10, count: 3, gap: 8}).join() === "5,9,13");
}

console.log(failed ? `${failed} check(s) failed` : "all checks pass");
process.exit(failed ? 1 : 0);
