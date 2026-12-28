// The wooden, inverted and launch great coasters (parks295b): connected, rideable end to end, shaped as promised, supports clear of the rails.
// Run: node tests/coasters_styles295.mjs     Exit code 1 when a check fails.
import crypto from "crypto";
import {terrainFor} from "../src/game/places.js";
import {UNIVERSE_SEED} from "../src/game/universe/seed.js";
import {forcedPlan} from "../src/game/structures/kinds.js";
import {Track} from "../src/game/rails/track.js";
import {RailNet} from "../src/game/rails/net.js";
import {Cart} from "../src/game/rails/cart.js";
import {segmentData, ridgeVariant} from "../src/game/coasters/plan.js";
import {STATION, STYLES, chainZones} from "../src/game/coasters/course.js";
import {gantriesOf, bodyCells, cellKey} from "../src/game/coasters/supports.js";
import {undersideOf} from "../src/game/coasters/tunnels.js";
import {undersideAt} from "../src/game/themepark/coaster.js";
import {HANG, HANG_BEAM, bodyUp} from "../src/game/coasters/body.js";
import {WOODEN_REQUEST, INVERTED_REQUEST, LAUNCH_REQUEST, RIDGE_REQUEST, HYPER_REQUEST, EXTREME_REQUEST} from "../src/game/coasters/demos.js";
import {CohWorld} from "./coherence/world.mjs";
import {blocksInTrack} from "./coherence/coaster.mjs";
import {blocks, ID} from "../src/game/blocks.js";
import {trackOfCourse} from "./course_track.mjs";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

/** Samples whose up vector points this far down (y of the unit up) count as hanging (upside down). */
const HANGING = -0.2;
/** The farthest apart two neighbouring samples may be (blocks): the rails are one connected curve. */
const MAX_GAP = 1.5;
/** How far (blocks) the innermost cell of a gantry's arm may be from the beam it holds. */
const ARM_REACH = 0.9;
/** Blocks either side of a station zone where the deck's planks may reach into the clearance volume (the station's own code, as for every style). */
const STATION_EDGE = 2;
/** Blocks after the launch's end in which the launch coaster's top hat stands. */
const TOP_HAT_REACH = 250;
/** What each style is judged by: the request that makes its course, and the fewest blocks long. */
const STYLE_TESTS = {wooden: [WOODEN_REQUEST, 900], inverted: [INVERTED_REQUEST, 900], launch: [LAUNCH_REQUEST, 750]};

const world = new CohWorld(UNIVERSE_SEED, [WOODEN_REQUEST, INVERTED_REQUEST, LAUNCH_REQUEST]), gen = world.terrain;

/* ---- pure pieces ---- */
check("a ridge coaster's body reaches the same underside as before", (() => {
  const track = trackOfCourse(forcedPlan(gen, RIDGE_REQUEST).coaster.course);
  return track.P.every((_, i) => Math.abs(undersideOf(track, i) - undersideAt(track, i)) < 1e-12);
})());
check("ridgeVariant: shares of a hash are 15% each, the rest ridge", (() => {
  const count = {}; for (let k = 0; k < 10000; k++) { const s = ridgeVariant(k / 10000); count[s] = (count[s] ?? 0) + 1; }
  return count.wooden === 1500 && count.inverted === 1500 && count.launch === 1500 && count.ridge === 5500;
})());
check("chainZones: a lift-only walk chains the stall, not the gentle climbs", chainZones([[0, 0, 0], [0, 0, -400], [0, 8, -800], [0, 0, -1200]], 10, {liftOnly: true}).length <= 1);
check("chainZones: a boost zone gets a cart going without a chain", chainZones(Array.from({length: 31}, (_, k) => [0, 0, -10 * k]), 10, {liftOnly: true, boosts: [{from: 0, to: 80, accel: 16}]}).length === 0);
check("existing courses are as they were (digest of the forced ridge, hyper and extreme demo courses)", (() => {
  const digest = req => { const c = forcedPlan(gen, req).coaster.course; return crypto.createHash("md5").update(Buffer.from(c.P.buffer)).update(Buffer.from(c.U.buffer)).update(JSON.stringify(c.zones)).digest("hex").slice(0, 10); };
  return digest(RIDGE_REQUEST) === "c8c37f6dd5" && digest(HYPER_REQUEST) === "040ad27c3c" && digest(EXTREME_REQUEST) === "d2efc10b5e";
})());

/** Query. Runs of consecutive samples where `test(i)` holds: [[first, last], ...]. */
const runsOf = (n, test) => { const runs = []; let from = null; for (let i = 0; i <= n; i++) { const on = i < n && test(i); if (on && from === null) from = i; if (!on && from !== null) { runs.push([from, i - 1]); from = null; } } return runs; };

for (const [style, [request, minLength]] of Object.entries(STYLE_TESTS)) {
  const plan = forcedPlan(gen, request), {course, ranges} = plan.coaster, track = trackOfCourse(course), h = track.h;
  check(`${style}: planned as a ${style} coaster, ${plan.coaster.length} blocks long`, plan.coaster.style === style && plan.coaster.length >= minLength);
  check(`${style}: the track is connected (neighbouring samples within ${MAX_GAP} blocks)`, track.P.every((p, i) => i === 0 || Math.hypot(p[0] - track.P[i - 1][0], p[1] - track.P[i - 1][1], p[2] - track.P[i - 1][2]) <= MAX_GAP));
  const hangs = runsOf(track.n, i => track.U[i][1] < HANGING), share = track.U.filter(u => u[1] < HANGING).length / track.n;

  /* ride it end to end */
  const segs = ranges.map(([a, b]) => segmentData(course, a, b)), tracks = segs.map((d, k) => new Track({pts: d.pts, ups: d.ups, zones: d.zones, id: `s${k}`, flags: {coaster: true, great: true}}));
  const net = new RailNet({getBlock: () => 0}, () => undefined);
  tracks.forEach((t, k) => { net.addSpline(t); if (k) net.connect(tracks[k - 1], 1, t, 0); });
  const cart = new Cart({track: tracks[0], s: 6, v: 0}), endStation = course.zones.filter(z => z.kind === "station").at(-1), before = tracks.map((_, k) => tracks.slice(0, k).reduce((sum, tr) => sum + tr.length, 0)), launch = course.zones.find(z => z.kind === "boost");
  cart.rider = true; cart.holdAt(tracks[0].zoneAt(6, "station"), tracks[0]);
  let t = 0, reached = false, slow = 0, top = 0, minG = Infinity, launched = 0;
  for (; t < 1500 && !cart.derailed; t += 1 / 60) {
    cart.step(1 / 60, net, {});
    const along = before[tracks.indexOf(cart.track)] + cart.s;
    top = Math.max(top, Math.abs(cart.v)); if (!cart.station) minG = Math.min(minG, cart.gForce.vertical);
    if (launch && launched === 0 && along >= launch.to) launched = Math.abs(cart.v);
    if (cart.station && along >= endStation.from) { reached = true; break; }
    if (t > 6 && Math.abs(cart.v) < 1.5 && !cart.station) slow += 1 / 60;
  }
  check(`${style}: a cart rides all of it and stops in the end station`, reached && !cart.derailed, `${t.toFixed(0)} s, top ${top.toFixed(0)} blocks/s, lowest vertical G ${minG.toFixed(2)}, derailed ${cart.derailed}`);
  check(`${style}: never crawls (under 1.5 blocks/s for more than 3 s)`, slow < 3, `${slow.toFixed(1)} s slow`);

  /* the blocks: generate the columns along the course; nothing of the ground or the supports in the volume of the train */
  const cols = new Set();
  for (let i = 0; i < track.n; i += 8) for (const dx of [-1, 0, 1]) for (const dz of [-1, 0, 1]) cols.add(`${Math.floor(track.P[i][0] / 16) + dx},${Math.floor(track.P[i][2] / 16) + dz}`);
  const t0 = performance.now();
  for (const key of cols) world.surface(...key.split(",").map(Number));
  const ms = performance.now() - t0, hit = blocksInTrack(world, track, bodyUp(style)), kinds = {};
  const nearStation = sample => course.zones.some(z => z.kind === "station" && sample * h > z.from - STATION_EDGE && sample * h < z.to + STATION_EDGE); // the deck of a station on a slope runs up the ground a block either side of it
  const wetWall = k => { const [x, y, z] = k.split(",").map(Number); return [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].some(([dx, dy, dz]) => blocks[world.getBlock(x + dx, y + dy, z + dz)]?.liquid); }; // a cell that holds a lake back (a tunnel never drains one)
  for (const [k, h2] of hit) if (blocks[h2.id].solid && !nearStation(h2.sample) && !wetWall(k)) kinds[blocks[h2.id].key] = (kinds[blocks[h2.id].key] ?? 0) + 1;
  check(`${style}: nothing solid in the volume of the train (ground, posts, trestle, gantries)`, Object.keys(kinds).length === 0, `${JSON.stringify(kinds)}; ${cols.size} columns in ${ms.toFixed(0)} ms`);
  const count = id => { let n = 0; for (const key of cols) { const col = world.surface(...key.split(",").map(Number)); for (let i = 0; i < col.length; i++) if (col[i] === id) n++; } return n; };

  if (style === "wooden") {
    check("wooden: no loops or corkscrews (the rider is never upside down)", hangs.length === 0 && !STYLES.wooden.loopRadius && !STYLES.wooden.corkscrew);
    let runMax = -Infinity, drop = 0; for (const p of track.P) { runMax = Math.max(runMax, p[1]); drop = Math.max(drop, runMax - p[1]); }
    check("wooden: a big drop of 30 to 100 blocks", drop >= 30 && drop <= 100, `${drop.toFixed(0)} blocks`);
    check("wooden: banked turns", Math.max(...track.U.map(u => Math.hypot(u[0], u[2]))) > 0.2);
    check("wooden: airtime (the cart's vertical G drops under 0.6 on a hill)", minG < 0.6, `lowest ${minG.toFixed(2)} G`);
    const chainLength = course.zones.filter(z => z.kind === "chain" && z.speed === STYLES.wooden.chain).reduce((sum, z) => sum + z.to - z.from, 0);
    check("wooden: the chain is a lift hill and a few stall pulls, not the whole course", chainLength < 0.5 * track.length, `${chainLength.toFixed(0)} of ${track.length.toFixed(0)} blocks`);
    const logs = count(ID.oak_log), planks = count(ID.oak_planks);
    check("wooden: a dense trestle of oak logs and planks", logs > 800 && planks > 1500, `${logs} logs, ${planks} planks in ${cols.size} columns`);
  }

  if (style === "inverted") {
    check(`inverted: hanging stretches (${hangs.length}) over ${(share * 100).toFixed(1)}% of the course`, hangs.length >= 4 && share >= 0.03);
    check("inverted: a zero-g roll (a long stretch upside down while the track is level)", runsOf(track.n, i => track.U[i][1] < -0.5 && Math.abs(track.T[i][1]) < 0.3).some(([a, b]) => (b - a) * h >= 6));
    const ground = (x, z) => gen.surfaceY(x, z), list = gantriesOf(track, ground, bodyCells(track, bodyUp("inverted")));
    const beam = track.P.map((p, i) => p.map((v, k) => v + track.U[i][k] * (HANG + HANG_BEAM)));
    const groups = []; // [post, plank, plank, ...]
    for (let k = 0; k < list.length; k += 5) { if (list[k + 4] === ID.oak_planks) groups.at(-1).planks.push(list.slice(k, k + 3)); else groups.push({post: list.slice(k, k + 5), planks: []}); }
    const reach = g => Math.min(...g.planks.map(([x, z, y]) => Math.min(...beam.map(b => Math.hypot(x + 0.5 - b[0], y + 0.5 - b[1], z + 0.5 - b[2])))));
    check(`inverted: ${groups.length} gantries, each with an arm that reaches the beam (within ${ARM_REACH} blocks)`, groups.length >= 20 && groups.every(g => g.planks.length > 0 && reach(g) <= ARM_REACH), `farthest ${Math.max(...groups.map(reach)).toFixed(2)}`);
    const occupied = bodyCells(track, bodyUp("inverted"));
    check("inverted: no gantry cell is in the body of the train", (() => { for (let k = 0; k < list.length; k += 5) for (let y = list[k + 2]; y <= list[k + 3]; y++) if (occupied.has(cellKey(list[k], y, list[k + 1]))) return false; return true; })());
    check("inverted: the gantries are drawn in the world", count(ID.oak_log) + count(ID.chalk_brick) > 100 && count(ID.oak_planks) > 20);
  }

  if (style === "launch") {
    const first = course.zones.filter(z => z.kind !== "station").sort((a, b) => a.from - b.from)[0];
    check("launch: the first zone after the station is a boost zone that starts at the station's end", first.kind === "boost" && Math.abs(first.from - STATION) < 1e-6 && first.accel > 0 && first.sign === 1 && first.to - first.from >= 60, JSON.stringify(first));
    const launchEnd = Math.round(first.to / h); let crest = launchEnd; // the top hat: the highest point within TOP_HAT_REACH blocks of the launch's end
    for (let i = launchEnd; i < Math.min(track.n, launchEnd + TOP_HAT_REACH / h); i++) if (track.P[i][1] > track.P[crest][1]) crest = i;
    const hat = track.P[crest][1] - track.P[launchEnd][1];
    check("launch: a top hat of 25 or more blocks after the launch", hat >= 25 && crest * h > first.to, `${hat.toFixed(0)} blocks high at ${(crest * h).toFixed(0)} blocks along`);
    check("launch: no chain on the first climb (none before the top hat's crest)", !course.zones.some(z => z.kind === "chain" && z.from < crest * h && z.to > STATION && z.speed === STYLES.launch.chain));
    check("launch: the cart leaves the launch at over 40 blocks/s", launched > 40, `${launched.toFixed(1)} blocks/s`);
    check("launch: a loop", hangs.length >= 1);
    const lamps = count(ID.lantern);
    check("launch: lamps beside the launch zone", lamps >= 6, `${lamps} lanterns in ${cols.size} columns`);
  }
}
console.log(failed ? `${failed} check(s) failed` : "all checks pass");
process.exit(failed ? 1 : 0);
