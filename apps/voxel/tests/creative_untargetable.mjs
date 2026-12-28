// A creative or spectator player is untargetable (src/game/targeting.js): nothing hostile aims at, chases, shoots or spawns for them; a survival player is hunted as before.
//  - the predicate and the creature manager's view of the player;
//  - every hostile creature kind in the contact arena: survival for 8 s (it attacks), then creative for 8 s (no hit, no shot, even when it was just angered),
//    then survival again (it attacks again);
//  - the systems that read the game's player directly: shots, blasts, vehicle crews, raiders and ships, traps, the eruption, the bone chest, outbreaks, scares.
// Run: node tests/creative_untargetable.mjs [kind ...]     (kinds named on the command line limit the arena part)     Exit code 1 when a check fails.
import {isTargetable, isPresent, mobPlayerView} from "../src/game/targeting.js";
import {KINDS} from "../src/game/mobs.js";
import {scenario, Arena} from "./fixtures/contact_arena.mjs";
import {Projectiles, explodeAt} from "../src/game/combat.js";
import {Crew} from "../src/game/vehicles/crew.js";
import {Fleet} from "../src/game/fleet/runtime.js";
import {ShipBrain} from "../src/game/fleet/shipai.js";
import {Icicles} from "../src/game/dungeons/traps/icicles.js";
import {Eruption} from "../src/game/deep/biomes/eruption.js";
import {OssuaryWake} from "../src/game/deep/biomes/ossuary_wake.js";
import {Outbreak} from "../src/game/plague/outbreak.js";
import {Spooks} from "../src/game/liminal/spook.js";
import {ID} from "../src/game/blocks.js";
import {ANCHORAGES} from "../src/game/fleet/place.js";
import {WAKE} from "../src/game/deep/biomes/ossuary_wake.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

const BODY = {x: 0, y: 0, z: 0, w: 0.6, h: 1.8};
const playerIn = (mode, extra = {}) => ({mode, dead: false, yaw: 0, pitch: 0, body: {...BODY}, push() { this.pushed = true; }, ...extra});

/* the predicate and the view */
check("isTargetable: only a living survival player", isTargetable(playerIn("survival")) && !isTargetable(playerIn("creative")) && !isTargetable(playerIn("spectator")) && !isTargetable(playerIn("survival", {dead: true})));
const creativeView = mobPlayerView(playerIn("creative")), spectatorView = mobPlayerView(playerIn("spectator")), survivalView = mobPlayerView(playerIn("survival"));
check("mobPlayerView: hostile code reads dead for creative, spectator and the dead", creativeView.dead && spectatorView.dead && mobPlayerView(playerIn("survival", {dead: true})).dead && !survivalView.dead);
check("mobPlayerView: a creative player still has a body (pets, greetings, keeping out of the body); a spectator does not", isPresent(creativeView) && !isPresent(spectatorView) && isPresent(survivalView));

/* every hostile kind in the arena */
const START = i => [0.5 + i * 0.6, -4.5], NEXT_STEP = 0.02; // where creature i stands at the start (x, z); a little more than one step (1/60 s) of the arena
const PHASE = 8, KEEP = 0.9; // seconds per phase; the share of the kinds that attacked in the first phase that attack again in the third
const CHASE_WINDOW = 3, CHASE_CLOSED = 2, RUNS = 3; // a creature chases when it closes CHASE_CLOSED blocks on the player within CHASE_WINDOW seconds of the switch, in every creature of a run, in most of RUNS runs (wandering gets one close now and then)
const only = process.argv.slice(2);
const allKinds = Object.keys(KINDS).filter(k => !only.length || only.includes(k)), kinds = allKinds.filter(k => KINDS[k].hostile); // every kind is checked for leaks (a llama spits when hit); the hostile ones also for chasing and for attacking in survival
const modeAt = t => (t < PHASE || t >= 2 * PHASE ? "survival" : "creative");
const distOf = (f, player) => Math.hypot(f.body.x - player.x, f.body.z - player.z);

/** Command (runs the arena). One run of a kind: survival, creative with the creatures just angered and put back at the start, survival again. Returns what they did in each phase. */
function run(kind, blind = false, {water = false, dark = false} = {}) {
  const light = Arena.prototype.getLight;
  if (dark) Arena.prototype.getLight = () => ({sky: 0, block: 0}); // creatures that hunt only in the dark
  try { return runIn(kind, blind, water); } finally { Arena.prototype.getLight = light; }
}

/** Command (runs the arena). The body of `run`. */
function runIn(kind, blind, water) {
  let wasMode = "survival", before = [], after = [];
  const r = scenario(kind, {seconds: 3 * PHASE, count: 2, from: START, water, onStep: (t, foes, player) => {
    const mode = modeAt(t + NEXT_STEP); // the view set now is the one the next step reads
    if (mode !== wasMode) {
      wasMode = mode;
      if (mode === "creative") foes.forEach((f, i) => { f.provoked = 60; Object.assign(f.body, {x: START(i)[0], z: START(i)[1], vx: 0, vz: 0}); }); // just angered, and back at the start
    }
    if (Math.abs(t - PHASE) < NEXT_STEP) before = foes.map(f => distOf(f, player));
    if (Math.abs(t - PHASE - CHASE_WINDOW) < NEXT_STEP) after = foes.map(f => distOf(f, player));
    Object.assign(player, mobPlayerView({body: player, yaw: player.yaw, dead: false, mode: blind ? "survival" : mode})); // the game's own conversion; `blind`: the creatures cannot tell (the old behaviour)
  }});
  const events = [...r.hits.map(h => ({...h, what: `hit ${h.tag}`})), ...r.shots.map(s => ({...s, what: `shot ${s.kind}`}))];
  const within = (a, b) => events.filter(e => e.at >= a && e.at < b);
  return {during: within(PHASE, 2 * PHASE), first: within(0, PHASE).length, third: within(2 * PHASE, 3 * PHASE).length, closed: before.length > 0 && before.every((d, i) => d - after[i] >= CHASE_CLOSED)};
}

const VARIANTS = [{}, {dark: true}, {water: true}, {water: true, dark: true}]; // the arena as it is, then dark and wet for the creatures that hunt only there
const leaks = [], chasers = [], attackers = [], resumed = [], inert = [];
for (const kind of allKinds) {
  let runs = Array.from({length: RUNS}, () => run(kind));
  for (const variant of VARIANTS.slice(1)) if (!runs.some(r => r.first) && !KINDS[kind].friend) runs = Array.from({length: RUNS}, () => run(kind, false, variant)); // not attacking yet: look for the place it does
  for (const r of runs) if (r.during.length) leaks.push(`${kind}: ${r.during.length} (${r.during[0].what} at ${r.during[0].at.toFixed(1)} s)`);
  if (!KINDS[kind].hostile) continue;
  if (runs.filter(r => r.closed).length > RUNS / 2) chasers.push(kind);
  if (runs.some(r => r.first)) { attackers.push(kind); if (runs.some(r => r.third)) resumed.push(kind); } else inert.push(kind);
}
check(`${allKinds.length} kinds, ${RUNS} runs each: no hit and no shot while the player is creative, even when just angered`, leaks.length === 0, leaks.join("; "));
check("no creature closes in on a creative player", chasers.length === 0, chasers.join(", "));
check("survival is unchanged: a good share of the kinds attack in the arena", only.length > 0 || attackers.length >= kinds.length / 2, `${attackers.length} of ${kinds.length} attack in the first phase`);
check(`back to survival: ${Math.round(KEEP * 100)} in 100 of the attackers attack again`, resumed.length >= KEEP * attackers.length, `${resumed.length} of ${attackers.length}; did not: ${attackers.filter(k => !resumed.includes(k)).join(", ")}`);
console.log(`info: no attack in the arena in survival (they need water, darkness, a zone or another trigger): ${inert.join(", ")}`);

/* friendly creatures are not affected: a villager greets a creative player (the creative player is there, only not a target), not a spectator */
const greets = mode => {
  let greeted = false;
  scenario("gnome", {seconds: 3, from: () => [0.5, -3], onStep: (t, foes, player) => {
    Object.assign(player, mobPlayerView({body: player, yaw: player.yaw, dead: false, mode}));
    if (t > 0.5 && foes.some(f => f.state === "greet")) greeted = true; // the view set here is read from the next step on: skip the first ones
  }});
  return greeted;
};
check("a gnome greets a survival player and a creative player, not a spectator", greets("survival") && greets("creative") && !greets("spectator"));

/* negative control: the arena part must be able to fail. A creative player the creatures cannot tell from a survival one (the old behaviour) is hunted. */
const blind = run("zombie", true);
check("control: a zombie hits and closes in on a creative player it takes for a survival one", blind.during.length > 0 && blind.closed, `${blind.during.length} hits, closed ${blind.closed}`);

/* the systems that read the game's player directly: each is run with a survival and a creative player (a fake game with just what the code touches) */
const survival = () => playerIn("survival"), creative = () => playerIn("creative");
const both = (name, ask, expectSurvival, expectCreative = !expectSurvival) => {
  const s = ask(survival()), c = ask(creative());
  check(name, s === expectSurvival && c === expectCreative, `survival ${s}, creative ${c}`);
};

both("a hostile shot flies through a creative player (combat.js hitsPlayer)", p => Projectiles.prototype.hitsPlayer.call({game: {player: p}}, [0, 0.9, -1], [0, 0, 1], 2), true, false);

const blast = p => {
  const log = {hurt: 0}, game = {player: p, flash: 0, shakeView() {}, particles: {burst() {}}, sound() {}, net: null, world: {getBlock: () => 0}, mobs: {near: () => []}, sim: {set() {}}, damageMob() {}, hurtPlayer: () => { log.hurt++; }};
  p.body.x = 1; explodeAt(game, 0, 0.9, 0, 3, {owner: "mob"});
  return log.hurt > 0 && p.pushed === true;
};
both("a blast hurts and throws a survival player and does neither to a creative one (combat.js explodeAt)", blast, true, false);

const crewSees = p => {
  const crew = new Crew(), c = {centre: [0, 0, 0], spec: {height: 2}, kind: "tank", hitClock: -Infinity, keys: {}, yaw: 0, speed: 0};
  p.body.x = 30;
  crew.think(0.1, c, {player: p, world: {getBlock: () => 0, raycast: () => null}, playTime: 0});
  return c.occupied === true && crew.alert > 0;
};
both("an enemy vehicle crew wakes for a survival player and stays down for a creative one (vehicles/crew.js)", crewSees, true, false);

const [anchorage] = ANCHORAGES;
const fleetOf = (p, extra = {}) => ({planes: () => [], ships: () => [], g: {player: p, assemblies: {remove() {}, helm: null}, say() {}, ...extra.g}, raids: true, raidClock: 0, navalClock: 0, ...extra});
both("raiders are launched at a survival player near an anchorage and not at a creative one (fleet/runtime.js manageRaiders)", p => {
  Object.assign(p.body, {x: anchorage.x, y: 120, z: anchorage.z});
  let launched = 0; Fleet.prototype.manageRaiders.call(fleetOf(p, {launchRaiders: () => { launched++; }}));
  return launched > 0;
}, true, false);
both("enemy ships are sent at a survival player near an anchorage and not at a creative one (fleet/runtime.js manageNaval)", p => {
  Object.assign(p.body, {x: anchorage.x, y: 120, z: anchorage.z});
  let looked = 0; Fleet.prototype.manageNaval.call(fleetOf(p, {findWater: () => { looked++; return null; }}));
  return looked > 0;
}, true, false);

const flown = {controller: {team: "player", type: "fighter"}, pos: [10, 50, 0]};
both("raiders hunt the plane a survival pilot flies and not the one a creative pilot flies (fleet/runtime.js nearestFoe)", p => Fleet.prototype.nearestFoe.call({planes: () => [flown], piloted: flown, g: {player: p}}, [0, 50, 0], "enemy", 500, 0) !== null, true, false);
both("a raider strafes a survival player on foot and not a creative one (fleet/runtime.js nearestFoe)", p => Fleet.prototype.nearestFoe.call({planes: () => [], piloted: null, g: {player: p}}, [0, 50, 0], "enemy", 500, 200) !== null, true, false);

const gunboat = {pos: [0, 0, 0], controller: {team: "enemy", type: "gunboat"}}, mine = {pos: [100, 0, 0], controller: {team: "player", type: "gunboat"}};
both("an enemy ship shells a survival captain and not a creative one (fleet/shipai.js foeShip)", p => ShipBrain.prototype.foeShip.call({}, gunboat, gunboat.controller, {player: p, fleet: {ships: () => [gunboat, mine], sailed: mine, piloted: null}}) !== null, true, false);
both("an enemy ship shells a survival player on foot and not a creative one (fleet/shipai.js foeShip)", p => { Object.assign(p.body, {x: 100}); return ShipBrain.prototype.foeShip.call({}, gunboat, gunboat.controller, {player: p, fleet: {ships: () => [gunboat], sailed: null, piloted: null}}) !== null; }, true, false);

both("an icicle falls on a survival player and shatters past a creative one (dungeons/traps/icicles.js)", p => {
  let hurt = 0; p.body.y = 0;
  Icicles.prototype.hit.call({g: {player: p, hurtPlayer: () => { hurt++; }}, shatter() {}}, {x: 0, z: 0, fy: 1}, 3);
  return hurt > 0;
}, true, false);

both("the eruption aims its bombs round a survival player and not a creative one (deep/biomes/eruption.js)", p => {
  const eruption = {bombs: [], groundAt: () => 5, g: {player: p, world: {terrain: {seed: 1}}, sound() {}, shakeView() {}}};
  Eruption.prototype.launch.call(eruption, 0, {x: 0, y: 0, z: 0}, {x: 0, y: 0, z: 0}, 0, 0);
  return eruption.bombs.length > 0;
}, true, false);

both("the bones wake for a survival player who takes from the hoard chest and not for a creative one (deep/biomes/ossuary_wake.js)", p => {
  const g = {player: p, world: {getBlock: () => ID.hoard_chest}, sound() {}, shakeView() {}, say() {}, particles: {burst() {}}}, wake = new OssuaryWake(g, () => ({biome: {id: WAKE.biome}}));
  wake.take({x: 0, y: 0, z: 0});
  return wake.woken.size > 0;
}, true, false);

check("an outbreak does not look for a village round a creative player (plague/outbreak.js)", (() => {
  let reads = 0;
  Outbreak.prototype.look.call({g: {player: creative(), get world() { reads++; return {terrain: {}}; }, sundries: {days: 1}}});
  return reads === 0;
})());

both("the Backrooms scare director reads a survival player as someone to scare and a creative one as nobody (liminal/spook.js)", p => {
  const g = {player: {...p, eye: [0, 1.6, 0], pitch: 0}, renderer: {camera: {fov: 70, aspect: 1.7}}, mobs: {ctx: null}, interact: {lampLevel: () => 0}, world: {getLight: () => ({block: 0})}};
  return !Spooks.prototype.snapshot.call({g}).dead;
}, true, false);

if (failed) { console.log(`${failed} checks FAILED`); process.exit(1); }
console.log("all creative untargetable checks passed");
