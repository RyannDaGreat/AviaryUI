/**
 * The list of everything that can be summoned (`/summon`) or has a spawn egg: every creature kind, every ground vehicle and walker, every aircraft, every ship, and the rowboat.
 * Nothing here is typed by hand: the list is built from the registries (mobs.js KINDS, vehicles/models.js VEHICLES, fleet/plane.js PLANES, fleet/ship.js SHIPS), so a kind added
 * to a registry is summonable and has an egg the next time the game loads.
 *
 * Egg item ids follow the order of this list, and saved games store item ids, so an egg's place must never move. The registries cannot promise that (a creature kind added in the middle of
 * a file would push every later egg one place down), so the list is sorted by egg_order.js: the keys in the order they were first recorded, then every new key after them in registry order.
 * `node tests/spawn295.mjs --update` appends new keys to egg_order.js (it never reorders), and tests/registry_ids.mjs checks that no egg id has moved.
 */
import {KINDS} from "../mobs.js";
import {VEHICLES} from "../vehicles/models.js";
import {PLANES} from "../fleet/plane.js";
import {SHIPS} from "../fleet/ship.js";
import {EGG_ORDER} from "./egg_order.js";

/** The categories, in list order: id, what a player calls one, and what they call many. */
export const CATEGORIES = [
  {id: "creature", label: "Creature", plural: "Creatures"},
  {id: "vehicle", label: "Vehicle", plural: "Vehicles"},
  {id: "aircraft", label: "Aircraft", plural: "Aircraft"},
  {id: "ship", label: "Ship", plural: "Ships"},
  {id: "boat", label: "Boat", plural: "Boats"},
];

/** The one boat that is not in a registry of types: the rowboat of boats/. */
const ROWBOAT = {id: "rowboat", name: "Rowboat"};

/**
 * Pure function. Entries from the four registries, in list order. Every entry has `id` (the word that `/summon` takes), `category`, `name` and `key` (the egg item key, unique).
 * An id that two categories share keeps its first owner: the later one takes the category as a prefix ("vehicle_tank").
 *
 * @param {{creatures: Record<string, {name: string}>, vehicles: Record<string, {name: string}>, planes: Record<string, {name: string}>, ships: Record<string, {name: string}>}} sources
 * @param {string[]} [order] - egg keys in the order they were recorded; entries not in it come after, in registry order
 * @returns {{id: string, category: string, name: string, key: string, kind: string}[]} `kind` is the registry key
 *
 * @example buildEntries({creatures: {cow: {name: "Cow"}}, vehicles: {tank: {name: "Tank"}}, planes: {}, ships: {}}).map(e => e.key) // ["egg_cow", "egg_tank", "egg_rowboat"]
 * @example buildEntries({creatures: {tank: {name: "Tank Beast"}}, vehicles: {tank: {name: "Tank"}}, planes: {}, ships: {}}).map(e => e.id) // ["tank", "vehicle_tank", "rowboat"]
 * @example buildEntries({creatures: {cow: {name: "Cow"}, ant: {name: "Ant"}}, vehicles: {}, planes: {}, ships: {}}, ["egg_rowboat", "egg_cow"]).map(e => e.key) // ["egg_rowboat", "egg_cow", "egg_ant"]
 */
export function buildEntries({creatures, vehicles, planes, ships}, order = []) {
  const taken = new Set(), out = [];
  const add = (category, kind, name) => {
    const id = taken.has(kind) ? `${category}_${kind}` : kind;
    if (taken.has(id)) throw new Error(`summon: two ${category} entries are called ${id}`);
    taken.add(id);
    out.push({id, category, name, key: `egg_${id}`, kind});
  };
  for (const [kind, def] of Object.entries(creatures)) add("creature", kind, def.name);
  for (const [kind, def] of Object.entries(vehicles)) if (!def.noEgg) add("vehicle", kind, def.name); // noEgg: no spawn egg (the street car comes from carjacking; a new egg would shift the ids of every item after it)
  for (const [kind, def] of Object.entries(planes)) add("aircraft", kind, def.name);
  for (const [kind, def] of Object.entries(ships)) add("ship", kind, def.name);
  add("boat", ROWBOAT.id, ROWBOAT.name);
  const place = new Map(order.map((key, i) => [key, i]));
  return out.map((e, i) => ({e, i})).sort((a, b) => (place.get(a.e.key) ?? Infinity) - (place.get(b.e.key) ?? Infinity) || a.i - b.i).map(x => x.e);
}

/** Every summonable thing of the game, built once from the real registries. */
export const ENTRIES = buildEntries({creatures: KINDS, vehicles: VEHICLES, planes: PLANES, ships: SHIPS}, EGG_ORDER);

/** Entries by `id`. */
export const ENTRY_BY_ID = new Map(ENTRIES.map(e => [e.id, e]));
/** Entries by egg item key. */
export const ENTRY_BY_KEY = new Map(ENTRIES.map(e => [e.key, e]));
