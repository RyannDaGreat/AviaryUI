/**
 * The hunter's errand, made of the player's verbs: walk through the woods looking for game by SIGHT (what the Frontier's sight rule lets a person see: near enough, lit, nothing opaque between),
 * close in to bow range on foot, loose arrows (actor.shootJob: the player's aim, flight and blow), follow what is wounded and out of sight to where it was last seen, and when it is dead gather
 * the drops it left and the arrows that came down (the meat and the hide are required, an arrow out of reach is skipped and counted as lost), and carry the catch to a crate. One errand is one kill.
 * Nothing here is a number of the game's: the errand only asks the world (`tools`) and the verbs. Every figure is invented and not approved by owner.
 *
 * Glossary: prey = a live creature of a hunted kind; seen = prey the hunter's eyes reach now; landed arrow = an arrow of this hunt that has come down as a drop (arrows.js `landed`); bounty = the goods of the catch (meat, hide).
 */
import {ActorRefusal} from "./actor.js";
import {pickUp, SETTLE_SLACK} from "./errands.js";
import {PICKUP_DELAY} from "../droplist.js";
import {ITEM} from "../items.js";
import {GUNS} from "../military/data.js";
import {distance, eyeOf, aimPointOf} from "./reach.js";

/** Seconds added to an arrow's flight time (distance / speed) before the hunter looks at the prey again: the thump, and the creature to fall. Not approved by owner. */
const FLIGHT_SLACK = 0.5;
/** Blocks round the place a creature fell, and round each arrow that came down, within which a drop of the hunt is gathered. Not approved by owner. */
const GATHER_RADIUS = 4;
/** Walks to close in on one creature, with no shot between, that are tried before the hunter goes round another way (a creature that ran, or stands where no place within reach can be reached, is not chased for ever). Not approved by owner: 2. */
const CLOSE_IN_TRIES = 2;
/** Radians the search turns between one leg and the next: the golden angle (about 137.5 degrees), so successive legs fan out over the woods and do not retrace each other. */
export const GOLDEN_ANGLE = 2.399963;

/**
 * Pure function. The drop of the hunt nearest to a hunter that is worth walking to: made since the hunt began, within `radius` of one of the points, and not tried yet.
 *
 * @param {Array<{id?: number, body: {x: number, y: number, z: number}, stack: {n: number}}>} drops - the realm's drop list
 * @param {{x: number, z: number}} from - the hunter
 * @param {number[][]} points - [x, z] where the creature fell and where each arrow came down
 * @param {number} radius
 * @param {Set<object>} tried - drops already walked to (a pickup that did not take them is not tried again)
 * @param {(drop: object) => boolean} made - whether the drop is the hunt's (not one that lay there before: errands.js madeSince)
 * @returns {object|null}
 *
 * @example nextDrop([{body: {x: 3, y: 0, z: 0}, stack: {n: 1}}, {body: {x: 9, y: 0, z: 0}, stack: {n: 1}}], {x: 0, z: 0}, [[3, 0]], 4, new Set(), () => true).body.x // 3
 * @example nextDrop([{body: {x: 30, y: 0, z: 0}, stack: {n: 1}}], {x: 0, z: 0}, [[3, 0]], 4, new Set(), () => true) // null (too far from where anything fell)
 */
export function nextDrop(drops, from, points, radius, tried, made) {
  let best = null, bestD = Infinity;
  for (const d of drops) {
    if (tried.has(d) || !made(d) || !points.some(([x, z]) => Math.hypot(d.body.x - x, d.body.z - z) <= radius)) continue;
    const dist = Math.hypot(d.body.x - from.x, d.body.z - from.z);
    if (dist < bestD) { best = d; bestD = dist; }
  }
  return best;
}

/**
 * Pure function. The heading (radians) of the n-th leg of a search that starts toward `first`: each leg turns the golden angle from the one before.
 *
 * @param {number} first - radians
 * @param {number} n - 0 for the first leg
 * @returns {number}
 *
 * @example searchHeading(0, 0) // 0
 * @example searchHeading(0, 2).toFixed(3) // "4.800"
 */
export const searchHeading = (first, n) => first + n * GOLDEN_ANGLE;

/**
 * Near-pure function (builds the steps; the steps keep the hunt's own fresh state, and look at the world through `tools` when their turn comes). The steps of one hunt. Each `steps` step is an expansion (errands.js): it looks at the world when its turn comes.
 *
 * @param {object} tools
 * @param {string} [tools.bow] - the bow's item key
 * @param {string} [tools.arrow] - the arrow's item key (the plain arrow: actor.js shootJob looses only that)
 * @param {string[]} [tools.goods] - item keys of the bounty carried to the crate
 * @param {{x: number, y: number, z: number}} tools.crate - the container the bounty is put in
 * @param {() => number} tools.range - blocks the hunter closes in to before it looses NOW: read from his own record of hits and misses each time (frontier/world/huntrange.js rangeOf)
 * @param {Array<{dist: number, hit: boolean}>} [tools.record] - his record of shots; every arrow that has come down is added (dist: blocks from his eye to the creature when he loosed, hit: it struck a creature)
 * @param {(actor) => object[]} tools.prey - the live prey of the world
 * @param {(actor, mob) => boolean} [tools.clear] - whether an arrow from his eye to the creature meets no solid block (leaves are solid to an arrow though the sight rule sees through them): he looses only along a clear line, else he closes in or moves
 * @param {(actor, mob) => boolean} tools.sees - whether the hunter's eyes reach the creature now (light, distance, nothing opaque between)
 * @param {(mob, range) => object} tools.closeIn - a walk step (actorwork.js nearMobStep) to within `range` of a creature
 * @param {(mob) => object} [tools.reachCarcass] - a walk step to within hand's reach of a carcass (a person's kill lies where it fell, carcass.js); needed when the world leaves carcasses
 * @param {(actor, heading: number) => object|null} tools.searchSpot - a standing place a search leg walks to along a heading, or null
 * @param {(actor, point: {x: number, z: number}) => object|null} tools.goNear - a standing place near a point
 * @param {(cell) => object[]} tools.near - walk steps to within reach of a cell
 * @param {(cell) => object[]} tools.onto - walk steps onto a cell
 * @param {() => boolean} tools.dusk - whether the hunter's day is over
 * @param {(actor) => object|null} [tools.knownSpot] - a standing place near where game is remembered to have been (each remembered place is offered once), or null: the search goes where game is known before it walks on blindly
 * @returns {object[]} errand steps
 *
 * @example huntSteps({crate: {x: 0, y: 0, z: 0}, range: () => 12, prey: () => [], sees: () => false, closeIn: () => ({}), searchSpot: () => null, goNear: () => null, near: () => [], onto: () => [], dusk: () => false})[0].label // "take the bow in hand"
 */
export function huntSteps({bow = "hunting_bow", arrow = "rnd_arrow", goods = ["chop", "hide"], crate, range, record = [], prey, sees, clear = () => true, closeIn, reachCarcass, searchSpot, goNear, near, onto, dusk, knownSpot = () => null}) {
  const st = {prey: null, preyAt: null, lastSeen: null, before: new Map(), points: [], tried: new Set(), arrows: [], legs: 0, heading: 0, arrowsStart: 0, bountyStart: 0};
  const made = d => !st.before.has(d) || d.stack.n > st.before.get(d);
  const seen = a => prey(a).filter(m => sees(a, m)).sort((p, q) => distance(a.feet, [p.body.x, p.body.y, p.body.z]) - distance(a.feet, [q.body.x, q.body.y, q.body.z]));
  const dead = m => m.removed || m.health <= 0;
  /**
   * The steps that close in on a creature out of range. The walk is OPTIONAL: a creature that ran while he walked (the walk "did not arrive"), or stands where no way leads (cannot walk, no place within reach), ends that walk only, and the
   * hunt looks again from where he stands (sees it again, aims at where it is now). After CLOSE_IN_TRIES walks at the same creature with no shot between, he goes round another way (a search leg) instead of walking at it again.
   */
  const closeSteps = (a, target) => {
    if (st.close?.target !== target || st.close.shots !== st.arrows.length) st.close = {target, shots: st.arrows.length, tries: 0};
    if (st.close.tries >= CLOSE_IN_TRIES) { st.close = null; return [{label: "go round another way to get at it", optional: true, walk: a2 => searchSpot(a2, searchHeading(st.heading, st.legs++))}, hunt]; }
    st.close.tries++;
    return [{...closeIn(target, range()), optional: true}, hunt];
  };
  const optionalFor = (drop, steps) => steps.map(s => ({...s, optional: drop.stack.id === ITEM[arrow]})); // an arrow out of reach is skipped and counted; meat and hide are required

  /** The next drop to gather: walk onto it and pick it up, then look again. */
  const gather = {label: "gather what the hunt left", steps: a => {
    const d = nextDrop(a.realm.drops.list, a.body, st.points, GATHER_RADIUS, st.tried, made);
    if (!d) return [];
    st.tried.add(d);
    const cell = {x: Math.floor(d.body.x), y: Math.floor(d.body.y), z: Math.floor(d.body.z)};
    const ripen = {label: "wait until it can be picked up", job: () => ({verb: "wait", seconds: Math.max(0, PICKUP_DELAY + SETTLE_SLACK - d.age), finish: () => ({})})}; // a drop is not pickable for PICKUP_DELAY game seconds after it lands (droplist.js): a player waits, so does he, however long a frame is
    return [...optionalFor(d, onto(cell)), ...optionalFor(d, [ripen, {label: "pick it up", job: pickUp}]), gather];
  }};

  /** The carcass of what he killed lies where it fell: he walks to it and butchers it on the spot; the goods fall from the butchering. A creature that left no carcass (the world drops goods at the kill) needs none. */
  const butcher = {label: "butcher the carcass", steps: () => {
    const m = st.prey;
    if (!m.carcass || m.removed) return [];
    if (!reachCarcass) throw new ActorRefusal(`the ${m.kind ?? "creature"} lies as a carcass and there is no way to walk to it`);
    return [{...reachCarcass(m), label: `walk to the ${m.kind ?? "creature"} that lies there`}, {label: `butcher the ${m.kind ?? "creature"}`, job: b => b.butcherJob(m)}];
  }};

  /** What is left to do once the creature has fallen: butcher it where it lies, let its drops land, gather them and the arrows, count the arrows, carry the bounty to the crate. */
  const home = [
    butcher,
    {label: "wait for the drops to settle", job: () => ({verb: "wait", seconds: PICKUP_DELAY + SETTLE_SLACK, finish: () => ({})})},
    gather,
    {label: "count the arrows", job: a => ({verb: "check", seconds: 0, finish: () => ({shots: st.arrows.length, arrowsBack: a.count(arrow) - (st.arrowsStart - st.arrows.length), lost: st.arrowsStart - a.count(arrow)})})},
    {label: "carry the catch to the crate", steps: a => {
      const bring = goods.filter(g => a.count(g) > st.bountyStart[g]);
      if (!bring.length) throw new ActorRefusal(`brought nothing home (no ${goods.join(" or ")} in the pack)`);
      return [...near(crate), ...bring.map(g => ({label: `put the ${g} in the crate`, job: b => b.putJob(crate, g, b.count(g) - st.bountyStart[g])}))];
    }},
  ];

  /** One look at the world: the creature fell (go home), or it is seen (close in or loose), or it is lost from sight (go to where it was), or nothing is seen (walk on, or give up at dusk). */
  const hunt = {label: "hunt", steps: a => {
    if (!a.has(bow)) throw new ActorRefusal(`has no ${bow}: it broke, or was never in the pack`);
    if (st.prey && dead(st.prey)) { // it fell: the hunter goes home with it only if it saw it fall or finds it where it was last seen; a wounded creature that dies out of sight is lost
      if (sees(a, st.prey)) { st.points[0] = [st.prey.body.x, st.prey.body.z]; return home; }
      if (!st.lastSeen) throw new ActorRefusal(`lost the wounded ${st.prey.kind ?? "creature"} out of sight`);
      const at = st.lastSeen; st.lastSeen = null;
      return [{label: "go to where the wounded creature was last seen", optional: true, walk: a2 => goNear(a2, at)}, hunt];
    }
    const here = seen(a), target = here.includes(st.prey) ? st.prey : here[0] ?? null;
    if (target) {
      st.prey = target; st.preyAt = {x: target.body.x, z: target.body.z}; st.lastSeen = {...st.preyAt, y: target.body.y}; /* the height too: the hunter may stand on another level than the creature did, and goNear looks for a place at the point's own height */ st.points[0] = [st.preyAt.x, st.preyAt.z];
      if (a.count(arrow) === 0) {
        if (nextDrop(a.realm.drops.list, a.body, st.points, GATHER_RADIUS, st.tried, made)) return [gather, hunt]; // out of arrows with the creature still up: the arrows that came down first
        throw new ActorRefusal(`has no arrow left and ${target.def?.name ?? "the creature"} is still alive`);
      }
      if (distance(eyeOf(a.body), aimPointOf(target)) > range() || !clear(a, target)) return closeSteps(a, target);
      const flight = distance(eyeOf(a.body), aimPointOf(target)) / GUNS[bow].proj.speed + FLIGHT_SLACK;
      return [
        {label: `loose an arrow at the ${target.kind ?? "creature"}`, job: b => {
          const job = b.shootJob(target, bow), finish = job.finish, shotDist = distance(eyeOf(b.body), aimPointOf(target));
          job.finish = () => { const done = finish(); const arrowInAir = b.realm.arrows.flying.filter(p => p.by === b).at(-1); arrowInAir.dist = shotDist; st.arrows.push(arrowInAir); return done; };
          return job;
        }},
        {label: "watch where the arrow goes", job: () => ({verb: "wait", seconds: flight, finish: () => { // every arrow loosed has had its flight by now: one that struck is a hit; one still flying passed the creature: a miss, counted now (else a second arrow would be loosed from the same range before the first miss taught him anything)
          for (const p of st.arrows) {
            if (!p.counted) { p.counted = true; record.push({dist: p.dist, hit: !!p.landed && p.hit}); }
            if (p.landed && !p.pointed) { p.pointed = true; st.points.push([p.landed[0], p.landed[2]]); }
          }
          return {};
        }})},
        hunt,
      ];
    }
    if (st.prey && st.lastSeen) { const at = st.lastSeen; st.lastSeen = null; return [{label: "go to where the wounded creature was last seen", optional: true, walk: a2 => goNear(a2, at)}, hunt]; }
    if (dusk()) throw new ActorRefusal(`saw no game by dusk (${st.legs} legs of the search)`);
    return [{label: "walk on through the woods, looking for game", optional: true, walk: a2 => knownSpot(a2) ?? searchSpot(a2, searchHeading(st.heading, st.legs++)), reached: a2 => seen(a2).length > 0}, hunt];
  }};

  return [
    {label: "take the bow in hand", job: a => ({verb: "hold", seconds: 0, finish: () => {
      a.hold(bow);
      st.before = new Map(a.realm.drops.list.map(d => [d, d.stack.n])); st.arrowsStart = a.count(arrow);
      st.bountyStart = Object.fromEntries(goods.map(g => [g, a.count(g)]));
      if (st.arrowsStart === 0) throw new ActorRefusal(`has no ${arrow} to go hunting with`);
      return {};
    }})},
    hunt,
  ];
}
