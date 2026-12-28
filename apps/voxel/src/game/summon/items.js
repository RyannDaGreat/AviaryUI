/**
 * The spawn eggs: one item per entry of the summon list (entries.js), made from the registries, never typed by hand. An egg has no recipe and drops from nothing: you get one from the Spawn tab of
 * the creative menu (creative mode) or with `/give`. Right click the ground with one to summon what it is (runtime.js `use`). Every egg shares one icon painter (icons.js).
 * Registered at the very end of items.js, so saved item ids never move.
 */
import {ENTRIES} from "./entries.js";

/** Command. Registers the eggs of the entries that pass `which` (register.js registers the late eggs, late_eggs.js, after the other items). @param {Function} item - items.js `item(key, name, kind, options)` @param {(entry: object) => boolean} [which] */
export function registerSpawnEggs(item, which = () => true) {
  for (const e of ENTRIES.filter(which)) {
    item(e.key, `${e.name} Spawn Egg`, "gadget", {
      stack: 64, spawnEgg: e.id, icon: {kind: "spawn_egg", id: e.id, category: e.category, kindKey: e.kind},
      desc: `Right click the ground to summon a ${e.name}. The Spawn tab of the creative menu sets how many, in which formation and for which team (or use /summon ${e.id}).`,
    });
  }
}
