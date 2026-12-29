// Sky coasters (owner msg 290/294): long rides from sky island to sky island, over valleys and through bored islands, with lined tunnels.
// Run: node tests/skycoasters.mjs     Exit code 1 when a check fails.
import {createTerrain} from "../src/game/terrain.js";
import {forcedPlan} from "../src/game/structures/kinds.js";
import {Track} from "../src/game/rails/track.js";
import {RailNet} from "../src/game/rails/net.js";
import {Cart} from "../src/game/rails/cart.js";
import {segmentData} from "../src/game/coasters/plan.js";
import {liningFits} from "../src/game/coasters/tunnels.js";
import {SKY} from "../src/game/coasters/sky.js";
import {CohWorld} from "./coherence/world.mjs";
import {blocksInTrack} from "./coherence/coaster.mjs";
import {blocks, ID} from "../src/game/blocks.js";
import {trackOfCourse} from "./course_track.mjs";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

const SEED = 1234, request = {kind: "greatcoaster", x: 1200, z: -800, style: "sky"}, gen = createTerrain(SEED);
const MIN_LENGTH = 1500; // "much longer" than the ridge coasters (a few hundred blocks)
const plan = forcedPlan(gen, request);
check("a sky coaster is planned", !!plan);
const {course, ranges} = plan.coaster, track = trackOfCourse(course), P = track.P;
check(`long: ${plan.coaster.length} blocks`, plan.coaster.length >= MIN_LENGTH);
const ys = P.map(p => p[1]);
// islands now float at varied altitudes (variety295), so the start may already be high: the ride is tall when its rail spans over 100 blocks of height
check("tall: the rail spans more than 100 blocks of height", Math.max(...ys) - Math.min(...ys) > 100, `${(Math.max(...ys) - Math.min(...ys)).toFixed(0)} span`);
check("it is built of several segments", plan.parts.length > 10, `${plan.parts.length}`);

/* the stations are on island rock */
for (const [name, p] of [["start", P[0]], ["end", P.at(-1)]]) {
  const isl = gen.islandAt(Math.round(p[0]), Math.round(p[2]));
  check(`the ${name} station is on an island`, !!isl && p[1] > isl.bot && p[1] < isl.top + 8, isl ? `island y ${isl.bot}..${isl.top}, rail y ${p[1].toFixed(0)}` : "no island");
}

/* ride it end to end */
{
  const segs = ranges.map(([a, b]) => segmentData(course, a, b));
  const tracks = segs.map((d, k) => new Track({pts: d.pts, ups: d.ups, zones: d.zones, id: `s${k}`, flags: {coaster: true, great: true}}));
  const net = new RailNet({getBlock: () => 0}, () => undefined);
  tracks.forEach((t, k) => { net.addSpline(t); if (k) net.connect(tracks[k - 1], 1, t, 0); });
  const cart = new Cart({track: tracks[0], s: 6, v: 0});
  cart.rider = true; cart.holdAt(tracks[0].zoneAt(6, "station"), tracks[0]);
  const endStation = course.zones.filter(z => z.kind === "station").at(-1), before = tracks.map((_, k) => tracks.slice(0, k).reduce((sum, tr) => sum + tr.length, 0)); // the end station may start in the second last segment
  let t = 0, reached = false, slow = 0;
  for (; t < 1500 && !cart.derailed; t += 1 / 60) {
    cart.step(1 / 60, net, {});
    if (cart.station && before[tracks.indexOf(cart.track)] + cart.s >= endStation.from) { reached = true; break; }
    if (t > 6 && Math.abs(cart.v) < 1.5 && !cart.station) slow += 1 / 60;
  }
  check("a cart rides all of it and stops in the end station", reached && !cart.derailed, `${t.toFixed(0)} s, derailed ${cart.derailed}`);
  check("never crawls (under 1.5 blocks/s for more than 3 s)", slow < 3, `${slow.toFixed(1)} s slow`);
}

/* the blocks: rails clear of rock and ground; tunnels lined */
{
  const world = new CohWorld(SEED, [request]), cols = new Set();
  for (let i = 0; i < track.n; i += 8) for (const dx of [-1, 0, 1]) for (const dz of [-1, 0, 1]) cols.add(`${Math.floor(P[i][0] / 16) + dx},${Math.floor(P[i][2] / 16) + dz}`);
  const t0 = performance.now();
  for (const key of cols) world.surface(...key.split(",").map(Number));
  const ms = performance.now() - t0;
  const hit = blocksInTrack(world, track), solid = [...hit.values()].filter(h => blocks[h.id].solid && !/oak_log|chalk_brick|oak_planks|snow_layer|icemound|stone_brick|fairy/.test(blocks[h.id].key));
  check("the rails run clear of rock", solid.length === 0, `${solid.length} solid cells in the clearance; ${cols.size} columns in ${ms.toFixed(0)} ms (${(ms / cols.size).toFixed(1)} ms per column)`);
  let lined = 0, lamps = 0;
  for (const h of hit.values()) void h;
  for (let i = 0; i < track.n; i += 2) {
    const [x, y, z] = P[i].map(Math.floor);
    for (let dy = -3; dy <= 9; dy++) for (const [dx, dz] of [[0, 0], [-3, 0], [3, 0], [0, -3], [0, 3], [-2, 2], [2, -2]]) {
      const id = world.getBlock(x + dx, y + dy, z + dz);
      if (id === ID.stone_brick) lined++; else if (id === ID.fairy_warm) lamps++;
    }
  }
  check("bored islands are lined with stone brick and lit", lined > 50 && lamps > 0, `${lined} lining cells and ${lamps} lamps near the rails`);
}
check("lining never replaces air, liquids, or what the course builds", !liningFits(0) && !liningFits(ID.stone_brick) && !liningFits(ID.oak_planks) && liningFits(ID.stone));
check("the sky constants name a station radius", SKY.stationRadius > 0);

console.log(failed ? `${failed} check(s) failed` : "all checks pass");
process.exit(failed ? 1 : 0);
