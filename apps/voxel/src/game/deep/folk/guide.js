/**
 * The Field Guide page of the cave folk: one entry for each kind of folk (roles.js). An entry is a "?" until you have seen one of its people (`folkSightings`), then it
 * shows a line, what they sell, buy and ask for, and the nooks their camps stand in. The page is the Field Guide's section "folk" (sundries/fieldguide.js, ui/FieldGuide.svelte).
 */
import {ROLES, CAMPS} from "./roles.js";

/** What each kind of folk is, in one plain line. */
const BLURBS = {
  lantern_keeper: "A gnome who keeps the lamps of a camp lit. It sells light and pays for glow dust and resin.",
  mole_miner: "A gnome who works the ore under its camp. It sells coal and ingots and buys raw ore.",
  crystal_tuner: "A gnome who taps crystal and listens for the note. It buys shards and geode shell.",
  fossil_hunter: "A gnome who digs bones out of the stone, slowly. It buys bone, chalk and fossil stone.",
  librarian: "A gnome who keeps the desk of the Sunken Library. It sells books, paper and ink and buys loose pages, paper and ink.",
  potter: "A gnome who fires clay at the kiln of the Clay Beds. It sells pots, bricks and terracotta and buys clay of every colour.",
  bath_keeper: "A gnome who keeps the bathhouse of the Sinter Terraces. It sells bread, pails and rope and buys travertine and the coloured sinter crusts.",
  deep_trader: "A gnome who trades in what the deep gives up. It buys pearls, salt and resin, and sells maps.",
  fire_keeper: "A gnome who tends the burning trees of the Ember Orchard. It sells jam and hoods and buys ember fruit and glow antlers.",
  spire_smith: "A gnome who keeps the forge on the deck of a spire city. It sells slag steel, iron and hang gliders, and buys slag, iron and coal.",
};

/**
 * Pure function. The entries of the cave folk page.
 *
 * @param {(key: string) => string} nameOf - item key -> item name @param {(nookId: string) => string} nookName - nook id -> its display name
 * @returns {{key: string, name: string, icon: string, blurb: string, facts: string[]}[]} `icon` is the item key of the entry's picture
 * @example folkEntries(k => k, k => k)[0].key // "lantern_keeper"
 * @example folkEntries(k => k, k => k).find(e => e.key === "fossil_hunter").facts[0] // "Camps in: fossil_gallery"
 */
export function folkEntries(nameOf, nookName) {
  return Object.entries(ROLES).map(([key, r]) => ({
    key, name: r.title, icon: r.sells[0][0], blurb: BLURBS[key],
    facts: [`Camps in: ${Object.keys(CAMPS).filter(n => CAMPS[n].role === key).map(nookName).join(", ")}`, `Sells: ${r.sells.map(s => nameOf(s[0])).join(", ")}`, `Buys: ${r.buys.map(nameOf).join(", ")}`, `Asks for: ${r.wants.map(nameOf).join(", ")}`],
  }));
}

/**
 * Query (reads the creature list). The kinds of folk with a person within `reach` blocks of the eye.
 *
 * @param {{mobs: {list: object[]}}} g @param {{x: number, z: number}} eye @param {number} reach
 * @returns {Set<string>} role keys
 */
export function folkSightings(g, eye, reach) {
  const keys = new Set();
  for (const m of g.mobs.list) if (m.folk && m.shop && !m.removed && Math.hypot(m.body.x - eye.x, m.body.z - eye.z) <= reach) keys.add(m.shop.slice("folk_".length));
  return keys;
}
