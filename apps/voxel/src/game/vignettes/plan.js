/**
 * Natural kinds for the world generator: `vignette` (small quiet hand-made scenes), `secret` (easter eggs) and `story` (threads of notes,
 * see ../stories/plan.js). Registered in ../structures/kinds.js. Each lives on a grid of cells and is planned once per cell from the seed.
 * How rare they are, how far apart and how quiet around landmarks is data in rules.js, applied by rarity.js (read its header first).
 *
 * A scene type (scenes_*.js) is
 *   {key, name, weight, reach, view, site(survey, rnd, ctx) -> spec|null, draw(s, spec), spacing?}
 *   key     short id, also used by the Places menu and forced requests ({kind: "vignette", type: key, x, z});
 *   name    display name;
 *   weight  relative chance among the types;
 *   spacing least distance (blocks) to another of the same type; default: the class value in rules.js (HOME.spacing.vignette or .secret);
 *   reach   half size of the scene in blocks (at most MAX_REACH); the plan's rectangle is this big around the middle;
 *   view    local (u, v) where a visitor from the Places menu stands (looking at the middle);
 *   site    finds a place with `sv` (a Survey of the window round the anchor, probe.js) and `rnd`: returns {x, z, L, rot, ...extras} or null.
 *           `ctx` is {gen, near}: `near(kind, rect)` lists the plans of earlier kinds (a type that wants a road beside it reads "road" there);
 *   draw    draws the scene with the scene kit (scene.js); also called without a builder to collect entities.
 * A plan is {kind, type, name, rect, centre, radius, parts, entities, view: {x, y, z, yaw, pitch}, spec}.
 */
import {hash3, rng} from "../noise.js";
import {nearestRoadPoint} from "../structures/roads.js";
import {blocks} from "../blocks.js";
import {SEA} from "../constants.js";
import {makeScene, viewSpot} from "./scene.js";
import {surveyOf} from "./probe.js";
import {SCENES} from "./scenes.js";
import {SECRETS} from "./secrets.js";
import {growRect} from "../structures/kit.js";
import {HOME, SILENCE, KEEP} from "./rules.js";
import {makeField} from "./rarity.js";

/** The biggest half size of any scene: the cell margin keeps a plan inside its cell (and clear of a neighbour's). */
export const MAX_REACH = 16;
/**
 * Cell grid of the vignettes and secrets: ONE lattice (rules.js HOME) shared by both kinds. An anchor of the lattice is a vignette or a secret
 * (`secretShare`); rarity.js decides which anchors are kept and which types may stand there. Wizards keep the older plain grid below.
 */
export const DETAIL_FIELD = makeField(HOME);
/** Kinds of structure a scene keeps clear of, and how far (blocks) from a road's centre line besides the scene's own reach. */
export const BLOCKERS = ["village", "tower", "ruin", "bridge", "city", "town", "lshrine", "farm", "camp", "homestead", "wonder", "vault", "works", "landmark", "landmark_mountain", "army_camp", "police_station", "gun_shop", "checkpoint", "keep", "mine", "lattice"];
const ROAD_KEEP = 4;
/** Kinds a wizard's home keeps clear of: the structures, and the details (a wizard is planned after them). */
const DETAIL_BLOCKERS = [...BLOCKERS, "vignette", "secret", "story"];
/** How far in front of a view spot the Places menu looks up or down, in radians (negative looks down). */
const VIEW_PITCH = -0.08;
/** Plants within this many blocks of the visitor's standing place, up to VIEW_HEAD blocks above the feet, are cleared so a flower does not fill the screen. */
const VIEW_CLEAR = 2, VIEW_HEAD = 2;

/**
 * Pure function. Picks `n` distinct entries by weight, in draw order (a weighted shuffle).
 *
 * @template T
 * @param {T[]} list
 * @param {(t: T) => number} weight
 * @param {() => number} rnd
 * @param {number} n
 * @returns {T[]}
 *
 * @example weightedOrder([{w: 1, k: "a"}, {w: 0, k: "b"}], t => t.w, () => 0.5, 1)[0].k // "a"
 */
export function weightedOrder(list, weight, rnd, n) {
  const pool = [...list], out = [];
  while (out.length < n && pool.length) {
    const total = pool.reduce((sum, t) => sum + weight(t), 0);
    let acc = rnd() * total, i = 0;
    for (; i < pool.length - 1; i++) { acc -= weight(pool[i]); if (acc < 0) break; }
    out.push(pool.splice(i, 1)[0]);
  }
  return out;
}

/**
 * Query. Whether another kind of structure or a road is in the way of a rectangle.
 *
 * @param {(kind: string, rect: number[]) => object[]} near
 * @param {number[]} rect @param {number} reach @param {number} x @param {number} z
 * @param {string[]} [kinds] - the kinds to keep clear of (default BLOCKERS)
 */
export function blocked(near, rect, reach, x, z, kinds = BLOCKERS) {
  if (kinds.some(kind => near(kind, growRect(rect, SILENCE[kind] ?? 0)).length)) return true; // SILENCE: quiet kept around landmarks and cities (rules.js)
  const road = nearestRoadPoint(near("road", rect), x, z);
  return !!road && road.dist < reach + ROAD_KEEP;
}

/**
 * Pure function. A `near` that looks KEEP blocks further for vignettes and secrets (a story stop or a wizard's home keeps room from them).
 *
 * @param {(kind: string, rect: number[]) => object[]} near
 * @example withKeep((kind, rect) => [kind, rect])("secret", [0, 0, 1, 1])[1] // [-40, -40, 41, 41]
 * @example withKeep((kind, rect) => [kind, rect])("village", [0, 0, 1, 1])[1] // [0, 0, 1, 1]
 */
export const withKeep = near => (kind, rect) => near(kind, kind === "vignette" || kind === "secret" ? growRect(rect, KEEP) : rect);

/**
 * Query. Builds the plan of one scene type at one site.
 *
 * @param {object} gen
 * @param {object} type - scene type
 * @param {{x: number, z: number, L: number, rot: number}} site
 * @param {string} kind - "vignette" or "secret"
 */
export function makePlan(gen, type, site, kind) {
  const spec = {...site, seed: hash3(gen.seed, site.x, site.z, 7650), type: type.key};
  const [vu, vv] = type.view ?? [0, -6];
  const eyeSpot = viewSpot(spec, [vu, vv]);
  const planning = makeScene({gen, b: null, ox: spec.x, oz: spec.z, rot: spec.rot, L: spec.L, seed: spec.seed});
  type.draw(planning, spec);
  const viewY = Math.hypot(vu, vv) <= (type.reach ?? 0) ? spec.L + 1 : Math.max(gen.surfaceY(Math.floor(eyeSpot.x), Math.floor(eyeSpot.z)), SEA) + 1; // a view over water stands on the surface, not under it
  const r = type.reach;
  const viewRect = [-VIEW_CLEAR, -VIEW_CLEAR, VIEW_CLEAR, VIEW_CLEAR].map((d, i) => Math.floor(i % 2 ? eyeSpot.z : eyeSpot.x) + d);
  return {
    kind, type: type.key, name: type.name, rect: [spec.x - r, spec.z - r, spec.x + r, spec.z + r], centre: [spec.x, spec.z], radius: r, spec,
    entities: planning.entities, view: {x: eyeSpot.x, y: viewY, z: eyeSpot.z, yaw: eyeSpot.yaw, pitch: type.pitch ?? VIEW_PITCH},
    parts: [{rect: [spec.x - r, spec.z - r, spec.x + r, spec.z + r], draw: b => {
      const s = makeScene({gen, b, ox: spec.x, oz: spec.z, rot: spec.rot, L: spec.L, seed: spec.seed});
      type.draw(s, spec);
    }}, {rect: viewRect, draw: b => b.fill(viewRect[0], viewY, viewRect[1], viewRect[2], viewY + VIEW_HEAD, viewRect[3], 0, id => id > 0 && blocks[id].cat === "plants")}],
  };
}

/**
 * Query. The plan of one cell of a plain grid (the wizards): tries scene types in a weighted order until one finds a site that is clear of other structures.
 *
 * @param {object} gen @param {number} ix @param {number} iz
 * @param {Function} near
 * @param {object[]} registry - scene types
 * @param {{cell: number, chance: number, types: number, salt: number}} grid
 * @param {string} kind
 */
export function planCell(gen, ix, iz, near, registry, grid, kind) {
  const rnd = rng(hash3(gen.seed, ix, iz, grid.salt));
  if (rnd() >= grid.chance) return null;
  const bounds = [ix * grid.cell + MAX_REACH + 2, iz * grid.cell + MAX_REACH + 2, (ix + 1) * grid.cell - MAX_REACH - 3, (iz + 1) * grid.cell - MAX_REACH - 3];
  for (const type of weightedOrder(registry, t => t.weight, rnd, grid.types)) {
    const site = type.site(surveyOf(gen, bounds), rnd);
    if (!site) continue;
    const r = type.reach, rect = [site.x - r, site.z - r, site.x + r, site.z + r];
    if (blocked(withKeep(near), rect, r, site.x, site.z, DETAIL_BLOCKERS)) continue;
    return makePlan(gen, type, site, kind);
  }
  return null;
}

/** Per generator: lattice cell key -> the plan that could stand at the cell's anchor (null when none fits), before spacing and budget. */
const candidates = new WeakMap();

/**
 * Query (memoised). What could stand at the anchor of a lattice cell: the types free of a same-type neighbour within the type's spacing are tried
 * in a weighted order, each sited within `slack` blocks of the anchor, until one fits clear of other structures and their silence. It reads only the
 * terrain and the structures of earlier kinds (never other vignettes), so it is the same whoever asks and in any order. The plan carries
 * `spec.anchor` for the tests. Spacing and budget are applied by `planDetailCell`.
 *
 * @param {object} gen @param {Function} near @param {object} a - the anchor (rarity.js)
 * @returns {object|null}
 */
function candidateAt(gen, near, a) {
  if (!candidates.has(gen)) candidates.set(gen, new Map());
  const memo = candidates.get(gen), key = `${a.ix},${a.iz}`;
  if (memo.has(key)) return memo.get(key);
  const {cell, slack, tries, spacing} = HOME, kind = a.secret ? "secret" : "vignette", registry = a.secret ? SECRETS : SCENES;
  const rnd = rng(hash3(gen.seed, a.ix, a.iz, HOME.salt + 9)), edge = MAX_REACH + 2;
  const allowed = registry.filter(t => DETAIL_FIELD.free(gen.seed, a, `${kind}:${t.key}`, t.spacing ?? spacing[kind]));
  const bounds = [Math.max(a.x - slack, a.ix * cell + edge), Math.max(a.z - slack, a.iz * cell + edge), Math.min(a.x + slack, (a.ix + 1) * cell - edge - 1), Math.min(a.z + slack, (a.iz + 1) * cell - edge - 1)];
  let plan = null;
  for (const type of weightedOrder(allowed, t => t.weight, rnd, tries)) {
    const r = type.reach, view = Object.create(surveyOf(gen, bounds)), clear = (x, z) => !blocked(near, [x - r, z - r, x + r, z + r], r, x, z);
    view.reject = (x, z) => !clear(x, z); // the site search skips what other structures block
    const site = type.site(view, rnd, {gen, near});
    if (!site || !clear(site.x, site.z)) continue;
    plan = makePlan(gen, type, site, kind);
    plan.spec.anchor = {ix: a.ix, iz: a.iz, x: a.x, z: a.z};
    break;
  }
  memo.set(key, plan);
  return plan;
}

/**
 * Query. The plan of one lattice cell of the details (rarity.js): the cell's candidate when its anchor is of this class and is kept.
 *
 * @param {object} gen @param {number} ix @param {number} iz @param {Function} near
 * @param {"vignette"|"secret"} kind
 * @returns {object|null}
 */
export function planDetailCell(gen, ix, iz, near, kind) {
  const a = DETAIL_FIELD.anchor(gen.seed, ix, iz);
  if (!a.pass || a.secret !== (kind === "secret")) return null;
  const viable = b => candidateAt(gen, near, b) !== null;
  return DETAIL_FIELD.kept(gen.seed, ix, iz, viable) ? candidateAt(gen, near, a) : null;
}

/** Natural kinds to add to the list in ../structures/kinds.js (after the world finds, so they keep clear of everything earlier). */
export const VIGNETTE_KINDS = [
  {name: "vignette", cell: HOME.cell, plan: (gen, ix, iz, near) => planDetailCell(gen, ix, iz, near, "vignette")},
  {name: "secret", cell: HOME.cell, plan: (gen, ix, iz, near) => planDetailCell(gen, ix, iz, near, "secret")},
];

/** Registries by request kind (forced requests and the Places menu). */
export const REGISTRIES = {vignette: SCENES, secret: SECRETS};

/**
 * Query. The plan of a forced request {kind: "vignette"|"secret", type, x, z, rot?}: no site checks; the ground level is read at the spot.
 *
 * @param {object} gen
 * @param {{kind: string, type: string, x: number, z: number, rot?: number}} req
 * @throws {Error} for an unknown type
 */
export function forcedScene(gen, req) {
  const type = REGISTRIES[req.kind].find(t => t.key === req.type);
  if (!type) throw new Error(`unknown ${req.kind} type "${req.type}"`);
  return makePlan(gen, type, {x: req.x, z: req.z, L: gen.surfaceY(req.x, req.z), rot: req.rot ?? 0, ...(req.spec ?? {})}, req.kind);
}
