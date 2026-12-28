// A spectator out in space, as space/index.js runs it with a ghost ship (space/ghost.js): the same crossing, belt and landing code as a ship.
// For every ordered pair of worlds: a spectator in the air of the first, flying up with Sprint (warp), crosses into space at the entry height, flies to the second
// with the nose held on it (once by hand, once by the cruise drive) and is carried into it; then back the same way. The real Space methods run
// (syncGhost, stepShip, toSpace, land, travel) on a fake game: no browser, no drawing. The pure parts (freeStep, warp speed, ETA) are checked first.
// Run: node tests/spectator_space.mjs     Exit code 1 when a check fails.
import {Combat} from "../src/game/space/combat.js";
import assert from "node:assert/strict";
globalThis.addEventListener = () => {}; globalThis.removeEventListener = () => {}; // the Space module wants the escape stack's listeners
globalThis.window ??= new EventTarget(); globalThis.document ??= new EventTarget();
const {Space} = await import("../src/game/space/index.js");
import {Player} from "../src/game/player.js";
import {SEA} from "../src/game/constants.js";
import {SPECTATOR, SPECTATOR_WARP, spectatorSpaceSpeed} from "../src/game/spectator.js";
import {BODIES, bodyById, bodyCentre, overBody, qfromBasis, qrot, len} from "../src/game/space/belt.js";
import {freeStep, cruiseAim, pilotSteering} from "../src/game/space/flight.js";
import {cubeWorld} from "../src/game/space/worlds.js";
import {makeChart} from "../src/game/space/cube.js";
import {buildGhost, GhostController} from "../src/game/space/ghost.js";
import {etaSeconds, timeText, panelInfo} from "../src/game/space/hud.js";
import {hintText} from "../src/game/space/hints.js";

const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;
let checks = 0;
const ok = (name, cond, info = "") => { assert.ok(cond, `${name} ${info}`); checks++; console.log("ok  ", name, info); };

/* ---------- the pure parts ---------- */
{
  const at = {pos: [0, 0, 0], vel: [0, 0, 0], quat: [0, 0, 0, 1]};
  const fwd = freeStep(at, {fwd: 1, side: 0, climb: 0}, 100, 1);
  ok("freeStep: forward goes along the nose at the top speed", near(fwd.vel[2], -100) && near(fwd.pos[2], -100), JSON.stringify(fwd.vel));
  const stop = freeStep({...at, vel: [0, 0, -100]}, {fwd: 0, side: 0, climb: 0}, 100, 1);
  ok("freeStep: letting go stops (no drift)", len(stop.vel) < 1e-6);
  const diag = freeStep(at, {fwd: 1, side: 1, climb: 1}, 100, 1);
  ok("freeStep: three keys together are not faster", near(len(diag.vel), 100), String(len(diag.vel)));
  const side = freeStep(at, {fwd: 0, side: 1, climb: 0}, 100, 1);
  ok("freeStep: the right key goes right of the nose", near(side.vel[0], 100));
  const turned = freeStep(at, {fwd: 1, side: 0, climb: 0, look: {yaw: Math.PI / 2, pitch: 0}}, 100, 1);
  ok("freeStep: the mouse turns the nose first, then the keys go that way", near(turned.vel[0], -100) && near(turned.vel[2], 0), JSON.stringify(turned.vel.map(Math.round)));
  ok("warp: the wheel alone is the wheel speed", spectatorSpaceSpeed(11, false, 20000) === 11);
  ok("warp: Sprint far from a world is a share of the distance", near(spectatorSpaceSpeed(11, true, 20000), 20000 * SPECTATOR_WARP.share));
  ok("warp: Sprint close to a world is the plain Sprint speed", spectatorSpaceSpeed(11, true, 10) === 33 && spectatorSpaceSpeed(11, true, -5) === 33);
  ok("eta: seconds to the landing height at the closing speed", near(etaSeconds(13000, 1200, 400), 29.5) && etaSeconds(13000, 1200, -50) === null && etaSeconds(1000, 1200, 400) === null);
  ok("eta: told in words", timeText(29.5) === "30 s" && timeText(95) === "1 min 35 s");
  ok("a sideways key counts as steering (ends a cruise)", pilotSteering({fwd: 0, turn: 0, climb: 0, side: 1}, null) && !pilotSteering({fwd: 1, turn: 0, climb: 0, side: 0}, null));
  const key = a => ({forward: "W", sprint: "R", nav: "M", left: "A", right: "D", jump: "Space", sneak: "Shift"})[a];
  const info = panelInfo({mode: "space", speed: 5000, near: {name: "The Moon", h: 9000, entry: 1200}, key, ghost: true, eta: {name: "The Moon", seconds: 31}});
  ok("the panel shows the arrival time and a spectator's keys", info.rows[2][0] === "Arrive at The Moon" && info.rows[2][1] === "31 s" && info.legend.includes("R warp") && !info.legend.includes("roll"), JSON.stringify(info.rows));
  ok("the ghost hint names warp", hintText("ghostspace", key).includes("R to warp"));
  const g1 = buildGhost({x: 1, y: 2, z: 3, yaw: 0.5, state: {mode: "space", arrival: "moon"}});
  ok("a ghost craft is no ship in a manager, has no blocks and keeps its state", g1.kind === "ghost" && g1.ghost && g1.grid.cols.size === 0 && g1.controller instanceof GhostController && g1.controller.toJSON().arrival === "moon" && g1.controller.toJSON().mode === "space");
  const drive = new GhostController();
  drive.drive(0, {isDown: a => ["forward", "right", "sprint"].includes(a)});
  ok("the ghost's keys: forward, right (side) and warp", drive.keys.fwd === 1 && drive.keys.side === 1 && drive.keys.boost === 1 && drive.keys.turn === 0);
}

/* ---------- a spectator through the real Space runtime ---------- */
const SEED = "penguin", DT = 1 / 30, HOUR = 3600, PHASES = 3, LEG_LIMIT = 400, GROUND = 40, ENTRY_DROP = 40, KEEP_OFF = 50;
const NEUTRAL = {isDown: () => false, wasPressed: () => false};
const UP = [0, 1, 0];

/** Command (builds a fake game). A Space standing in world `fromId` at belt time t with a spectator at (x, y, z) and a ghost in the state `ghost` (or a new one). */
function stage(fromId, t, {x = 0.5, y = SEA + 5, z = 0.5, ghost = null, speed = 11} = {}) {
  const s = Object.create(Space.prototype), body = bodyById(fromId), W = cubeWorld(fromId) ?? null, linked = [], hints = [], st = {landed: null};
  const keys = new Set(), input = {isDown: a => keys.has(a), wasPressed: () => false, down: new Set(), pressed: new Set(), bindings: {}};
  const p = new Player(); p.mode = SPECTATOR; p.teleport(x, y, z); p.spectatorSpeed = speed;
  const g = {time: t, player: p, assemblies: {helm: null, list: []}, world: {terrain: {surfaceY: () => GROUND}, viewDistance: 7}, settings: {viewDistance: 7}, viewColumns: () => 7, input,
    say() {}, emit() {}, sound() {}, ages: {link: async (id, opts) => { linked.push({id, ...opts}); st.landed = {id, ...opts}; }}};
  Object.assign(s, {g, body, W, chart: W ? makeChart(W.N, W.arrival.face) : null, homeSeed: SEED, view: {resample() {}}, hints: {once: id => hints.push(id)}, combat: new Combat(s), fade() {}, turnRate: {yaw: 0, pitch: 0}, nosePitch: 0, ghost: null});
  Object.defineProperty(s, "clock", {get: () => g.time});
  const jump = s.jumpHere.bind(s);
  s.applyChart = () => {}; // a re-landing on a cube world re-centres its chart (charts.js: not under test here)
  s.jumpHere = (...args) => { st.landed = {id: body.id}; jump(...args); }; // a ship or a ghost coming down into the world it left
  if (ghost) s.ghost = buildGhost({x, y, z, yaw: p.yaw, state: ghost});
  return Object.assign(st, {s, g, p, keys, input, linked, hints});
}

/** Command. One game step as game.js and Space.update run it for a spectator: the helm's neutral input, the player's flight, the ghost's sync and step. */
function step(st, aim) {
  const {s, g, p, input} = st, helm = g.assemblies.helm;
  if (helm) helm.controller.drive(DT, input);
  p.update(DT, {getBlock: () => 0, minY: -1024, terrain: {}}, helm ? NEUTRAL : input, {glider: false, emit() {}});
  g.time += DT;
  s.syncGhost();
  const c = s.ghost?.controller;
  if (c?.mode === "space" && aim) c.space.quat = qfromBasis(aim(c.space.pos, g.time), UP); // the spectator's mouse holds the nose on the target
  if (s.ghost) s.stepShip(s.ghost, DT);
}

/**
 * Command (runs a simulation). A spectator flies from a world's air to another world: up with Sprint held, out into space, across with the nose on the target
 * (by hand with Sprint held, or by the cruise drive), until the ghost comes down: into another world (Ages.link) or back into this one (jumpHere). Returns where.
 */
function leg(st, to, how) {
  const {s, g, p, keys} = st, others = BODIES.filter(b => b.id !== to.id), t0 = g.time;
  p.pitch = Math.PI / 2 - 0.01; keys.add("forward"); keys.add("sprint");
  const aim = (pos, t) => cruiseAim(pos, bodyCentre(to, t), others, t, qrot(s.ghost.controller.space.quat, [1, 0, 0]));
  let crossed = null, closest = Infinity;
  for (let n = 0; n < LEG_LIMIT / DT && !st.landed; n++) {
    step(st, aim);
    const c = s.ghost?.controller;
    if (c?.mode === "space") {
      crossed ??= {at: g.time - t0, body: s.body.id, helm: g.assemblies.helm === s.ghost, frozen: len([p.body.vx, p.body.vy, p.body.vz])};
      if (how === "cruise" && !c.cruise) { keys.delete("forward"); keys.delete("sprint"); s.cruiseTo(c, to.id); }
      for (const b of BODIES) if (b !== to && b !== s.body) closest = Math.min(closest, overBody(b, c.space.pos, g.time).h);
    }
  }
  assert.ok(st.landed, `${s.body.id} to ${to.id} (${how}): never came down anywhere in ${LEG_LIMIT} s`);
  return {crossed, seconds: g.time - t0, closest, landed: st.landed};
}

/**
 * Command. Checks a landing the way the game would carry it out: another world by the link's `arrive` (as Ages.link runs it: the world's own spec in, the world with
 * the ghost out), this world by the jump. Returns the new world's id and what a new Space needs to carry on: {id, player: {x, y, z, spectatorSpeed}, ghost}.
 */
function arrival(st, label) {
  const {landed, p} = st, body = bodyById(landed.id), air = SEA + body.entry - ENTRY_DROP;
  let out;
  if (landed.arrive) {
    out = landed.arrive({extras: [], edits: new Map(), mode: SPECTATOR, player: {}}, {assemblies: {list: []}});
    assert.ok(out.ghost && !out.spaceship, `${label}: the spectator arrives as a ghost, with no ship`);
    assert.equal(out.ghost.mode, "air", `${label}: in the air of the new world`);
    assert.equal(out.ghost.arrival, landed.id, `${label}: told which world it came down over (the title card)`);
    assert.ok(near(out.player.y, air, 0.1), `${label}: arrives ${ENTRY_DROP} blocks under the entry height, got y ${out.player.y}`);
    assert.equal(out.player.spectatorSpeed, p.spectatorSpeed, `${label}: keeps the wheel speed`);
  } else {
    assert.ok(near(p.body.y, air, 0.1), `${label}: jumped to ${ENTRY_DROP} blocks under the entry height, got y ${p.body.y}`);
    out = {player: {x: p.body.x, y: p.body.y, z: p.body.z, spectatorSpeed: p.spectatorSpeed}, ghost: st.s.ghost.controller.toJSON()};
  }
  assert.equal(st.g.assemblies.helm, null, `${label}: the helm is let go`);
  return {id: landed.id, ...out};
}

let worst = 0, legs = 0, hand = 0, cruiseWorst = 0;
const climbs = [];
const failures = [];
for (const from of BODIES) for (const to of BODIES) {
  if (process.env.ONLY && process.env.ONLY !== `${from.id}:${to.id}`) continue; // ONLY=home:moon runs one pair
  if (from === to) continue;
  for (const how of ["warp", "cruise"]) for (let k = 0; k < PHASES; k++) {
    const label = `${from.id} to ${to.id} (${how}) at ${k}`, t = k * HOUR / PHASES;
    try {
      const st = stage(from.id, t);
      const r = leg(st, to, how);
      assert.ok(r.crossed, `${label}: never reached space`);
      climbs.push(r.crossed.at);
      assert.ok(r.crossed.helm && r.crossed.frozen < 1e-9, `${label}: in space the spectator's body holds still (helm ${r.crossed.helm}, speed ${r.crossed.frozen})`);
      if (how === "cruise") {
        assert.equal(r.landed.id, to.id, `${label}: a cruise comes down only on its own target, not ${r.landed.id}`);
        assert.ok(r.closest > KEEP_OFF, `${label}: came within ${Math.round(r.closest)} blocks of another world's cube`);
      } else if (r.landed.id === to.id) hand++; // by hand the nearest world takes the spectator in, as it takes a ship in, so it may be another one
      const out = arrival(st, label);
      worst = Math.max(worst, r.seconds); legs++; if (how === "cruise") cruiseWorst = Math.max(cruiseWorst, r.seconds);
      // and back: from the arrival, up through that world's air and across to where it started
      const back = stage(out.id, t + r.seconds, {x: out.player.x, y: out.player.y, z: out.player.z, ghost: out.ghost, speed: out.player.spectatorSpeed});
      if (out.id === from.id) continue; // came down where it started (by hand): no way back to test
      const r2 = leg(back, from, how);
      arrival(back, `${label}, back`);
      if (how === "cruise") assert.equal(r2.landed.id, from.id, `${label}, back: came down on ${r2.landed.id}`);
      worst = Math.max(worst, r2.seconds); legs++;
    } catch (e) { failures.push(`${label}: ${e.message.split("\n")[0]}`); }
  }
}
assert.equal(failures.length, 0, `${failures.length} flights went wrong:\n${failures.join("\n")}`);
console.log(`ok   ${legs} flights of a spectator between ${BODIES.length} worlds (by hand with warp, and by cruise; ${PHASES} belt times; there and back) each climb out of the air, cross into space, hold the body still and come down on a world; every cruise on its target, ${hand} hand flights on their target too; the longest took ${worst.toFixed(1)} s (a cruise: ${cruiseWorst.toFixed(1)} s); the climb from the ground to space with Sprint took ${Math.min(...climbs).toFixed(1)} to ${Math.max(...climbs).toFixed(1)} s`);

/* ---------- leaving the mode out in space, and the mode itself ---------- */
{
  const st = stage("home", 0);
  st.p.pitch = Math.PI / 2 - 0.01; st.keys.add("forward"); st.keys.add("sprint");
  for (let n = 0; n < LEG_LIMIT / DT && st.s.ghost?.controller.mode !== "space"; n++) step(st, null);
  assert.equal(st.s.ghost.controller.mode, "space");
  st.p.mode = "creative"; st.s.syncGhost();
  assert.equal(st.s.ghost, null, "leaving spectator mode takes the ghost away");
  assert.equal(st.g.assemblies.helm, null, "and lets go of the helm");
  assert.ok(st.landed, "and a spectator who leaves the mode in space is put down at once");
  const landed = bodyById(st.landed.id);
  ok("a spectator who leaves the mode in space is put down over the nearest world", near(st.p.body.y, SEA + landed.entry - ENTRY_DROP, 0.1) || !!st.landed.arrive, `came down on ${st.landed.id}`);
  if (st.landed.arrive) ok("and arrives without a craft", !st.landed.arrive({extras: [], edits: new Map(), mode: "creative", player: {}}, {assemblies: {list: []}}).ghost);
}
{
  const st = stage("home", 0);
  st.s.syncGhost();
  ok("a spectator gets a ghost; a creative player does not", !!st.s.ghost);
  st.p.mode = "creative"; st.s.syncGhost();
  ok("and loses it with the mode", st.s.ghost === null);
  const none = stage("home", 0); none.s.body = null; none.s.syncGhost();
  ok("a pocket world (no place in the belt) gives no ghost", none.s.ghost === null);
}
console.log(`all passed (${checks} checks and the flights)`);
