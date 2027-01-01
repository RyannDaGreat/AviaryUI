// The rig of the Frontier hunt tests: a real head town (the real sim, blocks, Avatars and Bodies; headtown.js) with the hunt jobs switched on, real wild creatures (Mobs) and real arrows on its blocks, and a
// villager of each job given a crate (and a workbench). Not a test by itself: tests/frontier_huntrun.mjs and tests/frontier_huntday.mjs use it.
// Not approved by owner: the deer are PLACED by the rig (the game's natural spawn follows the player, who is far away in a head town).
import {Mobs} from "../src/game/mobs.js";
import {World} from "../src/game/world.js";
import {ID, blocks} from "../src/game/blocks.js";
import "../src/game/summon/register.js";
import {ITEM} from "../src/game/items.js";
import {newStack, inventoryOver} from "../src/game/inventory.js";
import {DropList} from "../src/game/droplist.js";
import {CONTAINER_SLOTS} from "../src/game/blockwork.js";
import {installMobShading} from "../src/game/shaders/mob.js";
import {Arrows} from "../src/game/actor/arrows.js";
import * as THREE from "three";
import {makeHeadTown, spawnBody, WALK_SPEED, paceOf, DAY_SECONDS} from "../src/game/frontier/match/headtown.js";
import {tickPerson, newRecord} from "../src/game/frontier/match/embody.js";
import {goIntent, goResult} from "../src/game/frontier/world/bodies.js";
import {START_TIME} from "../src/game/frontier/world/calendar.js";
import {HUNT_JOBS} from "../src/game/frontier/world/huntrun.js";
import {ofWorkingAge} from "../src/game/frontier/world/tradeerrands.js";
import {Sim} from "../src/game/sim.js";
import {levelOf} from "../src/game/frontier/world/paint.js";
import {PIT_GOOD} from "../src/game/frontier/world/pits.js";
globalThis.__frontierEmergent = "off"; // this rig runs the clock day (the errands start in the working stretch the test sets), not the emergent day (day/emergent.js, the default since 62cd2b3d0): without it no errand starts

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0});

/** Game seconds of one tick of the rig. */
export const TICK = 0.1;
/** Blocks sideways round a tree of the town's woods within which a deer is placed (a clearing's width). Not approved by owner. */
const DEER_SPREAD = 8;
/** Blocks above the grove's ground the search for the ground of a column starts. */
const SCAN_ABOVE = 12;
/** Blocks from a villager's door, beside it, where the rig stands the crate and the workbench of the post. Not approved by owner. */
const POST_OFFSET = 3;

/** A seeded random: a test must give the same answer every run. @param {number} seed @returns {() => number} */
export const seeded = seed => () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;

/**
 * Query. The ground of a column: the first air cell above a solid cell, scanning down from `top`. Null when the column has none in range.
 * @param {(x: number, y: number, z: number) => number} get @param {number} x @param {number} z @param {number} top @param {number} floor @returns {number|null}
 * @example groundOf((x, y) => (y <= 5 ? 1 : 0), 0, 0, 20, 0) // 6
 */
export function groundOf(get, x, z, top, floor) {
  for (let y = top; y > floor; y--) if (get(x, y, z) === 0 && get(x, y - 1, z) > 0 && !blocks[get(x, y - 1, z)].liquid) return y;
  return null;
}

/**
 * Command. Builds the rig. Mutates the head town's world (crates, benches) and runs its sim (about two minutes).
 * @param {object} o
 * @param {Record<string, number>} o.people - how many villagers of each hunt job to name (first working-age villagers of the town, with a body)
 * @param {number} [o.deer] - wild deer placed in the town's woods
 * @param {number} [o.townId]
 * @param {number} [o.seed]
 * @param {number[]} [o.playerAt] - [x, z] where the game's creature rules think the player stands (default: the middle of the woods; a far place tests that deer stay for the villagers alone)
 * @param {boolean} [o.herd] - the deer are one herd (a group with the middle of the woods as home), as natural spawning makes them, so a herd that is out of range folds into a token
 * @param {boolean} [o.others] - every other working-age villager with a work lot also gets a body and walks their own day (their jobs and plans are not changed), so that meetings between people can be counted
 * @returns {object} {head, rt, av, world, town, wild, realm, drops, containers, people: {job: entry[]}, posts, tick(), crateOf(entry), deer: mob[]}
 */
export function makeRig({people, deer = 0, townId = 0, seed = 12345, others = false, playerAt = null, herd = false, emergent = false}) {
  const random = seeded(seed); Math.random = random;
  globalThis.__frontierActors = HUNT_JOBS;
  globalThis.__frontierEmergent = emergent ? "all" : "off"; // emergent: the villagers live the page's emergent day (the day layer carries the work task and ends it); the tick then plays each mover through embody.js tickPerson
  const head = makeHeadTown({work: true, townId}), {rt, av, world, town} = head;
  rt.actors.enable(true, HUNT_JOBS);
  Object.assign(world, {minY: -64, seed: "penguin", raycast: World.prototype.raycast, testBoxes: World.prototype.testBoxes});
  const get = (x, y, z) => world.getBlock(x, y, z), drops = new DropList(), containers = new Map();
  const sim = new Sim(world, {onBreak() {}, sound() {}, quench() {}});
  const walkers = () => head.entries.filter(e => e.mob).map(e => e.mob.body);
  const wild = new Mobs(new THREE.Scene(), world, {
    sound: () => {}, drop: (key, n, x, y, z) => drops.spawn(newStack(ITEM[key], n), [x, y, z], [0, 0, 0]), particles: {add: () => {}, burst: () => {}}, shoot: () => {},
    say: () => {}, shake: () => {}, hurtPlayer: () => {}, consumeHeld: () => {}, drops, walkers,
  });
  rt.g.mobs.skyScale = 1; // full daylight: the head town's light is full daylight (headtown.js getLight)
  const realm = {world, sim, drops, containers, bodies: () => [...walkers(), ...wild.list.map(m => m.body)], rng: random, mobs: wild, rayShot: (o, d, l) => world.raycast(o, d, l), fx: () => {}};
  realm.arrows = new Arrows(realm);
  rt.actors.realm = realm;

  const grove = rt.ground.groves.find(g => g.town === town.id), animals = [];
  /** The middle of the woods: where the game's creature rules (mobs.js DESPAWN_DISTANCE 72) think the player stands, so the deer near it are kept. A deer farther than 72 blocks from here is removed by the game's rule. */
  const woodsMid = [grove.trees.reduce((s, t) => s + t.x, 0) / grove.trees.length, grove.trees.reduce((s, t) => s + t.z, 0) / grove.trees.length];
  playerAt ??= woodsMid;
  const herdId = wild.nextGroup++; // one herd (mobs.js groups; alive/herds.js folds a herd into a token by its group)
  for (let i = 0; i < deer; i++) {
    const t = grove.trees[Math.floor(random() * grove.trees.length)], x = t.x + Math.floor((random() - 0.5) * 2 * DEER_SPREAD), z = t.z + Math.floor((random() - 0.5) * 2 * DEER_SPREAD);
    const y = groundOf(get, x, z, t.h + SCAN_ABOVE, t.h - SCAN_ABOVE);
    if (y !== null) animals.push(wild.spawn("deer", x + 0.5, y, z + 0.5, herd ? {group: herdId, home: woodsMid, wild: true} : {}));
  }

  const crew = head.entries.filter(e => ofWorkingAge(e.person) && e.places?.workLot && !(e.person.job in PIT_GOOD)), byJob = {}, posts = rt.actors.hunts.posts; // not a pit worker: a pit round reads the person's job each frame (pitround.js), so a miner renamed to a hunter would fail it
  let k = 0;
  for (const [job, n] of Object.entries(people)) {
    byJob[job] = [];
    for (let i = 0; i < n; i++) {
      const e = crew[k++];
      if (!e) throw new Error(`rig: the town has no villager left to be a ${job}`);
      e.person.job = job; byJob[job].push(e);
      spawnBody(head, e, av.placeAt(e, rt.timeOfDay()));
      const lot = e.places.workLot, cx = lot.x0 - POST_OFFSET, z = lot.z0 + 2 * i, y = levelOf(lot) + 1; // the level of a chest beside a workshop (stores.js)
      const crate = {x: cx, y, z}, bench = {x: cx, y, z: z + 1};
      world.setBlock(crate.x, crate.y, crate.z, ID.crate); world.setBlock(bench.x, bench.y, bench.z, ID.workbench);
      containers.set(`${crate.x},${crate.y},${crate.z}`, Array(CONTAINER_SLOTS).fill(null));
      posts.set(e.person.id, {crate, bench});
    }
  }

  /** One tick of the part of life.js update that moves the bodies of the named villagers, then the actors, the creatures, the arrows and the drops. */
  const movers = Object.values(byJob).flat(), records = new Map(); // records: the per-person tally embody.js tickPerson fills (emergent only)
  if (others) for (const e of crew.slice(k)) { spawnBody(head, e, av.placeAt(e, rt.timeOfDay())); movers.push(e); }
  const tick = () => {
    rt.clock += TICK / DAY_SECONDS;
    av.bodies.frame(TICK);
    const tod = rt.timeOfDay();
    if (emergent) av.acts.tick(TICK);
    for (const e of movers) {
      if (emergent) { tickPerson(head, e, records.get(e.person.id) ?? records.set(e.person.id, newRecord(e)).get(e.person.id), TICK); continue; }
      const w0 = av.placeAt(e, tod), w = e.goTo ? goIntent(w0, e.goTo) : w0, floorY = av.standY(e, w.x, w.z);
      const r = av.bodies.step(e, w, TICK, paceOf(e.person), WALK_SPEED, false, floorY);
      if (e.goTo) e.goResult = goResult(r, r.y, e.goTo);
    }
    rt.actors.update(TICK); realm.arrows.update(TICK); drops.age(TICK); settle();
    wild.update(TICK, {day: 1, lamp: 0, timeOfDay: tod, season: 0, heldKey: null, spawning: false, player: {x: playerAt[0], y: 0, z: playerAt[1], yaw: 0, w: 0.6, h: 1.8, dead: true}});
  };
  /** A drop falls to the ground under it (the game's Drops do; the list alone does not). */
  const settle = () => { for (const d of drops.list) { const b = d.body; let y = Math.floor(b.y); while (y > 0 && get(Math.floor(b.x), y - 1, Math.floor(b.z)) <= 0) y--; b.y = Math.min(b.y, y + 0.25); } };
  const crateOf = e => { const c = posts.get(e.person.id).crate; return inventoryOver(containers.get(`${c.x},${c.y},${c.z}`)); };
  /** Command. Puts items in a villager's crate. @param {object} e @param {Array<[string, number]>} stock */
  const stockCrate = (e, stock) => { const c = posts.get(e.person.id).crate, slots = containers.get(`${c.x},${c.y},${c.z}`); stock.forEach(([key, n], i) => { slots[i] = newStack(ITEM[key], n); }); };
  /** Command. Sets the clock to a time of day of the current day (the day number stays). @param {number} tod */
  const setTime = tod => { rt.clock = Math.floor(rt.clock + START_TIME) + tod - START_TIME; };
  return {head, rt, av, world, town, wild, realm, drops, containers, people: byJob, posts, tick, crateOf, stockCrate, setTime, deer: animals, get};
}
