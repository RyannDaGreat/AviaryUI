/**
 * The farm errands of a villager, made only of the player's verbs (actor/actor.js): work a household's field (cut what is ripe, clear a cell, hoe it, sow it), feed a flock, gather its eggs
 * and kill a bird for meat. Each builder returns errand steps (actor/errands.js); `practising` makes each act train the villager (the time an act takes is the actor's skill law, actor/skilltime.js). Which villager does what and when is the Frontier's
 * business; these only say HOW, in the order a player would.
 */
import {blocks} from "../blocks.js";
import {PICKUP_DELAY, PICKUP_RADIUS} from "../droplist.js";
import {TILLABLE as HOE_TILLS} from "../gaps/handtools/rules.js";
import {CROP, FLOCK_CARE, PRACTICE} from "./numbers.js";
import {skillOfUnits} from "../actor/skilltime.js";
import {WHEAT_SEED_CHANCE} from "../gaps/larder/blockdefs.js";

/** Seconds a villager waits for a harvest or a bird's drops to settle before picking them up (the pickup delay and a little more; actor/errands.js has the same). Not approved by owner. */
const SETTLE_SECONDS = PICKUP_DELAY + 0.1;
/** Blocks from a cell within which one pickup also takes the drops of other cells: a little under the player's pickup radius (droplist.js PICKUP_RADIUS), so a drop thrown sideways is still reached. Not approved by owner. */
const SWEEP_COVER = PICKUP_RADIUS - 0.35;
const settle = {label: "wait for the drops to settle", job: () => ({verb: "wait", seconds: SETTLE_SECONDS, finish: () => ({})})};
/** The label of the step in which a farmer who has no work left waits in the field for the next crop to ripen (fieldErrand `stay`): spare time. */
export const WAIT_LABEL = "wait for the next crop";
/** Game seconds one wait for the next crop lasts before the field is looked at again: the look of an idle farmer (fieldwork.js LOOK_EVERY, 20); not approved by owner. */
const WAIT_SECONDS = 20;
const waiting = {label: WAIT_LABEL, job: () => ({verb: "wait", seconds: WAIT_SECONDS, finish: () => ({})})};
/** Picks up what lies at the feet (the player walks over it: no time). Nothing lying there is not a refusal: a cleared plant often drops nothing. */
const pickUp = {label: "pick up what dropped", steps: a => (a.realm.drops.pickableAt(a.feet, a.pickTag()).length ? [{label: "pick up", job: b => ({verb: "pickUp", seconds: 0, finish: () => ({got: b.realm.drops.pickableAt(b.feet, b.pickTag()).length ? b.collect() : []})})}] : [])}; // what lay there when the walk began may be gone when the farmer arrives (another farmer of the field took it): not a refusal

/** The verbs of an actor's jobs that are work and practise a skill (their skill is the actor's `skills[verb]`); waiting, picking up and walking are not. */
const PRACTISED_VERBS = new Set(["use", "break", "place", "useOnMob", "attack"]);

/**
 * Pure function. The acts a villager of a given skill has done: the inverse of skillOfUnits (numbers.js PRACTICE), so a villager given a skill carries on from it.
 *
 * @param {number} skill - 0 up to (not including) 100
 * @returns {number}
 *
 * @example unitsOfSkill(0) // 0
 * @example Math.round(unitsOfSkill(24.2)) // 20 (about U acts)
 */
export const unitsOfSkill = skill => PRACTICE.U * ((1 - skill / 100) ** (-1 / PRACTICE.alpha) - 1);

/**
 * Pure function (returns new steps; the actor's skills are written when a job lands). Wraps errand steps (`{label, job}`, `{label, steps}`, `{label, walk}`) so that every work job
 * counts one more act of its verb in `actor.acts[verb]` and sets `actor.skills[verb]` from it by the power law of practice (actor/skilltime.js skillOfUnits, numbers.js PRACTICE).
 * The act's time is not touched here: the actor's own verbs already put it through the skill law (actor.timeOf).
 *
 * @param {Array<object>} steps
 * @returns {Array<object>}
 *
 * @example practising([{label: "walk", walk: () => ({})}])[0].label // "walk"
 */
export function practising(steps) {
  return steps.map(step => {
    if (step.steps) return {...step, steps: a => practising(step.steps(a))};
    if (!step.job) return step;
    return {...step, job: a => {
      const job = step.job(a);
      if (!PRACTISED_VERBS.has(job.verb)) return job;
      return {...job, finish: (...args) => {
        const out = job.finish(...args), acts = a.acts ??= {};
        acts[job.verb] = (acts[job.verb] ?? unitsOfSkill(a.skills[job.verb] ?? 0)) + 1;
        a.skills[job.verb] = skillOfUnits(acts[job.verb], PRACTICE.U, PRACTICE.alpha);
        return out;
      }};
    }};
  });
}

/**
 * Pure function. What a cell of a field needs now, from the block keys of its soil and of the cell above it.
 *
 * @param {string|null} soil - key of the block the crop stands on
 * @param {string|null} above - key of the block above it (null for air)
 * @returns {"reap"|"grow"|"till"|"clear"|"none"} reap: a ripe crop; grow: a crop growing (leave it); till: bare soil to hoe; clear: a dead crop or a plant in the way; none: not field ground
 *
 * @example cellNeeds("tilled", "crop_wheat") // "reap"
 * @example cellNeeds("tilled", "crop_wheat_young") // "grow"
 * @example cellNeeds("tilled", null) // "till" (already tilled: the seed goes in)
 * @example cellNeeds("grass", null) // "till"
 * @example cellNeeds("grass", "tallgrass") // "clear"
 * @example cellNeeds("tilled", "dry_brush") // "clear"
 * @example cellNeeds("stone", null) // "none"
 */
export function cellNeeds(soil, above) {
  if (!(soil in HOE_TILLS) && !["tilled", "tilled_wet"].includes(soil)) return "none";
  if (above === null) return "till";
  if (above.startsWith("crop_")) return above.endsWith("_sprout") || above.endsWith("_young") ? "grow" : "reap"; // the ripe block has the crop's own key (crop_wheat)
  return "clear";
}

/**
 * Query. The item key a villager sows now: the seed if the pack has one, else the grain (real rules: grain is seed), else null.
 *
 * @param {{count: (key: string) => number}} actor
 * @param {string} seed - seed item key
 * @param {string} [grain] - grain item key
 * @returns {string|null}
 *
 * @example seedKeyOf({count: k => (k === "wheat" ? 2 : 0)}, "wheat_seeds", "wheat") // "wheat"
 * @example seedKeyOf({count: k => (k === "wheat" ? 2 : 0)}, "wheat_seeds") // null
 */
export const seedKeyOf = (actor, seed, grain) => (actor.count(seed) ? seed : grain && actor.count(grain) ? grain : null);

/**
 * Pure function. Seed the next sowing of a field needs, from what its cells need now: a cell with no crop needs one; a cell with a crop standing will give back `seedBack` of one when cut
 * (the crop's own seed drop), so it needs the rest. Rounded up: a part of a seed is a seed.
 *
 * @param {string[]} needs - cellNeeds of each cell ("reap" | "grow" | "till" | "clear" | "none")
 * @param {number} seedBack - seed a cut crop gives back, 0 up to 1 (larder WHEAT_SEED_CHANCE)
 * @returns {number}
 *
 * @example seedNeeded(["till", "clear", "grow", "reap", "none"], 0.9) // 3 (2 bare cells, and 0.2 of a seed for the two crops standing)
 * @example seedNeeded(["till", "till", "till"], 0.9) // 3 (a field dead in winter: every cell needs a seed)
 * @example seedNeeded([], 0.9) // 0
 */
export const seedNeeded = (needs, seedBack) => Math.ceil(needs.reduce((n, need) => n + (need === "till" || need === "clear" ? 1 : need === "reap" || need === "grow" ? 1 - seedBack : 0), 0));

/**
 * Pure function. Whether sowing now still ripens before the frost: a crop needs `CROP.daysToRipeDry` days of growth dry (half wet) at the speed of summer.
 *
 * @param {number} daysToFrost - days of growth (at the speed of summer) left before the frost: farm/fields.js growthBeforeFrost (0 in winter, when frost kills what is sown); the plain days until winter (daysToFrost) when the season's speed is passed as `growth`
 * @param {boolean} wet - whether the soil is watered
 * @param {number} [growth] - the season's growth speed (1 in summer)
 * @returns {boolean}
 *
 * @example worthSowing(5, false) // true (3 days needed)
 * @example worthSowing(2, false) // false
 * @example worthSowing(2, true) // true (watered: 1.5 days)
 * @example worthSowing(-1, true) // false
 */
export const worthSowing = (daysToFrost, wet, growth = 1) => daysToFrost > (CROP.daysToRipeDry * (wet ? 0.5 : 1)) / growth;

/**
 * Query. The next piece of work in a field: the nearest cell that needs something, a ripe crop before anything else when `reapFirst` (frost is near).
 *
 * @param {(x: number, y: number, z: number) => number} getBlock
 * @param {Array<{x: number, y: number, z: number}>} soils - the soil blocks of the field (the cell of the crop is the one above)
 * @param {{x: number, z: number}} from - where the villager stands
 * @param {{reapFirst?: boolean, canSow?: (soil, act) => boolean, prepare?: boolean, busy?: (soil) => boolean}} [o] - busy(soil): the cell is taken by another farmer of the field (skipped); canSow(soil, act): whether a seed may go in that soil now (frost, seeds in the pack); prepare: bare soil that cannot be sown now is hoed all the same, to be ready when sowing time comes (it stays tilled), after all the other work
 * @returns {{soil: object, act: "reap"|"till"|"clear", sow: boolean}|null} null: nothing to do
 *
 * @example nextWork(() => 0, [], {x: 0, z: 0}) // null
 */
export function nextWork(getBlock, soils, from, {reapFirst = false, canSow = () => true, prepare = false, busy = () => false} = {}) {
  const key = (x, y, z) => { const id = getBlock(x, y, z); return id > 0 ? blocks[id].key : null; };
  const jobs = [];
  for (const soil of soils) {
    if (busy(soil)) continue; // another farmer of the field is at this cell (he cuts, hoes and sows it: a second would find it changed under him)
    const act = cellNeeds(key(soil.x, soil.y, soil.z), key(soil.x, soil.y + 1, soil.z)), sow = canSow(soil, act), hoed = ["tilled", "tilled_wet"].includes(key(soil.x, soil.y, soil.z));
    if (act === "none" || act === "grow") continue;
    const prep = act === "till" && !sow; // bare soil nobody will sow now: left alone, or hoed ahead (prepare) when it is not hoed yet
    if (prep && (!prepare || hoed)) continue;
    jobs.push({soil, act, sow, late: reapFirst && act !== "reap" ? 1 : 0, prep: prep ? 1 : 0, d: Math.hypot(soil.x + 0.5 - from.x, soil.z + 0.5 - from.z)});
  }
  jobs.sort((p, q) => p.late - q.late || p.prep - q.prep || p.d - q.d); // with frost near, every ripe crop before any other work; getting ground ready after all work that is for today
  return jobs.length ? {soil: jobs[0].soil, act: jobs[0].act, sow: jobs[0].sow} : null;
}

/**
 * Query. The steps of one piece of field work, the player's way: walk within reach, then cut and clear, hoe, and sow if `sow` (the seed is looked for when its turn comes: the harvest may have given it).
 *
 * @param {{soil: object, act: string, sow: boolean}} work - from nextWork
 * @param {{hoe: string, seed: string, grain?: string, near: Function, onto: Function}} tools - grain: the item that is sown when the pack has no seed (the real rules: grain is seed)
 * @param {(cell) => string|null} keyOf - block key at a cell
 * @returns {Array<object>} errand steps: a cut crop's drops are picked up at once, at the cell (sweepCell), as the player takes what he has just cut, not at the end of the day when the stay is over
 */
export function workSteps({soil, act, sow}, {hoe, seed, grain, near, onto}, keyOf) {
  const crop = {x: soil.x, y: soil.y + 1, z: soil.z}, tilled = ["tilled", "tilled_wet"].includes(keyOf(soil));
  const cut = act === "till" ? [] : [...near(crop), {label: "cut the crop", job: a => a.breakJob(crop)}];
  const hoeing = tilled ? [] : [{label: "hoe the soil", job: a => a.useJob(soil, hoe)}];
  const sowing = {label: "sow the seed", steps: a => { const key = seedKeyOf(a, seed, grain); return key ? [{label: "sow the seed", job: b => b.useJob(soil, key)}] : []; }};
  if (act === "till" && !sow) return [...near(soil), ...hoeing]; // ground made ready ahead: hoed, not sown
  return [...cut, ...(sow ? [...near(soil), ...hoeing, sowing] : []), ...(act === "till" ? [] : [sweepCell(crop, onto)])];
}

/**
 * Command-free builder (returns a step that expands when its turn comes). Picks up what a cut at `cell` dropped: waits for a drop younger than the pickup delay (the sowing before it usually took longer), walks onto the
 * cell and picks up everything of this farmer's field within the player's pickup radius (wheat and seed). Nothing lying there (the crop dropped nothing, or another farmer took it): no steps.
 *
 * @param {{x: number, y: number, z: number}} cell - where the crop stood
 * @param {Function} onto - walk steps that put the body onto a cell (actorwork.js onto)
 * @returns {object} one expanding step
 */
export const sweepCell = (cell, onto) => ({label: "sweep up the cut", steps: a => {
  const tag = a.pickTag(), mine = a.realm.drops.list.filter(d => (tag === null || d.tag === tag) && Math.hypot(d.body.x - cell.x - 0.5, d.body.z - cell.z - 0.5) < PICKUP_RADIUS);
  return mine.length ? [...(mine.some(d => d.age <= PICKUP_DELAY) ? [settle] : []), ...onto(cell), pickUp] : [];
}});

/**
 * Command-free builder (returns a step that expands as it goes). Sweeps up what the cuts dropped: waits once for the drops to settle, then walks onto the nearest cell with something lying, picks up
 * (the pickup takes everything within the player's pickup radius of the feet), and goes on to the nearest cell not yet covered, as a player walks a row.
 *
 * @param {Array<{x: number, y: number, z: number}>} lying - cells where drops lie (emptied as they are covered)
 * @param {{onto: Function}} tools
 * @returns {Array<object>} steps
 */
export function gatherSteps(lying, {onto}) {
  const next = {label: "sweep up the drops", steps: a => {
    if (!lying.length) return [];
    lying.sort((p, q) => Math.hypot(p.x + 0.5 - a.body.x, p.z + 0.5 - a.body.z) - Math.hypot(q.x + 0.5 - a.body.x, q.z + 0.5 - a.body.z));
    const [cell] = lying.splice(0, 1);
    for (let i = lying.length - 1; i >= 0; i--) if (Math.hypot(lying[i].x - cell.x, lying[i].z - cell.z) <= SWEEP_COVER) lying.splice(i, 1); // the pickup at this cell takes these too
    return [...onto(cell), pickUp, next];
  }};
  return lying.length ? [settle, next] : [];
}

/**
 * Command-free builder (returns a step that expands as it goes). Works a field: again and again the next piece of work (nextWork) until none is left or `stop(actor)` says the day is over,
 * then walks to the chest with what was harvested. The acts train the villager (practising); their time is the actor's skill law.
 *
 * @param {object} ctx
 * @param {(x: number, y: number, z: number) => number} ctx.getBlock
 * @param {Array<{x: number, y: number, z: number}>} ctx.soils - the soil blocks of the household's field
 * @param {{hoe?: string, seed?: string, grain?: string, near: Function, onto: Function}} ctx.tools - item keys (grain: sown when no seed is left, and kept back as seed when the harvest is carried to the chest), and the walk steps that put the body in reach (frontier/world/actorwork.js `near`, `onto`)
 * @param {{x: number, y: number, z: number}} [ctx.chest] - where the harvest goes; none: it stays in the pack
 * @param {(actor) => number} ctx.daysToFrost - game days until winter now
 * @param {(actor) => boolean} [ctx.stop] - true when the villager has done enough for now
 * @param {(actor) => boolean} [ctx.more] - asked with the actor when no work is left before frost (and `forage(actor)`: the cell of a seed grass to cut when the pack has no seed, or null): takes more ground into `soils` and returns true (farm/land.js takeGround), or false (no ground, no seed, or the field is big enough)
 * @param {() => number} [ctx.chestHas] - grain in the chest now (the grain is the seed: with none in the pack the villager fetches it from the chest before any cell is let go)
 * @param {(cells: object[]) => void} [ctx.fallow] - asked with the bare cells when it is time to sow, no seed is in the pack and none can be found: the household lets them go (the field shrinks)
 * @param {{crate: object, has: () => number, name: string}|Array<{crate: object, has: () => number, name: string}>} [ctx.home] - more crates (one, or a list tried in order): a second crate that holds the household's grain (the house crate, where bought grain is put): the seed is fetched from the field's chest first, else from here (`name`: the word in the step's label)
 * @param {() => number} [ctx.seedWanted] - seed the ground the farmer wants to take would need beyond the seed he holds (0: none wanted); it is fetched from a crate, else `buySeed` is called
 * @param {(actor, units: number) => void} [ctx.buySeed] - sends the farmer to buy `units` of grain for seed (a shop errand); no crate had any
 * @param {{key: string, gaps: () => object[], placed: (cell) => void, short: (n: number) => void, doing?: (on: boolean) => void}} [ctx.fence] - the household's own fence, OPTIONAL work done only when no other work is left (nothing in the game eats or tramples a crop): `gaps()` the cells where a post is wanted round the field now; `key` the item set there (the posts it broke lie in the field and are swept up first); `placed(cell)` is told of each post set; `short(n)` is told when n gaps are left, nothing else is to do and the pack has no post; `doing(on)` is told that the steps now running are this spare-time work (true) or not (false)
 * @param {(actor) => number} [ctx.growthLeft] - days of crop growth (at the speed of summer) left before the frost (fields.js growthBeforeFrost): a cell is sown only when a crop sown now can ripen in it (worthSowing); default: `daysToFrost`. `more(actor, spare)` is told the seed in the pack beyond what the field's cells need
 * @param {boolean} [ctx.noHoe] - the farmer holds no hoe: the crops standing are cut and the cut cells sown again (they are tilled), but no bare ground is hoed and no new ground is taken (a ripe crop needs no tool; a player cuts it by hand)
 * @param {boolean} [ctx.stay] - with no work left the farmer does not walk to the chest: he sweeps up the drops and waits in the field (WAIT_LABEL) and looks again, so the pack goes to the chest once, when `stop` says the day is over (default false: the errand ends and he takes the harvest to the chest at once)
 * @param {Map<string, object>} [ctx.busy] - "x,z" of a cell -> the actor at it: shared by every farmer of one field, so two of them never take the same cell (the cell is kept while its steps run and let go when the next piece of work is chosen; FieldWork.drop lets go of what an ended errand held)
 * @returns {Array<object>} one expanding step
 */
export function fieldErrand({getBlock, soils, tools, noHoe = false, stay = false, chest = null, chestHas = () => 0, home = null, seedWanted = null, buySeed = null, daysToFrost, stop = () => false, more = null, forage = null, fallow = null, fence = null, growthLeft = null, busy = new Map()}) {
  const {hoe = "copper_hoe", seed = "wheat_seeds", grain} = tools, keyOf = c => { const id = getBlock(c.x, c.y, c.z); return id > 0 ? blocks[id].key : null; };
  const sowable = a => a.count(seed) + (grain ? a.count(grain) : 0); // seed in the pack, and grain that can be sown as seed
  const isTilled = soil => ["tilled", "tilled_wet"].includes(keyOf(soil));
  const needsOf = () => soils.map(soil => cellNeeds(keyOf(soil), keyOf({x: soil.x, y: soil.y + 1, z: soil.z})));
  const cellKey = soil => `${soil.x},${soil.z}`, taken = a => soil => busy.has(cellKey(soil)) && busy.get(cellKey(soil)) !== a;
  const next = {label: "the next piece of field work", steps: a => {
    for (const [k, who] of busy) if (who === a) busy.delete(k); // the cell the last piece of work was at is free again
    fence?.doing?.(false); // the fence is optional work (below): the time of any other step is not spare time
    if (stop(a)) return finish(a);
    const left = daysToFrost(a), grow = growthLeft ? growthLeft(a) : left, reapFirst = left <= CROP.warnDays;
    const canSow = (soil, act) => worthSowing(grow, keyOf(soil) === "tilled_wet") && (act !== "till" || sowable(a) > 0); // a cut crop gives seeds back, bare soil needs one in the pack
    const find = () => nextWork(getBlock, soils, {x: a.body.x, z: a.body.z}, {reapFirst, canSow, prepare: !noHoe, busy: soil => taken(a)(soil) || (noHoe && !isTilled(soil))}); // bare soil that cannot be sown now is hoed ahead, after the rest
    const spare = () => sowable(a) - seedNeeded(needsOf(), WHEAT_SEED_CHANCE); // seed in the pack beyond what the cells already in the field need: what a new cell can be given
    let work = find();
    if (!work && more && !noHoe && more(a, spare())) work = find(); // the work is done and the field is too small: more ground (`more` adds cells to `soils` and says so), at any time of the year: in the dead months it is made ready for the spring
    const bare = () => soils.filter(soil => cellNeeds(keyOf(soil), keyOf({x: soil.x, y: soil.y + 1, z: soil.z})) === "till");
    const store = [chest && {crate: chest, has: chestHas, name: "chest"}, ...[home].flat()].filter(Boolean).find(s => s.has() > 0), fetch = n => [...tools.near(store.crate), {label: `take seed grain from the ${store.name}`, job: b => b.takeJob(store.crate, grain, Math.min(n, store.has()))}, next];
    if (!work && grain && store && worthSowing(grow, false) && !sowable(a) && bare().length) return fetch(bare().length); // the household's own grain is the seed: fetched from the crate (the field's, else the house's) before the cells are let go
    const want = grain && seedWanted ? seedWanted() : 0; // seed that new ground the farmer wants would take: set by `more` when it pays him but he holds no seed to spare
    if (!work && want > 0 && store) return fetch(want); // the grain in the crate is the seed of the new ground
    if (!work && want > 0 && buySeed) buySeed(a, want); // none in the crates: the farmer is sent to buy grain for seed (he is told, and the field is looked at again)
    if (!work && forage && left > 0 && !sowable(a)) { // no seed to sow: cut grass beside the field, a bit of its seed comes with the cut (the larder's grass seed chance), as a player gets seed
      const grass = forage(a);
      if (grass) return [...tools.near(grass), {label: "cut grass for seed", job: b => b.breakJob(grass)}, ...gatherSteps([grass], tools), next]; // the seed is picked up at once, so the next look finds it in the pack
    }
    if (!work && fallow && worthSowing(grow, false) && !sowable(a)) fallow(bare()); // bare soil, time to sow, no seed and none to be found: the household cannot sow it and lets it go
    const gaps = !work && fence ? fence.gaps() : []; // the fence is optional work: set when nothing else is to do, never in the way of taking ground, hoeing, sowing or reaping (nothing in the game eats or tramples a crop)
    if (gaps.length && a.count(fence.key)) { // a post where the field is open, the player's way: walk up, set it
      gaps.sort((p, q) => Math.hypot(p.x + 0.5 - a.body.x, p.z + 0.5 - a.body.z) - Math.hypot(q.x + 0.5 - a.body.x, q.z + 0.5 - a.body.z));
      const [cell] = gaps;
      fence.doing?.(true);
      return [...tools.near(cell), {label: "set a fence post", job: b => { const job = b.placeJob(cell, fence.key); return {...job, finish: (...args) => { const out = job.finish(...args); fence.placed(cell); return out; }}; }}, next];
    }
    if (gaps.length) fence.short(gaps.length);
    if (work) busy.set(cellKey(work.soil), a);
    if (work) return [...workSteps(work, {hoe, seed, grain, near: tools.near, onto: tools.onto}, keyOf), next];
    return stay ? [waiting, next] : finish(a); // no work left: a player sweeps up what the cuts dropped and stays in the field for the next crop; the harvest goes to the chest once, when the day ends (stop)
  }};
  const keepBack = a => Math.max(0, Math.min(grain ? a.count(grain) : 0, seedNeeded(needsOf(), WHEAT_SEED_CHANCE) - a.count(seed))); // grain kept as the seed of the next sowing: what the field needs, less the seed already in the pack and what the standing crops give back
  const deliver = {label: "take the harvest to the chest", steps: a => { const n = (grain ? a.count(grain) : a.count("wheat")) - keepBack(a); return chest && n > 0 ? [...tools.near(chest), {label: "put the harvest in the chest", job: b => b.putJob(chest, "wheat", n)}] : []; }};
  const finish = () => [deliver];
  return practising([next]);
}

/**
 * Pure function. The birds of a flock a villager should feed now: hungry ones (the bar below `FLOCK_CARE.feedBelow`), the hungriest first.
 *
 * @param {Array<{needs?: {hunger: number}, removed?: boolean}>} birds
 * @returns {Array<object>}
 *
 * @example feedList([{needs: {hunger: 0.9}}, {needs: {hunger: 0.2}}, {needs: {hunger: 0.5}}]).map(b => b.needs.hunger) // [0.2, 0.5]
 */
export const feedList = birds => birds.filter(b => !b.removed && b.needs && b.needs.hunger < FLOCK_CARE.feedBelow).sort((p, q) => p.needs.hunger - q.needs.hunger);

/**
 * Pure function. The roosters to kill for meat: all but one for every `FLOCK_CARE.hensPerRooster` hens (a flock with no hens keeps none), the extra ones in the order given.
 *
 * @param {Array<{variant: {sex: string, young?: boolean}}>} birds - the grown birds of one yard
 * @returns {Array<object>}
 *
 * @example surplusRoosters([{variant: {sex: "rooster"}}, {variant: {sex: "rooster"}}, {variant: {sex: "hen"}}]).length // 1 (one hen keeps one rooster)
 * @example surplusRoosters([{variant: {sex: "hen"}}]).length // 0
 */
export function surplusRoosters(birds) {
  const grown = birds.filter(b => !b.variant.young), hens = grown.filter(b => b.variant.sex === "hen").length, roosters = grown.filter(b => b.variant.sex === "rooster");
  return roosters.slice(Math.max(Math.ceil(hens / FLOCK_CARE.hensPerRooster), hens ? 1 : 0));
}

/** Command-free builder. A bird's cell (where it stands), for a walk. @param {{body: object}} mob */
const cellOf = mob => ({x: Math.floor(mob.body.x), y: Math.floor(mob.body.y), z: Math.floor(mob.body.z)});

/**
 * Command-free builder. Feeds each hungry bird of a flock with the feed in the pack, one after the other, walking up to each (the bird is looked at again when its turn comes: it may have been fed or have moved).
 *
 * @param {Array<object>} birds - mobs of the flock
 * @param {{feed?: string, nearMob: (mob) => Array<object>}} tools - nearMob: the walk steps that put the body within a creature's reach and keep up with it (rt.actors.nearMob(mob))
 * @returns {Array<object>} errand steps
 */
export function feedFlockSteps(birds, {feed = "wheat", nearMob}) {
  const one = bird => ({label: "feed a bird", steps: a => (feedList([bird]).length && a.count(feed) ? [...nearMob(bird), {label: "feed the bird", job: b => b.useOnMobJob(bird, feed)}] : [])});
  return practising(feedList(birds).map(one));
}

/**
 * Pure function. Which eggs a keeper takes: the plain ones always; the fertile ones only when the flock already has the hens the household wants (they would hatch hens it does not need, so it
 * eats them), else they are left for the hens to sit on. A choice by need (eat now or grow the flock), not a ban: a keeper who always takes every fertile egg never gets chicks.
 *
 * @param {number} hens - grown hens in the flock
 * @param {{plain: number, fertile: number}} ids - item ids
 * @param {number} [wanted] - hens the household wants
 * @returns {number[]} item ids to take
 *
 * @example eggsToTake(2, {plain: 7, fertile: 8}) // [7] (two hens: the fertile eggs are left to hatch)
 * @example eggsToTake(4, {plain: 7, fertile: 8}) // [7, 8] (the flock is as big as wanted: they eat the fertile eggs too)
 */
export const eggsToTake = (hens, ids, wanted = FLOCK_CARE.hensWanted) => (hens >= wanted ? [ids.plain, ids.fertile] : [ids.plain]);

/**
 * Command-free builder. Gathers the eggs lying near the flock that the keeper takes (eggsToTake): walks onto each and picks it up.
 *
 * @param {{list: Array<{body: object, stack: {id: number, n: number}}>}} drops - the realm's DropList
 * @param {number|number[]} eggIds - item id of a plain egg, or the ids to take (eggsToTake)
 * @param {{x: number, z: number}} yard - the middle of the flock
 * @param {number} radius - blocks round the yard
 * @param {{onto: Function}} tools
 * @returns {Array<object>} one expanding step
 */
export function gatherEggsSteps(drops, eggIds, yard, radius, {onto}) {
  const ids = [eggIds].flat(), eggs = () => drops.list.filter(d => ids.includes(d.stack.id) && Math.hypot(d.body.x - yard.x, d.body.z - yard.z) <= radius);
  const next = {label: "gather an egg", steps: () => { const e = eggs()[0]; return e ? [...onto({x: Math.floor(e.body.x), y: Math.floor(e.body.y), z: Math.floor(e.body.z)}), pickUp, next] : []; }};
  return [next];
}

/**
 * Command-free builder. Kills a bird for meat: walks up, swings until it is dead (the actor's attackJob is one swing), waits for the drops and picks them up.
 *
 * @param {object} bird - a mob
 * @param {{weapon?: string, nearMob: Function, onto: Function}} tools
 * @returns {Array<object>} errand steps
 */
export function cullSteps(bird, {weapon, nearMob, onto}) {
  const swing = {label: "strike the bird", steps: a => (bird.removed || bird.health <= 0 ? [] : [{label: "strike", job: b => b.attackJob(bird, weapon)}, swing])};
  return [...practising([{label: "walk up", steps: () => nearMob(bird)}, swing]), settle, {label: "walk onto the drops", steps: () => onto(cellOf(bird))}, pickUp];
}
