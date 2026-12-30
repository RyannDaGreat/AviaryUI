/**
 * The miner's head: find ore, plan the way (plan.js, moves.js), carry the plan out through the ACTOR INTERFACE (standin.js documents it), take the ore out, keep light, go home with the load.
 * It never changes a block except through actor.breakBlock / actor.placeBlock, so a body, a test, and the fast simulation all make the same edits.
 * `runMiner` is a headless runner: it carries the plan out on the block data with no body and no rendering (game seconds added up from the plan's own costs), which is the
 * fast mode for a mine nobody watches. A watched miner takes the same plans (findPlan) and acts them out step by step.
 */
import {K, DIRS, kindAtOf, holds, passable} from "./kinds.js";
import {findPlan} from "./plan.js";
import {movesFrom} from "./moves.js";
import {safeToBreak, FALL_OK} from "./safety.js";
import {senseOre, prospectLeg, segmentWithin, leanTo} from "./prospect.js";
import {ctxOf} from "./standin.js";
import {rng} from "./rng.js";
export {rng};

/** A cell with light below this gets a torch from a miner who carries one (a torch lights 14, falling 1 a block: one every ~7 blocks keeps the way above 7). Invented. */
export const TORCH_BELOW = 8;
/** Ore items a basket holds before the miner walks home (the game's stack of 64; invented, not approved by owner). */
export const BASKET = 64;
/** What a miner takes from the depot for a trip: counts of items. A pick is held, not counted. Invented, not approved by owner. */
export const KIT = {torch: 16, ladder: 16, oak_planks: 12};
/** Torches kept back: with this many or fewer left a miner walks home (by the lit way it made) to take more. Invented, not approved by owner. */
export const TORCH_RESERVE = 2;
/** Failed plans in a row after which a miner gives up and is reported stuck (it would otherwise search for ever), and blocked galleries in a row after which it does (8 spine steps of 3 legs: the whole rock around it is unsafe). Invented. */
const GIVE_UP = 6, GIVE_UP_LEGS = 24;


/** Pure function. The cells a miner at node n can break: the four beside it at feet and head height, and the one above its head. */
export const reachOf = n => [...DIRS.flatMap(([dx, dz]) => [[n.x + dx, n.y, n.z + dz], [n.x + dx, n.y + 1, n.z + dz]]), [n.x, n.y + 2, n.z]];

/**
 * Command. Runs a miner from `start` (a node) until it has brought `want` ore items home, `maxSeconds` of game time pass, or it is stuck.
 * @param {object} world - GridWorld (or the game's world with setBlock) @param {object} actor - actor interface @param {{x: number, y: number, z: number}} start - the door
 * @param {{isOre: (id: number) => boolean, oreItem: string[], want: number, maxSeconds: number, seed: number, dir: number, depot: Map<string, number>, sixth?: () => number[][]}} o
 * @returns {{events: object[], heap: Map<string, number>, seconds: number, ended: string, pos: object, fell: number}} `ended`: "done", "time", or the reason it is stuck
 */
export function runMiner(world, actor, start, o) {
  const events = [], heap = new Map(), roll = rng(o.seed), isOre = (x, y, z) => o.isOre(world.getBlock(x, y, z));
  const st = {pos: {...start}, seconds: 0, fell: 0, k: 0, fails: 0, skip: new Set(), dir: o.dir, level: -1};
  const log = (what, extra = {}) => events.push({t: Math.round(st.seconds * 10) / 10, what, at: [st.pos.x, st.pos.y, st.pos.z], ...extra});
  const ctx = () => ctxOf(world, actor);
  const sync = () => world.advanceTo?.(st.seconds); // the world's own rules (liquids, falling blocks) run up to the miner's game time
  const openOre = (x, y, z) => isOre(x, y, z) && !st.skip.has(`${x},${y},${z}`);
  const carried = () => o.oreItem.reduce((s, i) => s + actor.count(i), 0);
  const heapTotal = () => [...heap.values()].reduce((a, b) => a + b, 0);

  /** Command. Torch under the rule: a torch in the cell the miner stands in, when the light there is low. */
  const tend = () => {
    const {x, y, z} = st.pos, k = kindAtOf(world);
    if (world.lightAt(x, y, z) >= TORCH_BELOW || !actor.has("torch")) return;
    // in a ladder cell the torch goes in an open cell beside it (fixed to a wall); else in the cell it stands in, on the floor
    const spot = k(x, y, z) === K.AIR && holds(k(x, y - 1, z)) ? [x, y, z] : DIRS.map(([dx, dz]) => [x + dx, y, z + dz]).find(([a, b, c]) => k(a, b, c) === K.AIR);
    if (spot && actor.placeBlock(spot, "torch").ok) { st.seconds += 0.5; log("torch"); }
  };
  /** Command. Falls (if the cell under the feet gave way), logs a hurt past FALL_OK. */
  const settle = () => {
    const k = kindAtOf(world); let drop = 0;
    while (k(st.pos.x, st.pos.y, st.pos.z) !== K.LADDER && !holds(k(st.pos.x, st.pos.y - 1, st.pos.z)) && k(st.pos.x, st.pos.y - 1, st.pos.z) !== K.LADDER && drop < 4096) { st.pos.y--; drop++; }
    if (drop) { st.fell += drop; log(drop > FALL_OK ? "hurt: fell" : "fell", {blocks: drop}); }
  };
  /** Command. Carries out a plan step by step; stops (returns false) when a step no longer holds or an edit fails, so the caller plans again; with `watch`, stops (returns "saw") when ore comes into sight. */
  const follow = (steps, watch = false) => {
    for (const s of steps) {
      const c = ctx();
      if (!movesFrom(c, st.pos).some(m => m.name === s.name && m.to.x === s.to.x && m.to.y === s.to.y && m.to.z === s.to.z)) return false; // the world changed under the plan
      if (watch && (s.name === "bridge" || s.name === "fall")) { // before it lays a plank over a gap it leans out over the edge and looks down
        const peek = senseOre(c, s.to, openOre); if (peek.length) { st.peek = peek; return "saw"; }
      }
      for (const [x, y, z] of s.breaks) { const r = actor.breakBlock([x, y, z]); if (!r.ok) { log("break failed", {why: r.why}); return false; } }
      for (const p of s.places) { const r = actor.placeBlock(p.cell, p.item); if (!r.ok) { log("place failed", {why: r.why, item: p.item}); return false; } }
      st.seconds += s.cost; // the plan's own cost: walking, break times and placing
      st.pos = {...s.to}; world.miner = st.pos; settle(); tend(); sync();
      if (watch && senseOre(ctx(), st.pos, openOre).length) return "saw"; // a miner sees ore as it walks: stop and take it
    }
    return true;
  };
  /** Command. A plan to a goal. When the search hits its node budget it says so (a log line) and plans again inside the box between here and the goal, one block wider (a straighter, smaller search); when that fails too the failure says "budget". */
  const planTo = (goal, hint) => {
    const p = findPlan(ctx(), st.pos, goal, {hint});
    if (p.ok || p.reason !== "budget" || !hint) return p;
    log("search budget reached", {nodes: p.nodes, toward: [hint.x, hint.y, hint.z], next: "plan again inside the box to it"});
    const lo = (a, b) => Math.min(a, b) - 1, hi = (a, b) => Math.max(a, b) + 1;
    const inBox = n => n.x >= lo(st.pos.x, hint.x) && n.x <= hi(st.pos.x, hint.x) && n.y >= lo(st.pos.y, hint.y) && n.y <= hi(st.pos.y, hint.y) && n.z >= lo(st.pos.z, hint.z) && n.z <= hi(st.pos.z, hint.z);
    const q = findPlan(ctx(), st.pos, goal, {hint, within: inBox});
    if (!q.ok && q.reason === "budget") log("search budget reached again", {nodes: q.nodes});
    return q;
  };
  const takeKit = () => { for (const [item, n] of Object.entries(KIT)) { const take = Math.min(n - actor.count(item), o.depot.get(item) ?? 0); if (take > 0) { actor.add(item, take); o.depot.set(item, o.depot.get(item) - take); } } };
  const goHome = () => {
    const p = planTo(n => n.x === start.x && n.y === start.y && n.z === start.z, start);
    if (!p.ok || !follow(p.steps)) return false;
    for (const i of o.oreItem) { const n = actor.count(i); if (n) { heap.set(i, (heap.get(i) ?? 0) + n); actor.add(i, -n); } }
    log("deposit", {heap: heapTotal()}); takeKit(); return true;
  };

  takeKit(); log("start", {kit: Object.fromEntries(Object.keys(KIT).map(i => [i, actor.count(i)]))});
  while (st.seconds < o.maxSeconds) {
    sync(); o.tick?.(st.pos, world, st.seconds); // a hook for tests: the world may change under the miner (a torch broken)
    if (heapTotal() >= o.want) return finish("done");
    if (st.fails >= GIVE_UP || (st.blocked ?? 0) >= GIVE_UP_LEGS) return finish(`stuck: ${st.fails} plans in a row failed (${st.lastWhy})`);
    const c = ctx();
    if (c.light(st.pos.x, st.pos.y, st.pos.z) < c.minLight) { // cannot see: relight if it carries a torch, else step back to a lit cell
      log("dark");
      if (actor.has("torch") && kindAtOf(world)(st.pos.x, st.pos.y, st.pos.z) === K.AIR && actor.placeBlock([st.pos.x, st.pos.y, st.pos.z], "torch").ok) { st.seconds += 0.5; log("relit"); continue; }
      const back = planTo(n => ctx().light(n.x, n.y, n.z) >= c.minLight, start);
      if (back.ok && follow(back.steps)) { st.fails = 0; log("back to light"); continue; }
      return finish("stuck: dark and no way back to light");
    }
    if (carried() >= BASKET || heapTotal() + carried() >= o.want || actor.count("torch") <= TORCH_RESERVE) { // full basket, enough for the order, or low on torches: home
      const atHome = st.pos.x === start.x && st.pos.y === start.y && st.pos.z === start.z;
      if (atHome && heapTotal() + carried() < o.want && actor.count("torch") <= TORCH_RESERVE && !(o.depot.get("torch") > 0)) return finish("out of torches at the depot");
      if (!goHome()) { st.fails++; st.lastWhy = "no way home"; } else st.fails = 0;
      continue;
    }
    const open = openOre;
    const seen = st.peek?.length ? st.peek.filter(([x, y, z]) => open(x, y, z)) : senseOre(c, st.pos, open); // only what it sees now (or saw leaning over an edge)
    st.peek = null;
    if (seen.length) { if (!extractFrom(seen[0], c)) st.skip.add(seen[0].join()); continue; }
    if (!prospect()) continue;
  }
  return finish("time");

  /** Command. Plan to a node from which the ore is in reach, go, break every ore in reach. Returns false when the ore cannot be had (it is skipped from now on). */
  function extractFrom(cell, c) {
    const isCell = ([x, y, z]) => cell[0] === x && cell[1] === y && cell[2] === z;
    const p = planTo(n => reachOf(n).some(isCell), {x: cell[0], y: cell[1], z: cell[2]});
    if (!p.ok) { st.fails++; st.lastWhy = `ore at ${cell} ${p.reason}`; log("no way to ore", {cell, why: p.reason}); return false; }
    if (!follow(p.steps)) { st.fails++; st.lastWhy = "plan broke"; return true; } // plan again from where it stopped
    st.fails = 0;
    for (const r of reachOf(st.pos)) {
      if (!isOre(r[0], r[1], r[2])) continue;
      if (!safeToBreak(kindAtOf(world), r, "extract")) { st.skip.add(r.join()); log("ore left: unsafe to break", {cell: r}); continue; }
      const secs = actor.digSeconds(r[0], r[1], r[2]), b = actor.breakBlock(r);
      if (b.ok) { st.seconds += secs; log("ore", {cell: r, item: b.item}); sync(); }
    }
    return true;
  }
  /** Command. Dig on to the next place of the branch pattern (a new level re-rolls the lean). Returns true when it got there. */
  function prospect() {
    const lvl = Math.floor(st.k / (3 * Math.ceil(48 / 3) + 1));
    if (lvl !== st.level) { st.level = lvl; st.dir = leanTo(st.dir, roll(), st.pos, o.sixth ? o.sixth() : []); }
    const {anchor, to: t} = prospectLeg(start, st.dir, st.k), at = n => n.x === t.x && n.y === t.y && n.z === t.z;
    const fail = (why) => { st.blocked = (st.blocked ?? 0) + 1; st.lastWhy = `gallery to ${t.x},${t.y},${t.z}: ${why}`; log("gallery blocked", {to: [t.x, t.y, t.z], why}); st.k++; return false; };
    if (anchor && !segmentWithin(anchor, t)(st.pos)) { // first walk (or dig, if it must) to where the leg starts
      const w = planTo(n => n.x === anchor.x && n.z === anchor.z && Math.abs(n.y - anchor.y) <= 1, anchor);
      if (!w.ok) return fail(`way to the start: ${w.reason}`);
      const f = follow(w.steps, true); if (f === "saw") return true; if (!f) { st.fails++; st.lastWhy = "plan broke"; return false; }
    }
    const p = findPlan(ctx(), st.pos, at, {hint: t, within: anchor ? segmentWithin(anchor, t) : undefined}); // a leg's own line: its search is small, no budget retry
    if (!p.ok) return fail(p.reason);
    const f = follow(p.steps, true); if (f === "saw") return true; if (!f) { st.fails++; st.lastWhy = "plan broke"; return false; }
    st.fails = 0; st.blocked = 0; st.k++; return true;
  }
  function finish(ended) { log("end", {ended}); return {events, heap, seconds: st.seconds, ended, pos: st.pos, fell: st.fell, world}; }
}
