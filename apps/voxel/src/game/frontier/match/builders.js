// The builders of a head town: the real Works (lots and wall under way), Mender and SiteCrews on the stand-in runtime of headtown.js, so the builders' hands lay real blocks into the block world.
// Nothing is drawn. The numbers come from `rt.sitecrews.tally` (crew.js): blocks laid by day and builder, walking seconds, idle seconds.
import {Works} from "../world/works.js";
import {Mender} from "../world/mend.js";
import {SiteCrews} from "../world/crew.js";

/** Stand-in of what live.js gives the works: nothing is drawn, a fill goes straight into the block world. @param {object} head @returns {object} */
const standInLive = head => ({applied: new Set(), setWorks() {}, setFields() {}, rediff() {}, setPlan() {}, fill: (x, y, z, id) => head.world.setBlock(x, y, z, id)});

/**
 * Command. Adds the builders' machinery to a head town: `rt.works`, `rt.mender`, `rt.sitecrews`, no road crews or wayfarers. Call before `refresh`, so the builders' days know their muster places.
 * @param {object} head - makeHeadTown result
 * @returns {object} rt.sitecrews
 */
export function attachBuilders(head) {
  const {rt, world} = head, listeners = [];
  world.on = (event, fn) => { if (event === "block") listeners.push(fn); };
  rt.live = Object.assign(rt.live ?? {}, standInLive(head));
  rt.wallDesigns = new Map();
  rt.works = new Works(rt); rt.live.works = rt.works;
  rt.mender = new Mender(rt);
  rt.wayfarers = {hides: () => false}; rt.roadcrews = {hides: () => false};
  rt.g.renderer ??= {scene: {add() {}, remove() {}}};
  rt.g.particles ??= {burst() {}};
  rt.sitecrews = new SiteCrews(rt);
  Object.assign(rt.g.mobs, {spawn: (kind, x, y, z) => { const m = {body: {x, y, z, w: 0.6, h: 1.25, vx: 0, vy: 0, vz: 0, onGround: true}, model: {parts: {}}}; rt.g.mobs.list.push(m); return m; }, animate() {}}); // a builder drawn by the crew is a body box; nothing is drawn
  Object.assign(rt.sitecrews, {present() {}}); // the poses and the armful are for the eye only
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
