// The crater guards (src/game/meteors/guards.js), checked without a browser (owner R81: little Moon Men that guard the meteor crater):
//  1. the plan: a crater with no rock has no guards; the same impact always has the same guards; the shares per storm; the Warden always brings two Moon Guards
//  2. the kinds: hostile, never one-shot, heat proof, drops that lead somewhere (R44), registered in the world profile, Field Guide lines
//  3. an impact spawns the guards (fake game); online, only the player who owns the column spawns them
//  4. behaviour in a real creature manager: they stand guard (warn, no blow) outside the claim, strike inside it after a tell and a rest, ignore creative players,
//     chase a player who hit them but give up beyond the leash, and are released (walk off, removed) when the rock cools
// Run: node tests/meteorguards.mjs     (exit code 1 on a failure; MG_PRINT=1 prints the numbers)
import * as THREE from "three";
import {STORM_ONE_IN, DURATION_S, INTERVAL_S, stormOf, impactsBetween} from "../src/game/meteors/storm.js";
import {MeteorStorms} from "../src/game/meteors/runtime.js";
import {GUARDS, GROUP_BREATH_S, PLAN_CHANCE, HOT_REACH, FIRST_CHECK_S, CHECK_S, RETIRE_S, guardPlan, hotNear, scaledParts} from "../src/game/meteors/guards.js";
import {hotBlocks, trackHot, forgetHot} from "../src/game/meteors/heat.js";
import {Mobs, KINDS} from "../src/game/mobs.js";
import {ID} from "../src/game/blocks.js";
import {ITEM} from "../src/game/items.js";
import {allows} from "../src/game/universe/profiles.js";
import {installMobShading} from "../src/game/shaders/mob.js";
import {ELSEWHERE} from "../src/game/enemies/audit.js";

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0});
let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };
const DAY = 720, KINDS_OF_GUARD = ["moon_guard", "rock_miner", "crater_warden"], PLAYER_HEALTH = 20;
const print = (...a) => { if (process.env.MG_PRINT) console.log("    ", ...a); };

/* ---------- 1. the plan ---------- */
const storms = [];
for (let d = 0; storms.length < 40 && d < 4000; d++) { const s = stormOf(0, 0, d, DAY); if (s) storms.push(s); }
const sites = storms.flatMap(s => impactsBetween(s, s.start - 1, s.end + 5).filter(i => i.chunks > 0));
const plans = sites.map(guardPlan), count = kind => plans.filter(p => p.some(g => g.kind === kind)).length;
check("a crater that left no rock has no guards", guardPlan({x: 5, z: 5, k: 1, chunks: 0}).length === 0);
check("the plan of an impact is always the same", sites.every((i, n) => JSON.stringify(guardPlan(i)) === JSON.stringify(plans[n])));
const guarded = plans.filter(p => p.length).length / sites.length, planned = PLAN_CHANCE.warden + PLAN_CHANCE.miners + PLAN_CHANCE.guards;
check("about a quarter of the hot craters are guarded", Math.abs(guarded - planned) < 0.06, `${(guarded * 100).toFixed(1)}% of ${sites.length} sites (plan ${planned * 100}%)`);
check("wardens are rare, moon guards the most common", count("crater_warden") > 0 && count("crater_warden") < count("rock_miner") && count("rock_miner") < count("moon_guard"), `warden ${count("crater_warden")}, miners ${count("rock_miner")}, guards ${count("moon_guard")}`);
check("a warden always comes with two moon guards; miners come in twos and threes; moon guards in ones and twos",
  plans.every(p => !p.some(g => g.kind === "crater_warden") || (p.length === 2 && p[1].kind === "moon_guard" && p[1].n === 2)) && plans.flat().filter(g => g.kind === "rock_miner").every(g => g.n === 2 || g.n === 3) && plans.flat().filter(g => g.kind === "moon_guard" && g.n !== 2 || false).every(g => g.n === 1));
const mobsPer = plans.flat().reduce((s, g) => s + g.n, 0) / storms.length;
print(`per storm: ${(sites.length / storms.length).toFixed(1)} hot craters, ${(plans.filter(p => p.length).length / storms.length).toFixed(1)} guarded, ${mobsPer.toFixed(1)} guards (${KINDS_OF_GUARD.map(k => `${k} ${(plans.flat().filter(g => g.kind === k).reduce((s, g) => s + g.n, 0) / storms.length).toFixed(1)}`).join(", ")})`);
check("the 'storms per ten nights' and impact count are what the plan assumed", STORM_ONE_IN === 10 && DURATION_S / INTERVAL_S === 120);
check("scaledParts scales sizes, pivots and offsets", JSON.stringify(scaledParts([{name: "a", size: [1, 2, 1], pivot: [0, 1, 0], offset: [0, -1, 0]}], 2)[0]) === JSON.stringify({name: "a", size: [2, 4, 2], pivot: [0, 2, 0], offset: [0, -2, 0]}));

/* ---------- 2. the kinds ---------- */
check("all three are hostile and heat proof (the hot rock and the fires of the impact do not hurt them)", KINDS_OF_GUARD.every(k => KINDS[k].hostile && KINDS[k].fireproof));
check("the strongest blow is 4 points: a fifth of the player's health, so nothing is a one-shot", Math.max(...Object.values(GUARDS).map(t => t.damage)) === 4 && 4 * 5 <= PLAYER_HEALTH);
check("every blow has a tell and a rest, bigger blows wait longer", Object.values(GUARDS).every(t => t.tell >= 0.5 && t.rest > t.tell) && GUARDS.crater_warden.tell > GUARDS.rock_miner.tell && GUARDS.rock_miner.tell > GUARDS.moon_guard.tell);
check("drops lead somewhere (R44): ore (kiln, ingot, Asteroid armour and laser), the warden also ingots", KINDS_OF_GUARD.every(k => KINDS[k].drops.some(d => d[0] === "mt_ore" && ITEM.mt_ore !== undefined)) && KINDS.crater_warden.drops.some(d => d[0] === "mt_ingot" && ITEM.mt_ingot !== undefined) && KINDS.moon_guard.drops.every(d => ITEM[d[0]] !== undefined));
check("they are in the home world profile and not on the Moon (it has its own Moon Men)", KINDS_OF_GUARD.every(k => allows("home", `creature:${k}`) && !allows("moon", `creature:${k}`)));
check("each has a Field Guide place (no spawn row: only craters)", KINDS_OF_GUARD.every(k => ELSEWHERE[k]?.file === "meteors/guards.js") && KINDS_OF_GUARD.every(k => KINDS[k].note.length > 40));
check("the warden is big, the others small", KINDS.crater_warden.size[1] > 1.9 && KINDS.moon_guard.size[1] < 1.2 && KINDS.rock_miner.size[1] < 1.2);

/* ---------- 3. an impact spawns them ---------- */
const GROUND = 40;
function fakeGame({owns = true} = {}) {
  const cells = new Map(), key = (x, y, z) => `${x},${y},${z}`, log = {spawns: [], sets: 0};
  const g = {
    log, cells, timeOfDay: 0.5, sundries: {days: 0}, space: {inSpace: false},
    net: {active: false, dayLength: DAY, owns: () => owns}, player: {body: {x: 0, y: GROUND + 1, z: 0}, yaw: 0},
    world: {terrain: {}, topY: () => GROUND, getBlock: (x, y, z) => cells.get(key(x, y, z)) ?? (y <= GROUND ? ID.stone : 0), id: "home"},
    say: () => {}, chat: {post: () => {}}, sound: () => {}, particles: {add: () => {}}, explode: () => {}, weather: {fires: {ignite: () => true}},
    sim: {set: (x, y, z, id) => { cells.set(key(x, y, z), id); log.sets++; if (id === ID.mt_hot) trackHot(x, y, z); }},
    mobs: {mayLive: () => true, list: [], spawn: (kind, x, y, z, extra) => { const m = {kind, body: {x, y, z}, state: "idle", timer: 0, ...extra}; g.mobs.list.push(m); log.spawns.push(m); return m; }},
  };
  return g;
}
const guardedSite = sites.find(i => guardPlan(i).some(p => p.kind === "crater_warden")), plainSite = sites.find(i => guardPlan(i).length === 0), minerSite = sites.find(i => guardPlan(i).some(p => p.kind === "rock_miner"));
{
  forgetHot();
  const g = fakeGame(), ms = new MeteorStorms(g);
  ms.land(guardedSite, GROUND);
  const kinds = g.log.spawns.map(m => m.kind).sort().join();
  check("a warden site spawns the warden and two moon guards", kinds === "crater_warden,moon_guard,moon_guard", kinds);
  check("they stand within a few blocks of the crater, on its floor, crouched in the rock (emerge) with the crater as their post",
    g.log.spawns.every(m => Math.hypot(m.body.x - guardedSite.x - 0.5, m.body.z - guardedSite.z - 0.5) < 4 && m.body.y === GROUND + 1 && m.state === "emerge" && m.home[0] === guardedSite.x + 0.5 && m.home[1] === guardedSite.z + 0.5));
  const g2 = fakeGame(), ms2 = new MeteorStorms(g2);
  ms2.land(minerSite, GROUND);
  check("a miner site spawns two or three miners", g2.log.spawns.length >= 2 && g2.log.spawns.length <= 3 && g2.log.spawns.every(m => m.kind === "rock_miner"), `${g2.log.spawns.length}`);
  const g3 = fakeGame(), ms3 = new MeteorStorms(g3);
  ms3.land(plainSite, GROUND);
  check("a plain site spawns nobody", g3.log.spawns.length === 0);
  const g4 = fakeGame({owns: false}), ms4 = new MeteorStorms(g4);
  ms4.land(guardedSite, GROUND);
  check("online, a player who does not own the column spawns nobody (the owner does, like the chunks)", g4.log.spawns.length === 0);
  const g5 = fakeGame(); g5.mobs.mayLive = () => false;
  new MeteorStorms(g5).land(guardedSite, GROUND);
  check("a world that does not let the kinds live gets none", g5.log.spawns.length === 0);
}

/* ---------- 4. behaviour in a real creature manager ---------- */
class RockWorld {
  constructor() { Object.assign(this, {minY: -64, seed: 1}); this.rock = new Map(); }
  getBlock(x, y, z) { return this.rock.get(`${x},${y},${z}`) ?? (y < 0 ? ID.stone : 0); }
  getLight() { return {sky: 0, block: 0}; }
  raycast() { return null; }
  heat(x, y, z) { this.rock.set(`${x},${y},${z}`, ID.mt_hot); trackHot(x, y, z); }
  cool(x, y, z) { this.rock.set(`${x},${y},${z}`, ID.mt_asteroid); } // the cooled block; the Map of hot cells is left as it is (heat.js forgets it later)
}
const arena = () => {
  forgetHot();
  const world = new RockWorld(), log = {hits: []};
  world.heat(0, 0, 0);
  const t = {now: 0};
  const mobs = new Mobs(new THREE.Scene(), world, {sound: () => {}, drop: () => {}, particles: {add: () => {}, burst: () => {}}, shoot: () => {}, hurtPlayer: (a, fx, fz, kb, tag) => log.hits.push({damage: a, tag, t: t.now}), shake: () => {}});
  return {mobs, world, log, t};
};
const playerAt = (x, z, dead = false) => ({x, y: 0, z, w: 0.6, h: 1.8, yaw: 0, dead});
const ctxOf = p => ({player: p, timeOfDay: 0.5, day: 0, lamp: 0, heldKey: null, spawning: false});
const run = (A, ctx, seconds, dt = 0.05) => { for (let s = 0; s < seconds; s += dt) { A.t.now += dt; A.mobs.update(dt, ctx); } };
const spawnGuard = (A, kind, x = 2.5, z = 0.5, post = [0.5, 0.5]) => { const m = A.mobs.spawn(kind, x, 0, z, {home: post}); m.state = "idle"; m.timer = 0; return m; };

for (const kind of KINDS_OF_GUARD) {
  const T = GUARDS[kind];
  { // outside the claim but in sight: it stands guard and never strikes
    const A = arena(), m = spawnGuard(A, kind), p = playerAt(0.5 + T.claim + 2, 0.5);
    run(A, ctxOf(p), 10);
    check(`${kind}: you in sight but outside its claim, it warns and does not strike`, A.log.hits.length === 0 && m.state === "warn", `state ${m.state}, hits ${A.log.hits.length}`);
  }
  { // inside the claim: it strikes, with a tell and a rest, never more than its damage
    const A = arena(), m = spawnGuard(A, kind), p = playerAt(0.5 + T.claim - 3, 0.5);
    run(A, ctxOf(p), 14);
    const gaps = A.log.hits.slice(1).map((h, n) => h.t - A.log.hits[n].t), most = Math.max(0, ...A.log.hits.map(h => h.damage));
    check(`${kind}: inside its claim it strikes, hits for at most ${T.damage}, tagged with its own name`, A.log.hits.length > 0 && most <= T.damage && A.log.hits.every(h => h.tag === kind), `${A.log.hits.length} hits, most ${most}`);
    check(`${kind}: blows are at least tell + rest apart`, gaps.every(g => g >= T.rest - 0.1), `gaps ${gaps.map(g => g.toFixed(1)).join(" ")}`);
    print(`${kind}: ${A.log.hits.length} blows in 14 s standing in its claim, ${(A.log.hits.reduce((s, h) => s + h.damage, 0) / 14).toFixed(2)} points per second at most (it keeps moving; no armour)`);
  }
  { // a creative or spectator player is not a target
    const A = arena(), m = spawnGuard(A, kind), p = playerAt(1.5, 0.5, true);
    run(A, ctxOf(p), 10);
    check(`${kind}: a creative player (not a target) is ignored: no blow, no chase`, A.log.hits.length === 0 && m.state !== "chase" && m.state !== "btell", `state ${m.state}`);
  }
  { // hit from far outside the claim: it chases, but gives up beyond its leash
    const A = arena(), m = spawnGuard(A, kind), p = playerAt(0.5 + T.leash + 6, 0.5);
    A.mobs.hurt(m, 1, p.x, p.z);
    run(A, ctxOf(p), 9);
    const fromPost = Math.hypot(m.body.x - 0.5, m.body.z - 0.5);
    check(`${kind}: hit from afar it runs after you but stops at its leash (${T.leash} blocks from the post)`, fromPost <= T.leash + 2 && fromPost > T.leash - 6 && A.log.hits.length === 0, `${fromPost.toFixed(1)} from the post`);
  }
  { // the rock cools: it is released
    const A = arena(), m = spawnGuard(A, kind), p = playerAt(0.5 + T.claim + 3, 0.5);
    run(A, ctxOf(p), FIRST_CHECK_S + 2);
    check(`${kind}: it stays while the rock is hot`, A.mobs.list.includes(m) && m.bst.retire === undefined);
    A.world.cool(0, 0, 0);
    run(A, ctxOf(p), CHECK_S + 1);
    check(`${kind}: when the rock has cooled it starts to walk off`, A.mobs.list.includes(m) && m.bst.retire !== undefined);
    run(A, ctxOf(p), RETIRE_S + 1);
    check(`${kind}: and it is gone ${RETIRE_S} s later`, !A.mobs.list.includes(m));
  }
}
{ // the Warden's whole group (warden and two guards) on a trespasser: one blow at a time
  const A = arena(), p = playerAt(5.5, 0.5), post = [0.5, 0.5];
  for (const [kind, x] of [["crater_warden", 2.5], ["moon_guard", 3], ["moon_guard", 3.5]]) spawnGuard(A, kind, x, 0.5 + (x - 2.5), post);
  run(A, ctxOf(p), 20);
  const times = A.log.hits.map(h => h.t), gaps = times.slice(1).map((s, n) => s - times[n]), points = A.log.hits.reduce((s, h) => s + h.damage, 0);
  check("a group strikes one at a time: blows land at least half a second apart", A.log.hits.length >= 6 && gaps.every(g => g >= 0.5), `${A.log.hits.length} blows, smallest gap ${Math.min(...gaps).toFixed(2)}, breath ${GROUP_BREATH_S}`);
  check("a trespasser standing still among warden and two guards loses under 2.2 points a second (over 9 s to lose 20 health, with no armour)", points / 20 < 2.2, `${(points / 20).toFixed(2)} per second`);
  print(`warden group, standing still for 20 s: ${A.log.hits.length} blows, ${(points / 20).toFixed(2)} points per second`);
}
{
  const A = arena();
  check("hotNear sees the rock only while it is a hot block", hotNear(A.world, 0.5, 0.5) && !hotNear(A.world, 0.5 + HOT_REACH + 1, 0.5) && (A.world.cool(0, 0, 0), !hotNear(A.world, 0.5, 0.5)) && hotBlocks.size === 1);
}
{ // water quenching the rock releases the guards too: heat.js/sim.js turn the block into the chunk, which is the same thing the guard sees
  const A = arena(), m = spawnGuard(A, "moon_guard");
  A.world.cool(0, 0, 0);
  run(A, ctxOf(playerAt(10, 10)), FIRST_CHECK_S + CHECK_S + RETIRE_S + 2);
  check("a crater put out with water loses its guards just as one that cooled by itself", !A.mobs.list.includes(m));
}

console.log(failed ? `${failed} FAILED` : "all crater guard checks passed");
process.exit(failed ? 1 : 0);
