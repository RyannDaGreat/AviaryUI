// The builders of a head town: the real Works (lots and wall under way), Mender and SiteCrews on the stand-in runtime of headtown.js, so the builders' hands lay real blocks into the block world.
// Nothing is drawn. The numbers come from `rt.sitecrews.tally` (crew.js): blocks laid by day and builder, walking seconds, idle seconds.
import {Works} from "../world/works.js";
import {Mender} from "../world/mend.js";
import {SiteCrews} from "../world/crew.js";
import {Sim} from "../../sim.js";
import {DropList} from "../../droplist.js";
import {blocks} from "../../blocks.js";
import {MultiBlocks} from "../../multiblock/manager.js";
import {doorsOfGame} from "../../actor/doors.js";
import {runDays} from "./embody.js";

/** The lowest y of the stand-in block world (the real world's minY; the terrain generator starts at 0). */
const MIN_Y = -64;

/** Stand-in of what live.js gives the works: nothing is drawn, a fill goes straight into the block world. @param {object} head @returns {object} */
const standInLive = head => ({applied: new Set(), rediff() {}, setPlan() {}, fill: (x, y, z, id) => head.world.setBlock(x, y, z, id)});

/**
 * Command. Puts a drop's body at rest on the first solid block under it (the headless world has no falling drops). Mutates `body`.
 * @param {{getBlock: Function}} world @param {{x: number, y: number, z: number, h: number, vx: number, vy: number, vz: number}} body
 * @example settle(world, {x: 5.5, y: 40.4, z: 5.5, h: 0.25, vx: 1, vy: 3, vz: 0}) // y becomes the top of the ground there plus half the drop's height; the velocity is 0
 */
export function settle(world, body, above = 2) {
  let y = Math.floor(body.y) + above; // `above`: blocks over the drop the look for the ground starts at (a drop in a low tunnel must not be put on its roof: 0)
  while (y > MIN_Y && (blocks[world.getBlock(Math.floor(body.x), y, Math.floor(body.z))]?.solid ?? false) === false) y--;
  Object.assign(body, {y: y + 1 + body.h / 2, vx: 0, vy: 0, vz: 0, onGround: true});
}

/**
 * Command. Adds the builders' machinery to a head town: `rt.works`, `rt.mender`, `rt.sitecrews`, no road crews or wayfarers. Call before `refresh`, so the builders' days know their muster places.
 * @param {object} head - makeHeadTown result
 * @returns {object} rt.sitecrews
 */
export function attachBuilders(head) {
  const {rt, world} = head;
  rt.live = Object.assign({setWorks() {}, setFields() {}}, rt.live, standInLive(head)); // the work view's own painting (headtown.js paintWorks) stays when there is one
  rt.wallDesigns = new Map();
  rt.works = new Works(rt); rt.live.works = rt.works;
  rt.mender = new Mender(rt);
  rt.wayfarers = {hides: () => false}; rt.roadcrews = {hides: () => false, crewIds: () => new Set()};
  rt.g.renderer ??= {scene: {add() {}, remove() {}}};
  rt.g.particles ??= {burst() {}};
  world.minY ??= MIN_Y; world.columns ??= new Map(); // the multiblock manager walks the loaded columns for its doors
  const drops = new DropList(), sim = new Sim(world, {onBreak() {}, sound() {}, quench() {}, landed() {}});
  rt.builderRealm = {world, sim, drops, containers: new Map(), bodies: () => rt.g.mobs.list.map(m => m.body), rng: Math.random}; // what an Actor needs (actor.js): the real block rules over the stand-in world
  // The multiblock manager hears no world events here (`on() {}`): its block listener needs the game's columns (world.column), which the stand-in world has not.
  const mb = new MultiBlocks({world: {...world, on() {}}, sim, player: rt.g.player, mobs: rt.g.mobs, net: {isClient: false}, renderer: {scene: {add() {}, remove() {}}, blendMeshes: new Set()}, sound() {}, hand: {swingNow() {}}, particles: rt.g.particles, spillCrate() {}, inventory: {takeOne() {}, selected: 0}}); // the real multiblock manager over the stand-in world (tests/furniture_multi.mjs does the same): doors, beds and other constructs are placed by the actor's own verb
  rt.builderRealm.doors = doorsOfGame({mb});
  rt.sitecrews = new SiteCrews(rt);
  Object.assign(rt.g.mobs, {spawn: (kind, x, y, z) => { const m = {body: {x, y, z, w: 0.6, h: 1.25, vx: 0, vy: 0, vz: 0, onGround: true}, model: {parts: {}}}; rt.g.mobs.list.push(m); return m; }, animate() {}}); // a builder drawn by the crew is a body box; nothing is drawn
  Object.assign(rt.sitecrews, {present() {}}); // the poses and the armful are for the eye only
  const update = rt.sitecrews.update.bind(rt.sitecrews);
  rt.sitecrews.update = dt => { drops.age(dt); for (const d of drops.list) settle(world, d.body); update(dt); }; // the game's own update ages the drops (a drop is picked up only after PICKUP_DELAY) and drops them onto the ground (a stand-in for effects.js Drops, which needs the renderer)
  const plain = rt.sitesOf, kept = new Map(); // the sites of the town with the builders' muster place added (runtime.js sitesOf)
  rt.sitesOf = town => { if (!kept.has(town.id)) kept.set(town.id, {...plain(town), build: personId => rt.sitecrews.siteFor(town, personId)}); return kept.get(town.id); };
  syncBuilders(head);
  return rt.sitecrews;
}

/**
 * Command. Tells the works and the mender about the newest plan and snapshot (what the runtime does when a state arrives), and makes the builders' jobs again.
 * @param {object} head - a head town with builders attached
 */
export function syncBuilders(head) {
  const {rt} = head;
  rt.works.sync(rt.plan, rt.state.snap);
  rt.mender.refresh(rt.plan, rt.state.snap);
  rt.sitecrews.refresh();
  watchWork(head);
}

/**
 * Command. Runs a head town with builders for `days` game days, with the fixture that stands each builder at their post when the day has them there (the body stands by its house; what the schedule does with the
 * walk to the post is not what is measured). Mutates the town. Not the player's world: nothing is drawn.
 * @param {object} head - a head town with builders attached @param {number} days @param {{tick?: number}} [opts] - tick: game seconds per step (default: embody.js TICK); a frame at x100 on 60 fps is 100 / 60
 */
export function runBuildersAtPost(head, days, opts = {}) {
  const fixed = new Set(), sc = head.rt.sitecrews;
  runDays(head, days, {...opts, onTick: h => {
    for (const e of h.entries.filter(e => e.person.job === "builder")) {
      const post = e.places.workRound?.morning.loop[0].at, at = h.av.placeAt(e, h.rt.timeOfDay()), body = sc.bodyOf(e.person, e), key = `${Math.floor(h.rt.clock)}:${e.person.id}`;
      if (post && body && at.round && !at.moving && Math.hypot(body.x - post[0], body.z - post[1]) > 1.5 && !fixed.has(key)) { fixed.add(key); Object.assign(body, {x: post[0], z: post[1], y: h.av.standY(e, post[0], post[1]), vx: 0, vy: 0, vz: 0}); }
    }
  }});
}

/**
 * Query. What the builders did: blocks laid per builder-day by hands, the total, walking and idle seconds, and the jobs (blocks laid and left, per work key).
 * @param {object} head @param {number} days - game days run @returns {{laid: number, builders: number, laidPerBuilderDay: number, walkSeconds: number, idleSeconds: number, hauled: number, jobs: object[]}}
 * @example builderTally(head, 3) // {laid: 96, builders: 4, laidPerBuilderDay: 8, walkSeconds: 5000, idleSeconds: 200, hauled: 0, jobs: [{key, laid, total}]}
 */
export function builderTally(head, days) {
  const {tally} = head.rt.sitecrews, laid = Object.values(tally.laidByBuilder).reduce((s, n) => s + n, 0), builders = head.entries.filter(e => e.person.job === "builder").length;
  const jobs = head.rt.sitecrews.jobs.map(j => ({key: j.key, laid: j.placed?.() ?? null, left: j.remaining().length}));
  return {laid, builders, laidPerBuilderDay: builders ? laid / builders / days : 0, walkSeconds: tally.walkSeconds, idleSeconds: tally.idleSeconds, hauled: tally.hauled, jobs};
}

/**
 * Command. Puts the player at the next block of the first work of the town that has builders, so the crews count as watched and the hands lay the blocks (out of sight the work is laid at once). Call after each `syncBuilders`.
 * @param {object} head @returns {object|null} the work watched, or null when the town has none to do
 */
export function watchWork(head) {
  const {rt, town} = head, job = rt.sitecrews.jobs.find(j => j.townId === town.id && rt.sitecrews.byJob.get(j.key)?.length && j.remaining().length);
  if (!job) return null;
  const [x, y, z] = job.remaining()[0], body = rt.g.player.body;
  Object.assign(body, {x, y, z});
  return job;
}
