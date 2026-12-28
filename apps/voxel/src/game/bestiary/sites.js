/**
 * The bestiary's sites (structure kinds; agents/plans/bestiary.md): bandit camps in the badlands, pirate coves on warm coasts, dragon crags
 * (a massif of basalt and ash with a roost on top), and the safari lookout with its waterhole. Each plan is a pure function of the seed and
 * its cell (natural) or its request (forced), like every structure plan; its residents are spawn points (they come alive near the player,
 * stay dead when killed, and are leashed to the site). A site with a rating has a danger zone (bestiary/zones.js) and a signpost at its way in.
 *
 * Registered in ../structures/kinds.js: `BESTIARY_KINDS` in the natural list and `forcedSite` for requests {kind, x, z, rot?}.
 * All drawing is in a frame (structures/kit.js `makeFrame`): local u runs east, v south, y is world height; the way in faces local -v.
 */
import {ID} from "../blocks.js";
import {SEA} from "../constants.js";
import {BIOME} from "../biomes.js";
import {hash3, rng} from "../noise.js";
import {levelTerrain, discTarget, makeFrame, rotateOffset, ladderOnPost, Y_MAX} from "../structures/kit.js";
import {claimedBy, footprintOf} from "../structures/claims.js";
import {BIOME_DANGER} from "./zones.js";

/** Site kinds: rating (null for none: no zone), whether the seed places them by itself, and the word the banner uses. */
export const SITE_KINDS = {
  bandit_camp: {danger: 4, natural: true, word: "Bandit camp"},
  pirate_cove: {danger: 4, natural: true, word: "Pirate cove"},
  dragon_crag: {danger: 5, natural: true, word: "Dragon crag"},
  safari: {danger: null, natural: true, word: "Safari lookout"},
};

/** Names, picked by a hash of the site's position. */
const NAMES = {
  bandit_camp: ["Redrock Hideout", "Dustjaw Camp", "Rattlecup Hideout", "Sunbleach Camp", "Crowfoot Hollow", "Saltlick Camp"],
  pirate_cove: ["Gullwreck Cove", "Saltbones Cove", "Blackgull Cove", "Tarbarrel Cove", "Rumhook Bay", "Driftmast Cove"],
  dragon_crag: ["Cinderspire Crags", "Ashmaw Crags", "Emberhorn Crags", "Scorchcrown Crags"],
  safari: ["Safari lookout"],
};

/** Pure function. A site's name from its kind and position. @example siteName("dragon_crag", 1, 0, 0).endsWith("Crags") // true */
export const siteName = (kind, seed, x, z) => NAMES[kind][hash3(seed, x, z, 9301) % NAMES[kind].length];

/* ---------- natural placement ---------- */

/**
 * Grid cells, how far from the cell edge an anchor stays, share of cells with a site, random anchors tried per cell, hash salt. A kind with
 * `scan` tries every anchor on a lattice of that step (blocks) in shuffled order instead: a coast or a flat spot is too thin a target for a
 * few random tries.
 */
const GRID = {
  bandit_camp: {cell: 480, margin: 60, chance: 0.8, scan: 24, salt: 9310},
  pirate_cove: {cell: 560, margin: 70, chance: 0.75, scan: 16, salt: 9320},
  dragon_crag: {cell: 1600, margin: 130, chance: 0.45, tries: 16, salt: 9330},
  safari: {cell: 900, margin: 60, chance: 0.7, tries: 40, salt: 9350},
};
/**
 * Sites keep this far (blocks) from the spawn: the home ground stays calm (zones.js HOME_RADIUS 300) with room round it. Camps and coves
 * sit just past it (their zone radius is at most 26) so there is a fight within a short walk.
 */
const AWAY_FROM_SPAWN = {bandit_camp: 360, pirate_cove: 360, dragon_crag: 1000, safari: 400};
/** Biomes a bandit camp sits in; DESERT_YARD ones get a sand yard, the others a dirt and gravel one. */
const CAMP_BIOMES = [BIOME.MESA, BIOME.DUNES, BIOME.SAVANNA, BIOME.FLATS, BIOME.WOODS, BIOME.WEALD, BIOME.NEEDLE];
const DESERT_YARD = [BIOME.MESA, BIOME.DUNES, BIOME.SAVANNA];
/** Structure kinds every site keeps clear of (they are planned earlier in structures/kinds.js). */
const KEEP_CLEAR = ["village", "tower", "ruin", "bridge", "city", "town", "farm", "camp", "homestead", "library", "undermere", "keep", "mine", "lattice",
  "army_camp", "police_station", "gun_shop", "checkpoint", "wonder", "vault", "works", "shrine", "vignette", "secret", "story", "wizard", "testlab", "giantland"];
/** The site kinds in planning order: each keeps clear of the ones before it too (asking only about earlier kinds keeps the planning free of cycles). */
const SITE_ORDER = ["bandit_camp", "pirate_cove", "dragon_crag", "safari"];
/** The site kinds the world places: those whose residents are built (the others join with their creature batch, agents/plans/bestiary.md). */
export const LIVE = new Set(["bandit_camp", "pirate_cove", "dragon_crag", "safari"]);
/** Pure function. The kinds a site kind keeps clear of. @example clearOf("pirate_cove").includes("bandit_camp") // true @example clearOf("bandit_camp").includes("pirate_cove") // false */
const clearOf = kind => [...KEEP_CLEAR, ...SITE_ORDER.slice(0, SITE_ORDER.indexOf(kind)).filter(k => LIVE.has(k))];

/** Pure function. Whether two rectangles overlap. @example overlaps([0, 0, 2, 2], [2, 2, 3, 3]) // true */
const overlaps = (a, b) => a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];

/** Query. Ground heights on rings round a point: {lo, hi}. */
function spreadAt(gen, x, z, radius) {
  let lo = Infinity, hi = -Infinity;
  for (const r of [0, radius / 2, radius]) for (let k = 0; k < (r ? 8 : 1); k++) {
    const h = gen.surfaceY(Math.round(x + Math.cos(k * Math.PI / 4) * r), Math.round(z + Math.sin(k * Math.PI / 4) * r));
    lo = Math.min(lo, h); hi = Math.max(hi, h);
  }
  return {lo, hi};
}

/** Rays and their length (blocks) for the coast test of a cove: how many look over open sea and how many over land. */
const COAST = {rays: 16, reach: 34, sea: 4, land: 5, deep: 2};

/**
 * Query. The quarter turn that makes a cove face the sea (local -v toward the water), or null when the spot is not a coast: low land with
 * open sea on some rays and land on others.
 */
function coastTurn(gen, x, z) {
  const h = gen.surfaceY(x, z);
  if (h < SEA + 1 || h > SEA + 5) return null;
  let sea = 0, land = 0;
  const seaBy = [0, 0, 0, 0]; // sea samples per facing: 0 n (-z), 1 e, 2 s, 3 w
  for (let k = 0; k < COAST.rays; k++) {
    const t = k / COAST.rays * Math.PI * 2, dx = Math.cos(t), dz = Math.sin(t);
    const hh = gen.surfaceY(Math.round(x + dx * COAST.reach), Math.round(z + dz * COAST.reach));
    if (hh < SEA - COAST.deep) { sea++; seaBy[Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 1 : 3) : (dz > 0 ? 2 : 0)]++; } else if (hh > SEA) land++;
  }
  if (sea < COAST.sea || land < COAST.land) return null;
  return seaBy.indexOf(Math.max(...seaBy));
}

/**
 * Near-pure function (advances the rnd it is given). Yields the anchors a cell tries, as [x, z] pairs: `g.tries` random ones, each drawn
 * when asked for (so the site's own rnd draws stay interleaved as before), or with `g.scan` the whole lattice in shuffled order.
 * @example [...cellAnchors({cell: 100, margin: 10, scan: 40}, 0, 0, rng(1))].length // 9 (x and z each 10, 50, 90)
 */
function* cellAnchors(g, ix, iz, rnd) {
  const span = g.cell - 2 * g.margin, x0 = ix * g.cell + g.margin, z0 = iz * g.cell + g.margin;
  if (!g.scan) {
    for (let t = 0; t < g.tries; t++) yield [x0 + Math.floor(rnd() * (span + 1)), z0 + Math.floor(rnd() * (span + 1))];
    return;
  }
  const all = [];
  for (let dz = 0; dz <= span; dz += g.scan) for (let dx = 0; dx <= span; dx += g.scan) all.push([x0 + dx, z0 + dz]);
  for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
  yield* all;
}

/**
 * Pure function. A cell planner: tries anchors until `site(x, z, rnd)` returns a plan that keeps clear of the earlier kinds.
 * @returns {(gen: object, ix: number, iz: number, near: Function) => (object|null)}
 */
const cellPlanner = (kind, site) => (gen, ix, iz, near) => {
  const g = GRID[kind], rnd = rng(hash3(gen.seed, ix, iz, g.salt));
  if (rnd() >= g.chance) return null;
  for (const [x, z] of cellAnchors(g, ix, iz, rnd)) {
    if (Math.hypot(x, z) < AWAY_FROM_SPAWN[kind]) continue;
    const plan = site(gen, x, z, rnd);
    if (plan && !claimedBy(gen, kind, footprintOf(plan)).length && !clearOf(kind).some(k => near(k, plan.rect).some(p => (p.parts ?? [p]).some(part => overlaps(part.rect ?? p.rect, plan.rect))))) return plan;
  }
  return null;
};

/** Flat ground a camp wants: ring radius and the most the heights may differ. */
const CAMP_FLAT = {r: 18, spread: 7};
/** Land round a crag: ring radius, and the lowest ground over the sea. A crag stands only in a biome rated at least CRAG_LEAST (zones.js): never in the calm lands. */
const CRAG_LAND = {r: 60, above: 3}, CRAG_LEAST = 2;
/** Flat open savanna a safari lookout wants: ring radius and the most the heights may differ. */
const SAFARI_FLAT = {r: 24, spread: 9};

/** Natural kinds for ../structures/kinds.js (after every other surface kind, before the landmarks); only the LIVE ones are placed. */
const ALL_KINDS = [
  {name: "bandit_camp", cell: GRID.bandit_camp.cell, plan: cellPlanner("bandit_camp", (gen, x, z, rnd) => {
    if (!CAMP_BIOMES.includes(gen.profile(x, z).biome)) return null;
    const s = spreadAt(gen, x, z, CAMP_FLAT.r);
    if (s.lo < SEA + 2 || s.hi - s.lo > CAMP_FLAT.spread) return null;
    return planCamp(gen, {x, z, L: Math.round((s.lo + s.hi) / 2), rot: Math.floor(rnd() * 4)});
  })},
  {name: "pirate_cove", cell: GRID.pirate_cove.cell, plan: cellPlanner("pirate_cove", (gen, x, z) => {
    const biome = gen.profile(x, z).biome;
    if (biome === BIOME.FROST || biome === BIOME.TAIGA) return null; // warm coasts only
    const rot = coastTurn(gen, x, z);
    return rot === null ? null : planCove(gen, {x, z, rot});
  })},
  {name: "dragon_crag", cell: GRID.dragon_crag.cell, plan: cellPlanner("dragon_crag", (gen, x, z, rnd) => {
    if (!(BIOME_DANGER[gen.profile(x, z).biome] >= CRAG_LEAST)) return null;
    const s = spreadAt(gen, x, z, CRAG_LAND.r);
    if (s.lo < SEA + CRAG_LAND.above) return null;
    return planCrag(gen, {x, z, L: s.lo, rot: Math.floor(rnd() * 4)});
  })},
  {name: "safari", cell: GRID.safari.cell, plan: cellPlanner("safari", (gen, x, z, rnd) => {
    if (gen.profile(x, z).biome !== BIOME.SAVANNA) return null;
    const s = spreadAt(gen, x, z, SAFARI_FLAT.r);
    if (s.lo < SEA + 2 || s.hi - s.lo > SAFARI_FLAT.spread) return null;
    return planSafari(gen, {x, z, L: gen.surfaceY(x, z), rot: Math.floor(rnd() * 4)});
  })},
];
export const BESTIARY_KINDS = ALL_KINDS.filter(k => LIVE.has(k.name));

/** Rows of the Places menu (places.js registers each as the nearest plan of its kind). */
export const BESTIARY_PLACES = [
  {id: "bestiary:bandit_camp", kind: "bandit_camp", label: "Bandit camp", time: 0.3, blurb: "A palisade camp in the badlands: a lookout with a slinger, tents round a fire, the chief's hut and its strongbox. Danger 4 of 5."},
  {id: "bestiary:pirate_cove", kind: "pirate_cove", label: "Pirate cove", time: 0.3, blurb: "A beached pirate ship on a warm coast, its cannons, a pier and stilt shacks, the captain's chest. Danger 4 of 5."},
  {id: "bestiary:dragon_crag", kind: "dragon_crag", label: "Dragon crag", time: 0.3, blurb: "A mountain of black basalt and ash. A spiral way climbs to the roost where the cinder dragon sleeps on its hoard. Danger 5 of 5."},
  {id: "bestiary:safari", kind: "safari", label: "Safari lookout", time: 0.28, blurb: "A lookout deck over a waterhole on the savanna. Giraffes, zebras, elephants, flamingos, hippos, lions, a rhino and meerkats live round it."},
].filter(r => LIVE.has(r.kind));

/**
 * Query. The plan of a forced site request {kind, x, z, rot?} (a fixed place of the universe atlas, a demo).
 * @param {object} gen @param {{kind: string, x: number, z: number, rot?: number}} req
 */
export function forcedSite(gen, req) {
  const ground = Math.max(SEA + 1, gen.surfaceY(req.x, req.z));
  switch (req.kind) {
    case "bandit_camp": return planCamp(gen, {x: req.x, z: req.z, L: ground, rot: req.rot ?? 0});
    case "pirate_cove": return planCove(gen, {x: req.x, z: req.z, rot: req.rot ?? coastTurn(gen, req.x, req.z) ?? 0});
    case "dragon_crag": return planCrag(gen, {x: req.x, z: req.z, L: spreadAt(gen, req.x, req.z, CRAG_LAND.r).lo, rot: req.rot ?? 0});
    case "safari": return planSafari(gen, {x: req.x, z: req.z, L: ground, rot: req.rot ?? 0});
    default: throw new Error(`bestiary: unknown site kind "${req.kind}"`);
  }
}

/* ---------- plan wrapper ---------- */

/** Blocks inside the way in where a visitor from the Places menu stands, and how far down (radians) they look. */
const VIEW_OUT = 6, VIEW_PITCH = -0.12;

/**
 * Pure function. A site plan: rectangle, zone, the visitor's view (outside the way in, looking at it), the signpost spot, and one part that
 * levels a pad and draws the site in its frame.
 *
 * @param {object} o - {kind, x, z, L, rot, radius (zone and pad), reach (rect half size), pad (flat radius, 0 for none), draw(f, b, ctx), gate (local v of the way in)}
 * @returns {object}
 */
function sitePlan(gen, {kind, x, z, L, rot, radius, reach, pad, draw, gate}) {
  const rect = [x - reach, z - reach, x + reach, z + reach], at = (u, v) => { const [dx, dz] = rotateOffset(u, v, rot); return [x + dx, z + dz]; };
  const [vx, vz] = at(0, gate - VIEW_OUT), [sx, sz] = at(3, gate - 2), yaw = -rot * Math.PI / 2 + Math.PI; // looks along local +v: into the site
  const name = siteName(kind, gen.seed, x, z), danger = SITE_KINDS[kind].danger;
  const sign = {x: sx + 0.5, z: sz + 0.5, yaw: yaw + Math.PI}; // the board faces the visitor coming in
  return {
    kind, name, rect, centre: [x, z], radius, danger, L, rot, sign,
    view: {x: vx + 0.5, y: L + 1, z: vz + 0.5, yaw, pitch: VIEW_PITCH},
    parts: [{rect, draw: b => {
      if (pad) levelTerrain(b, discTarget(x, z, L, pad, reach - pad), 16);
      draw(makeFrame(b, x, z, rot), b, {L});
      b.prop("bestiary_site", x + 0.5, L, z + 0.5, {site: kind, name, cx: x, cz: z, radius, danger, sign}); // the zone, for the main thread (bestiary/runtime.js)
    }}],
  };
}

/* ---------- bandit camp ---------- */

/** Camp: palisade half size, gate half width, plan reach and pad radius. */
const CAMP = {half: 15, gate: 2, reach: 28, pad: 19};

/** Command. A cloth tent with a stepped ridge roof running along u, open at its +u end. */
function tent(f, L, u0, v0, u1, v1, cloth) {
  const mid = Math.round((v0 + v1) / 2), halfV = Math.floor((v1 - v0) / 2);
  for (let u = u0; u <= u1; u++) for (let v = v0; v <= v1; v++) {
    const top = L + 1 + halfV - Math.abs(v - mid);
    f.set(u, top, v, cloth);
    if (u === u0) for (let y = L + 1; y < top; y++) f.set(u, y, v, cloth);
  }
  f.set(u0 + 1, L + 1, mid, ID.hay_bale);
}

/**
 * Query. A bandit camp: a palisade of spiked log posts with a gate, a lookout tower, three tents round a campfire, the chief's log hut with
 * the strongbox (a vault chest) and a locked armoury crate (the chief drops its key), crates and barrels the gunmen use as cover, lanterns.
 * Residents: three bandits with blades, two gunmen, a rifleman on the tower, a slinger, the chief.
 */
export function planCamp(gen, {x, z, L, rot}) {
  const H = CAMP.half;
  return sitePlan(gen, {kind: "bandit_camp", x, z, L, rot, radius: H + 6, reach: CAMP.reach, pad: CAMP.pad, gate: -H, draw: (f) => {
    const r = rng(hash3(gen.seed, x, z, 9340));
    const [dirt, grit] = DESERT_YARD.includes(gen.profile(x, z).biome) ? [ID.sand, ID.redsand] : [ID.dirt, ID.gravel];
    for (let v = -H; v <= H; v++) for (let u = -H; u <= H; u++) f.set(u, L, v, r() < 0.3 ? grit : dirt); // the trampled yard
    f.fill(-H, L + 1, -H, H, L + 12, H, 0, id => id !== 0);
    for (let k = -H; k <= H; k++) for (const [u, v] of [[k, -H], [k, H], [-H, k], [H, k]]) {
      if (v === -H && Math.abs(u) <= CAMP.gate) continue; // the gate
      const tall = (u + v) % 2 === 0;
      f.fill(u, L + 1, v, u, L + (tall ? 3 : 2), v, ID.oak_log);
      f.set(u, L + (tall ? 4 : 3), v, ID.spikepost);
    }
    for (const u of [-CAMP.gate - 1, CAMP.gate + 1]) { f.fill(u, L + 1, -H, u, L + 5, -H, ID.oak_log); f.set(u, L + 6, -H, ID.lantern); }
    // lookout tower in the north-west corner
    const tu = -H + 3, tv = -H + 3, top = L + 7;
    for (const [du, dv] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) f.fill(tu + du, L + 1, tv + dv, tu + du, top + 2, tv + dv, ID.acacia_log);
    f.fill(tu - 1, top, tv - 1, tu + 1, top, tv + 1, ID.oak_planks);
    for (const [du, dv] of [[0, -1], [-1, 0], [1, 0]]) f.set(tu + du, top + 1, tv + dv, ID.fence);
    f.fill(tu - 1, top + 3, tv - 1, tu + 1, top + 3, tv + 1, ID.thatch);
    ladderOnPost(f, tu, tv + 2, L + 1, top, 2, ID.acacia_log); // south of the tower, pointing south, on a post between the south legs
    // tents round the campfire
    tent(f, L, 4, -8, 9, -4, ID.fluff_red); tent(f, L, -10, 0, -5, 4, ID.fluff_orange); tent(f, L, 5, 3, 10, 7, ID.fluff_yellow);
    f.set(0, L + 1, 0, ID.campfire);
    for (const [u, v, id] of [[0, -2, ID.oak_log_x], [0, 2, ID.oak_log_x], [-2, 0, ID.oak_log_z], [2, 0, ID.oak_log_z]]) f.set(u, L + 1, v, id);
    // the chief's hut at the back
    f.fill(-4, L + 1, 9, 4, L + 4, 13, ID.logwall_oak); f.fill(-3, L + 1, 10, 3, L + 3, 12, 0);
    f.fill(-1, L + 1, 9, 1, L + 3, 9, 0); f.fill(-5, L + 5, 8, 5, L + 5, 14, ID.thatch); f.fill(-3, L + 6, 9, 3, L + 6, 13, ID.thatch);
    f.set(0, L + 1, 12, ID.vault_chest); f.set(-3, L + 1, 12, ID.armoury_crate); f.set(-3, L + 1, 10, ID.ammo_crate); f.set(3, L + 1, 10, ID.barrel); f.set(-3, L + 3, 11, ID.lantern);
    for (const [u, v] of [[-12, -9], [11, -11], [12, 11], [-12, 10], [7, 0]]) { f.set(u, L + 1, v, ID.crate); f.set(u + 1, L + 1, v, ID.barrel); }
    for (const [u, v] of [[-8, -8], [8, 10], [-9, 8]]) { f.fill(u, L + 1, v, u, L + 2, v, ID.fence); f.set(u, L + 3, v, ID.lantern); }
    for (const [u, v] of [[-4, -7], [3, -12], [-7, 4]]) f.fill(u, L + 1, v, u + 1, L + 1, v, ID.crate); // cover for the gunmen
    f.spawn("bandit", -6, L + 1, -3); f.spawn("bandit", 6, L + 1, -11); f.spawn("bandit", -2, L + 1, -12);
    f.spawn("bandit_rifleman", tu, top + 1, tv); f.spawn("bandit_gunman", -4, L + 1, -6); f.spawn("bandit_gunman", 4, L + 1, -13);
    f.spawn("bandit_slinger", 9, L + 1, 9);
    f.spawn("bandit_chief", 0, L + 1, 7);
  }});
}

/* ---------- pirate cove ---------- */

/** Cove: plan reach, zone radius, the shack pad (local v of its middle, radius), the ship (local v of its middle, length, half beam). */
const COVE = {reach: 34, radius: 26, padV: 12, pad: 10, shipV: -12, shipLen: 17, beam: 3};

/**
 * Query. A pirate cove facing the sea (local -v): a wrecked ship listing in the shallows with a broken mast, a torn sail and cannons, a
 * pier, two shacks on stilts with the captain's chest and a locked armoury crate (the captain drops its key), crates and barrels, a black
 * flag. Residents: three deckhands, three gunners with blunderbusses, the captain and two parrots.
 */
export function planCove(gen, {x, z, rot}) {
  const L = Math.max(SEA + 2, gen.surfaceY(x, z) + 1);
  const plan = sitePlan(gen, {kind: "pirate_cove", x, z, L, rot, radius: COVE.radius, reach: COVE.reach, pad: 0, gate: COVE.padV + COVE.pad, draw: (f, b) => {
    // the shack ground: a pad on the land side (v > 0), levelled by hand so the sea side stays sea
    const [pcx, pcz] = [f.wx(0, COVE.padV), f.wz(0, COVE.padV)];
    levelTerrain(b, discTarget(pcx, pcz, L, COVE.pad, 6), Y_MAX - L); // cleared to the sky: a pad cut into a cliff would keep the trees of the old ground floating over it
    const deck = SEA + 2, keel = SEA - 2;
    // the ship: along u, centred on shipV, its hull from keel to deck, listing (the port side one block lower)
    for (let u = -COVE.shipLen / 2 | 0; u <= COVE.shipLen / 2; u++) {
      const taper = Math.max(0, Math.abs(u) - (COVE.shipLen / 2 - 3)), half = COVE.beam - taper;
      for (let v = -half; v <= half; v++) {
        const lean = v < 0 ? 1 : 0, y0 = keel + Math.abs(v), y1 = deck - lean;
        const side = Math.abs(v) === half || Math.abs(u) === Math.floor(COVE.shipLen / 2);
        for (let y = y0; y <= y1; y++) f.set(u, y, COVE.shipV + v, side || y === y0 ? ID.bog_planks : y === y1 ? ID.pine_planks : 0);
        if (side) f.set(u, y1 + 1, COVE.shipV + v, ID.bog_planks);
      }
    }
    // a broken mast lying across the deck, a torn sail, cannons at the rail
    f.fill(-2, deck + 1, COVE.shipV, -2, deck + 4, COVE.shipV, ID.pine_log);
    for (let u = -1; u <= 6; u++) f.set(u, deck + 1, COVE.shipV + 1, ID.pine_log_x);
    for (const [u, y] of [[-1, 2], [0, 2], [-1, 3], [0, 4], [-3, 3], [-3, 4]]) f.set(u, deck + y, COVE.shipV - 1, ID.fluff_white);
    for (const u of [-5, 0, 4]) f.set(u, deck + 1, COVE.shipV + COVE.beam - 1, ID.iron_plate);
    f.set(5, deck, COVE.shipV, ID.vault_chest); f.set(-6, deck, COVE.shipV - 1, ID.barrel); f.set(6, deck, COVE.shipV - 1, ID.crate);
    // the pier from the land out over the water at u = 12
    for (let v = -16; v <= 2; v++) {
      f.fill(11, deck, v, 13, deck, v, ID.oak_planks);
      if (v % 4 === 0) for (const u of [11, 13]) f.fill(u, keel - 1, v, u, deck - 1, v, ID.pine_log);
    }
    f.set(12, deck + 1, -16, ID.barrel); f.fill(13, deck + 1, -15, 13, deck + 2, -15, ID.fence); f.set(13, deck + 3, -15, ID.lantern);
    // two shacks on stilts and the black flag
    for (const [u0, v0, chest] of [[-9, COVE.padV - 3, ID.crate], [2, COVE.padV - 1, ID.vault_chest]]) {
      const y = L + 2;
      for (const [du, dv] of [[0, 0], [4, 0], [0, 4], [4, 4]]) f.fill(u0 + du, L + 1, v0 + dv, u0 + du, y, v0 + dv, ID.pine_log);
      f.fill(u0, y, v0, u0 + 4, y, v0 + 4, ID.oak_planks);
      f.fill(u0, y + 1, v0, u0 + 4, y + 3, v0 + 4, ID.logwall_pine); f.fill(u0 + 1, y + 1, v0 + 1, u0 + 3, y + 3, v0 + 3, 0);
      f.fill(u0 + 2, y + 1, v0, u0 + 2, y + 2, v0, 0);
      f.fill(u0 - 1, y + 4, v0 - 1, u0 + 5, y + 4, v0 + 5, ID.thatch);
      f.set(u0 + 2, y + 1, v0 + 3, chest); f.set(u0 + 1, y + 3, v0 + 2, ID.lantern);
      if (chest === ID.vault_chest) { f.set(u0 + 1, y + 1, v0 + 3, ID.armoury_crate); f.set(u0 + 3, y + 1, v0 + 3, ID.ammo_crate); }
      ladderOnPost(f, u0 + 2, v0 - 1, L + 1, y, 0, ID.pine_log); // north of the hut, pointing north, on a post between the north legs
    }
    for (const [u, v] of [[-4, 4], [-2, 6], [7, 7], [9, 4]]) { f.set(u, L + 1, v, ID.crate); f.set(u, L + 2, v, ID.barrel); }
    f.fill(-12, L + 1, 6, -12, L + 8, 6, ID.pine_log);
    for (let du = 1; du <= 3; du++) for (let dy = 6; dy <= 7; dy++) f.set(-12 + du, L + dy, 6, du === 2 && dy === 7 ? ID.bone_block : ID.fluff_black);
    f.set(-4, L + 1, 9, ID.campfire);
    f.spawn("pirate", -3, deck + 1, COVE.shipV); f.spawn("pirate", 1, L + 1, 2); f.spawn("pirate", 12, deck + 1, -8);
    f.spawn("pirate_gunner", 3, deck + 1, COVE.shipV + 1); f.spawn("pirate_gunner", 12, deck + 1, -14); f.spawn("pirate_gunner", 7, L + 1, 5);
    f.spawn("pirate_captain", 4, L + 1, COVE.padV - 3);
    f.spawn("parrot", -11, L + 9, 6); f.spawn("parrot", -2, deck + 5, COVE.shipV);
  }});
  return plan;
}

/* ---------- dragon crag ---------- */

/** Crag: massif radius, height of the roost above the base, roost radius, plan reach, ramp turns and width, spire count. */
const CRAG = {radius: 44, peak: 40, roost: 7, reach: 52, turns: 1.3, ramp: 1.6, spires: 9, spireRise: [8, 22]};

/** Pure function. Height (blocks above the base) of the massif at a local distance d from the middle (smooth dome with a flat roost). @example massifHeight(0) // 40 */
export const massifHeight = d => d <= CRAG.roost ? CRAG.peak : d >= CRAG.radius ? 0 : Math.round(CRAG.peak * Math.pow(1 - (d - CRAG.roost) / (CRAG.radius - CRAG.roost), 1.25));

/**
 * Pure function. The ramp of a crag as a map "u,v" -> height above the base: a ledge spiralling up from the way in (local -v) to the roost,
 * CRAG.ramp blocks wide, rising evenly (about one block in six).
 * @returns {Map<string, number>}
 */
export function rampCells() {
  const cells = new Map(), steps = 2400, r0 = CRAG.radius - 4, r1 = CRAG.roost, a0 = -Math.PI / 2;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, a = a0 + t * CRAG.turns * Math.PI * 2, r = r0 + (r1 - r0) * t, h = Math.round(t * CRAG.peak);
    const cu = Math.cos(a) * r, cv = Math.sin(a) * r;
    for (let du = -2; du <= 2; du++) for (let dv = -2; dv <= 2; dv++) {
      const u = Math.round(cu + du), v = Math.round(cv + dv);
      if (Math.hypot(u - cu, v - cv) > CRAG.ramp) continue;
      const key = `${u},${v}`;
      if (!cells.has(key) || cells.get(key) > h) cells.set(key, h);
    }
  }
  return cells;
}
const RAMP = rampCells();

/**
 * Query. A dragon crag: a massif of basalt with ash on top and glowing magma rock seams, spires round its rim, a ledge spiralling up to a
 * flat roost with a nest of bone, a hoard of gold plates and a vault chest. Residents: drakelings on the ledge and spires, two ashwings over
 * the roost, the Cinder Dragon on the roost.
 */
export function planCrag(gen, {x, z, L, rot}) {
  const base = L, top = Math.min(Y_MAX - 30, base + CRAG.peak); // the spires rise up to 22 over the roost and stay under Y_MAX
  const r = rng(hash3(gen.seed, x, z, 9350));
  const spires = Array.from({length: CRAG.spires}, (_, i) => {
    const a = (i + r() * 0.5) / CRAG.spires * Math.PI * 2, d = CRAG.radius * (0.45 + r() * 0.35);
    return {u: Math.round(Math.cos(a) * d), v: Math.round(Math.sin(a) * d), w: 1 + Math.floor(r() * 2), rise: CRAG.spireRise[0] + Math.floor(r() * (CRAG.spireRise[1] - CRAG.spireRise[0]))};
  }).filter(s => ![...RAMP.keys()].some(k => { const [u, v] = k.split(",").map(Number); return Math.abs(u - s.u) <= s.w + 1 && Math.abs(v - s.v) <= s.w + 1; }));
  const peak = top - base;
  return sitePlan(gen, {kind: "dragon_crag", x, z, L: base, rot, radius: CRAG.radius, reach: CRAG.reach, pad: 0, gate: -CRAG.radius, draw: (f) => {
    const R = CRAG.radius;
    for (let v = -R; v <= R; v++) for (let u = -R; u <= R; u++) {
      const d = Math.hypot(u, v), h0 = Math.round(massifHeight(d) * peak / CRAG.peak);
      if (h0 <= 0) continue;
      const ramp = RAMP.get(`${u},${v}`), h = ramp !== undefined ? Math.round(ramp * peak / CRAG.peak) : h0;
      const seam = hash3(gen.seed, x + u, z + v, 9351) % 11 === 0;
      for (let y = base; y <= base + h; y++) f.set(u, y, v, seam && y > base + 2 && y < base + h ? ID.magmarock : ID.basalt);
      f.set(u, base + h, v, ramp !== undefined ? ID.basalt_brick : d <= CRAG.roost ? ID.basalt_brick : ID.ash);
      f.fill(u, base + h + 1, v, u, base + h + 6, v, 0, id => id !== 0);
    }
    for (const s of spires) {
      const h = Math.round(massifHeight(Math.hypot(s.u, s.v)) * peak / CRAG.peak) + s.rise;
      for (let du = -s.w; du <= s.w; du++) for (let dv = -s.w; dv <= s.w; dv++) {
        const hh = h - (Math.abs(du) + Math.abs(dv)) * 3;
        for (let y = base; y <= base + hh; y++) f.set(s.u + du, y, s.v + dv, (y + du + dv) % 7 === 0 ? ID.magmarock : ID.basalt);
      }
      f.set(s.u, base + h + 1, s.v, ID.cinder_glass);
    }
    // the roost: a ring of bone round a nest, the hoard and the chest
    const y = base + peak;
    for (let u = -4; u <= 4; u++) for (let v = -4; v <= 4; v++) { const d = Math.hypot(u, v); if (d > 3 && d <= 4.5) f.set(u, y + 1, v, ID.bone_block); }
    for (const [u, v] of [[1, 1], [2, 1], [1, 2], [-1, 2], [2, -1], [0, 2]]) f.set(u, y + 1, v, ID.gold_plate);
    f.set(0, y + 1, 3, ID.vault_chest);
    for (const [u, v] of [[-6, 0], [6, 0], [0, -6], [0, 6]]) { f.fill(u, y + 1, v, u, y + 2, v, ID.pillar_magmarock); }
    f.spawn("cinder_dragon", 0, y + 1, -1);
    f.spawn("ashwing", 3, y + 12, -3); f.spawn("ashwing", -4, y + 15, 4);
    const ledge = [...RAMP.entries()].filter(([, h]) => h > 6 && h < CRAG.peak - 4);
    for (let i = 0; i < 4; i++) { const [k, h] = ledge[Math.floor(ledge.length * (i + 0.5) / 4)], [u, v] = k.split(",").map(Number); f.spawn("drakeling", u, base + Math.round(h * peak / CRAG.peak) + 1, v); }
  }});
}

/* ---------- safari lookout ---------- */

/** Safari: plan reach, the lookout's height, the waterhole (local middle, radii u and v, depth), the lion tree (local). */
const SAFARI = {reach: 40, deck: 7, hole: {u: 12, v: 4, ru: 8, rv: 6, depth: 2}, tree: {u: -18, v: 22}};

/**
 * Query. The safari lookout: a stilted platform with a thatch roof and a ladder beside a waterhole, an acacia tree where the lions rest.
 * Residents (they come alive near you): giraffes, zebras, an elephant family, flamingos at the water, hippos in it, a lion pride under
 * the tree, a rhino, a meerkat colony.
 */
export function planSafari(gen, {x, z, L, rot}) {
  return sitePlan(gen, {kind: "safari", x, z, L, rot, radius: SAFARI.reach, reach: SAFARI.reach, pad: 0, gate: -4, draw: (f, b) => {
    const H = SAFARI.hole;
    const [hx, hz] = [f.wx(H.u, H.v), f.wz(H.u, H.v)];
    levelTerrain(b, discTarget(hx, hz, L, Math.max(H.ru, H.rv) + 2, 6), 6);
    for (let u = -H.ru; u <= H.ru; u++) for (let v = -H.rv; v <= H.rv; v++) {
      const e = (u / H.ru) ** 2 + (v / H.rv) ** 2;
      if (e > 1) continue;
      const deep = e < 0.45 ? H.depth : 1;
      for (let d = 0; d < deep; d++) f.set(H.u + u, L - d, H.v + v, ID.water_8);
      f.set(H.u + u, L - deep, H.v + v, ID.sand);
      f.fill(H.u + u, L + 1, H.v + v, H.u + u, L + 4, H.v + v, 0);
    }
    // the lookout: four posts, a deck with rails, a thatch roof, a ladder on the south side
    const D = L + SAFARI.deck;
    for (const [u, v] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) f.fill(u, L + 1, v, u, D + 3, v, ID.acacia_log);
    f.fill(-2, D, -2, 2, D, 2, ID.oak_planks);
    for (let k = -2; k <= 2; k++) for (const [u, v] of [[k, -2], [k, 2], [-2, k], [2, k]]) if (!(v === 2 && k === 0)) f.set(u, D + 1, v, ID.fence);
    f.fill(-3, D + 4, -3, 3, D + 4, 3, ID.thatch); f.fill(-2, D + 5, -2, 2, D + 5, 2, ID.thatch);
    ladderOnPost(f, 0, 3, L + 1, D, 2, ID.acacia_log);
    f.set(1, D + 1, 1, ID.crate);
    // the lions' tree: an acacia with a flat crown
    const T = SAFARI.tree;
    f.fill(T.u, L + 1, T.v, T.u, L + 5, T.v, ID.acacia_log);
    for (let u = -4; u <= 4; u++) for (let v = -3; v <= 3; v++) if (Math.abs(u) + Math.abs(v) < 6) f.set(T.u + u, L + 6, T.v + v, ID.acacia_leaves);
    for (const [u, v, kind] of [[8, -10, "giraffe"], [11, -14, "giraffe"], [6, -16, "giraffe"], [-10, -12, "zebra"], [-13, -9, "zebra"], [-8, -15, "zebra"], [-15, -14, "zebra"],
      [22, 6, "elephant"], [24, 10, "elephant"], [21, 9, "elephant"], [H.u - 6, H.v - 5, "flamingo"], [H.u - 5, H.v - 6, "flamingo"], [H.u + 7, H.v - 4, "flamingo"], [H.u + 6, H.v - 5, "flamingo"],
      [H.u, H.v, "hippo"], [T.u + 2, T.v - 3, "lion"], [T.u - 2, T.v - 2, "lion"], [T.u, T.v + 3, "lion"], [-26, 8, "rhino"], [-6, 18, "meerkat"], [-5, 19, "meerkat"], [-7, 20, "meerkat"], [-4, 17, "meerkat"]]) {
      f.spawn(kind, u, kind === "hippo" ? L - 1 : L + 1, v);
    }
  }});
}
