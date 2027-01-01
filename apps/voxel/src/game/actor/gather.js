/**
 * The gatherer's errand, made of the player's verbs and general over WHAT is gathered: walk to wild plant blocks of the wanted kinds (tall grass and reeds for fiber; the same errand serves berry bushes,
 * mushrooms, flowers or any forage the player harvests by breaking it), break each with the player's verb and time, pick up what it dropped, and carry the pack's goods to a crate. A plant that cannot be
 * reached is skipped and logged (errands.js optional steps); with nothing left to cut the errand stops and says what it found. Every figure here is invented, not approved by owner.
 *
 * Glossary: forage = the wild plant blocks a kind of goods comes from; goods = the item (key or "#tag") the errand is after; yield = what one cut gave (tall grass gives a fiber 35 times in 100: blockwork.js).
 */
import {ActorRefusal} from "./actor.js";
import {pickUp, SETTLE_SLACK} from "./errands.js";
import {nextDrop} from "./hunt.js";
import {PICKUP_DELAY} from "../droplist.js";

/** Blocks round a cut plant within which what it dropped is picked up (a drop flies a little before it lands). Not approved by owner. */
const DROP_RADIUS = 2;
/** Pure function. The key a cell is remembered by. @example cellKey({x: 1, y: 2, z: 3}) // "1,2,3" */
export const cellKey = c => `${c.x},${c.y},${c.z}`;

/**
 * Pure function. The steps of one trip: cut plants one after another (the nearest wanted plant not tried yet), pick up what each dropped, until the pack holds `target` more of the goods or no plant is left,
 * then carry the goods to the crate. Each `steps` step is an expansion (errands.js) that looks at the world when its turn comes.
 *
 * @param {object} o
 * @param {string} o.goods - the item (key or "#tag") the trip is after
 * @param {number} o.target - how many more of it to collect before going to the crate (what a trip should carry is the caller's to say)
 * @param {{x: number, y: number, z: number}} o.crate - where the goods are put
 * @param {(actor, tried: Set<string>) => {x: number, y: number, z: number}|null} o.find - the nearest wanted plant not in `tried` (cellKey), or null
 * @param {(cell) => Array} o.near - walk steps to within reach of a cell
 * @param {(cell) => Array} o.onto - walk steps onto a cell
 * @param {string} [o.what] - the plants' name for the refusal ("tall grass or reed")
 * @returns {Array} errand steps
 *
 * @example forageSteps({goods: "fiber", target: 10, crate: {x: 0, y: 0, z: 0}, find: () => null, near: () => [], onto: () => [], what: "tall grass"})[0].label // "note what is in the pack"
 */
export function forageSteps({goods, target, crate, find, near, onto, what = "plants"}) {
  const st = {start: 0, before: new Map(), tried: new Set(), points: [], cut: 0};
  const made = d => !st.before.has(d) || d.stack.n > st.before.get(d);
  const optional = steps => steps.map(s => ({...s, optional: true})); // a plant that cannot be reached or cut is skipped and logged
  const got = a => a.count(goods) - st.start;
  const triedDrops = new Set();

  const next = {label: "look for the next plant", steps: a => {
    if (got(a) >= target) return [];
    const cell = find(a, st.tried);
    if (!cell) return [];
    st.tried.add(cellKey(cell)); st.points.push([cell.x + 0.5, cell.z + 0.5]);
    return [
      ...optional(near(cell)),
      ...optional([{label: `cut the plant at ${cell.x},${cell.y},${cell.z}`, job: b => { const job = b.breakJob(cell); const finish = job.finish; job.finish = () => { st.cut++; return finish(); }; return job; }}]),
      pick,
      next,
    ];
  }};

  /** What the cut dropped: when something lies near, let it settle, walk onto it, pick it up. */
  const pick = {label: "pick up what it dropped", steps: a => {
    const d = nextDrop(a.realm.drops.list, a.body, st.points.slice(-1), DROP_RADIUS, triedDrops, made);
    if (!d) return [];
    triedDrops.add(d);
    const cell = {x: Math.floor(d.body.x), y: Math.floor(d.body.y), z: Math.floor(d.body.z)};
    return [{label: "wait for the drop to settle", job: () => ({verb: "wait", seconds: PICKUP_DELAY + SETTLE_SLACK, finish: () => ({})})}, ...optional(onto(cell)), ...optional([{label: "pick it up", job: pickUp}]), pick];
  }};

  return [
    {label: "note what is in the pack", job: a => ({verb: "check", seconds: 0, finish: () => { st.start = a.count(goods); st.before = new Map(a.realm.drops.list.map(d => [d, d.stack.n])); return {}; }})},
    next,
    {label: "carry the goods to the crate", steps: a => {
      if (got(a) <= 0) throw new ActorRefusal(st.cut ? `cut ${st.cut} ${what} and got no ${goods}` : `found no ${what} to cut`);
      return [...near(crate), {label: `put the ${goods} in the crate`, job: b => b.putJob(crate, goods, got(b))}];
    }},
  ];
}
