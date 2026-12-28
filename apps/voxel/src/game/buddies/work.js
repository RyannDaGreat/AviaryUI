/**
 * Work orders for Buddies: the pure rules. A Buddy that is out can be put to work (the job menu, ui/PalWork.svelte). The order is saved in its
 * roster record as `rec.work = {job, post, chest, face, bag}` (missing = it follows you):
 *  - job: "haul", "guard", "farm" or "fetch" (follow and stay are the old `rec.stay` and no `work`);
 *  - post: [x, y, z] cell where it was told to stand (haul, guard, farm), null for fetch;
 *  - chest: [x, y, z] cell of the crate it carries to, or null;
 *  - face: heading (radians, yaw 0 faces -z) it looks along on guard, away from the player when the order was given;
 *  - bag: what it carries now, a list of item stacks {id, n, dur?}.
 * The step rules that move the Buddy are in workjobs.js, its tools and carried box in workgear.js.
 */

/** The jobs in menu order: label, menu icon, one line of what it does, and whether it needs a post (a spot to stay at) and takes a chest. */
export const JOBS = {
  follow: {label: "Follow", icon: "mdi:walk", blurb: "Comes with you.", post: false, chest: false},
  stay: {label: "Stay", icon: "mdi:pause", blurb: "Waits where it stands.", post: false, chest: false},
  haul: {label: "Haul", icon: "mdi:package-variant", blurb: "Carries items lying near here to a crate.", post: true, chest: true},
  guard: {label: "Guard", icon: "mdi:shield", blurb: "Watches this spot and fights what comes near.", post: true, chest: false},
  farm: {label: "Farm", icon: "mdi:sprout", blurb: "Picks ripe crops here and plants them again.", post: true, chest: true},
  fetch: {label: "Fetch", icon: "mdi:basket", blurb: "Brings items lying near you to you.", post: false, chest: false},
};
/** The jobs saved as `rec.work`. */
export const WORK_JOBS = ["haul", "guard", "farm", "fetch"];

/** Radii (blocks): haul takes items within HAUL of its post; guard fights within GUARD of its post; farm works within FARM of its post;
 * a crate is found within CHEST of the post; fetch takes items within FETCH of the player. Design values of the jobs, not technical limits. */
export const RADIUS = {haul: 14, guard: 10, farm: 8, chest: 12, fetch: 14};
/** A Buddy sent out again resumes its job when its post is within this many blocks of where it comes out (else it follows). */
export const RESUME_RANGE = 64;
/** Seconds between two looks for work (items, crops, threats) of one working Buddy. */
export const SCAN_PERIOD = 1;
/** A dropped item is taken only after it has lain this long (seconds), so a stack just thrown out of the pack is not grabbed at once. */
export const MIN_DROP_AGE = 0.8;

/**
 * Pure function. The job a record is in.
 *
 * @param {{stay?: boolean, work?: {job: string}|null}} rec
 * @returns {string} one of the JOBS keys
 *
 * @example jobOf({stay: false}) // "follow"
 * @example jobOf({stay: true}) // "stay"
 * @example jobOf({stay: false, work: {job: "haul"}}) // "haul"
 */
export const jobOf = rec => rec.stay ? "stay" : rec.work?.job ?? "follow";

/** Pure function. Whether a value is a cell [x, y, z] of three numbers. @example isCell([1, 2, 3]) // true @example isCell([1, 2]) // false */
export const isCell = c => Array.isArray(c) && c.length === 3 && c.every(Number.isFinite);

/** Pure function. Whether a value is a stack of items {id, n}. @example isStack({id: 5, n: 2}) // true @example isStack({id: 5}) // false */
export const isStack = s => !!s && Number.isInteger(s.id) && Number.isInteger(s.n) && s.n > 0;

/**
 * Pure function. A work order as the record keeps it, or null for follow and stay.
 *
 * @param {string} job
 * @param {{post?: number[]|null, chest?: number[]|null, face?: number, bag?: object[]}} [o]
 * @returns {{job: string, post: number[]|null, chest: number[]|null, face: number, bag: object[]}|null}
 *
 * @example workFor("follow") // null
 * @example workFor("haul", {post: [1, 2, 3], chest: [4, 2, 3]}).post // [1, 2, 3]
 * @example workFor("fetch", {post: [1, 2, 3]}).post // null (fetch has no post)
 */
export const workFor = (job, {post = null, chest = null, face = 0, bag = []} = {}) => WORK_JOBS.includes(job)
  ? {job, post: JOBS[job].post ? post : null, chest: JOBS[job].chest ? chest : null, face, bag} : null;

/**
 * Pure function. A work order read back from a save: unknown jobs, a post that is missing where the job needs one, and bad cells or stacks
 * are dropped, so an old or damaged record never makes a Buddy walk to NaN.
 *
 * @param {object|null|undefined} raw
 * @returns {object|null} the order, or null (the Buddy follows)
 *
 * @example normWork({job: "guard", post: [1, 2, 3], face: 1}).face // 1
 * @example normWork({job: "guard", post: null}) // null (guard needs a post)
 * @example normWork({job: "digging", post: [1, 2, 3]}) // null
 * @example normWork({job: "fetch", bag: [{id: 3, n: 2}, {id: 4}]}).bag.length // 1
 */
export function normWork(raw) {
  if (!raw || !WORK_JOBS.includes(raw.job)) return null;
  const post = isCell(raw.post) ? raw.post : null;
  if (JOBS[raw.job].post && !post) return null;
  return workFor(raw.job, {post, chest: isCell(raw.chest) ? raw.chest : null, face: Number.isFinite(raw.face) ? raw.face : 0, bag: Array.isArray(raw.bag) ? raw.bag.filter(isStack) : []});
}

/**
 * Pure function. Whether a post is near enough to the place a Buddy comes out for it to resume its job.
 *
 * @param {number[]} post - [x, y, z]
 * @param {{x: number, z: number}} at
 * @returns {boolean}
 *
 * @example resumable([10, 64, 10], {x: 12, z: 10}) // true
 * @example resumable([100, 64, 0], {x: 0, z: 0}) // false
 */
export const resumable = (post, at) => Math.hypot(post[0] + 0.5 - at.x, post[2] + 0.5 - at.z) <= RESUME_RANGE;

/**
 * Pure function. The heading (yaw 0 faces -z) from one point to another, so a guard faces away from the player.
 *
 * @example outward({x: 0, z: 0}, {x: 0, z: -5}) // 0 (the pal stands to the -z side: it looks along -z)
 * @example outward({x: 0, z: 0}, {x: 5, z: 0}).toFixed(3) // "-1.571"
 */
export const outward = (from, to) => Math.atan2(-(to.x - from.x), -(to.z - from.z));

/**
 * Pure function. The drop a working Buddy takes next: the nearest to the Buddy that lies within `radius` of `center`, has lain `minAge`
 * seconds, is not near `avoid` (what the player is about to pick up) and was not given up on.
 *
 * @param {Array<{body: {x: number, z: number}, age: number}>} drops
 * @param {{center: number[], radius: number, from: {x: number, z: number}, minAge: number, avoid?: number[]|null, avoidRadius?: number, skipped?: object[]}} o - points are [x, z]
 * @returns {object|null}
 *
 * @example pickDrop([{body: {x: 3, z: 0}, age: 2}, {body: {x: 1, z: 0}, age: 2}], {center: [0, 0], radius: 5, from: {x: 0, z: 0}, minAge: 1}).body.x // 1
 * @example pickDrop([{body: {x: 9, z: 0}, age: 2}], {center: [0, 0], radius: 5, from: {x: 0, z: 0}, minAge: 1}) // null (too far from the post)
 * @example pickDrop([{body: {x: 1, z: 0}, age: 0.2}], {center: [0, 0], radius: 5, from: {x: 0, z: 0}, minAge: 1}) // null (just dropped)
 */
export function pickDrop(drops, {center, radius, from, minAge, avoid = null, avoidRadius = 0, skipped = []}) {
  let best = null, bestD = Infinity;
  for (const d of drops) {
    const b = d.body, toBuddy = Math.hypot(b.x - from.x, b.z - from.z);
    if (d.age < minAge || toBuddy >= bestD || Math.hypot(b.x - center[0], b.z - center[1]) > radius) continue;
    if (avoid && Math.hypot(b.x - avoid[0], b.z - avoid[1]) < avoidRadius) continue;
    if (skipped.includes(d)) continue;
    best = d; bestD = toBuddy;
  }
  return best;
}

/**
 * Pure function. The table that tells a ripe crop block from other blocks: block id -> id of the sprout that replaces it when it is picked
 * (0 for every block that is not a ripe crop). A ripe crop is a `crop_*` block that does not ripen further and has a `_sprout` stage.
 *
 * @param {Array<{key: string, ripens?: string}|null>} blocks - the block registry
 * @param {Record<string, number>} ID - block key -> id
 * @returns {Uint16Array}
 *
 * @example (() => { const t = ripeTable([null, {key: "crop_oat"}, {key: "crop_oat_sprout", ripens: "crop_oat_young"}, {key: "crop_cabbage"}], {crop_oat: 1, crop_oat_sprout: 2, crop_cabbage: 3}); return [t[1], t[2], t[3]]; })() // [2, 0, 0]
 */
export function ripeTable(blocks, ID) {
  const table = new Uint16Array(blocks.length);
  blocks.forEach((def, id) => { if (def && def.key.startsWith("crop_") && !def.ripens) table[id] = ID[`${def.key}_sprout`] ?? 0; });
  return table;
}

/**
 * Pure function. What picking a ripe crop gives: its main drop (dropMin to dropMax) and its bonus drop (a seed) by chance.
 *
 * @param {{drop?: string, dropMin?: number, dropMax?: number, bonusDrop?: [string, number]}} def - block definition
 * @param {function(): number} [rand] - random number 0 to 1
 * @returns {Array<{key: string, n: number}>}
 *
 * @example cropYield({drop: "wheat", dropMin: 1, dropMax: 2}, () => 0.99) // [{key: "wheat", n: 2}]
 * @example cropYield({drop: "wheat", bonusDrop: ["wheat_seeds", 0.9]}, () => 0.5) // [{key: "wheat", n: 1}, {key: "wheat_seeds", n: 1}]
 * @example cropYield({drop: "wheat", bonusDrop: ["wheat_seeds", 0.9]}, () => 0.95) // [{key: "wheat", n: 1}]
 */
export function cropYield(def, rand = Math.random) {
  const lo = def.dropMin ?? 1, hi = def.dropMax ?? lo, out = [];
  if (def.drop) out.push({key: def.drop, n: lo + Math.floor(rand() * (hi - lo + 1))});
  if (def.bonusDrop && rand() < def.bonusDrop[1]) out.push({key: def.bonusDrop[0], n: 1});
  return out;
}

/** Pure function. A stack without its count, as text: stacks merge only when this matches (durability and the like). @example sameKind({id: 1, n: 5, dur: 3}, {id: 1, n: 2, dur: 3}) // true */
export const sameKind = (a, b) => { const {n: _a, ...x} = a, {n: _b, ...y} = b; return JSON.stringify(x) === JSON.stringify(y); };

/**
 * Pure function. How many of a stack would not fit in a crate's slots (merging into stacks of the same kind first, then empty slots).
 *
 * @param {Array<object|null>} slots
 * @param {{id: number, n: number}} stack
 * @param {number} limit - stack limit of the item
 * @returns {number}
 *
 * @example leftOver([null, {id: 1, n: 60}], {id: 1, n: 10}, 64) // 0
 * @example leftOver([{id: 2, n: 1}], {id: 1, n: 3}, 64) // 3
 * @example leftOver([{id: 1, n: 64}, null], {id: 1, n: 70}, 64) // 6
 */
export function leftOver(slots, stack, limit) {
  let n = stack.n;
  for (const s of slots) {
    if (n <= 0) break;
    if (!s) n -= limit; else if (s.n < limit && sameKind(s, stack)) n -= limit - s.n;
  }
  return Math.max(0, n);
}

/**
 * Near-pure function (changes `slots`). Puts a stack into a crate's slots: into stacks of the same kind first, then empty slots. Keeps the
 * stack's other fields (durability).
 *
 * @param {Array<object|null>} slots
 * @param {{id: number, n: number}} stack
 * @param {number} limit - stack limit of the item
 * @returns {number} how many did not fit
 *
 * @example (() => { const s = [{id: 1, n: 60}, null]; const left = putInSlots(s, {id: 1, n: 10}, 64); return [left, s[0].n, s[1].n]; })() // [0, 64, 6]
 * @example (() => { const s = [null]; putInSlots(s, {id: 7, n: 1, dur: 9}, 1); return s[0].dur; })() // 9
 */
export function putInSlots(slots, stack, limit) {
  let n = stack.n;
  for (const s of slots) if (n > 0 && s && s.n < limit && sameKind(s, stack)) { const put = Math.min(limit - s.n, n); s.n += put; n -= put; }
  for (let i = 0; i < slots.length && n > 0; i++) if (!slots[i]) { const put = Math.min(limit, n); slots[i] = {...stack, n: put}; n -= put; }
  return n;
}

/**
 * Pure function. The one-line state a card shows for a Buddy in a job.
 *
 * @param {string} job
 * @param {string} [line] - what it does right now (workjobs.js); empty when it is not out
 * @returns {string}
 *
 * @example jobLine("follow", "") // ""
 * @example jobLine("haul", "carrying Wheat to the crate") // "Haul: carrying Wheat to the crate"
 * @example jobLine("guard", "") // "Guard: at its post"
 */
export function jobLine(job, line = "") {
  if (job === "follow" || job === "stay") return "";
  return `${JOBS[job].label}: ${line || (JOBS[job].post ? "at its post" : "with you")}`;
}
