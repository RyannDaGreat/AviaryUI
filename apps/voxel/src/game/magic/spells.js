/**
 * The spells: one frozen table. Costs are at mastery 0 (rules.js applies mastery). The handler of a spell is the function of the same id in cast.js,
 * so balance edits need no code. Append only: a spell's id is saved in worlds. Names are plain words (R300); the four groups are plain words too.
 * Names and numbers here are not approved by the owner.
 *
 * `reach` is in blocks (0 for a spell that works on yourself); `cd` is the seconds before the same spell may be cast again; `tier` 1 is small, bigger tiers
 * cannot be overcast (tuning.js OVERCAST_TIER); `hint` is the one line shown on the first cast; `icon` is a mdi icon (ui/SpellIcon.svelte).
 */

/** The groups of spells, in the order of the Spells tab. */
export const SCHOOLS = [
  {id: "light", name: "Light", color: "#8fd8ff"},
  {id: "growth", name: "Growth", color: "#79c460"},
  {id: "fire", name: "Fire", color: "#f08a3a"},
  {id: "movement", name: "Movement", color: "#cfd8e8"},
];

/** @type {readonly {id: string, name: string, school: string, tier: number, cost: number, cd: number, reach: number, icon: string, desc: string, hint: string}[]} */
export const SPELLS = Object.freeze([
  {id: "light", name: "Light", school: "light", tier: 1, cost: 4, cd: 0.5, reach: 12, icon: "mdi:white-balance-incandescent", desc: "A glowing mote hangs where you aim and lights the dark for five minutes.", hint: "A light hangs where you aimed."},
  {id: "bridge", name: "Bridge", school: "light", tier: 1, cost: 6, cd: 0.3, reach: 18, icon: "mdi:stairs", desc: "A short bridge of light glass in front of you. It fades by itself.", hint: "A bridge of glass forms ahead."},
  {id: "firebolt", name: "Firebolt", school: "fire", tier: 1, cost: 5, cd: 0.6, reach: 16, icon: "mdi:fire", desc: "A small bolt of fire. It hurts hostile creatures and relights a dry campfire. Rain puts it out.", hint: "Hostile creatures take 3 damage."},
  {id: "grow", name: "Grow", school: "growth", tier: 1, cost: 8, cd: 3, reach: 6, icon: "mdi:sprout", desc: "Crops around where you aim grow one stage and saplings become trees. Crops still need light.", hint: "Crops grow a stage, saplings become trees."},
  {id: "feather_fall", name: "Feather Fall", school: "movement", tier: 1, cost: 6, cd: 10, reach: 0, icon: "mdi:feather", desc: "You take no fall damage for 20 seconds.", hint: "You land softly for 20 seconds."},
]);

/** Pure function. The spell with an id, or undefined. @example spellById("firebolt").cost // 5 */
export const spellById = id => SPELLS.find(s => s.id === id);

/** Pure function. The spells of a group, in table order. @example spellsOf("light").map(s => s.id) // ["light", "bridge"] */
export const spellsOf = school => SPELLS.filter(s => s.school === school);
