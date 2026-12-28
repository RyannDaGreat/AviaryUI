/**
 * The Field Guide pages of the plague: what the sickness looks like, how it spreads and ends, the cure and its recipe, the blight, the fallen villages. A page is a
 * "?" until you have seen what it is about (`plagueSightings`), then it shows the line and plain facts read from the tuning (rules.js, blightrules.js), so the
 * guide never disagrees with the game. The page list is the Field Guide's fifth section (sundries/fieldguide.js, ui/FieldGuide.svelte).
 */
import {PLAGUE, PLAYER, TURNS} from "./rules.js";
import {HAZMAT_SHARES, SAMPLE_KINDS, sampleKey} from "./gear.js";
import {NEED, SERUMS, CLINIC} from "./clinic.js";
import {PATIENTS} from "./outbreakrules.js";
import {MAX_RADIUS, CAP_COLUMNS, CLEANSE_RADIUS} from "./blightrules.js";
import {ANTIDOTE} from "./items.js";
import {ID} from "../blocks.js";
import {items} from "../items.js";

/** Pure function. A count of seconds as "75 to 150 seconds" style text. @example span([75, 150]) // "75 to 150 seconds" */
const span = ([a, b]) => `${a} to ${b} seconds`;

/** Pure function. Whole minutes of a count of seconds. @example minutes(900) // "15 minutes" */
const minutes = s => `${Math.round(s / 60)} minutes`;

/**
 * Pure function. The pages of the plague (`nameOf` is a pure lookup).
 *
 * @param {(key: string) => string} nameOf - item key -> item name
 * @param {(kind: string) => string} kindName - creature kind -> its name
 * @returns {{key: string, name: string, icon: string, blurb: string, facts: string[]}[]} `icon` is the item key of the page's picture
 *
 * @example plagueEntries(k => k, k => k)[0].key // "sickness"
 * @example plagueEntries(k => k, k => k).find(e => e.key === "cure").facts[0] // "Make 2 at the bench: glow_dust x2, jelly, toadcap, glass"
 */
export function plagueEntries(nameOf, kindName) {
  const recipe = ANTIDOTE.ins.map(([k, n]) => (n > 1 ? `${nameOf(k)} x${n}` : nameOf(k))).join(", ");
  const turned = Object.entries(TURNS).map(([from, to]) => `A ${kindName(from)} turns into a ${kindName(to)}`);
  return [
    {key: "sickness", name: "The sickness", icon: ANTIDOTE.out, blurb: "A pale green creature that shivers and coughs is sick. It is not dangerous yet, but it will turn.",
      facts: [`Turns after ${span(PLAGUE.incubation)}`, "A sick creature slows down and coughs", "It does not pass the sickness on until it turns"]},
    {key: "spread", name: "How it spreads", icon: ANTIDOTE.out, blurb: "Only an undead creature can pass it on, and only by standing right next to a gnome or animal. It is rare and it wears itself out.",
      facts: [`A wild zombie: ${PLAGUE.perSecond * 100} in 100 per second of contact`, `Each new generation is ${Math.round(PLAGUE.decay * 100)} in 100 as catchy`, `Generation ${PLAGUE.maxGeneration} and later cannot spread it at all`, "A Bloater bursts and sprays the creatures next to it"]},
    {key: "turned", name: "The turned", icon: ANTIDOTE.out, blurb: "A creature whose sickness ran out turns undead in the same place. It keeps what it was.",
      facts: turned},
    {key: "cure", name: "The cure", icon: ANTIDOTE.out, blurb: "A Plague Cure heals a sick creature, and also turns an undead gnome or animal back. Right click it on the creature.",
      facts: [`Make ${ANTIDOTE.n} at the ${ANTIDOTE.station}: ${recipe}`, "The Potion Shop also sells it", `A cured creature cannot catch it again for ${minutes(PLAGUE.immune)}`, "A cured gnome gives a few coins"]},
    {key: "blight", name: "The blight", icon: "pl_blight", blurb: "Rare patches of sick soil grow round a dark heart. Creatures standing on it can catch the plague.",
      facts: [`It stays within ${MAX_RADIUS} blocks of its heart and stops at ${CAP_COLUMNS} columns`, `A Plague Cure on the soil cleans ${CLEANSE_RADIUS} blocks round it`, "A Plague Cure on the heart ends the patch for good"]},
    {key: "fallen", name: "A fallen village", icon: "pl_heart", blurb: "Some far villages were lost to the plague. The windows are boarded, the doors webbed, and hooded zombie gnomes walk the streets.",
      facts: ["Cure a hooded zombie and the gnome comes back", "Look in the crates by the doors"]},
    {key: "hazmat", name: "The hazmat set", icon: "hazmat_mask", blurb: "You can catch the plague too, from a zombie right next to you. The hazmat set takes most of the chance away.",
      facts: [`A sick player is slowed for ${PLAYER.seconds} seconds`, `The four pieces together take ${Math.round(HAZMAT_SHARES.reduce((a, b) => a + b, 0) * 100)} in 100 off the chance`, "A Plague Cure used on yourself ends it", "Made at the bench, and sold by the Plague Clinic"]},
    {key: "clinic", name: "The Plague Clinic", icon: sampleKey("zombie"), blurb: "Some towns keep a plague doctor. A zombie sometimes leaves a sample, and the doctor wants them.",
      facts: [`Hand in ${NEED} samples of each of ${SAMPLE_KINDS.length} zombie kinds`, "Each kind finished pays coins", `All kinds give ${SERUMS} Plague Serums: a creature given one cannot catch it for ten days`, "The doctor also sells the cure and the hazmat set"]},
    {key: "outbreak", name: "An outbreak", icon: "pl_barricade", blurb: "Now and then a village falls sick. You are warned which way it lies. Cure the sick, or fence them in.",
      facts: [`${PATIENTS} gnomes fall sick at first, and the sickness runs a few minutes`, "A Quarantine Barricade wall two blocks high holds one in: a mob jumps one block", "When all are cured or held in, the village pays coins"]},
  ];
}

/**
 * Query (reads the creature list, the pack and the world). The keys of the pages the player can see something about right now.
 *
 * @param {object} g - the game (g.mobs.list, g.mobs.cures, g.inventory, g.world, the player)
 * @param {{x: number, y: number, z: number}} eye - head position
 * @param {number} reach - blocks within which a creature or block counts as seen
 * @returns {Set<string>}
 */
export function plagueSightings(g, eye, reach) {
  const keys = new Set();
  for (const m of g.mobs.list) {
    if (m.removed || Math.hypot(m.body.x - eye.x, m.body.z - eye.z) > reach) continue;
    if (m.plague) { keys.add("sickness"); keys.add("spread"); }
    if (m.was) { keys.add("turned"); keys.add("spread"); }
    if (m.was?.fallen) keys.add("fallen");
  }
  if (g.mobs.cures > 0) keys.add("cure");
  for (const m of g.mobs.list) if (!m.removed && Math.hypot(m.body.x - eye.x, m.body.z - eye.z) <= reach) { if (m.outbreak) keys.add("outbreak"); if (m.shop === CLINIC) keys.add("clinic"); }
  for (const s of g.inventory.slots) if (s) {
    const key = items[s.id].key;
    if (key === ANTIDOTE.out) keys.add("cure");
    if (key.startsWith("hazmat_")) keys.add("hazmat");
    if (key.startsWith("sample_") || key === "plague_serum") keys.add("clinic");
    if (key === "pl_barricade") keys.add("outbreak");
  }
  const [hx, hy, hz] = [eye.x, eye.y, eye.z].map(Math.floor);
  for (let y = hy - 2; y <= hy + 2 && !keys.has("blight"); y++) for (let z = hz - 5; z <= hz + 5; z++) for (let x = hx - 5; x <= hx + 5; x++) {
    const id = g.world.getBlock(x, y, z);
    if (id === ID.pl_blight || id === ID.pl_heart) { keys.add("blight"); break; }
  }
  return keys;
}
