/**
 * The universe atlas: one registry that names every location of the one world (agents/plans/world_atlas.md). Demos, Places, `/places`,
 * save files and the demo checkers read it. A location is a row:
 *
 *   {id, name, body, face, ring, start, subject?, sites?, made, reach, go?}
 *
 * - id: unique; a demo that shows the place uses the same id.     - name: plain words for menus and the map.
 * - body: "home" (the Lantern Lands), a cube world id ("moon"...), an Age id, "station"; later "lowtide", "realm:<id>".
 * - face: the body's cube face ("top" for the home world until it becomes a cube, plan C5).   - ring: spawn | core | middle | far | deep | sky | belt | pocket.
 * - start: [x, y, z, yaw, pitch] (feet; y is the first free block, yaw 0 looks toward -z), or a function returning {x, y, z, yaw, pitch, flying?, spawn?}
 *   (called once, then kept). y may be undefined: the game settles the player on open ground. `flying: true` on the row: the visitor arrives flying.
 * - subject: what the start looks at (arrival.js checkDemoStart), or a function returning it.
 * - sites: forced structure requests (structures.js) the place needs in every world of UNIVERSE_SEED.
 * - made: terrain | site | build | edits | vast | body | age (how the place comes to exist).   - reach: walk | dig | lift | ship | book | portal | fly.
 * - go: optional `async (game) => text` for a place whose arrival the start alone cannot describe (a cube world's chart, space/places.js).
 * - arrive: optional `async (game) => void` run after a visit lands (the airship meadow builds its ship).
 *
 * Rows live in per-feature files (one per agent); this file only imports them. Add a feature's rows with one import line below.
 */
import {register as registerPlace} from "../places.js";
import {ageSeed} from "../ages/catalog.js";
import {ITEM} from "../items.js";
import {HOME_ROWS} from "./home.js";
import {BESTIARY_ROWS} from "../bestiary/atlas.js";
import {GYM_ROWS} from "../buddies/gyms/atlas.js";
import {BELT_ROWS} from "./belt.js";
import {ARENA_ROWS} from "../tankarena/atlas.js";
import {CASTLE_ROWS} from "../vampire/atlas.js";
import {VILLAGE_ROWS} from "../structures/villages/atlas.js";
import {GIANT_ROWS} from "../giants/atlas.js";
import {FLEET_ROWS} from "../fleet/atlas.js";
import {DINO_ROWS} from "../dinosaurs/atlas.js";
import {UNIVERSE_SEED} from "./seed.js";

export {UNIVERSE_SEED};

/** Every row, in menu order. The import list above is the only line other agents add to. */
const ROWS = [...HOME_ROWS, ...GYM_ROWS, ...BESTIARY_ROWS, ...BELT_ROWS, ...ARENA_ROWS, ...CASTLE_ROWS, ...VILLAGE_ROWS, ...GIANT_ROWS, ...FLEET_ROWS, ...DINO_ROWS];

/** Requests that older versions forced into single demo worlds and that now stand elsewhere (or nowhere): dropped from loaded saves. Empty while no fixed site has moved. */
const LEGACY = [];

/** Places menu group of the atlas rows. */
const PLACES_GROUP = "Atlas";

/** The rows by id. */
const byId = new Map();
for (const row of ROWS) {
  for (const k of ["id", "name", "body", "start", "made", "reach"]) if (row[k] === undefined) throw new Error(`universe: row ${row.id ?? "?"} needs "${k}"`);
  if (byId.has(row.id)) throw new Error(`universe: duplicate place "${row.id}"`);
  byId.set(row.id, {face: "top", ring: "core", sites: [], ...row});
}

/**
 * Pure function. A request's identity: its fields sorted by name, so two requests with the same fields in another order are the same request.
 * `reach` (how far a fixed site's plan reaches: a hint for the generator, structures.js) is not part of it, so an old save's request without it
 * is still the same request as the fixed site.
 *
 * @param {object} req - a structure request, e.g. {kind: "castle", x: 0, z: 440}
 * @returns {string}
 * @example requestKey({z: 440, kind: "castle", x: 0}) === requestKey({kind: "castle", x: 0, z: 440}) // true
 * @example requestKey({kind: "castle", x: 0, z: 440, reach: 45}) // '[["kind","castle"],["x",0],["z",440]]'
 */
export const requestKey = req => JSON.stringify(Object.entries(req).filter(([k]) => k !== "reach").sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0));

/**
 * Pure function. The fixed requests, then the world's own ones that are neither fixed nor legacy (each once).
 *
 * @param {object[]} fixed - requests every world of the universe has
 * @param {object[]} own - the world's own requests (from its save or its demo)
 * @param {object[]} [legacy] - requests to drop
 * @returns {object[]}
 * @example mergeRequests([{kind: "castle", x: 0, z: 440}], [{kind: "castle", x: 0, z: 440}, {kind: "ruin", x: 5, z: 5}]).map(r => r.kind) // ["castle", "ruin"]
 * @example mergeRequests([], [{kind: "tower", x: 1, z: 1}], [{kind: "tower", x: 1, z: 1}]) // []
 * @example mergeRequests([{kind: "cube_chart", n: 1}], []).length // 1
 */
export function mergeRequests(fixed, own, legacy = []) {
  const seen = new Set([...fixed, ...legacy].map(requestKey)), out = [...fixed];
  for (const req of own) { const key = requestKey(req); if (!seen.has(key)) { seen.add(key); out.push(req); } }
  return out;
}

/**
 * Pure function. The world's own requests without the fixed ones (what a save keeps).
 *
 * @example withoutRequests([{kind: "castle", x: 0, z: 440}, {kind: "ruin", x: 5, z: 5}], [{kind: "castle", x: 0, z: 440}]).map(r => r.kind) // ["ruin"]
 */
export function withoutRequests(list, drop) {
  const gone = new Set(drop.map(requestKey));
  return list.filter(req => !gone.has(requestKey(req)));
}

/** Every fixed site of the universe (the rows' `sites`, each once). */
export const FIXED_SITES = mergeRequests([], ROWS.flatMap(r => r.sites ?? []));

/**
 * Pure function. The structure requests a world of a seed runs with: the fixed sites first for UNIVERSE_SEED, then the world's own.
 * Another seed is another universe and keeps its own requests unchanged.
 *
 * @param {string|number} seed @param {object[]} [extras]
 * @returns {object[]}
 * @example universeExtras("other", [{kind: "ruin", x: 1, z: 1}]).length // 1
 * @example universeExtras(UNIVERSE_SEED, []).length === FIXED_SITES.length // true
 */
export const universeExtras = (seed, extras = []) => seed === UNIVERSE_SEED ? mergeRequests(FIXED_SITES, extras, LEGACY) : extras;

/**
 * Pure function. The requests a save of a world keeps: its own, without the fixed sites (loading adds them again, so a moved site moves in old saves too).
 *
 * @example ownExtras(UNIVERSE_SEED, universeExtras(UNIVERSE_SEED, [{kind: "ruin", x: 1, z: 1}])) // [{kind: "ruin", x: 1, z: 1}]
 */
export const ownExtras = (seed, extras = []) => seed === UNIVERSE_SEED ? withoutRequests(extras, FIXED_SITES) : extras;

/** Query. Every row, in menu order. */
export const atlasPlaces = () => [...byId.values()];

/**
 * Query. A row by id.
 * @throws {Error} for an unknown id
 */
export function placeById(id) {
  const row = byId.get(id);
  if (!row) throw new Error(`universe: no place "${id}"`);
  return row;
}

/** The computed starts and subjects, by place id (a computed start searches the world once). */
const computed = {start: new Map(), subject: new Map()};

/** Query (memoized). A row field that is either a value or a function computing it once. */
function fieldOf(field, id) {
  const value = placeById(id)[field];
  if (typeof value !== "function") return value;
  if (!computed[field].has(id)) computed[field].set(id, value());
  return computed[field].get(id);
}

/**
 * Query. Where a visitor of a place stands: {x, y, z, yaw, pitch, ...}.
 * @example // startOf("castle") -> {x: 0.5, y: 40, z: 478.5, yaw: 0, pitch: 0.1}
 */
export function startOf(id) {
  const s = fieldOf("start", id), flying = placeById(id).flying ? {flying: true} : {};
  if (!Array.isArray(s)) return {...s, ...flying};
  const [x, y, z, yaw, pitch] = s;
  return {x, y, z, yaw, pitch, ...flying};
}

/** Query. What the start of a place looks at (arrival.js), or {open: true} when the row names nothing. */
export const subjectOf = id => fieldOf("subject", id) ?? {open: true};

/**
 * Pure function. The seed of the world a body is, for a home seed: the home seed itself, else the body's Age seed.
 *
 * @example seedOf("home", "penguin") // "penguin"
 * @example seedOf("moon", "penguin") // "age:moon:penguin"
 */
export const seedOf = (body, homeSeed = UNIVERSE_SEED) => body === "home" ? homeSeed : ageSeed(body, homeSeed);

/**
 * Query. A demo's world spec for a place: the place's world and start, plus the demo's own fields (name, mode, time, kit, ...).
 *
 * @param {string} id - place id
 * @param {object} rest - the demo's fields; `player` fields here are added to the start (e.g. {flying: true})
 * @returns {object}
 */
export function demoSpec(id, rest) {
  const {player, ...fields} = rest;
  return {seed: seedOf(placeById(id).body), ...fields, player: {...startOf(id), ...player}};
}

/**
 * Query. The place a demo shows: its `place`, else the row with the demo's own id (so a demo file owned by another agent needs no edit), else null.
 * @example // placeOfDemo({id: "undermere"}) -> "undermere" when universe/home.js has that row
 */
export const placeOfDemo = demo => demo.place ?? (byId.has(demo.id) ? demo.id : null);

/** Query. The body the game is on: "home" or the Age (cube world) id. */
const bodyOf = game => game.ages.id ?? "home";

/** Query. Whether the game's world belongs to the universe (its home seed is UNIVERSE_SEED), so its places are reachable in it. */
export const inUniverse = game => !!game.world && (game.ages.homeSeed ?? game.seed) === UNIVERSE_SEED;

// The way out of every other world: a Warp row listed away from home only (places.js `awayOnly`; profiles.js HOME_ROW lets every profile list it).
registerPlace({id: "universe:home", label: "Back to the main world", group: "Return", awayOnly: true, time: null,
  blurb: "Leave this world and come back to the main world, where you were before.",
  locate: () => ({x: 0, y: 0, z: 0, sameWorld: false, travel: async game => { await game.ages.link("home"); return "Back in the main world"; }})});

/**
 * Command. Takes the player to a place in the current universe: a teleport on the same body, else a link to the place's body (fade, the
 * Ages manager swaps the world) arriving at its start. Moves the player and may swap the world.
 *
 * @returns {Promise<string>} what to tell the player
 */
export async function goTo(game, id) {
  const row = placeById(id);
  if (row.go) return row.go(game);
  const s = startOf(id);
  if (row.body !== bodyOf(game)) {
    await game.ages.link(row.body, {arrive: spec => ({...spec, player: {...spec.player, x: s.x, y: s.y, z: s.z, yaw: s.yaw ?? 0, pitch: s.pitch ?? 0, flying: !!s.flying}})});
    if (row.arrive) await row.arrive(game);
    return `${row.name}`;
  }
  if (game.vignettes.seat) game.vignettes.stand(false);
  game.player.teleport(s.x, s.y ?? game.player.body.y, s.z);
  game.player.yaw = s.yaw ?? 0; game.player.pitch = s.pitch ?? 0;
  if (s.flying) game.player.flying = true;
  game.needsGround = s.y === undefined; // no height: the game settles the player on open ground there
  game.loading = true;
  if (row.arrive) await row.arrive(game);
  return `${row.name}: ${Math.round(s.x)} ${Math.round(s.y ?? 0)} ${Math.round(s.z)}`;
}

/**
 * Command. A demo chosen while playing in the universe: takes the player to its place, then sets the demo's hour, weather and mode and
 * adds its kit to the pack. Says in the chat what changed, so nothing changes silently.
 *
 * @param {object} game @param {{id: string, place?: string, name: string, spec: object}} demo - a demo with a place (placeOfDemo)
 * @returns {Promise<void>}
 */
export async function playHere(game, demo) {
  const spec = demo.spec, said = [await goTo(game, placeOfDemo(demo))];
  if (spec.time !== undefined) game.timeOfDay = spec.time;
  if (spec.weather?.go && game.weather.active) game.weather.go(spec.weather.go);
  if (spec.mode && spec.mode !== game.player.mode) game.setMode(spec.mode); // setMode says the new mode itself
  const kit = spec.give ?? [];
  for (const [key, n] of kit) game.inventory.add(itemId(key), n);
  if (kit.length) said.push(`kit added to your pack (${demo.name})`);
  game.say(said.join("; "));
}

/** Query. The id of an item key. @throws {Error} for an unknown key */
function itemId(key) {
  if (ITEM[key] === undefined) throw new Error(`universe: no item "${key}"`);
  return ITEM[key];
}

// The atlas rows in the Places menu and `/places`: each one goes to its place in this universe.
for (const row of byId.values()) registerPlace({id: `atlas:${row.id}`, label: row.name, group: PLACES_GROUP, blurb: row.blurb ?? "", time: null,
  locate: () => ({x: 0, y: 0, z: 0, sameWorld: row.body === "home", travel: game => goTo(game, row.id)})}); // sameWorld: online play can go there (a teleport in the shared world, no link)
