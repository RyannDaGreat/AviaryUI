// The pace of a ride (owner: "don't make the roller coaster slow down as the world is generating"), and the pieces of the coaster variety.
// Checks: a long frame gives the ride its real time (rails/pace.js), the stream cap only exists with the setting "Slow rides while the world loads" on (rails/stream.js), rails load by ride time (coasters/runtime.js),
// the pace of a ride only; the variety pieces are in tests/coaster_designs.mjs.
// Run: node tests/ridepace.mjs     Exit code 1 when a check fails.
import {rideExtraSeconds, RIDE_CATCH_UP, limitCatchUp, RAIL_MARGIN} from "../src/game/rails/pace.js";
import {streamAhead, railAhead, AHEAD_SECONDS} from "../src/game/rails/stream.js";
import {loadReach, LOAD} from "../src/game/coasters/runtime.js";
import {DEFAULT_SETTINGS} from "../src/game/settings.js";
import {forcedPlan} from "../src/game/structures/kinds.js";
import {terrainFor} from "../src/game/places.js";
import {UNIVERSE_SEED} from "../src/game/universe/seed.js";
import {SPIRAL_REQUEST} from "../src/game/coasters/demos.js";
import {Track} from "../src/game/rails/track.js";
import {RailNet} from "../src/game/rails/net.js";
import {Cart, PHYS} from "../src/game/rails/cart.js";
import {segmentData, segmentRanges} from "../src/game/coasters/plan.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

/* ---- the setting ---- */
check("the setting is off by default (the ride keeps its speed)", DEFAULT_SETTINGS.slowRides === false);

/* ---- rideExtraSeconds ---- */
check("a frame that ran in time gives the ride nothing extra", rideExtraSeconds(0.016, 0.016, false) === 0 && rideExtraSeconds(0.5, 0.5, false) === 0);
check("a 3 s frame: the game runs 0.5 s and the ride the other 2.5 s", rideExtraSeconds(3, 0.5, false) === 2.5);
check("with the setting on, nothing is added (the old slow motion)", rideExtraSeconds(3, 0.5, true) === 0);
check("a suspended page is not fast-forwarded beyond RIDE_CATCH_UP", rideExtraSeconds(3600, 0.5, false) === RIDE_CATCH_UP - 0.5);

/* ---- a ride in long frames takes the same time as in short ones (the real cart on the real course) ---- */
{
  const gen = terrainFor(UNIVERSE_SEED), plan = forcedPlan(gen, SPIRAL_REQUEST), {course} = plan.coaster;
  const tracks = segmentRanges(course.n).map(([a, b], k) => { const d = segmentData(course, a, b); return new Track({pts: d.pts, ups: d.ups, zones: d.zones, id: `p#${k}`, flags: {coaster: true, great: true}}); });
  const net = new RailNet({getBlock: () => 0}, () => undefined);
  tracks.forEach((t, k) => { net.addSpline(t); if (k) net.connect(tracks[k - 1], 1, t, 0); });
  const startCart = () => { const c = new Cart({track: tracks[0], s: 6, v: 0}); c.rider = true; c.holdAt(tracks[0].zoneAt(6, "station"), tracks[0]); return c; };
  const alongOf = c => tracks.slice(0, tracks.indexOf(c.track)).reduce((n, t) => n + t.length, 0) + c.s;
  const GAME_SLICE = 0.05, MAX_CATCH_UP = 0.5, RIDE_SECONDS = 60;
  /** Command. The ride as game.js runs it: each frame of `frame` real seconds runs the game for min(frame, MAX_CATCH_UP) in slices of GAME_SLICE, the first slice of a ride carrying the extra. */
  const ride = (frame, slow) => {
    const cart = startCart();
    for (let t = 0; t < RIDE_SECONDS; t += frame) {
      const dt = Math.min(MAX_CATCH_UP, frame);
      let extra = rideExtraSeconds(frame, dt, slow);
      for (let left = dt; left > 1e-9; left -= GAME_SLICE) { cart.step(Math.min(left, GAME_SLICE) + extra, net, {}); extra = 0; }
    }
    return alongOf(cart);
  };
  const fast = ride(1 / 60, false), longFrames = ride(3, false), slowMotion = ride(3, true);
  check("a ride in 3 s frames goes as far in 60 s as one in 60 fps frames (within 2%)", Math.abs(longFrames - fast) / fast < 0.02, `${fast.toFixed(0)} blocks at 60 fps, ${longFrames.toFixed(0)} in 3 s frames`);
  check("with the setting on the long frames are slow motion (the old behaviour is kept)", slowMotion < 0.5 * fast, `${slowMotion.toFixed(0)} blocks`);
}

/* ---- the catch-up stays inside the loaded rails (found in the browser: the Spiral Hell demo ended 40 s in, the cart took a 5 s frame in one step, ran off the loaded rails and derailed) ---- */
check("limitCatchUp: plenty of rail leaves the catch-up alone", limitCatchUp(9.5, 0.5, 1000, 64) === 9.5);
check("limitCatchUp: rail ending within the margin leaves none", limitCatchUp(9.5, 0.5, 20, 50) === 0);
{
  const tracks = [0, 1, 2].map(k => new Track({pts: [[0, 100, -200 * k], [0, 100, -200 * k - 100], [0, 100, -200 * k - 200]], ups: Array(3).fill([0, 1, 0]), zones: [], id: `r${k}`, flags: {coaster: true}}));
  const net = new RailNet({getBlock: () => 0}, () => undefined); tracks.forEach(t => net.addSpline(t)); tracks.forEach((t, k) => k && net.connect(tracks[k - 1], 1, t, 0));
  const startCart = () => { const c = new Cart({track: tracks[1], s: 20, v: 50}); c.rider = true; return c; }, DT = 0.5, WANT = 9.5, FASTEST = PHYS.maxSpline + PHYS.boost;
  const unlimited = startCart(); unlimited.step(DT + WANT, net, {});
  const limited = startCart(); limited.step(DT + limitCatchUp(WANT, DT, railAhead(limited, net, 0, FASTEST * (DT + WANT) + RAIL_MARGIN), FASTEST), net, {});
  check("without the limit a 10 s catch-up at 50 blocks a second runs off the loaded rails and derails", unlimited.derailed === true);
  check("with the limit the cart stays on the rails", limited.derailed === false, `${limited.track.id} at ${limited.s.toFixed(0)}`);
  check("railAhead counts the loaded track ahead of the cart (180 left on this track and 200 on the next)", Math.abs(railAhead(startCart(), net, 0, 1e6) - 380) < 1, `${railAhead(startCart(), net, 0, 1e6).toFixed(0)} blocks`);
}

/* ---- streamAhead: the cap exists only with the setting on ---- */
{
  const tracks = [0, 1].map(k => new Track({pts: [[0, 0, 100 * k], [0, 0, 100 * k + 50], [0, 0, 100 * k + 100]], ups: Array(3).fill([0, 1, 0]), zones: [], id: `s${k}`, flags: {coaster: true}}));
  const net = new RailNet({getBlock: () => 0}, () => undefined); tracks.forEach(t => net.addSpline(t)); net.connect(tracks[0], 1, tracks[1], 0);
  const world = {asked: [], lookAheadFor: () => null, setAhead(points) { this.asked.push(points.at(-1)?.along ?? 0); }, routeReadyUntil: () => 40, corridor: null};
  const cart = new Cart({track: tracks[0], s: 10, v: 40}); cart.rider = true;
  const capOn = streamAhead(world, cart, net, 0, true), capOff = streamAhead(world, cart, net, 0, false);
  check("setting on: a moving cart with land late is capped (braked toward the loaded land)", Number.isFinite(capOn) && capOn < 40, `cap ${capOn?.toFixed?.(1)}`);
  check("setting off: the same cart is never capped", capOff === undefined);
  check("either way the route ahead is asked for by ride time: at least AHEAD_SECONDS at the cart's speed", world.asked.every(along => along >= 150), `asked ${world.asked.map(a => a.toFixed(0))} blocks (the two tracks end 190 blocks from the start, the cart is 10 blocks in)`);
  const held = new Cart({track: tracks[0], s: 6, v: 0}); held.rider = true; held.station = {zone: {}, track: tracks[0], hold: 0, dir: 1};
  check("a cart waiting in a station with no corridor waits for the first stretch of land with the setting on or off", streamAhead(world, held, net, 0, true) === 0 && streamAhead(world, held, net, 0, false) === 0);
  // a station with a corridor (a coaster): the corridor is all loaded and safe, but the first stretch ahead is not drawn (the Emberdeep hall of the hell coaster held a rider for minutes)
  const withCorridor = safe => ({...world, corridor: {length: 100}, corridorAlong: () => 0, corridorStatus: () => ({safe, done: 1, total: 1, fraction: 1})});
  check("setting off: a corridor that is loaded and safe lets the cart leave although the first stretch is not drawn", streamAhead(withCorridor(true), held, net, 0, false) === undefined);
  check("setting on: the same cart still waits for the first stretch (the old rule)", streamAhead(withCorridor(true), held, net, 0, true) === 0);
  check("setting off: a corridor that is not safe still holds the cart", streamAhead(withCorridor(false), held, net, 0, false) === 0);
  // a stop in the middle of the ride (the grotto and the forge hall of the Spiral Hell Coaster: playtest8 saw 16 s and 18 s at them; 12 s and 20 s of that is the designed dwell): the land is late, the cart leaves after its dwell
  check("mid-ride stop, setting off: the cart is not held for land (leaves at its dwell), even with no corridor, an unsafe corridor or a first stretch not drawn", streamAhead(world, held, net, 0, false, false) === undefined && streamAhead(withCorridor(false), held, net, 0, false, false) === undefined && streamAhead(withCorridor(true), held, net, 0, false, false) === undefined);
  check("mid-ride stop, setting on: held for land as before", streamAhead(world, held, net, 0, true, false) === 0 && streamAhead(withCorridor(false), held, net, 0, true, false) === 0);
  check("the boarding station is unchanged (the default): held with the setting on or off", streamAhead(world, held, net, 0, false, true) === 0 && streamAhead(world, held, net, 0, true, true) === 0);
  const stopped = () => { const c = new Cart({track: tracks[0], s: 6, v: 0}); c.rider = true; c.station = {zone: {dwell: 0.2}, track: tracks[0], hold: 0.2, dir: 1}; return c; }, DWELL_STEPS = 10, DT = 0.05;
  const leaves = slow => { const c = stopped(); for (let i = 0; i < DWELL_STEPS; i++) c.step(DT, net, {cap: streamAhead(world, c, net, 0, slow, false)}); return c.station === null; };
  check("mid-ride stop: with late land the cart leaves after its dwell with the setting off and stays with it on", leaves(false) === true && leaves(true) === false);
  const before = world.asked.length; streamAhead(world, held, net, 0, false, false);
  check("mid-ride stop: the land after it is still asked for ahead (the route is known)", world.asked.length === before + 1);
}

/* ---- rails load by ride time ---- */
check("loadReach: the old distance at rest, ride time at speed", loadReach(0) === LOAD && loadReach(52) > LOAD && loadReach(100) === 600, `${loadReach(52)} at 52 blocks/s`);

console.log(failed ? `${failed} check(s) failed` : "all checks pass");
process.exit(failed ? 1 : 0);
