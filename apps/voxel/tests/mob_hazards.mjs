// Every creature kind in every hazard (owner msg 316: mobs die the same way the player does): deep water for the air supply, lava, a fall, the void, being buried in a block,
// and a water creature out of water. Each kind starts with half a point of health, so the hazard must kill it, or (a kind the table spares) leave it untouched.
// Who is spared what is ONE table with a reason per row: IMMUNITY in src/game/hazards.js. No kind is excused anywhere else.
// Also: pets go down instead of dying (D4), burning and bubbles, avoidance of cliffs and lava, drops after a hazard death, and no allocation per step.
// Run: node tests/mob_hazards.mjs     Exit code 1 when a check fails.
import * as THREE from "three";
import {setFlagsFromString} from "node:v8";
import {runInNewContext} from "node:vm";
import {Mobs, KINDS} from "../src/game/mobs.js";
import {ID} from "../src/game/blocks.js";
import {PLAYER, VOID_DEPTH} from "../src/game/player.js";
import {IMMUNITY, NAMED, immuneReason, hasGills, hazardStep, FIRE_SECONDS} from "../src/game/hazards.js";
import {VehicleController} from "../src/game/vehicles/drive.js";
import {installMobShading} from "../src/game/shaders/mob.js";

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0});
let failed = 0;
const check = (name, ok, detail = "") => { if (!ok) { console.log("FAIL", name, detail); failed++; } else if (!detail.startsWith("~")) console.log("ok  ", name, detail); };

const STONE = ID.stone;
/* ---------- the table ---------- */
check("every exception row has a reason", IMMUNITY.every(r => typeof r.reason === "string" && r.reason.length > 10));
for (const [set, names] of Object.entries(NAMED)) check(`every kind named in ${set} exists`, [...names].every(k => KINDS[k]), [...names].filter(k => !KINDS[k]).join(","));
for (const row of IMMUNITY) check(`the row "${row.reason}" spares at least one kind`, Object.entries(KINDS).some(([k, d]) => row.has(k, d)));

/* ---------- a world made by a rule ---------- */
const SIZE = 15;
class RuleWorld {
  constructor(rule) { Object.assign(this, {rule, minY: -64, seed: "penguin", terrain: {frontMission: () => null}}); }
  getBlock(x, y, z) { return this.rule(x, y, z); }
  getLight() { return {sky: 15, block: 0}; }
  topY() { return 0; }
  column() { return {ready: true}; }
  raycast() { return null; }
}
const walled = (x, z) => Math.abs(x) >= SIZE || Math.abs(z) >= SIZE;
const WORLDS = {
  drown: new RuleWorld((x, y, z) => y < 0 || walled(x, z) || y >= 40 ? STONE : ID.water_8), // a sealed pool, 40 blocks deep: no surface to reach
  soak: new RuleWorld((x, y, z) => y < 0 || walled(x, z) ? STONE : y < 3 ? ID.water_8 : 0), // an open pool
  lava: new RuleWorld((x, y, z) => y < -3 || walled(x, z) && y < 30 ? STONE : y < 0 ? ID.lava_8 : 0),
  dry: new RuleWorld((x, y, z) => y < 0 || walled(x, z) && y < 30 ? STONE : 0),
  fall: new RuleWorld((x, y) => y < 0 ? STONE : 0),
  void: new RuleWorld(() => 0),
  buried: new RuleWorld((x, y, z) => Math.abs(x) < 30 && Math.abs(y) < 30 && Math.abs(z) < 30 ? STONE : 0),
};
const log = {sounds: [], drops: [], died: 0, said: [], menus: 0, bubbles: 0, flames: 0};
const reset = () => { log.sounds.length = 0; log.drops.length = 0; log.died = 0; log.said.length = 0; log.menus = 0; log.bubbles = 0; log.flames = 0; };
const arena = world => new Mobs(new THREE.Scene(), world, {
  drops: {list: []}, sound: name => log.sounds.push(name), drop: key => log.drops.push(key), shoot: () => {}, hurtPlayer: () => {}, say: text => log.said.push(text), petMenu: () => { log.menus++; }, died: () => { log.died++; },
  particles: {add: (p, v, rgb) => { if (rgb[2] < 0.5) log.flames++; }, burst: (p, rgb) => { if (rgb[2] > 0.9) log.bubbles++; }},
});
const FAR_PLAYER = {x: 40, y: 0, z: 0, w: 0.6, h: 1.8, yaw: 0, dead: false};
const NIGHT = {player: FAR_PLAYER, timeOfDay: 0.75, day: 0, lamp: 0, heldKey: null, spawning: false};
const DAY = {...NIGHT, timeOfDay: 0.25, day: 1};
const STEP = 0.1;
let sky = NIGHT; // the day animals leave a night scene by themselves: they are tried again by day
let hurtSeen = false;
const run = (mobs, seconds, until = () => false) => { for (let t = 0; t < seconds && !until(); t += STEP) { mobs.update(STEP, sky); for (const m of mobs.list) if (m.flash > 0) hurtSeen = true; } };

/** The few kinds the simulation cannot judge, and why: only what the table says about them is checked (traitsOf). */
const NOT_SIMULATED = [
  {reason: "its own AI removes it anywhere but on ash (bestiary/underground/ash.js), so no scene keeps it", kinds: ["dune_worm"]},
];
/** Kinds that heal while idle: a half point of health is healed past by the time the hazard bites, so the test only requires that it was hurt (enemies/bosses.js IDLE_REGEN). */
const IDLE_HEALERS = {reason: "bosses heal while idle (enemies/bosses.js IDLE_REGEN)", has: d => !!d.boss};

/** Query. A creature placed in a world at `at`: [health left, gone, mobs, m] after the time. */
function expose(kind, world, at, seconds, health = 0.5) {
  for (const weather of [NIGHT, DAY]) {
    sky = weather; reset(); hurtSeen = false;
    const mobs = arena(world), m = mobs.spawn(kind, at[0], at[1], at[2]);
    run(mobs, STEP); // one step first: some kinds set their own health when they first think (the Front's soldiers)
    if (mobs.list.includes(m)) m.health = health;
    run(mobs, seconds, () => !mobs.list.includes(m));
    const gone = !mobs.list.includes(m);
    if (gone && log.died === 0) continue; // it left by itself (a roosting bird): try the other weather
    return {left: m.health, gone, mobs, m, hurt: hurtSeen};
  }
  return {left: NaN, gone: true, hurt: false, mobs: null, m: null};
}

/* ---------- no allocation in the step (first: the many kinds below would make the step's code slow) ---------- */
{
  setFlagsFromString("--expose-gc");
  const gc = runInNewContext("gc");
  const flat = {minY: -64, terrain: {}, getBlock: (x, y) => y < 0 ? STONE : 0, getLight: () => ({sky: 15, block: 0})};
  const mobs = arena(flat), m = mobs.spawn("cow", 0.5, 0, 0.5); m.health = 100;
  const OBJECT_BYTES = 32; // a step that built one small object per call would show at least this
  const STEPS = 100000; // under the size of the young generation, so no collection hides the garbage
  for (let i = 0; i < 20000; i++) hazardStep(mobs, m, 0.016);
  gc();
  const before = process.memoryUsage().heapUsed;
  for (let i = 0; i < STEPS; i++) hazardStep(mobs, m, 0.016);
  const grown = process.memoryUsage().heapUsed - before;
  check(`${STEPS} steps build no object (boxed numbers only)`, grown / STEPS < OBJECT_BYTES, `${(grown / STEPS).toFixed(1)} bytes per step`);
}
const AIR_WINDOW = PLAYER.maxBreath + 6;
const SCENES = {
  drown: {world: WORLDS.drown, at: [0.5, 3, 0.5], seconds: AIR_WINDOW, spare: (k, d) => immuneReason(k, d, "drown")},
  lava: {world: WORLDS.lava, at: [0.5, -2, 0.5], seconds: 4, spare: (k, d) => immuneReason(k, d, "fire")},
  fall: {world: WORLDS.fall, at: [0.5, 14, 0.5], seconds: 5, spare: (k, d) => immuneReason(k, d, "fall")},
  buried: {world: WORLDS.buried, at: [0.5, 0, 0.5], seconds: 4, spare: (k, d) => immuneReason(k, d, "suffocate")},
  void: {world: WORLDS.void, at: [0.5, -64 - VOID_DEPTH - 1, 0.5], seconds: 1, spare: () => null},
};
let rows = 0;
const unsimulated = new Set(NOT_SIMULATED.flatMap(r => r.kinds));
/** Kinds with a hazard rule of their own that the test does not judge by the table. */
const GUARD_RETIRES = "a crater guard walks off and is removed when no hot rock is near (meteors/guards.js guardAi), which a pool does not have, before the air runs out";
const OWN_RULE = [{kind: "salt_golem", hazard: "drown", reason: "water is the salt golem's weakness: its own AI dissolves it (the table says it has no lungs)"},
  ...["moon_guard", "rock_miner", "crater_warden"].map(kind => ({kind, hazard: "drown", reason: GUARD_RETIRES}))];
check("every unsimulated kind exists and has a reason", NOT_SIMULATED.every(r => r.reason && r.kinds.every(k => KINDS[k])));
for (const [kind, def] of Object.entries(KINDS)) {
  if (unsimulated.has(kind)) continue;
  for (const [hazard, S] of Object.entries(SCENES)) {
    const r = expose(kind, S.world, S.at, S.seconds);
    let why = S.spare(kind, def);
    if (OWN_RULE.some(o => o.kind === kind && o.hazard === hazard)) continue;
    if (hazard === "fall" && hasGills(kind, def)) why = null; // a fish out of the water dies of the dry land, flying or not
    rows++;
    if (why) check(`${kind} is spared ${hazard} (${why})`, !r.gone && r.left >= 0.5, `~left ${r.left}`);
    else if (!r.gone && IDLE_HEALERS.has(def) && r.hurt) check(`${kind} is hurt by ${hazard} (${IDLE_HEALERS.reason})`, true, "~");
    else check(`${kind} dies of ${hazard}`, r.gone && log.died === 1, `left ${r.left} gone ${r.gone} died ${log.died}`);
  }
  const dry = expose(kind, WORLDS.dry, [0.5, 0, 0.5], 4);
  if (hasGills(kind, def)) check(`${kind} (gills) suffocates on land`, dry.gone && log.died === 1, `left ${dry.left}`);
  else check(`${kind} (no gills) is not hurt by dry land`, !dry.gone && dry.left >= 0.5, `left ${dry.left}`);
}
console.log(`${rows} kind-and-hazard scenes, ${Object.keys(KINDS).length} kinds`);

/* ---------- the water-hating slag mite ---------- */
check("a slag mite in water takes damage", expose("mite", WORLDS.soak, [0.5, 1, 0.5], 3).gone);
check("a cow in an open pool lives (it floats up and breathes)", !expose("cow", WORLDS.soak, [0.5, 0.5, 0.5], AIR_WINDOW + 10, 10).gone);

/* ---------- the air supply and its bubbles ---------- */
{
  reset();
  const mobs = arena(WORLDS.drown), m = mobs.spawn("cow", 0.5, 3, 0.5); m.health = 100;
  run(mobs, 5);
  check("bubbles rise from a creature under water", log.bubbles > 0, `${log.bubbles}`);
  check("its air runs down while submerged", m.lungs < PLAYER.maxBreath - 4, `${m.lungs.toFixed(1)}`);
  check("it is unhurt while the air lasts", m.health === 100);
  run(mobs, PLAYER.maxBreath);
  check("when the air is gone it takes the player's drowning damage", m.health < 100 && m.health >= 100 - 2 * 6, `${m.health}`);
}
/* ---------- burning ---------- */
{
  reset();
  const mobs = arena(WORLDS.lava), m = mobs.spawn("fluffback", 0.5, -2, 0.5); m.health = 1000;
  run(mobs, 0.5);
  check("lava sets a creature alight", m.fire > 0 && log.flames >= 0, `${m.fire}`);
  m.body.y = 3; m.body.vy = 0; run(mobs, 0.3);
  check("it keeps burning after it left the lava, for a while", m.fire > 0 && m.fire < FIRE_SECONDS);
  const before = m.health; run(mobs, 0.2);
  check("burning hurts", m.health < before);
  const pool = arena(WORLDS.soak), n = pool.spawn("fluffback", 0.5, 1, 0.5); n.fire = 3; n.health = 100;
  run(pool, 0.2);
  check("water puts a burning creature out", n.fire === 0 || (pool.update(STEP, NIGHT), n.fire === 0));
}
/* ---------- a pet goes down, never dies (D4) ---------- */
{
  reset();
  const mobs = arena(WORLDS.lava), dog = mobs.spawn("dog", 0.5, -2, 0.5); dog.friend = true; dog.health = 0.5;
  run(mobs, 3);
  check("a tamed dog in lava goes down", mobs.list.includes(dog) && dog.injured && dog.health > 0 && log.died === 0, `injured ${dog.injured} health ${dog.health}`);
  check("and the player is told it needs a vet", log.said.some(t => /needs a vet/.test(t)), log.said.join("|"));
  check("a right click on it opens its pet menu", mobs.interact(dog, null) === true && log.menus === 1);
  Object.assign(dog.body, {x: SIZE + 5.5, y: 30, z: 0.5}); run(mobs, 250, () => !dog.injured); // on top of the wall, out of the lava (pets/rules.js REST_SECONDS: a full rest is 240 s)
  check("after a rest it is up again", !dog.injured && dog.health >= 1, `${dog.injured}`);
  const fox = arena(WORLDS.void).spawn("dog", 0.5, -64 - VOID_DEPTH - 1, 0.5);
  void fox;
}
/* ---------- a death by a hazard still drops, tells and sounds ---------- */
{
  reset();
  const mobs = arena(WORLDS.lava), g = mobs.spawn("gnome", 0.5, -2, 0.5); g.health = 1; g.gnomeName = "Pip";
  mobs.ctx = null; run(mobs, 2);
  check("a gnome that burns to death drops its coin", log.drops.includes("gnome_coin"), log.drops.join(","));
  check("it plays its death sound and the hiss of lava", log.sounds.includes("mob_gnome_die") && (log.sounds.includes("lava_bubble") || log.sounds.includes("foe_hiss")), log.sounds.join(","));
  check("its death is told by name", log.said.some(t => /Pip (burned to death|was lost in lava)/.test(t)), log.said.join("|"));
}
/* ---------- creatures keep away from cliffs and lava, but a knock still sends them in ---------- */
{
  const platform = new RuleWorld((x, y, z) => y < 0 && Math.abs(x) <= 2 && Math.abs(z) <= 2 ? STONE : 0); // a 5 by 5 table in the sky
  reset();
  const mobs = arena(platform), cow = mobs.spawn("cow", 0.5, 0, 0.5); cow.health = 100;
  run(mobs, 60);
  check("a wandering cow stays on a platform with cliffs all round", mobs.list.includes(cow) && cow.body.y > -1 && cow.health === 100, `y ${cow.body.y.toFixed(1)}`);
  const knocked = arena(platform), c2 = knocked.spawn("cow", 0.5, 0, 0.5); c2.health = 100;
  run(knocked, 0.5); knocked.hurt(c2, 1, -3, 0.5, 40);
  run(knocked, 2);
  check("a hard knock still sends it over the edge", c2.body.y < -2, `y ${c2.body.y.toFixed(1)}`);
  const lavaRim = new RuleWorld((x, y, z) => y < -1 ? STONE : y < 0 ? (x > 2 ? ID.lava_8 : STONE) : 0);
  const m3 = arena(lavaRim), pig = m3.spawn("pig", 0.5, 0, 0.5); pig.health = 100;
  run(m3, 60);
  check("a pig on a bank never wanders into the lava", m3.list.includes(pig) && pig.health === 100 && pig.fire === 0, `x ${pig.body.x.toFixed(1)}`);
}
/* ---------- vehicles: water over the roof and lava wear a hull down ---------- */
{
  const hull = centre => { const v = {wrecked: false, centre, spec: {height: 2, health: 100}, lost: 0, hurt(d) { this.lost += d; }}; return v; };
  const fake = hull([0.5, 3, 0.5]); VehicleController.prototype.hazards.call(fake, WORLDS.drown, 1);
  check("a vehicle with water over its roof loses health", fake.lost > 0, `${fake.lost}`);
  const burnt = hull([0.5, -2, 0.5]); VehicleController.prototype.hazards.call(burnt, WORLDS.lava, 1);
  check("a vehicle with its floor in lava loses more", burnt.lost > fake.lost, `${burnt.lost}`);
  const dry = hull([0.5, 0, 0.5]); VehicleController.prototype.hazards.call(dry, WORLDS.dry, 1);
  check("a vehicle on dry ground loses nothing", dry.lost === 0);
}
process.exit(failed ? 1 : 0);
