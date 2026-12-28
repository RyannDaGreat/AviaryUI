/**
 * Giving, keeping and ending work orders (the rules of work.js, the steps of workjobs.js): what a click on your Buddy does, the job menu's
 * orders, aiming a crate, resuming a job when a Buddy comes out again, and dropping the bag when it goes back into its ball.
 * runtime.js calls in here at a few places: `use` (palClick, aimChest), `summon` (resumeWork), `recall` and `faint` (releaseWork), `hud` (cardJob).
 */
import {blocks} from "../blocks.js";
import {JOBS, RADIUS, jobOf, jobLine, workFor, normWork, resumable, outward} from "./work.js";
import {findChest, isStorage, spillBag} from "./workjobs.js";
import {clearGear} from "./workgear.js";

/** The post is the cell the Buddy's feet are in: feet stand on a block's top, so a hair of float error must not drop it a cell. */
const FEET_EPS = 0.05;
/** The card line while the Buddy waits to be told which crate to carry to. */
const AIM_LINE = "Right click a crate to pick its chest";

/** Pure function. A cell as text. @example cellText([12, 64, -3]) // "12 64 -3" */
const cellText = c => c.join(" ");

/** Command. Ends whatever a Buddy was doing: its bag falls at its feet, its gear comes off, its state is forgotten. */
export function releaseWork(rt, m) {
  spillBag(rt, m);
  clearGear(m);
  m.pal = null;
}

/**
 * Command. Gives the Buddy that is out an order (the job menu). Follow and stay are the old `stay` flag; the others save `rec.work` with the post
 * where the Buddy stands now and the nearest crate within RADIUS.chest of it. Returns `{ok, text}`: the text is what to say to the player
 * (the confirmation, or why it was refused).
 *
 * @param {object} rt - the Buddies runtime
 * @param {string} job - a key of JOBS
 * @returns {{ok: boolean, text: string}}
 */
export function orderJob(rt, job) {
  const g = rt.g, act = rt.active;
  if (!act) return {ok: false, text: "Send your Buddy out first."};
  const m = act.mob, rec = m.buddy, b = m.body, name = rec.name;
  if (!JOBS[job]) throw new Error(`workorders: no job "${job}"`);
  const post = [Math.floor(b.x), Math.floor(b.y + FEET_EPS), Math.floor(b.z)];
  const chest = JOBS[job].chest ? findChest(g.world, post) : null;
  if (job === "haul" && !chest) return {ok: false, text: `No crate within ${RADIUS.chest} blocks of here. Put a crate near ${name} first.`};
  const keep = rec.work?.job === job ? rec.work.bag : [];
  if (!keep.length) spillBag(rt, m); else rec.work.bag = [];
  clearGear(m); m.pal = null; m.buddyTarget = null; rt.palAim = null;
  rec.stay = job === "stay";
  rec.work = workFor(job, {post, chest, face: outward(g.player.body, b), bag: keep});
  return {ok: true, text: ORDER_TEXT[job](name, chest)};
}

/** The confirmation of each order: it says where the Buddy will carry to, so the player sees which crate it picked. */
const ORDER_TEXT = {
  follow: name => `${name} follows you`,
  stay: name => `${name} waits here`,
  haul: (name, chest) => `${name}: Haul. Carrying to the crate at ${cellText(chest)}`,
  guard: name => `${name}: Guard. On watch at this spot`,
  farm: (name, chest) => `${name}: Farm. ${chest ? `Harvest goes to the crate at ${cellText(chest)}` : `Harvest goes to its post (no crate within ${RADIUS.chest} blocks)`}`,
  fetch: name => `${name}: Fetch. Brings you items lying near you`,
};

/**
 * Command. The empty-hand click on your Buddy: opens the job menu, or with Sneak makes the quick change the old click made (a Buddy in a job stops
 * and follows you, any other waits or follows). Returns true (the click was used).
 */
export function palClick(rt, mine, sneaking) {
  const g = rt.g, rec = mine.buddy;
  if (!sneaking) { g.emit("pal-work", {mob: mine}); return true; }
  const working = !!rec.work;
  if (working) releaseWork(rt, mine);
  rec.work = null; rec.stay = working ? false : !rec.stay; mine.buddyTarget = null;
  g.say(working ? `${rec.name} stops working and follows you` : rec.stay ? `${rec.name} waits here` : `${rec.name} follows you`);
  return true;
}

/** Command. The menu's "choose crate": the next empty-hand right click on a crate sets the crate the Buddy carries to. Returns {ok, text}. */
export function startAim(rt) {
  const act = rt.active, w = act?.mob.buddy.work;
  if (!w || !JOBS[w.job].chest) return {ok: false, text: "This job does not use a crate."};
  rt.palAim = {id: act.id};
  return {ok: true, text: `Right click a crate to send ${act.mob.buddy.name} there`};
}

/**
 * Command. An empty-hand right click on a crate while a Buddy waits to be told its crate: sets it. Returns true when the click was used.
 *
 * @param {object} rt - the Buddies runtime
 * @param {{target: {x: number, y: number, z: number, id: number}|null}} interact - the aimed block
 * @param {object|null} held - item definition in hand
 */
export function aimChest(rt, interact, held) {
  const aim = rt.palAim, t = interact.target;
  if (!aim || held || !t || !isStorage(t.id)) return false;
  const act = rt.active, w = act?.id === aim.id ? act.mob.buddy.work : null;
  rt.palAim = null;
  if (!w || !JOBS[w.job].chest) return false;
  w.chest = [t.x, t.y, t.z];
  rt.g.say(`${act.mob.buddy.name}: carrying to the ${blocks[t.id].name} at ${cellText(w.chest)}`);
  return true;
}

/**
 * Command. A Buddy was just sent out: it resumes the order its record keeps when its post is within RESUME_RANGE of where it came out, else
 * it follows (and says so). A damaged order is dropped.
 */
export function resumeWork(rt, m) {
  const rec = m.buddy, w = normWork(rec.work), b = m.body;
  rec.work = w;
  if (!w || !w.post || resumable(w.post, b)) return;
  rec.work = null;
  rt.g.say(`${rec.name} is too far from its post and follows you`);
}

/**
 * Query. The one line a Buddy's card shows about its job: what it does now when it is out, a prompt while it waits for a crate click, else "".
 *
 * @param {object} rt - the Buddies runtime
 * @param {object} rec - the roster record
 * @returns {string}
 */
export function cardJob(rt, rec) {
  const act = rt.active, out = act?.mob.buddy === rec;
  if (!out || !rec.work) return "";
  return rt.palAim?.id === act.id ? AIM_LINE : jobLine(jobOf(rec), act.mob.pal?.line ?? "");
}
