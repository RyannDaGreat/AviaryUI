/**
 * Herds that stay, and numbers that dip and recover (living-world plan E3, agents/plans/alive.md).
 *  - A herd that falls out of range (mobs.js despawn) folds into a token: its kind, its home and each member's looks. Come back and the same
 *    herd stands there again, instead of a new roll; a new herd of that kind is not rolled near a token. Tokens are kept for TOKEN_DAYS
 *    world days, then forgotten (the land rolls herds afresh), so they never pile up; they live for the session only.
 *  - Each death of a herding animal counts in its region (memory `regions`, saved). A region hunted out spawns fewer of that kind for a
 *    few days: the count fades over RECOVER_DAYS, and the deer come back.
 * Everything here runs from Alive (once a second) and from two mobs.js hooks: `leaving` (a creature despawns far away) and `allowAnimals`
 * (natural spawning asks before it rolls a herd).
 */
import {spawnSpot, ANIMAL_CAP, groupSize, animalVariant} from "../animals.js";
import {ageFolded, memberOf} from "../farm/deer.js";
import {setSize, BABY_SCALE} from "../farm/look.js";

/** Kinds that herd and come back as the same herd (dogs run in packs, alive/hunt.js). Birds, fish and insects roll anew. */
export const HERD_KINDS = new Set(["sheep", "goat", "horse", "deer", "dog"]);
/** World days a token waits for the player before the land forgets it. */
export const TOKEN_DAYS = 3;
/** A token's herd comes back when the player is this close to its home (blocks; under mobs.js DESPAWN_DISTANCE 72, so it is not despawned again at once). */
export const RETURN_RADIUS = 56;
/** No new herd of a kind is rolled this close to a token of that kind (blocks): the old herd comes back there instead. */
export const CLAIM_RADIUS = 64;
/** Regions of the hunt counts (blocks a side); this many deaths in a region stop that kind spawning there; the count fades over RECOVER_DAYS world days. */
export const REGION = 128, HUNTED_OUT = 10, RECOVER_DAYS = 3;
/** A herd that comes back stands within this many blocks of its home. */
const RETURN_SPREAD = 3;
/** Spots tried per member when a herd comes back (a spot can be in water or off the loaded land). */
const RETURN_TRIES = 6;
/** Tokens are looked at once a second. */
const HERD_PERIOD = 1;

/**
 * Pure function. The memory region key of the hunt count of `kind` at (x, z).
 * @example cullKey("deer", 130, -5) // "cull:deer:1,-1"
 */
export const cullKey = (kind, x, z) => `cull:${kind}:${Math.floor(x / REGION)},${Math.floor(z / REGION)}`;

/**
 * Pure function. How many deaths a region still feels on world day `day` (each fades out over RECOVER_DAYS).
 * @param {{n: number, day: number}|undefined} r - the region's count and the day it was last raised
 * @returns {number}
 * @example cullLeft({n: 10, day: 2}, 2) // 10
 * @example cullLeft({n: 10, day: 2}, 3.5) // 5
 * @example cullLeft(undefined, 3) // 0
 */
export const cullLeft = (r, day) => (r ? r.n * Math.max(0, 1 - (day - r.day) / RECOVER_DAYS) : 0);

/**
 * Pure function. The share of spawn attempts of a kind that go ahead in a region that still feels `left` deaths.
 * @example spawnShare(0) // 1
 * @example spawnShare(6) // 0.4
 * @example spawnShare(12) // 0
 */
export const spawnShare = left => Math.max(0, 1 - left / HUNTED_OUT);

/**
 * Pure function. The memory region key of the natural stock of `kind` at (x, z): how many of the kind the land has rolled in that region, ever (real rules only).
 * @example stockKey("deer", 130, -5) // "stock:deer:1,-1"
 */
export const stockKey = (kind, x, z) => `stock:${kind}:${Math.floor(x / REGION)},${Math.floor(z / REGION)}`;

/** The kind the real rules stop re-rolling from nothing (hunt5 R1(b); farm/deer.js breeds it instead). */
const BRED_KIND = "deer";

/** The herds of one world. */
export class Herds {
  /** @param {() => boolean} [real] - whether the world runs the real rules (farm/numbers.js WORLD_RULES); then deer are rolled once per region up to the cap, and their tokens do not expire */
  constructor(real = () => false) {
    /** @type {Map<number, {kind: string, group: number, home: number[], looks: object[], day: number}>} group id -> token */
    this.tokens = new Map();
    this.wait = 0;
    this.real = real;
  }

  /**
   * Command. Natural spawning rolled `n` animals of `kind` at (x, z): under the real rules a region's deer are counted, and when the count reaches the game's cap (animals.js ANIMAL_CAP) the land rolls no more there.
   * @param {Map<string, object>} regions - memory regions @param {number} day
   */
  stocked(kind, x, z, n, regions, day) {
    if (!this.real() || kind !== BRED_KIND || n <= 0) return;
    const key = stockKey(kind, x, z);
    regions.set(key, {n: (regions.get(key)?.n ?? 0) + n, day});
  }

  /**
   * Command. A creature is despawned far from the player: a herd member folds into its herd's token.
   * @param {object} m - mobs.js Mob @param {number} day - world days
   */
  leaving(m, day) {
    if (!HERD_KINDS.has(m.kind) || m.group === undefined || m.friend) return;
    const t = this.tokens.get(m.group) ?? {kind: m.kind, group: m.group, home: m.home ?? [m.body.x, m.body.z], looks: [], day};
    t.looks.push(this.real() && m.kind === BRED_KIND ? {...m.variant, life: memberOf(m)} : m.variant); // a deer keeps its age and pregnancy in the token
    t.day = day;
    this.tokens.set(m.group, t);
  }

  /**
   * Query. How many members of waiting herds of `kind` have their home within `radius` blocks of (x, z): they are in the world's stock though not in its creature list.
   * @param {string} kind @param {number} x @param {number} z @param {number} radius @returns {number}
   * @example const h = new Herds(); h.tokens.set(1, {kind: "deer", home: [10, 0], looks: [{}, {}]}); h.foldedNear("deer", 0, 0, 72) // 2
   */
  foldedNear(kind, x, z, radius) {
    let n = 0;
    for (const t of this.tokens.values()) if (t.kind === kind && Math.hypot(t.home[0] - x, t.home[1] - z) <= radius) n += t.looks.length;
    return n;
  }

  /**
   * Query. Whether natural spawning may roll a new herd of `kind` at (x, z): not near a waiting herd of that kind, and only the
   * region's share when it was hunted.
   * @param {Map<string, object>} regions - memory regions @param {number} day @param {() => number} [rand] - uniform [0, 1)
   * @returns {boolean}
   */
  allow(kind, x, z, regions, day, rand = Math.random) {
    for (const t of this.tokens.values()) if (t.kind === kind && Math.hypot(t.home[0] - x, t.home[1] - z) < CLAIM_RADIUS) return false;
    if (this.real() && kind === BRED_KIND) return (regions.get(stockKey(kind, x, z))?.n ?? 0) < ANIMAL_CAP[kind]; // rolled once per region, then only births (farm/deer.js)
    const r = regions.get(cullKey(kind, x, z));
    return !r || rand() < spawnShare(cullLeft(r, day));
  }

  /**
   * Command (hunt11, main's ruling, not approved by the owner). At world start folds one deer herd into a token at each grove home where the natural rule would roll a herd (`allow`: no token within CLAIM_RADIUS, the region's stock under ANIMAL_CAP),
   * the herd the size natural spawning rolls (animals.js GROUP_SIZE) with natural looks. The token is runtime state: it changes no terrain; `update` brings the herd back when any body comes within RETURN_RADIUS, and the herd then breeds (farm/deer.js) as any wild herd does.
   * Only under the real rules (elsewhere a token is forgotten after TOKEN_DAYS). The region's stock counts the deer (`stocked`), so natural spawning adds none beyond the cap. A world whose memory already counts stock there (a reload) gets no token.
   * @param {Array<{x: number, z: number}>} groves - ground.groves @param {Map<string, object>} regions - memory regions @param {number} day @param {() => number} nextGroup - a fresh group id
   * @param {() => number} [rand] - uniform [0, 1)
   * @returns {number} herds folded
   * @example const h = new Herds(() => true); h.seedGroves([{x: 0, z: 0}], new Map(), 0, () => 7); h.foldedNear("deer", 0, 0, 1) >= 2 // true
   */
  seedGroves(groves, regions, day, nextGroup, rand = Math.random) {
    if (!this.real()) return 0;
    let herds = 0;
    for (const g of groves) {
      if (!this.allow("deer", g.x, g.z, regions, day, rand)) continue;
      const looks = Array.from({length: groupSize("deer", rand)}, () => { const variant = animalVariant("deer"); return {...variant, life: memberOf({variant})}; });
      const group = nextGroup();
      this.tokens.set(group, {kind: "deer", group, home: [g.x, g.z], looks, day});
      this.stocked("deer", g.x, g.z, looks.length, regions, day);
      herds++;
    }
    return herds;
  }

  /**
   * Command. A herding animal died (by the player or a predator): its region counts it.
   * @param {object} m @param {Map<string, object>} regions - memory regions (saved) @param {number} day
   */
  died(m, regions, day) {
    if (!HERD_KINDS.has(m.kind) || m.friend) return;
    const key = cullKey(m.kind, m.body.x, m.body.z);
    regions.set(key, {n: cullLeft(regions.get(key), day) + 1, day});
  }

  /**
   * Command. Once a second: herds whose home the player came back to stand there again (same group, size and looks); tokens older
   * than TOKEN_DAYS and faded hunt counts are forgotten.
   * Under the real rules any person's body (mobs.walkers) brings a herd back, and a deer token is never forgotten (the deer are the wood's stock, not a roll).
   * @param {number} dt @param {object} mobs - mobs.js Mobs @param {{x: number, z: number}} player @param {Map<string, object>} regions @param {number} day
   */
  update(dt, mobs, player, regions, day) {
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = HERD_PERIOD;
    const real = this.real(), bodies = real ? [player, ...mobs.walkers] : [player];
    for (const [group, t] of this.tokens) {
      if (day - t.day > TOKEN_DAYS && !(real && t.kind === BRED_KIND)) { this.tokens.delete(group); continue; }
      if (!bodies.some(p => Math.hypot(t.home[0] - p.x, t.home[1] - p.z) <= RETURN_RADIUS)) continue;
      if (this.comeBack(mobs, t, day)) this.tokens.delete(group);
    }
    for (const [key, r] of regions) if (key.startsWith("cull:") && cullLeft(r, day) <= 0) regions.delete(key);
  }

  /**
   * Command. Puts a token's herd back around its home, in its old group (members still out are not lost: they fold in again later).
   * Returns false when no member found a spot (the land there is not loaded yet).
   * @returns {boolean}
   */
  comeBack(mobs, t, day = t.day) {
    let placed = 0;
    const aged = this.real() && t.kind === BRED_KIND ? ageFolded(t.looks.map(v => v.life ?? memberOf({variant: v})), day - t.day, undefined, Math.max(0, ANIMAL_CAP[t.kind] - mobs.countNear(t.kind, t.home[0], t.home[1]))) : null; // the days away breed the herd (farm/deer.js ageFolded)
    for (const entry of aged ?? t.looks) {
      const variant = aged ? {look: entry.look} : entry;
      let spot = null;
      for (let k = 0; k < RETURN_TRIES && !spot; k++) {
        const x = Math.floor(t.home[0] + (Math.random() - 0.5) * 2 * RETURN_SPREAD), z = Math.floor(t.home[1] + (Math.random() - 0.5) * 2 * RETURN_SPREAD);
        spot = spawnSpot(mobs.world, t.kind, x, z);
      }
      if (!spot) continue;
      const m = mobs.spawn(t.kind, spot[0], spot[1], spot[2], {group: t.group, home: t.home, variant, wild: true});
      if (aged) { m.herdLife = {fawn: entry.fawn, ageDays: entry.ageDays, pregnantDays: entry.pregnantDays, lastDay: day}; if (entry.fawn) setSize(m, BABY_SCALE); }
      placed++;
    }
    return placed > 0;
  }
}
