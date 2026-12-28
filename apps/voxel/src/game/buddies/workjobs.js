/**
 * The steps of a working Buddy (haul, guard, farm, fetch): what it does each frame, as a small state machine per job. `workStep` is called from
 * ai.js `buddyStep` (after the fight rule: a Buddy with a target fights first), `tendWork` from runtime.js `tend` (the target of a guard, the gear).
 *
 * Cost: a frame is a few comparisons, one steer and one move, like a following Buddy. Looking for work (items, crops, threats) happens at most once
 * every SCAN_PERIOD seconds per Buddy, over a small radius, and only while the Buddy is out and in a job. Nothing runs when no Buddy is out.
 *
 * Phases (`m.pal.phase`): haul: idle, go, take, bring, full. farm: idle, go, dig, bring. guard: watch, return. fetch: idle, go, take, bring.
 * `m.pal.line` is what the Buddy card says it is doing (rebuilt when the phase changes, never per frame).
 */
import {steer, drive, hover, heading} from "../enemies/kit.js";
import {findStandSpot, hdist} from "../animals.js";
import {blocks, ID} from "../blocks.js";
import {items, ITEM} from "../items.js";
import {SOIL_KEYS} from "../gaps/larder/rules.js";
import {FOLLOW} from "./ai.js";
import {RADIUS, SCAN_PERIOD, MIN_DROP_AGE, pickDrop, ripeTable, cropYield, putInSlots, leftOver} from "./work.js";
import {syncGear, clearGear} from "./workgear.js";

/** Reach (blocks, horizontal) at which it takes an item, picks a crop, stands at its post, and puts into a crate (the crate is a solid block: its centre is a block away). */
const TAKE_REACH = 0.9, CROP_REACH = 0.8, HOME_REACH = 1.2, CHEST_REACH = 1.7;
/** A walk that gains less than STALL_GAIN blocks in STALL_SECONDS is stuck (a wall, a ledge): items and crops are skipped, the post and the crate are reached by a hop. */
const STALL_GAIN = 0.25, STALL_SECONDS = 3;
/** Seconds a Buddy keeps trying for one item before it gives up on it, and how long a given-up item or crop is ignored. */
const GIVE_UP = 20, SKIP_SECONDS = 30;
/** Seconds it bends to pick an item up, and to dig one crop. */
const TAKE_TIME = 0.3, DIG_TIME = 0.8;
/** Fetch: items must have lain this long (seconds) and be this far from the player (blocks), or the player takes them first; it gives them up within FETCH_GIVE of the player and rests FETCH_COOLDOWN. */
const FETCH_MIN_AGE = 1.5, FETCH_SKIP_NEAR = 2.5, FETCH_GIVE = 2, FETCH_COOLDOWN = 1.5;
/** A flying Buddy hovers this far above its goal (blocks). */
const FLY_ABOVE = 1;
/** A fight that drifts farther than this from the post (guard radius plus this) is let go. */
const FIGHT_MARGIN = 4;
/** Guard: how far (radians) and how fast (rad/s of its sine) the body sweeps while it watches. */
const WATCH_SWEEP = 0.5, WATCH_RATE = 0.7;
/** Crop cells looked at above and below the post's cell. */
const CROP_LAYERS = [-1, 0, 1];

/** What `approach` reports. */
const MOVING = 0, ARRIVED = 1, STUCK = 2;
/** The card line while it walks back to its post. */
const HOME_LINE = "going back to its post";
/** The table of ripe crops (block id -> sprout id), built on first use. */
let ripe = null;
/** The Buddy whose threats `isThreat` tests (near.js wants one constant test function). */
const guarding = {m: null};

/** Pure function. Whether a block id is plain storage (a crate): a container without a loot table. @example isStorage(0) // false */
export const isStorage = id => id > 0 && !!blocks[id].container && !blocks[id].loot;
/** Pure function. The centre [x, z] of a cell. @example cellCentre([3, 64, -2]) // [3.5, -1.5] */
export const cellCentre = c => [c[0] + 0.5, c[2] + 0.5];
/** Pure function. A stack's name. */
const nameOf = stack => items[stack.id].name;

/** Query. A fresh job state for a job. */
const newState = job => ({job, phase: job === "guard" ? "watch" : "idle", line: "", scan: 0, t: 0, drop: null, crop: null, dig: 0, best: Infinity, stall: 0, gx: NaN, gz: NaN, hy: null, cool: 0, look: 0, skipDrops: [], skipCells: [], skipUntil: 0, fought: null});

/** Command. Enters a phase and sets what the card says. */
function go(st, phase, line) { st.phase = phase; st.line = line; st.t = 0; st.best = Infinity; st.stall = 0; }

/** Command. Walks toward (x, y, z) at the follow pace; reports ARRIVED within `reach` (horizontal), STUCK when it makes no headway for STALL_SECONDS. */
function approach(a, c, x, y, z, reach) {
  const {m, st} = c, b = m.body, d = Math.hypot(x - b.x, z - b.z);
  st.hy = y + FLY_ABOVE;
  if (d <= reach) { steer(a, 0, 0, {fly: c.fly}); st.best = Infinity; st.stall = 0; return ARRIVED; }
  if (x !== st.gx || z !== st.gz) { st.gx = x; st.gz = z; st.best = d; st.stall = 0; }
  else if (d < st.best - STALL_GAIN) { st.best = d; st.stall = 0; }
  else st.stall += a.dt;
  m.state = "walk";
  steer(a, heading(x - b.x, z - b.z), m.def.speed * (d > FOLLOW.run ? FOLLOW.runShare : FOLLOW.trot), {fly: c.fly});
  return st.stall > STALL_SECONDS ? STUCK : MOVING;
}

/** Command. Stands still (and turns to `yaw` when given). */
function hold(a, c, yaw) {
  c.m.state = "idle"; steer(a, 0, 0, {fly: c.fly});
  if (yaw !== undefined) a.face(yaw);
}

/** Command. Puts the Buddy at a spot with a puff at both ends. */
function hop(c, x, y, z) {
  const g = c.rt.g, b = c.m.body, puff = () => g.particles.burst([b.x, b.y + b.h / 2, b.z], [1, 1, 0.9], 8, 1.5, 0.1, 0.5, 0);
  puff(); b.x = x; b.y = y; b.z = z; b.vx = b.vy = b.vz = 0; puff();
  c.st.best = Infinity; c.st.stall = 0;
}

/** Query. A free standing spot beside a cell as [x, y, z], or null. */
function standBeside(world, [x, y, z]) {
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const sy = findStandSpot(world, x + dx, y, z + dz);
    if (sy !== null) return [x + dx + 0.5, sy, z + dz + 0.5];
  }
  return null;
}

/** Query. The nearest plain crate to a cell within `radius`, as a cell, or null. Scans one small box once (when an order is given or a crate went missing). */
export function findChest(world, [px, py, pz], radius = RADIUS.chest) {
  let best = null, bestD = Infinity;
  for (let dx = -radius; dx <= radius; dx++) for (let dz = -radius; dz <= radius; dz++) for (let dy = -3; dy <= 3; dy++) {
    const d = Math.hypot(dx, dy, dz);
    if (d < bestD && d <= radius && isStorage(world.getBlock(px + dx, py + dy, pz + dz))) { best = [px + dx, py + dy, pz + dz]; bestD = d; }
  }
  return best;
}

/** Query. The ripe crop nearest to `from` within `radius` of the post's cell: {x, y, z, id, sprout} or null. Skips cells given up on. */
function findRipe(world, [px, py, pz], radius, from, skipped) {
  let best = null, bestD = Infinity;
  for (let dx = -radius; dx <= radius; dx++) for (let dz = -radius; dz <= radius; dz++) {
    if (dx * dx + dz * dz > radius * radius) continue;
    for (const dy of CROP_LAYERS) {
      const x = px + dx, y = py + dy, z = pz + dz, id = world.getBlock(x, y, z), sprout = id > 0 ? ripe[id] : 0;
      if (!sprout) continue;
      const d = Math.hypot(x + 0.5 - from.x, z + 0.5 - from.z);
      if (d < bestD && !skipped.includes(`${x},${y},${z}`)) { best = {x, y, z, id, sprout}; bestD = d; }
    }
  }
  return best;
}

/** Command. Walks home to the post; true while it is not there yet. A walk that is stuck hops there. */
function goHome(a, c) {
  const {st, w, m} = c, [x, z] = cellCentre(w.post), r = approach(a, c, x, w.post[1], z, HOME_REACH);
  if (r === STUCK) hop(c, x, w.post[1], z);
  if (st.phase === "idle") { if (r !== ARRIVED) st.line = HOME_LINE; else if (st.line === HOME_LINE) st.line = "waiting"; }
  return r !== ARRIVED;
}

/** Query. Whether the crate has room for at least some of what the bag holds. */
function crateHasRoom(c) {
  const slots = c.rt.g.crateSlots(...c.w.chest);
  return c.w.bag.some(s => leftOver(slots, s, items[s.id].stack) < s.n);
}

/** Command. Drops the bag at the Buddy's feet (or at a spot). */
export function spillBag(rt, m, at = null) {
  const w = m.buddy.work, b = m.body;
  for (const s of w?.bag ?? []) rt.g.drops.spawn(s, at ?? [b.x, b.y + 0.5, b.z]);
  if (w) w.bag = [];
}

/** Command. Puts the whole bag into the crate. Returns whether the bag is empty now (what did not fit stays in it). */
function deposit(c) {
  const {rt, w} = c, g = rt.g, [x, y, z] = w.chest, slots = g.crateSlots(x, y, z);
  w.bag = w.bag.filter(s => { s.n = putInSlots(slots, s, items[s.id].stack); return s.n > 0; });
  g.sound("chest_close", x + 0.5, y + 0.5, z + 0.5, {volume: 0.5});
  return w.bag.length === 0;
}

/** Command. The bring phase of haul and farm: to the crate and in, or (farm with no crate) to the post and down. */
function bring(a, c) {
  const {rt, m, st, w} = c, g = rt.g, home = !w.chest;
  if (!home) {
    const [x, y, z] = w.chest, id = g.world.getBlock(x, y, z);
    if (id < 0) { hold(a, c); return; } // not loaded: wait
    if (!isStorage(id)) { w.chest = findChest(g.world, w.post); if (!w.chest) { g.say(`${m.buddy.name} lost its crate and piles things at its post`); } return; }
    const [cx, cz] = cellCentre(w.chest), r = approach(a, c, cx, y, cz, CHEST_REACH);
    if (r === STUCK) { const spot = standBeside(g.world, w.chest); if (spot) hop(c, ...spot); else { spillBag(rt, m); go(st, "idle", "no way to the crate"); } }
    if (r === ARRIVED) { if (deposit(c)) go(st, "idle", "waiting"); else go(st, "full", "the crate is full"); }
    return;
  }
  if (goHome(a, c)) return;
  const [px, pz] = cellCentre(w.post);
  spillBag(rt, m, [px, w.post[1] + 0.5, pz]);
  go(st, "idle", "waiting");
}

/** Command. Takes a drop into the bag (the Buddy bends for a moment). */
function takeDrop(c, drop) {
  const {rt, st, w} = c;
  rt.g.drops.remove(drop);
  w.bag.push({...drop.stack});
  go(st, "take", `taking ${nameOf(drop.stack)}`);
  st.dig = TAKE_TIME;
}

/** Command. Ends the bend of picking something up: on to the next phase. */
function bend(c, next, line) {
  c.st.dig -= c.a.dt;
  if (c.st.dig <= 0) go(c.st, next, line);
}

/** Command. Gives a drop up for a while (it is out of reach). */
function skipDrop(st, drop) { st.skipDrops.push(drop); go(st, "idle", "waiting"); }

/** Command. One step of haul. */
function haul(a, c) {
  const {rt, m, st, w} = c, g = rt.g, b = m.body;
  const [px, pz] = cellCentre(w.post);
  switch (st.phase) {
    case "idle": {
      if (goHome(a, c)) break;
      hold(a, c, w.face);
      if (st.scan > 0) break;
      st.scan = SCAN_PERIOD;
      if (w.bag.length) { go(st, "bring", `carrying ${nameOf(w.bag[0])} to the crate`); break; }
      if (!w.chest && !(w.chest = findChest(g.world, w.post))) { st.line = "needs a crate near its post"; break; }
      const d = pickDrop(g.drops.list, {center: [px, pz], radius: RADIUS.haul, from: b, minAge: MIN_DROP_AGE, skipped: st.skipDrops});
      if (d) { st.drop = d; go(st, "go", `getting ${nameOf(d.stack)}`); } else st.line = "waiting for items";
      break;
    }
    case "go": {
      const d = st.drop, r = approach(a, c, d.body.x, d.body.y, d.body.z, TAKE_REACH);
      if (r === ARRIVED) { if (g.drops.list.includes(d)) takeDrop(c, d); else go(st, "idle", "waiting"); }
      else if (r === STUCK || st.t > GIVE_UP) skipDrop(st, d);
      break;
    }
    case "take": hold(a, c); bend(c, "bring", `carrying ${nameOf(w.bag[0])} to the crate`); break;
    case "bring": bring(a, c); break;
    case "full":
      hold(a, c);
      if (st.scan <= 0) { st.scan = SCAN_PERIOD; if (w.chest && crateHasRoom(c)) go(st, "bring", "carrying to the crate"); }
      break;
  }
}

/** Command. Picks the crop (the block turns to its sprout, the soil stays), puts the harvest in the bag. */
function harvest(c) {
  const {rt, st} = c, g = rt.g, {x, y, z, id, sprout} = st.crop;
  if (g.world.getBlock(x, y, z) !== id) return; // someone else took it
  const soil = blocks[g.world.getBlock(x, y - 1, z)]?.key;
  g.sim.set(x, y, z, SOIL_KEYS.includes(soil) ? sprout : 0); // replant on soil; the plant has nowhere to stand without it
  for (const {key, n} of cropYield(blocks[id])) if (ITEM[key] !== undefined) c.w.bag.push({id: ITEM[key], n});
  g.sound("seed_sow", x + 0.5, y + 0.5, z + 0.5);
  g.particles.burst([x + 0.5, y + 0.4, z + 0.5], [0.5, 0.75, 0.3], 8, 1.2, 0.07, 0.6, -1);
}

/** Command. One step of farm. */
function farm(a, c) {
  const {rt, m, st, w} = c, g = rt.g;
  switch (st.phase) {
    case "idle": {
      if (goHome(a, c)) break;
      hold(a, c, w.face);
      if (st.scan > 0) break;
      st.scan = SCAN_PERIOD;
      ripe ??= ripeTable(blocks, ID);
      const crop = findRipe(g.world, w.post, RADIUS.farm, m.body, st.skipCells);
      if (crop) { st.crop = crop; go(st, "go", `harvesting ${blocks[crop.id].name}`); }
      else if (w.bag.length) go(st, "bring", w.chest ? "carrying the harvest to the crate" : "taking the harvest to its post");
      else st.line = "waiting for crops to ripen";
      break;
    }
    case "go": {
      const {x, y, z} = st.crop, r = approach(a, c, x + 0.5, y, z + 0.5, CROP_REACH);
      if (r === ARRIVED) { go(st, "dig", st.line); st.dig = DIG_TIME; }
      else if (r === STUCK || st.t > GIVE_UP) { st.skipCells.push(`${x},${y},${z}`); go(st, "idle", "waiting"); }
      break;
    }
    case "dig": {
      const {x, y, z} = st.crop;
      hold(a, c, heading(x + 0.5 - m.body.x, z + 0.5 - m.body.z));
      st.dig -= a.dt;
      if (st.dig <= 0) { harvest(c); go(st, "idle", "waiting"); st.scan = 0; }
      break;
    }
    case "bring": bring(a, c); break;
    case "full": hold(a, c); if (st.scan <= 0) { st.scan = SCAN_PERIOD; if (w.chest && crateHasRoom(c)) go(st, "bring", "carrying the harvest to the crate"); } break;
  }
}

/** Command. One step of guard: back to the post, or stand there and sweep the view outward. (A Buddy with a target fights first: ai.js.) */
function guard(a, c) {
  const {m, st, w} = c;
  if (goHome(a, c)) { st.phase = "return"; st.line = "back to its post"; return; }
  st.phase = "watch"; st.line = "on watch";
  hold(a, c, w.face + Math.sin(m.age * WATCH_RATE) * WATCH_SWEEP);
}

/** Command. One step of fetch. Returns false when it has nothing to do (it follows the player). */
function fetch(a, c) {
  const {rt, m, st, w} = c, g = rt.g, p = g.player.body, b = m.body;
  st.cool -= a.dt;
  if (!w.bag.length && (st.phase === "take" || st.phase === "bring")) go(st, "idle", "waiting for items"); // a bag that was emptied under it
  switch (st.phase) {
    case "idle": {
      if (st.scan > 0 || st.cool > 0) return false;
      st.scan = SCAN_PERIOD;
      const d = pickDrop(g.drops.list, {center: [p.x, p.z], radius: RADIUS.fetch, from: b, minAge: FETCH_MIN_AGE, avoid: [p.x, p.z], avoidRadius: FETCH_SKIP_NEAR, skipped: st.skipDrops});
      if (!d) { st.line = "waiting for items"; return false; }
      st.drop = d; go(st, "go", `getting ${nameOf(d.stack)}`);
      return true;
    }
    case "go": {
      const d = st.drop, r = approach(a, c, d.body.x, d.body.y, d.body.z, TAKE_REACH);
      if (r === ARRIVED) { if (g.drops.list.includes(d)) takeDrop(c, d); else go(st, "idle", "waiting"); }
      else if (r === STUCK || st.t > GIVE_UP) skipDrop(st, d);
      return true;
    }
    case "take": hold(a, c); bend(c, "bring", `bringing ${nameOf(w.bag[0])} to you`); return true;
    default: {
      if (hdist(b, p) > FOLLOW.teleport) { spillBag(rt, m); go(st, "idle", "waiting for items"); return false; } // the player ran off: follow rule takes over
      if (approach(a, c, p.x, p.y, p.z, FETCH_GIVE) === ARRIVED) {
        for (const s of w.bag) g.drops.spawn(s, [(b.x + p.x) / 2, b.y + 0.4, (b.z + p.z) / 2], [0, 1.5, 0]);
        w.bag = []; st.cool = FETCH_COOLDOWN; go(st, "idle", "waiting for items");
        return false;
      }
      return true;
    }
  }
}

const STEPS = {haul, guard, farm};

/**
 * Command. One step of a Buddy in a job (ai.js `buddyStep`, after the fight rule). Returns true when it moved itself, false when it has nothing
 * to do and should follow (fetch, with no item to bring).
 *
 * @param {object} rt - the Buddies runtime
 * @param {object} m - the Buddy creature (`m.buddy.work` is set)
 * @param {object} a - the AI context of ai.js (`mobs`, `m`, `dt`, `face`)
 * @param {boolean} fly - whether it flies
 * @returns {boolean}
 */
export function workStep(rt, m, a, fly) {
  const w = m.buddy.work, st = m.pal?.job === w.job ? m.pal : (m.pal = newState(w.job)), b = m.body;
  if (rt.g.world.getBlock(Math.floor(b.x), Math.floor(b.y), Math.floor(b.z)) < 0) { m.speedNow = 0; return true; } // its land is not loaded: it waits as it is
  st.scan -= a.dt; st.t += a.dt;
  if (m.age > st.skipUntil) { st.skipDrops.length = 0; st.skipCells.length = 0; st.skipUntil = m.age + SKIP_SECONDS; }
  const c = {rt, m, a, st, w, fly};
  if (w.job === "fetch") { if (!fetch(a, c)) return false; }
  else STEPS[w.job](a, c);
  if (fly) hover(a, st.hy ?? b.y);
  return drive(a, fly ? {gravity: 0, drag: 2, jump: 0} : {});
}

/** Query. A threat to a guard: hostile (or hitting the guard), not a friend or a Buddy. */
const isThreat = o => !o.friend && !o.buddy && !o.held && o.health > 0 && (o.def.hostile || o.foe === guarding.m);

/** Query. Whether a creature is still a fair fight for a Buddy at a post: alive, free, within guard radius plus margin of the post. */
const fair = (t, post) => !!t && !t.removed && !t.held && t.health > 0 && Math.hypot(t.body.x - post[0], t.body.z - post[1]) < RADIUS.guard + FIGHT_MARGIN;

/**
 * Command. Once a step for the Buddy that is out (runtime.js `tend`). Without an order it takes any gear off. With one it keeps the gear in
 * step and picks the Buddy's fight: a guard looks for hostile creatures near its post once a second; every working Buddy keeps a fight it is
 * in near its post, and lets go of one that drifts away. Returns true when the order decides the target (not fetch, which fights as a follower does).
 *
 * @param {object} rt - the Buddies runtime
 * @param {{mob: object}} a - the active Buddy {id, mob, pop}
 * @param {number} dt
 * @returns {boolean}
 */
export function tendWork(rt, a, dt) {
  const m = a.mob, w = m.buddy.work;
  if (!w) { if (m.palGear) { clearGear(m); m.pal = null; } return false; }
  const st = m.pal?.job === w.job ? m.pal : (m.pal = newState(w.job));
  syncGear(m);
  if (w.job === "fetch") return false;
  const post = cellCentre(w.post);
  if (fair(m.buddyTarget, post)) { if (st.fought !== m.buddyTarget) { st.fought = m.buddyTarget; st.line = `fighting a ${m.buddyTarget.def.name}`; } return true; }
  st.fought = null; m.buddyTarget = null;
  st.look -= dt;
  if (w.job === "guard" && st.look <= 0) {
    st.look = SCAN_PERIOD; guarding.m = m;
    m.buddyTarget = rt.g.mobs.grid.nearest(post[0], post[1], RADIUS.guard, isThreat, m);
  }
  return true;
}
