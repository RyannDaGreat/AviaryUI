/**
 * Rarities and named guns. Every gun has a rarity (common to legendary). The named guns are variants of a base gun with better numbers and a perk; they have no recipe:
 * they drop from the front's officer and heavy crates and from bosses. A perk is a plain object on the gun (`gun.perk`): effect fields of weapons/ammofx.js (`blast`,
 * `shock`, `chill`, `fire`, `burn`) are laid over the ammo of each shot (`withPerk`), `pierce` adds to the ammo's, and `headBonus`, `heal` and `thrifty` are read by
 * military/guns.js. Pure data and pure functions (the boss drops are a command), so the tests run in node.
 */

/** Rarities, from the most common. */
export const RARITIES = ["common", "uncommon", "rare", "epic", "legendary"];
/** The rarity of a gun with none of its own, by its `tier` (1 sidearm, 2 main gun, 3 heavy). */
const TIER_RARITY = ["common", "uncommon", "rare"];

/**
 * Pure function. The rarity of a gun: its own, or by its tier.
 *
 * @param {{rarity?: string, tier?: number}} gun
 * @returns {string}
 *
 * @example rarityOf({tier: 3}) // "rare"
 * @example rarityOf({tier: 1, rarity: "legendary"}) // "legendary"
 * @example rarityOf({}) // "common"
 */
export const rarityOf = gun => gun.rarity ?? TIER_RARITY[(gun.tier ?? 1) - 1] ?? "common";

/**
 * Named guns: `base` gun key, `mul` multipliers of the base numbers, `perk`, rarity, colours, the line and the bosses (a word of the boss's name) that may drop it.
 */
export const LEGENDS = {
  widowmaker: {name: "Widowmaker", base: "marshal_revolver", rarity: "legendary", mul: {dmg: 1.5}, perk: {headBonus: 3.5, line: "Headshots do three and a half times damage."}, c1: "#3a2a1a", c2: "#d8b040", desc: "A gilded revolver. Headshots hit very hard.", bosses: ["Vampire", "Bastion"]},
  hellbringer: {name: "Hellbringer", base: "assault_rifle", rarity: "epic", mul: {dmg: 1.1}, perk: {fire: true, burn: 5, line: "Every round sets the target alight."}, c1: "#6a2a1a", c2: "#ff8a3a", desc: "Scorched rifle. Every round sets targets alight.", bosses: ["Cinder", "Forge"]},
  stormfront: {name: "Stormfront", base: "arc_rifle", rarity: "legendary", mul: {mag: 1.3}, perk: {shock: 0.6, line: "Sparks jump to two creatures nearby."}, c1: "#2a3a7a", c2: "#a8d0ff", desc: "Crackling arc rifle. Sparks jump between targets.", bosses: ["Gale"]},
  last_word: {name: "Last Word", base: "marksman_rifle", rarity: "legendary", mul: {dmg: 1.5}, perk: {pierce: 3, line: "Rounds go through three more creatures."}, c1: "#2a2a30", c2: "#e8e0c0", desc: "A long rifle. Rounds go through a line of targets.", bosses: ["Geode", "Gale"]},
  mercy: {name: "Mercy", base: "suppressed_pistol", rarity: "epic", mul: {}, perk: {heal: 3, line: "Each kill heals you three."}, c1: "#e8e8ec", c2: "#7ad8a0", desc: "A white pistol. Each kill heals you.", bosses: ["Vesper", "Vampire", "Drowned"]},
  frostbite: {name: "Frostbite", base: "carbine", rarity: "epic", mul: {dmg: 1.1}, perk: {chill: 2.5, line: "Slows what it hits."}, c1: "#6a8aa8", c2: "#e0f4ff", desc: "An icy carbine. Hits slow what they touch.", bosses: ["Rime"]},
  free_lunch: {name: "Free Lunch", base: "sawed_off", rarity: "rare", mul: {}, perk: {thrifty: 3, line: "Every third shot costs no ammo."}, c1: "#8a5a2a", c2: "#d8d0b0", desc: "Sawed-off with a lucky streak. Some shots are free.", bosses: ["Mycora", "Moss", "Ore"]},
  ember_queen: {name: "Ember Queen", base: "flamethrower", rarity: "epic", mul: {dmg: 1.3}, perk: {fire: true, burn: 9, line: "Fire burns nine seconds."}, c1: "#a83a1a", c2: "#ffd04a", desc: "A hot flamethrower. Fire clings for nine seconds.", bosses: ["Cinder", "Forge"]},
  ghostline: {name: "Ghostline", base: "suppressed_sniper", rarity: "legendary", mul: {dmg: 1.3}, perk: {pierce: 4, line: "Rounds go through four more creatures."}, c1: "#2a3038", c2: "#9ab8c8", desc: "A silent rifle. Rounds go through many targets.", bosses: ["Vesper", "Rime"]},
  old_faithful: {name: "Old Faithful", base: "pocket_pistol", rarity: "uncommon", mul: {dmg: 1.2}, perk: {thrifty: 2, line: "Every second shot costs no ammo."}, c1: "#8a6a3e", c2: "#e8e0c0", desc: "A worn pistol that never runs dry.", bosses: ["Scarab", "Culvert"]},
  dragonsong: {name: "Dragonsong", base: "minigun", rarity: "legendary", mul: {dmg: 1.1}, perk: {thrifty: 4, line: "Every fourth shot costs no ammo."}, c1: "#3a1a1a", c2: "#e8a030", desc: "A red minigun. Every fourth shot is free.", bosses: ["Geode", "Cinder", "Ore"]},
};

/** Item key of a named gun -> its base gun (hand models are shared with the base: arsenal/gunsmith.js). */
export const LEGEND_BASES = Object.fromEntries(Object.entries(LEGENDS).map(([key, l]) => [key, l.base]));

/** Perk fields that are laid over the ammo of each shot (weapons/ammofx.js and military/guns.js read them). */
const AMMO_PERK_KEYS = ["blast", "shock", "chill", "fire", "burn"];

/**
 * Pure function. A named gun's row: the base gun with the multipliers and the named fields. Its ammo list is a copy.
 *
 * @param {object} base - military/data.js GUNS row
 * @param {object} legend - a LEGENDS row
 * @returns {object}
 *
 * @example variantOf({name: "A", dmg: 10, mag: 6, ammo: ["x"]}, {name: "B", mul: {dmg: 1.5}, perk: {heal: 1}, rarity: "epic", c1: "#111", c2: "#222", desc: "d"}).dmg // 15
 * @example variantOf({name: "A", dmg: 10, mag: 6, ammo: ["x"]}, {name: "B", mul: {mag: 1.3}, perk: {}, rarity: "epic", c1: "#111", c2: "#222", desc: "d"}).mag // 8
 */
export function variantOf(base, legend) {
  const scaled = Object.fromEntries(Object.entries(legend.mul).map(([k, m]) => [k, Math.round(base[k] * m * 100) / 100]));
  return {...base, ammo: [...base.ammo], ...scaled, name: legend.name, desc: legend.desc, c1: legend.c1, c2: legend.c2, rarity: legend.rarity, perk: legend.perk};
}

/**
 * Pure function. The ammo of a shot with the gun's perk laid over it: the effect fields replace the ammo's, a `pierce` perk adds to the ammo's.
 *
 * @param {{perk?: object}} gun
 * @param {object} ammo - military/data.js AMMO row
 * @returns {object} the ammo itself when the gun has no perk
 *
 * @example withPerk({}, {pierce: 1}).pierce // 1
 * @example withPerk({perk: {pierce: 3, shock: 0.5}}, {pierce: 1}) // {pierce: 4, shock: 0.5}
 * @example withPerk({perk: {heal: 3, line: "x"}}, {pierce: 1}) // {pierce: 1}
 */
export function withPerk(gun, ammo) {
  if (!gun.perk) return ammo;
  const fields = Object.fromEntries(AMMO_PERK_KEYS.filter(k => gun.perk[k] !== undefined).map(k => [k, gun.perk[k]]));
  return {...ammo, ...fields, pierce: ammo.pierce + (gun.perk.pierce ?? 0)};
}

/**
 * Pure function. Whether this shot costs no ammo: a thrifty gun's every Nth shot.
 *
 * @param {{perk?: {thrifty?: number}}} gun
 * @param {number} shots - shots fired with this gun so far, counting this one
 * @returns {boolean}
 *
 * @example isFreeShot({perk: {thrifty: 3}}, 3) // true
 * @example isFreeShot({perk: {thrifty: 3}}, 4) // false
 * @example isFreeShot({}, 3) // false
 */
export const isFreeShot = (gun, shots) => !!gun.perk?.thrifty && shots % gun.perk.thrifty === 0;

/** Chance that a boss drops each named gun that lists it. */
export const BOSS_DROP_CHANCE = 0.3;

/**
 * Command (mutates the creature kinds' `drops`; safe to call again). Gives each boss the named guns that list a word of its name.
 *
 * @param {Record<string, {name: string, boss?: boolean, drops?: Array}>} kinds - mobs.js KINDS
 * @returns {number} how many drops were added
 *
 * @example addBossDrops({lord: {name: "Vampire Lord", boss: true, drops: []}}) // 2 (Widowmaker and Mercy)
 * @example addBossDrops({cow: {name: "Cow", drops: []}}) // 0
 */
export function addBossDrops(kinds) {
  let added = 0;
  for (const def of Object.values(kinds)) {
    if (!def.boss) continue;
    for (const [key, l] of Object.entries(LEGENDS)) {
      if (!l.bosses.some(word => def.name.includes(word))) continue;
      def.drops ??= [];
      if (def.drops.some(d => d[0] === key)) continue;
      def.drops.push([key, 1, 1, BOSS_DROP_CHANCE]); added++;
    }
  }
  return added;
}
