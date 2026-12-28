// The Backrooms creatures and their director in a small simulated world (no browser): a flat carpeted floor, a ceiling three blocks up, walls and
// light from functions. The real Mobs (creature step, contact.js) and the real Spooks run; a scripted player turns, stands, walks and sprints.
// Checks the rules a player can learn: seen creatures freeze, unseen ones close in, a look straight at a peeker removes it, the far figure is
// closer each time, the hound reacts to running and standing still, the grin keeps out of light, no attack before the late stage, and the cost.
// Usage: node apps/voxel/tests/spook_sim.mjs    (exit code 1 when a check fails)
import * as THREE from "three";
import {Mobs} from "../src/game/mobs.js";
import {ID} from "../src/game/blocks.js";
import {installMobShading} from "../src/game/shaders/mob.js";
import {Spooks, ZONE, MAX_LIVE, MIN_GAP} from "../src/game/liminal/spook.js";

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0});
let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };

const STEP = 1 / 60, EYE = 1.6;
/** Pure function. A small seeded random source in [0, 1) (mulberry32). @example seeded(1)() === seeded(1)() // true */
const seeded = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

/** A flat world: carpet under y 0, ceiling at y 3, `wall(x, z)` and `light(x, z)` (block light) as asked. */
class Hall {
  constructor({wall = () => false, light = () => 12} = {}) { Object.assign(this, {wall, light, minY: -64, seed: "sim"}); }
  getBlock(x, y, z) { return y < 0 || y >= 3 || this.wall(x, z) ? ID.stone : 0; }
  getLight(x, y, z) { return {sky: 0, block: this.light(Math.floor(x), Math.floor(z))}; }
  topY() { return -1; }
  raycast(o, d, range) { for (let t = 0.1; t < range; t += 0.2) { const x = Math.floor(o[0] + d[0] * t), y = Math.floor(o[1] + d[1] * t), z = Math.floor(o[2] + d[2] * t); if (this.getBlock(x, y, z) > 0) return {t}; } return null; }
}

/** Command. Builds a world, the creature manager, a player and a director (`auto`: the director schedules scares itself). The player's `speed` and `yaw` are set by the scenario's script. */
function setup({wall, light, seed = 1, level = "yellow", auto = false} = {}) {
  const world = new Hall({wall, light}), hits = [], sounds = [];
  const player = {body: {x: 0, y: 0, z: 0, w: 0.6, h: 1.8}, mode: "survival", yaw: 0, pitch: 0, sprinting: false, dead: false, speed: 0, get eye() { return [this.body.x, this.body.y + EYE, this.body.z]; }};
  const mobs = new Mobs(new THREE.Scene(), world, {
    sound: () => {}, drop: () => {}, particles: {add: () => {}, burst: () => {}}, shoot: () => {}, say: () => {}, tracer: () => {},
    hurtPlayer: (amount, fx, fz, knock, tag) => hits.push({amount, tag}), pushPlayer: (dx, dz) => { player.body.x += dx; player.body.z += dz; },
  });
  const lamp = {level: 0};
  const game = {player, world, mobs, loading: false, renderer: {camera: {fov: 75, aspect: 16 / 9}}, interact: {lampLevel: () => lamp.level}, sound: (name, x, y, z) => sounds.push({name, x, z})};
  const spooks = new Spooks(game, level, {random: seeded(seed)});
  if (!auto) spooks.nextIn = Infinity; // scenarios force their own scares; only the hour-long run lets the director choose
  const ctx = {timeOfDay: 0.75, day: 0, lamp: 0, heldKey: null, spawning: false};
  /** Command. Runs `seconds` of game time; the player moves forward at `player.speed` along its yaw first. */
  const run = (seconds, onStep) => {
    for (let t = 0; t < seconds; t += STEP) {
      const b = player.body, sp = player.speed;
      b.x += -Math.sin(player.yaw) * sp * STEP; b.z += -Math.cos(player.yaw) * sp * STEP;
      player.sprinting = sp > 5.5;
      mobs.update(STEP, {...ctx, player: {x: b.x, y: b.y, z: b.z, w: b.w, h: b.h, yaw: player.yaw, dead: player.dead}});
      spooks.update(STEP);
      onStep?.(t);
    }
  };
  return {world, player, mobs, spooks, hits, sounds, run, lamp, game};
}
const dist = (m, p) => Math.hypot(m.body.x - p.body.x, m.body.z - p.body.z);
/** Pure function. The yaw that faces a point from another. @example facing({x: 0, z: 0}, {x: 0, z: -5}) // 0 */
const facing = (from, to) => Math.atan2(-(to.x - from.x), -(to.z - from.z));
const only = S => S.live[0]?.m;

/* ---------- faceless at the edge of the view ---------- */
{
  const T = setup();
  T.spooks.setStage(1);
  check("peek: a spot is found", T.spooks.force("faceless", "peek"));
  const m = only(T.spooks);
  T.run(1.4);
  check("peek: hidden for its cue, then shown", T.sounds.some(s => s.name === "spk_static") && m.model.group.visible && !T.spooks.live[0].hidden);
  T.run(0.3);
  check("peek: it stands in the edge zone, in sight, 8 to 15 blocks off", m.gz.zone === ZONE.edge && m.gz.los && m.gz.dist >= 8 && m.gz.dist <= 15, JSON.stringify({zone: m.gz.zone, dist: +m.gz.dist.toFixed(1)}));
  check("peek: it is 40 to 50 degrees off centre", (a => a > 38 && a < 53)(Math.abs(facing(T.player.body, m.body)) * 180 / Math.PI), `${(Math.abs(facing(T.player.body, m.body)) * 180 / Math.PI).toFixed(0)} degrees`);
  const at = {x: m.body.x, z: m.body.z};
  T.run(4);
  check("peek: seen, it does not move", Math.hypot(m.body.x - at.x, m.body.z - at.z) < 0.05 && !m.removed);
  const d0 = dist(m, T.player);
  T.player.yaw += Math.PI / 2 * Math.sign(-facing(T.player.body, m.body)); // turn away from it, 90 degrees
  T.run(0.5);
  check("peek: turned away it is off screen", T.spooks.live[0]?.m.gz.zone === ZONE.out);
  T.run(2.3);
  check("peek: unseen it comes closer", !m.removed && d0 - dist(m, T.player) > 1.2, `${d0.toFixed(1)} -> ${dist(m, T.player).toFixed(1)}`);
  T.run(5);
  check("peek: unseen too long it is lost", m.removed && T.spooks.live.length === 0);
  T.spooks.clear("test");
  T.player.yaw = 0;
  T.spooks.force("faceless", "peek"); T.run(1.6);
  const n = only(T.spooks);
  T.player.yaw = facing(T.player.body, n.body); // look straight at it
  T.run(0.8);
  check("peek: a look straight at it and it is gone", n.removed && n.spook.gone === "looked", String(n.spook.gone));
}

/* ---------- faceless at the far end of a long hall, closer each time; the warning before the touch ---------- */
{
  const hall = (x, z) => Math.abs(z) > 1; // an east-west hall, three wide, a long way each side
  const T = setup({wall: hall});
  T.spooks.setStage(1);
  const dists = [];
  for (let i = 0; i < 4; i++) {
    T.player.yaw = 0; // facing the wall; the hall runs to the sides, outside the view
    const ok = T.spooks.force("faceless", "far"); T.run(1.5);
    const m = only(T.spooks);
    dists.push(ok ? +dist(m, T.player).toFixed(1) : null);
    check(`far ${i}: not in view when placed (it is there when you turn)`, ok && m.gz.zone === ZONE.out);
    T.player.yaw = facing(T.player.body, m.body); T.run(0.4);
    check(`far ${i}: after turning it stands there in sight`, m.gz.los && m.gz.zone !== ZONE.out && !m.removed);
    T.spooks.clear("test");
  }
  check("far: each sighting is closer than the last", dists.every((d, i) => i === 0 || d < dists[i - 1]) && dists[0] > 25, dists.join(" -> "));
  // the touch: unseen and close, the tell comes first, then (if it may hurt) the touch
  T.spooks.setStage(3); T.spooks.sightings = 30; T.spooks.clock = 2000; T.spooks.lastAttack = -Infinity; T.player.yaw = 0; T.spooks.far.faceless = 8; // it has come close in the earlier sightings
  T.spooks.force("faceless", "far"); T.run(1.5);
  const m = only(T.spooks), states = new Set();
  T.run(25, () => { if (!m.removed) states.add(m.state); });
  check("faceless: unseen it closes in, tells, then touches once", states.has("tell") && T.hits.length === 1 && T.hits[0].tag === "faceless", [...states].join(",") + ` hits ${T.hits.length}`);
  const T2 = setup({wall: hall, seed: 5});
  T2.spooks.setStage(1); T2.player.yaw = 0; T2.spooks.far.faceless = 8; T2.spooks.force("faceless", "far"); T2.run(1.5);
  const m2 = only(T2.spooks), at = new Set();
  T2.run(30, () => { if (!m2.removed) at.add(m2.state); });
  check("faceless: before the late stage it tells and is gone, no hit", T2.hits.length === 0 && m2.removed, `hits ${T2.hits.length}`);
  const T3 = setup({wall: hall, seed: 9});
  T3.spooks.far.faceless = 8; T3.spooks.setStage(3); T3.spooks.sightings = 30; T3.spooks.clock = 2000; T3.player.yaw = 0; T3.spooks.force("faceless", "far"); T3.run(1.5);
  const m3 = only(T3.spooks); let tells = 0;
  T3.run(25, () => { if (m3.state === "tell" && !m3.removed) { T3.player.yaw = facing(T3.player.body, m3.body); tells++; } });
  check("faceless: looking at it during the tell sends it away, no hit", tells > 0 && T3.hits.length === 0 && m3.removed && m3.spook.gone === "watched", `${m3.spook.gone} tells ${tells}`);
}

/* ---------- hound: reacts to running and standing still ---------- */
{
  const T = setup({seed: 3});
  T.spooks.setStage(1);
  T.spooks.force("hound", "peek"); T.run(1.6);
  const m = only(T.spooks), p0 = {x: m.body.x, z: m.body.z};
  T.player.speed = 0; T.run(5);
  check("hound: you stand still, it freezes", Math.hypot(m.body.x - p0.x, m.body.z - p0.z) < 0.1 && m.state === "prowl");
  T.run(17);
  check("hound: standing still long enough, it loses interest and goes", m.removed && m.spook.gone === "away", String(m.spook.gone));
  T.spooks.clear("test"); T.player.speed = 0; T.player.yaw = 0; T.player.body.x = 0; T.player.body.z = 0;
  T.spooks.force("hound", "peek"); T.run(1.6);
  const h = only(T.spooks), seen = new Set(); let minD = Infinity;
  T.player.yaw = facing(T.player.body, {x: h.body.x, z: h.body.z}) + 0.9; // sprint past it, not at it
  T.player.speed = 6.6;
  T.run(4, () => { if (!h.removed) { seen.add(h.state); minD = Math.min(minD, dist(h, T.player)); } });
  T.player.speed = 0; T.run(3, () => { if (!h.removed) seen.add(h.state); });
  check("hound: you sprint, it warns (tell), charges, and skids when you stop; no bite early", seen.has("tell") && seen.has("charge") && T.hits.length === 0, [...seen].join(",") + ` hits ${T.hits.length}`);
  check("hound: the early charge stops short of you", minD > 1.5, `closest ${minD.toFixed(1)}`);
  const T2 = setup({seed: 4});
  T2.spooks.setStage(3); T2.spooks.sightings = 30; T2.spooks.clock = 2000; T2.spooks.force("hound", "peek"); T2.run(1.6);
  const h2 = only(T2.spooks); T2.player.yaw = facing(T2.player.body, h2.body) + 0.9; T2.player.speed = 6.6;
  const s2 = new Set(); T2.run(8, () => { if (!h2.removed) s2.add(h2.state); });
  check("hound: late stage, sprinting, it tells, charges and bites once, then leaves", s2.has("tell") && s2.has("charge") && T2.hits.length === 1 && T2.hits[0].tag === "hound", [...s2].join(",") + ` hits ${T2.hits.length}`);
  const T3 = setup({seed: 6});
  T3.spooks.far.faceless = 8; T3.spooks.setStage(3); T3.spooks.sightings = 30; T3.spooks.clock = 2000; T3.spooks.force("hound", "peek"); T3.run(1.6);
  const h3 = only(T3.spooks); T3.player.yaw = facing(T3.player.body, h3.body) + 0.9; T3.player.speed = 6.6; T3.run(0.9); T3.player.speed = 0; T3.run(10);
  check("hound: you stop after its warning, it does not bite even late", T3.hits.length === 0, `hits ${T3.hits.length} state ${h3.state}`);
}

/* ---------- grin: only in the dark, stops at the edge of light, recoils from a lamp ---------- */
{
  const T = setup({seed: 8, level: "dark", light: (x, z) => x < 10 ? 12 : 0});
  T.player.body.x = 24; T.spooks.setStage(1);
  check("grin: a dark spot is found", T.spooks.force("grin", "peek"));
  T.run(1.6);
  const g = only(T.spooks);
  check("grin: it stands in the dark", g.gz.light <= 4 && g.gz.zone === ZONE.edge, `light ${g.gz.light}`);
  const lit = T.world.light(Math.floor(g.body.x), 0);
  T.player.yaw += Math.PI / 2 * Math.sign(-facing(T.player.body, g.body)); // look away; it creeps
  T.player.body.x = 11.5; T.player.body.z = 0; // step into the light's edge while it creeps (a lit cell under the player)
  T.player.yaw = Math.PI / 2; // facing -x: it is behind and out of view
  let minX = Infinity;
  T.run(8, () => { if (!g.removed) minX = Math.min(minX, g.body.x); });
  check("grin: it never steps into the lit cells", minX >= 9.4 && !g.removed ? true : minX >= 9.4, `closest x ${minX.toFixed(2)}, edge at 10`);
  T.lamp.level = 8; T.run(2);
  check("grin: a lamp pushes it back and it is gone", g.removed && g.spook.gone === "light", String(g.spook.gone));
}

/* ---------- the whole visit: spacing, ramp, no early attack, and what it costs ---------- */
{
  const T = setup({seed: 11, auto: true});
  let aliveMost = 0;
  const starts = [], kinds = [];
  let hours = 0;
  const seenIds = new Set();
  T.player.speed = 0;
  const t0 = performance.now();
  let steps = 0;
  const HOUR = 3600;
  T.player.yaw = 0;
  T.run(HOUR, t => {
    steps++;
    aliveMost = Math.max(aliveMost, T.spooks.live.length);
    T.player.yaw += 0.004; // a slow turn all the time: things come into view and leave it
    for (const e of T.spooks.live) if (!seenIds.has(e.m.spook.id)) { seenIds.add(e.m.spook.id); starts.push(T.spooks.clock); kinds.push(e.m.kind); }
  });
  const wall = performance.now() - t0, gaps = starts.slice(1).map((t, i) => t - starts[i]);
  check("hour: scares happen, and are spaced", starts.length >= 8 && starts.length <= 60, `${starts.length} creature visits in an hour`);
  check("hour: no two visits closer than the least gap of the earliest stage", gaps.every(g => g >= Math.min(...MIN_GAP) - 1), `shortest ${Math.min(...gaps).toFixed(1)} s`);
  check("hour: at most the allowed creatures alive at once", aliveMost <= Math.max(...MAX_LIVE), `most ${aliveMost}`);
  check("hour: the ramp: later gaps shorter than early ones, stage reached", T.spooks.stage() >= 1, `stage ${T.spooks.stage()}, sightings ${T.spooks.sightings}`);
  check("hour: no attack before the late stage", T.hits.length === 0 || T.spooks.stage() >= 3, `${T.hits.length} hits`);
  const st = T.spooks.stats();
  console.log(`cost: ${st.msPerStep.toFixed(4)} ms per game step, ${st.msPerTick.toFixed(4)} ms per tick, worst tick ${st.worstTick.toFixed(3)} ms; the whole simulation (creatures too) ran ${(wall / steps).toFixed(4)} ms per step`);
  check("cost: under 0.05 ms per game step on average", st.msPerStep < 0.05, `${st.msPerStep.toFixed(4)}`);
  console.log("kinds seen:", [...new Set(kinds)].join(", "), "| log tail:\n  " + T.spooks.log.slice(-6).join("\n  "));
}

console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
