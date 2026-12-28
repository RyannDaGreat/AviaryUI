/**
 * Rows of the bestiary for the universe atlas (universe/index.js; one import line there adds them): each site kind's nearest site in the
 * sample world, started at the visitor's spot outside its way in (the plan's `view`, found through the Places kinds of bestiary/sites.js).
 * The sites are natural (placed by world generation), so no forced requests: a change of the world's rules may move them, and the start
 * follows. Only the site kinds whose residents are built appear.
 */
import {locate, terrainFor} from "../places.js";
import {LIVE} from "./sites.js";
import {UNIVERSE_SEED} from "../universe/seed.js";

/** Query (memoized). The visitor's spot at the nearest site of a Places kind of the sample world: {start, focus}. */
const spotOf = (() => {
  const memo = new Map();
  return id => {
    if (!memo.has(id)) {
      const s = locate(id, terrainFor(UNIVERSE_SEED), {x: 0, z: 0});
      if (!s) throw new Error(`bestiary atlas: the sample world has no ${id}`);
      memo.set(id, {start: {x: s.x, y: s.y, z: s.z, yaw: s.yaw, pitch: s.pitch ?? 0}, subject: {focus: s.focus}});
    }
    return memo.get(id);
  };
})();

/** Pure function. An atlas row at the nearest site of a kind. @example row("safari", "Safari lookout", "middle", "...").start // a function */
const row = (kind, name, ring, blurb) => ({
  id: kind, name, body: "home", ring, made: "site", reach: "walk", blurb, kind,
  start: () => spotOf(`bestiary:${kind}`).start, subject: () => spotOf(`bestiary:${kind}`).subject,
});

export const BESTIARY_ROWS = [
  row("safari", "Safari lookout", "middle", "A lookout deck over a waterhole on the savanna, with giraffes, zebras, elephants, flamingos, hippos, lions, a rhino and meerkats round it."),
  row("bandit_camp", "Bandit camp", "middle", "A palisade camp: tents round a fire, gunmen behind crates, a rifleman on the lookout, and the chief with the key to the armoury crate. Danger 4 of 5."),
  row("pirate_cove", "Pirate cove", "middle", "A pirate ship beached on a warm coast, a pier and stilt shacks; blunderbuss gunners, a parrot on watch, and the captain with the armoury key. Danger 4 of 5."),
  row("dragon_crag", "Dragon crag", "far", "A mountain of black basalt and red ash. Drakelings hiss on the ledges, ashwings circle and dive, and the Cinder Dragon sleeps on its roost at the top. Danger 5 of 5."),
].filter(r => LIVE.has(r.kind));
