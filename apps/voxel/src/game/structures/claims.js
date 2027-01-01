/**
 * The placement-claim registry (owner msg 342: "there shouldn't be intersections and destructiveness between things like that").
 *
 * One rule for every natural structure kind: a plan CLAIMS its footprint (the rectangles of its drawing parts: levelled ground, clearing, courtyards,
 * fences, yards) grown by CLAIM_MARGIN, the moment it is planned. Priority is the order of the kinds in structures/kinds.js NATURAL (earlier wins; that
 * order is also the draw order, so no older plan moves when a kind is added at the end), except the kinds of CLAIM_RANK_AFTER, which rank as if they stood after another kind. A later plan
 * whose parts touch a claim of an earlier kind yields: it is not made at all (planAt in structures.js applies this to every kind, so no generator has to
 * remember to look). Nothing a structure drew is ever overwritten, levelled or cleared by another one.
 *
 * Exemptions (each has a reason):
 *  - YIELD_NEVER: kinds that are meant to cross or overdraw others, or must not vanish. Roads run through towns and farms; landmarks reshape whole
 *    landscapes and draw last over everything (the checker tests them through the terrain); rail lines start in towns; underground kinds share no ground
 *    with the surface; region lantern shrines are the atlas (every region has one), so they search their own site and keep clear of the earlier kinds
 *    themselves (structures/lanternshrine.js), instead of vanishing.
 *    The three amusement kinds (themepark, funfair, greatcoaster) are also YIELD_NEVER, as a known gap: a park is rare, 130 blocks wide and tied to its town, and
 *    a patch that size always holds a wonder, a vault, a farm or a lantern shrine, so a park that yielded was lost every time (5 of 5 parks in 3000 blocks lost);
 *    it draws last, over the small things, as before. The other kinds still keep clear of everything earlier.
 *  - CLAIM_NEVER: kinds that hold no surface ground (underground mines, the lattice, the buried city, landmarks, which are terrain, not buildings), and roads (a thin line; see CLAIM_NEVER).
 *  - EXEMPT_PAIRS: a rail line starts inside a town by design.
 *
 * World compatibility: plans are made at generation time from the seed. Chunks the player already generated are saved and never planned again, so they keep
 * their old overlaps; only chunks generated after this change follow the rule.
 */
import {rectsOverlap, growRect} from "./kit.js";

/** Blocks of free ground kept round every claim: room for a fence, a path, a yard hedge. Not a limit on size, only the gap structures keep apart. */
export const CLAIM_MARGIN = 3;
/** The kinds that claim with no margin, only their own ground: a lantern shrine is a 23 block pillar court that every region needs, and there are very many of them, so a margin round each one would take the ground of rare large kinds (parks, keeps) for no gain. */
export const CLAIM_NO_MARGIN = new Set(["lshrine"]);
/** Pure function. The margin (blocks) round the claim of a kind. @example marginFor("lshrine") // 0 @example marginFor("village") // 3 */
export const marginFor = kind => CLAIM_NO_MARGIN.has(kind) ? 0 : CLAIM_MARGIN;
/** Kinds that never yield to a claim (see the header). */
export const YIELD_NEVER = new Set(["road", "lshrine", "landmark", "landmark_mountain", "lattice", "undermere", "railline", "deepline", "themepark", "funfair", "greatcoaster", "underworld"]);
/** Kinds that never claim surface ground (see the header). A road is a thin line whose parts are the bounding boxes of its segments (a diagonal segment has a big, mostly empty box), and every kind that wants a road (checkpoints, gun shops, camps) or keeps off one (farms) already tests the real line. */
export const CLAIM_NEVER = new Set(["road", "mine", "lattice", "undermere", "landmark", "landmark_mountain", "deepline"]);
/**
 * Pairs of kinds (sorted, joined by "+") that may overlap: a rail line crosses a town. An airport's spur road runs into its city's streets (airport/site.js keeps the pad itself clear of the city). A Land of Giants may still stand over a tower, a ruin, a bridge or a shrine (KNOWN GAP):
 * its site search (giants/site.js) avoids only settlements, and when it avoided these too the world's first land, which the sample world needs within 1500 blocks of the spawn,
 * was lost (every near site had one). The meadow still never takes a village, a town or a city.
 */
export const EXEMPT_PAIRS = new Set(["railline+town", "giantland+tower", "giantland+ruin", "giantland+bridge", "giantland+shrine", "airport+city"]);
/**
 * Kinds that claim as if they stood right after another kind of NATURAL (kind to the kind it follows). A Land of Giants is rare (a site every few hundred thousand blocks) and huge
 * (a 176 block meadow with a hall for giants), so the common small kinds after the towns give way to it. It keeps clear of the settlements by its
 * own site search (giants/site.js), which asks for their plans: so it must rank after all of them (they must never ask for its claim: a loop). The test facility keeps clear of the kinds up to the digging ones
 * (testlab/natural.js LAB_BLOCKERS, DIGGERS) and does not look at the later ones, so the later small kinds (wonder, vault, works, military sites) give way to it: a facility is rare,
 * its ruin and ground are large, and without this most of them were lost to a neighbour. It must follow every kind it asks about, else two plans would ask each other (a loop).
 * Las Vegas (luckymile/site.js) ranks like the Land of Giants and for the same reason: a district about 270 x 190 blocks wide always held a small ruin, tower, bridge or find (measured: 87% of
 * the desert tries were blocked by them), so every kind after the towns yields to it, and it asks only for the villages, towns, cities and the Land of Giants.
 */
export const CLAIM_RANK_AFTER = {testlab: "lattice", giantland: "town", luckymile: "town"};
/**
 * Kinds that rank before every other kind (they claim first and ask for no claim, so there is no loop). The Underworld coaster (coasters/plan.js): its course crosses a few thousand blocks, and a claim along it displaced 112 to 176 of 852 settlements and cost 40 percent of the world start (measured, seed 1). So every kind gives way only to its claim, the station square of UNDERWORLD.station (400) blocks that a cell reserves from the seed alone (coasters/plan.js underworldZoneAt);
 * the rest of the course is designed later, on demand, inside the zone, around the plans of the other kinds (they never ask about it, so there is no loop);
 * the settlement nearest the spawn is kept by the zone staying outside the disc of UNDERWORLD.keep round the origin.
 */
export const CLAIM_RANK_FIRST = new Set(["underworld"]);
/** The priority of the CLAIM_RANK_FIRST kinds: under every index of NATURAL (lower wins). */
const FIRST_RANK = -1;
/** The YIELD_NEVER kinds that still give way to the CLAIM_RANK_FIRST kinds (and to nothing else): a park or a funfair that stands over the surface part of an Underworld course is lost, since a park is drawn last over everything and would stand on the rails. Measured: the Underworld course touched a funfair in several of 15 seeds. */
export const YIELD_TO_FIRST = new Set(["themepark", "funfair"]);
/** Pure function. Whether a kind is exempt from yielding to every claim. @example neverYields("road") // true @example neverYields("funfair") // false (it gives way to the Underworld claim, see YIELD_TO_FIRST) @example neverYields("village") // false */
export const neverYields = kind => YIELD_NEVER.has(kind) && !YIELD_TO_FIRST.has(kind);

/**
 * Pure function. Whether the later kind of a pair may overlap the earlier one (by priority): it never yields, or one of them never claims surface ground, or the pair is exempt.
 *
 * @param {string} earlier - the kind with priority @param {string} later - the kind that would yield
 * @example pairMayOverlap("town", "road") // true (roads cross towns)
 * @example pairMayOverlap("giantland", "town") // false (the town must keep clear of the Land of Giants)
 * @example pairMayOverlap("town", "giantland") // false (priority is decided by the caller: it passes the winner first)
 * @example pairMayOverlap("giantland", "mine") // false (a mine is underground, but its headframe stands on the surface: it gives way to the meadow of the giants)
 */
export const pairMayOverlap = (earlier, later) => !(earlier === "giantland" && later === "mine") && (YIELD_NEVER.has(later) && !(CLAIM_RANK_FIRST.has(earlier) && YIELD_TO_FIRST.has(later)) || CLAIM_NEVER.has(earlier) || CLAIM_NEVER.has(later) || EXEMPT_PAIRS.has([earlier, later].sort().join("+")));

/**
 * Pure function. The priority of a kind: its index in the list of natural kinds (structures/kinds.js NATURAL), or half a place after
 * the kind it follows (CLAIM_RANK_AFTER), or FIRST_RANK (CLAIM_RANK_FIRST). Lower wins.
 *
 * @param {string} name @param {Map<string, number>} indexOf - kind name to its index in NATURAL
 * @example priorityOf("giantland", new Map([["giantland", 14]])) // -1
 * @example priorityOf("town", new Map([["town", 6]])) // 6
 * @example priorityOf("testlab", new Map([["lattice", 17], ["testlab", 23]])) // 17.5
 * @example priorityOf("underworld", new Map([["underworld", 40]])) // -1 (before everything)
 */
export const priorityOf = (name, indexOf) => CLAIM_RANK_FIRST.has(name) ? FIRST_RANK : name in CLAIM_RANK_AFTER ? indexOf.get(CLAIM_RANK_AFTER[name]) + 0.5 : indexOf.get(name);

const area = r => (r[2] - r[0] + 1) * (r[3] - r[1] + 1);
const holds = (outer, inner) => outer[0] <= inner[0] && outer[1] <= inner[1] && outer[2] >= inner[2] && outer[3] >= inner[3];
const footprints = new WeakMap();

/**
 * Pure function (memoized per plan). The footprint of a plan: the rectangles of its drawing parts, without parts that lie inside another part and without
 * one-cell marker parts. A plan with no parts counts as its whole rectangle (a plan's own rectangle can be wide and mostly empty, its parts are what stands).
 * A town of 600 parts is one rectangle (its levelling part holds the rest). A plan may list the rectangles it claims itself (`plan.claim`): the test facility
 * claims only what stands on the surface, not its wide rooms under the ground.
 *
 * @param {{rect: number[], parts?: Array<{rect?: number[]}>}} plan
 * @returns {number[][]} rectangles [x0, z0, x1, z1]
 *
 * @example footprintOf({rect: [0, 0, 9, 9], parts: [{rect: [0, 0, 9, 9]}, {rect: [2, 2, 3, 3]}]}) // [[0, 0, 9, 9]]
 * @example footprintOf({rect: [0, 0, 99, 9], parts: [{rect: [0, 0, 9, 9]}, {rect: [90, 0, 99, 9]}]}).length // 2
 * @example footprintOf({rect: [5, 5, 8, 8]}) // [[5, 5, 8, 8]]
 */
export function footprintOf(plan) {
  if (footprints.has(plan)) return footprints.get(plan);
  const body = (plan.claim ?? (plan.parts ?? []).map(p => p.rect)).filter(r => r && area(r) > 1);
  const kept = [];
  for (const r of (body.length ? body : plan.parts?.length ? [] : [plan.rect]).sort((p, q) => area(q) - area(p))) if (!kept.some(k => holds(k, r))) kept.push(r);
  footprints.set(plan, kept);
  return kept;
}

/**
 * Pure function. Whether a footprint (list of rectangles) touches another footprint grown by the margin.
 *
 * @example footprintsMeet([[0, 0, 9, 9]], [[12, 0, 20, 9]], 3) // true (a gap of 2 blocks is under the margin)
 * @example footprintsMeet([[0, 0, 9, 9]], [[13, 0, 20, 9]], 3) // false
 */
export const footprintsMeet = (claim, other, margin = CLAIM_MARGIN) => claim.some(c => other.some(o => rectsOverlap(growRect(c, margin), o)));

/** The query that knows every plan: set by structures.js (the kinds' planners cannot import it: structures.js imports them). */
let source = null;
/** Command. structures.js hands over its claim query once, when it loads. @param {(gen: object, kindName: string, rects: number[][]) => Array<{kind: string, plan: object}>} fn */
export const setClaimSource = fn => { source = fn; };

/**
 * Query. The claims of earlier kinds that a footprint of `kindName` would touch (empty: the ground is free for that kind). A planner that searches for a site calls
 * this for each candidate and tries the next one while it is not empty, so its structure moves to free ground instead of yielding (planAt makes it yield only when
 * the planner has no more candidates, or does not look).
 *
 * @param {object} gen - terrain generator
 * @param {string} kindName - the kind that wants the ground
 * @param {number[][]} rects - its footprint [[x0, z0, x1, z1], ...] (footprintOf of a plan)
 * @returns {Array<{kind: string, plan: object}>}
 */
export function claimedBy(gen, kindName, rects) {
  if (!source) throw new Error("claims: structures.js has not registered the claim source yet");
  return neverYields(kindName) ? [] : source(gen, kindName, rects);
}

/** Counts of plans that yielded: "later <- earlier" to a number. Reported by tests/structure_overlap.mjs. */
const yielded = new Map();
/** Command. Notes one plan of `later` that yielded to a claim of `earlier`. */
export const noteYield = (later, earlier) => { const k = `${later} <- ${earlier}`; yielded.set(k, (yielded.get(k) ?? 0) + 1); };
/** Query. The yield counts so far, as an object. */
export const yieldStats = () => Object.fromEntries(yielded);
/** Command. Clears the yield counts. */
export const resetYieldStats = () => yielded.clear();
