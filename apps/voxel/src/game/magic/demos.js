/**
 * Demos of magic: a practice pad with everything the starter spells work on (range.js builds it at run time around the start). Both start in survival mode so the Mana bar,
 * the waits and the fizzle are real. Names and text are plain; the demos and the kits are not approved by the owner.
 */
import {SPELLS} from "./spells.js";
import {TOMES, itemKeyOf} from "../tomes/catalog.js";

/** The world every demo of the game uses and the sample hour (evening light: motes and the dark room show). */
const SAMPLE = "penguin", HOUR = 0.3;
/** Blocks of clear view ahead of the start (the pad is made at run time, see range.js). */
const VIEW = 3;
/** What both demos carry: a wand, a staff, the old Glimmer Wand, Mana Potions, Glow Dust and some food. The four spellbooks come on top (the first demo already knows them). */
const KIT = [["magic_wand", 1], ["magic_staff", 1], ["glimmer_wand", 1], ["mana_potion", 4], ["glow_dust", 8], ["trail_loaf", 4]];
const SPELLBOOK_KIT = TOMES.filter(t => t.kind === "spells").map(t => [itemKeyOf(t.id), 1]);

export const MAGIC_DEMOS = [
  {
    id: "magic_practice", name: "Magic Practice", icon: "mdi:wizard-hat",
    blurb: "A wand, a staff and every starter spell already known. Right click casts, R picks the next spell, hold Y for the wheel, E then Spells to change slots. On the pad: wheat and saplings to Grow, two Slag Mites for Firebolt, a dark room for Light and a stair to jump off with Feather Fall. Mana comes back when you rest; Glow Dust and Mana Potions refill it.",
    spec: {name: "Magic Practice", seed: SAMPLE, mode: "survival", time: HOUR, districts: false, build: "magic_practice", give: [...KIT, ...SPELLBOOK_KIT], magic: {known: SPELLS.map(s => s.id)}},
    subject: {open: true, length: VIEW},
  },
  {
    id: "magic_books", name: "Learn Spells from Books", icon: "mdi:book-open-page-variant",
    blurb: "You know no spells yet, but you carry a wand and the four spellbooks. Right click a book to read it, go to the last page and press Learn, then open the pack (E, Spells tab) to see it. Same practice pad as Magic Practice.",
    spec: {name: "Learn Spells from Books", seed: SAMPLE, mode: "survival", time: HOUR, districts: false, build: "magic_practice", give: [...KIT, ...SPELLBOOK_KIT]},
    subject: {open: true, length: VIEW},
  },
];
