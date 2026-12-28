// The paid ride on the visiting ship (space/crew/ride.js) without a browser: the fare comes from the one price table, the seat is a real seat block of
// the shuttle that sits you on the moving ship, and the autopilot flies the REAL ship (a ShipController in an Assembly) to the top of the air, once round,
// and down onto the pad. Every way out is tried: standing up on the ground (fare back), standing up in the air, a blocked climb, a ride that runs too
// long, walking out of the door, the ship vanishing, and the player taking the console.
// Run: node tests/passenger.mjs     Exit code 1 when a check fails.
import {ID, blocks, SOLID} from "../src/game/blocks.js";
import {ITEM} from "../src/game/items.js";
import {Inventory} from "../src/game/inventory.js";
import {buildShip, shuttleBlocks, PASSENGER_SEAT} from "../src/game/space/ship.js";
import {RIDE, fare, spinKey, autopilot, canRide, useSeat, Ride} from "../src/game/space/crew/ride.js";
import {playerInZone, standsOn, release} from "../src/game/space/crew/hull.js";
import {sitInAssembly, followSeat} from "../src/game/furniture/sit.js";
import {askFor, valueOf} from "../src/game/shops/value.js";
import {COIN} from "../src/game/shops/offers.js";

let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };
const near = (a, b, eps) => Math.abs(a - b) <= eps;

/* ---------- the numbers and the pure functions ---------- */
check("the fare is the price of the fuel, from the one price table", fare() === askFor(valueOf("fuel_can"), RIDE.cans) && fare() === 12, String(fare()));
check("spinKey: still, partial, clamped, and wraps round a full turn", spinKey(0, 0) === 0 && near(spinKey(Math.PI / 4, 0), 0.628, 0.001) && spinKey(-3, 0) === -1 && near(spinKey(0.1, 2 * Math.PI), 0.08, 1e-9));
const A = (s, o) => autopilot(s, o, 0.1);
check("autopilot climbs, then views, then descends, then is done", A({phase: "climb", t: 0, heading: 0}, {height: 0, yaw: 0, landed: true}).keys.climb === 1
  && A({phase: "climb", t: 5, heading: 0}, {height: RIDE.viewHeight + 1, yaw: 0, landed: false}).phase === "view"
  && A({phase: "view", t: RIDE.view - 0.05, heading: 0}, {height: RIDE.viewHeight, yaw: 0, landed: false}).phase === "descend"
  && A({phase: "descend", t: 9, heading: 0}, {height: 0, yaw: 0, landed: true}).phase === "done");
check("the descent turns on the landing assist, the climb and the view do not", A({phase: "descend", t: 1, heading: 0}, {height: 500, yaw: 0, landed: false}).descend
  && !A({phase: "climb", t: 1, heading: 0}, {height: 5, yaw: 0, landed: false}).descend && !A({phase: "view", t: 1, heading: 0}, {height: RIDE.viewHeight, yaw: 0, landed: false}).descend);
let threw = false; try { A({phase: "nonsense", t: 0, heading: 0}, {height: 0, yaw: 0, landed: false}); } catch { threw = true; }
check("an unknown phase fails loudly", threw);
check("the ride is long enough to look and short enough to be a ride", RIDE.view >= RIDE.spin && RIDE.limit > 3 * (RIDE.view + 40));

/* ---------- the seat is a real block of the shuttle ---------- */
const cells = shuttleBlocks(), at = (x, y, z) => cells.find(c => c[0] === x && c[1] === y && c[2] === z)?.[3];
check("the Vehicle Seat is a seat block (a chair in the world too)", blocks[ID.vehicle_seat].seat === 8);
check("the shuttle has its passenger seat in the cabin, on the hull floor, with air over it", at(...PASSENGER_SEAT) === "vehicle_seat" && at(PASSENGER_SEAT[0], 0, PASSENGER_SEAT[2]) === "hull_floor" && at(PASSENGER_SEAT[0], 2, PASSENGER_SEAT[2]) === undefined);
const ship = () => buildShip({x: 0, y: 41, z: 0, yaw: 0});
check("a ship takes riders (canSit)", ship().canSit === true);

/* ---------- a world to fly in ---------- */
const GROUND = 40;
/** space/index.js STRAY_RANGE: farther than this from the deck (blocks), a rider is put back aboard. */
const STRAY_RANGE = 40;
/** A flat world: stone up to GROUND, and optionally a roof over the pad. */
const flat = ({roof = null} = {}) => ({readyAt: () => true, getBlock: (x, y, z) => y <= GROUND ? ID.stone : roof !== null && y === roof && Math.abs(x) < 30 && Math.abs(z) < 30 ? ID.stone : 0});

/**
 * A fake game with a real pack, a real seat pin and the few calls the ride makes.
 */
function fakeGame(coins) {
  const inventory = new Inventory(); inventory.add(ITEM[COIN], coins);
  const body = {x: 0, y: GROUND + 2, z: 0, vx: 0, vy: 0, vz: 0, ride: null};
  const player = {body, seat: null, yaw: 0, pitch: 0, dead: false, teleport(x, y, z) { Object.assign(body, {x, y, z}); }};
  const log = {say: [], kept: 0, drops: []};
  return {inventory, player, log, say: s => log.say.push(s), sound() {}, shakeView() {}, drops: {spawn: (s, c) => log.drops.push([s, c])}, space: {keepAboard: asm => { const l = asm.toLocal([body.x, body.y, body.z]); if (Math.hypot(l[0], l[1] - 2, l[2]) >= STRAY_RANGE) log.kept++; }}}; // as space/index.js keepAboard
}

/** A visiting ship on a pad with its show: what useSeat and Ride read. */
function setup({coins = 40, roof = null} = {}) {
  const g = fakeGame(coins), asm = ship();
  asm.visitor = true; asm.manager = {world: flat({roof}), g: {particles: null}};
  asm.controller.groundY = GROUND;
  const show = {g, asm, pad: {x: 0, y: GROUND, z: 0}, state: {phase: "park"}, clock: 0, fareUntil: -Infinity, ride: null};
  asm.onSeat = () => useSeat(show);
  return {g, asm, show};
}

/** Command. Runs the world one step as the game does: the ride presses keys, the ship moves, the seat follows. Returns whether the ride goes on. */
function step(env, dt) {
  const {g, asm, show} = env;
  env.time = (env.time ?? 0) + dt; show.clock += dt;
  const on = show.ride ? show.ride.update(dt) : false;
  if (show.ride && !on) show.ride = null;
  asm.controller.groundY = GROUND;
  const b = g.player.body, rider = g.player.seat ? null : asm.toLocal([b.x, b.y, b.z]); // a rider who stands up is carried by the deck (assembly/mover.js carries the body in the game)
  asm.step(dt);
  if (rider) Object.assign(b, Object.fromEntries(["x", "y", "z"].map((k, i) => [k, asm.toWorld(rider)[i]])));
  followSeat(g.player);
  const seat = g.player.seat; if (seat) Object.assign(b, {x: seat.x, y: seat.y, z: seat.z}); // the player's own step pins the body to the seat (player.js)
  return on;
}

/** Command. Clicks the seat the way assembly/interact.js does: the ship's hook may refuse, then the player sits. */
function clickSeat(env) {
  const t = {id: ID.vehicle_seat, x: PASSENGER_SEAT[0], y: PASSENGER_SEAT[1], z: PASSENGER_SEAT[2]};
  if (env.asm.onSeat(t)) sitInAssembly(env.g, env.asm, t);
  return !!env.g.player.seat;
}

/* ---------- asking, paying, refusing ---------- */
{
  const e = setup({coins: 40});
  check("the first click names the fare and does not sit", !clickSeat(e) && e.g.log.say.at(-1).includes(`${fare()} brass coins`) && e.g.inventory.count(COIN) === 40, e.g.log.say.at(-1));
  check("the second click pays and sits down", clickSeat(e) && e.g.inventory.count(COIN) === 40 - fare() && !!e.show.ride && e.g.player.seat.asm === e.asm);
  const p = e.g.player, seatAt = e.asm.toWorld([PASSENGER_SEAT[0] + 0.5, PASSENGER_SEAT[1] + 0.5, PASSENGER_SEAT[2] + 0.5]);
  check("you sit on the seat block: on its top, facing the nose", near(p.seat.x, seatAt[0], 1e-9) && near(p.seat.y, seatAt[1], 1e-9) && near(p.yaw, e.asm.yaw, 1e-9));
  check("the seat is in the cabin (the zone a lifting ship keeps clear)", playerInZone(e.asm, {x: p.seat.x, y: p.seat.y - 0.1, z: p.seat.z}));
}
{
  const e = setup({coins: fare() - 1});
  clickSeat(e); const sat = clickSeat(e);
  check("too few coins: no ride, nothing taken, the price is said", !sat && !e.show.ride && e.g.inventory.count(COIN) === fare() - 1 && /fare is 12 brass coins\. You have 11/.test(e.g.log.say.at(-1)), e.g.log.say.at(-1));
}
{
  const e = setup(); e.show.clock = 100; clickSeat(e); e.show.clock += RIDE.ask + 1;
  check("a named fare that was not paid in time is named again", !clickSeat(e) && !e.show.ride);
  const gone = setup(); gone.show.asm = null; gone.show.state = {phase: "descent"};
  check("no ship, or one that is leaving, sells no ride", canRide({asm: null, state: {phase: "park"}}, {dead: false}) !== "" && canRide({asm: {}, state: {phase: "ascent"}}, {dead: false}) !== "" && canRide({asm: {}, state: {phase: "ignite"}}, {dead: false}) === "" && canRide({asm: {}, state: {phase: "park"}}, {dead: true}) !== "");
  const full = setup({coins: 5}); full.show.state = {phase: "ascent"}; clickSeat(full);
  check("a leaving ship says so and sits nobody", !full.g.player.seat && full.g.log.say.at(-1) === "The shuttle is leaving");
}

/* ---------- a whole ride ---------- */
{
  const e = setup({coins: 40}); clickSeat(e); clickSeat(e);
  const {g, asm, show} = e, p = g.player, c = asm.controller, dt = 0.05, heading = c.yaw;
  const phaseAt = {};
  let top = 0, minSpin = Infinity, maxSpin = -Infinity, followErr = 0, t = 0, standingUp = -1, phases = new Set();
  while (show.ride && t < 400) {
    step(e, dt); t += dt;
    if (p.seat) { const w = asm.toWorld(p.seat.local); followErr = Math.max(followErr, Math.hypot(p.seat.x - w[0], p.seat.y - w[1], p.seat.z - w[2])); }
    else if (standingUp < 0) standingUp = t;
    top = Math.max(top, asm.pos[1] - 41); phases.add(show.ride?.auto.phase); if (show.ride) phaseAt[show.ride.auto.phase] ??= t;
    if (show.ride?.auto.phase === "view") { minSpin = Math.min(minSpin, c.yaw - heading); maxSpin = Math.max(maxSpin, c.yaw - heading); }
  }
  check("the ride ends by itself in two minutes or so", !show.ride && t > 30 && t < 150, `${t.toFixed(1)} s, phases start at ${JSON.stringify(phaseAt, (k, v) => typeof v === "number" ? Math.round(v) : v)}`);
  check("it climbs to the top of the air (the sky is black there)", top >= RIDE.viewHeight && top < RIDE.viewHeight + 600, `${Math.round(top)} blocks`);
  check("at the top it turns once right round", maxSpin - minSpin > 2 * Math.PI * 0.95, `${(maxSpin - minSpin).toFixed(2)} rad`);
  check("it is the same ship the whole way (an Assembly with a ShipController, flying in the air regime)", asm.kind === "spaceship" && c.mode === "air" && !asm.dead);
  check("the seat followed the ship every step to a hair", followErr < 1e-9, followErr.toExponential(1));
  check("it comes down on the pad and the player is stood up there", standsOn(asm, show.pad) && c.landed && !p.seat && !c.descending && c.keys.climb === 0, `${asm.pos.map(v => v.toFixed(1))}`);
  check("it lands level, on the heading it left with", near(Math.abs(spinKey(heading, c.yaw)), 0, 0.02) && asm.pos[1] >= 41 - 0.5 && asm.pos[1] <= 41 + 0.5, `${asm.pos[1].toFixed(2)}`);
  check("the phases ran in order", [...phases].filter(Boolean).join() === "climb,view,descend", [...phases].join());
  check("the player is not left in the air: they stand on the ship", g.player.body.y > GROUND && g.log.say.at(-1).includes("Back on the pad"));
  check("a ride costs the fare once", g.inventory.count(COIN) === 40 - fare());
}

/* ---------- ways out ---------- */
{
  const e = setup({coins: 40}); clickSeat(e); clickSeat(e);
  e.g.player.seat = null; // the move key: furniture/sit.js standUp
  step(e, 0.05);
  check("standing up before lift-off cancels the ride and gives the fare back", !e.show.ride && e.g.inventory.count(COIN) === 40 && Math.abs(e.asm.pos[1] - 41) < 0.01, e.g.log.say.at(-1));
  const full = setup({coins: fare()}); clickSeat(full); clickSeat(full);
  for (let i = 0; i < 36; i++) full.g.inventory.add(ITEM.stone, 64);
  full.g.player.seat = null; step(full, 0.05);
  check("a full pack: the fare drops at your feet instead of vanishing", full.g.log.drops.length === 1 && full.g.log.drops[0][0].n === fare());
}
{
  const e = setup({coins: 40}); clickSeat(e); clickSeat(e);
  for (let i = 0; i < 400; i++) step(e, 0.05); // 20 s: well off the ground
  const p = e.g.player, rise = e.asm.pos[1] - 41;
  p.seat = null; // the player stands up in the air
  for (let i = 0; i < 20; i++) step(e, 0.05);
  check("standing up in the air does not end the flight: you stand in the cabin of the ship", !!e.show.ride && e.asm.pos[1] - 41 > rise && e.g.log.kept === 0, `ride ${!!e.show.ride} rise ${rise.toFixed(0)} -> ${(e.asm.pos[1] - 41).toFixed(0)} kept ${e.g.log.kept} phase ${e.show.ride?.auto.phase}`);
  p.body.x += 90; // and then walks out of the door
  step(e, 0.05);
  check("walking out is caught: the ship puts you back aboard", e.g.log.kept > 0);
  while (e.show.ride && e.time < 500) step(e, 0.05);
  check("the ride still ends on the ground", !e.show.ride && e.asm.controller.landed);
}
{
  const e = setup({coins: 40, roof: GROUND + 9}); clickSeat(e); clickSeat(e);
  let t = 0; while (e.show.ride && t < 200) { step(e, 0.05); t += 0.05; }
  const c = e.asm.controller;
  check("a blocked climb is cut short and the ship sets down", !e.show.ride && t < RIDE.stall + 20 && c.landed && !e.g.player.seat && e.g.log.say.some(s => s.includes("cannot climb")), `${t.toFixed(1)} s ${e.g.log.say.at(-2)}`);
}
{
  const was = RIDE.limit; RIDE.limit = 6;
  const e = setup({coins: 40}); clickSeat(e); clickSeat(e);
  let t = 0; while (e.show.ride && t < 400) { step(e, 0.05); t += 0.05; }
  RIDE.limit = was;
  const c = e.asm.controller; for (let i = 0; i < 4000 && !c.landed; i++) step(e, 0.05); step(e, 0.05); // after the autopilot let go the ship's own landing assist brings it down
  check("a ride that runs past its limit comes down and ends", !e.show.ride && c.landed && !c.descending && !e.g.player.seat && e.g.log.say.some(s => s.includes("too long")), `${t.toFixed(1)} s ride ${!!e.show.ride} landed ${c.landed} descending ${c.descending} seat ${!!e.g.player.seat} said ${e.g.log.say.at(-1)}`);
}
{
  const e = setup({coins: 40}); clickSeat(e); clickSeat(e);
  for (let i = 0; i < 100; i++) step(e, 0.05);
  e.asm.dead = true; // the world takes the ship away
  followSeat(e.g.player);
  check("a ship that is gone stands the player up", !e.g.player.seat);
  const ride = e.show.ride; const on = ride.update(0.05);
  check("and ends the ride", on === false);
}
{
  const e = setup({coins: 40}); clickSeat(e); clickSeat(e);
  for (let i = 0; i < 100; i++) step(e, 0.05);
  e.show.ride.end(); // the player took the console: show.js lets the autopilot go
  const c = e.asm.controller;
  check("taking the console ends the autopilot and stands the player up", c.keys.climb === 0 && !e.g.player.seat);
  release(e.asm);
  check("a ship that became the player's has no fare on its seat", e.asm.onSeat === null && !e.asm.visitor);
}
{
  const e = setup({coins: 40}); clickSeat(e); clickSeat(e);
  check("a save during the ride puts the player on the pad", JSON.stringify(e.show.ride.groundPose()) === JSON.stringify({x: 0, y: GROUND + 2, z: 0}));
}

/* ---------- plain words ---------- */
const WORDS = ["delve", "tapestry", "testament", "seamless", "elevate", "leverage", "robust", "unleash", "realm", "vibrant", "showcase", "curated", "breathtaking", "immersive"];
const said = setup({coins: 0}); clickSeat(said);
const text = [...said.g.log.say, "The ride is taking too long. The pilot brings the ship down", "The shuttle cannot climb here. The pilot sets down again", "One passenger seat, by the right window."];
check("no AI-sounding words in what the ride says", text.every(l => !WORDS.some(w => l.toLowerCase().includes(w))));

console.log(failed ? `${failed} FAILED` : "all passenger checks passed");
process.exit(failed ? 1 : 0);
