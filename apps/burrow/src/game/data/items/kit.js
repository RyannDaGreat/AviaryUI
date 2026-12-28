/**
 * Shared builders and tables for the item modules. Every item module builds its items with `make` and the
 * recipe of an item lives next to the item (the `craft` argument); `splitCrafts` separates them again for items.js and recipes.js.
 */

/** Rarity (white 0 .. purple 6) of an item of a given tier. */
export const TIER_RARITY = [0, 1, 2, 2, 3, 3, 4, 5, 6];
/** Sell value (coins) of a piece of gear by tier. Shops buy at value * 4. */
export const GEAR_VALUE = [6, 40, 160, 400, 900, 1800, 3400, 6500, 12000];
/** Sell value of a raw material by tier. */
export const MATERIAL_VALUE = [1, 4, 14, 36, 80, 160, 300, 560, 1000];
/** Extra damage an ammo item of the same tier adds to a bow or gun (the test balances `dmg + AMMO_DMG[tier]` against the tier table). */
export const AMMO_DMG = [3, 5, 8, 11, 14, 17, 21, 26, 32];
/** Melee sword damage range per tier from SCHEMA.md; every weapon `dmg` (plus ammo for bows and guns) stays within +/- 15% of it. */
export const TIER_DMG = [[4, 8], [8, 14], [20, 24], [30, 36], [42, 50], [56, 64], [72, 82], [92, 104], [120, 140]];

/** Stack size by kind (SCHEMA.md: 999 materials/blocks/ammo, 30 potions/food, 1 gear). */
const STACK = {
  block: 999, wall: 999, material: 999, ammo: 999, thrown: 999, object: 99, bomb: 99, potion: 30, food: 30, consumable: 20, bag: 30,
};

/** Palettes [main, dark, light] by material family. Metal palettes match the ore tile colours in tiles.js. */
export const PAL = {
  flint: ["#6b7078", "#44484f", "#9aa0a8"],
  hazel: ["#b87c44", "#8a5a32", "#d09a5c"],
  copper: ["#d98a4e", "#a85f2c", "#f0a874"],
  ferrite: ["#b9b2a6", "#8a8378", "#d8d2c8"],
  silvane: ["#cfe4ee", "#9ab4c2", "#f0fbff"],
  aurel: ["#f2cf4a", "#b8962a", "#fde88a"],
  gloom: ["#9a63d9", "#6c4a9a", "#c49cf0"],
  chitin: ["#8a6a3a", "#5a4224", "#b89258"],
  comet: ["#6fe0ff", "#3aa6c8", "#b8f2ff"],
  hive: ["#e9b13c", "#a8741e", "#f6d27a"],
  rime: ["#8fe3f5", "#477f96", "#d0f6ff"],
  cog: ["#e6b25c", "#a8832e", "#f6d18c"],
  ember: ["#ff7a3a", "#a8402a", "#ffb070"],
  void: ["#e8e0ff", "#5a5690", "#ffffff"],
  // non-metal colours
  wood_rime: ["#b5a58a", "#8a7a62", "#d2c4a8"],
  wood_mire: ["#7a6a3e", "#574a2a", "#968452"],
  wood_spindle: ["#8fb058", "#6a8c3c", "#aecb76"],
  wood_ash: ["#5a4a4e", "#3e3236", "#76646a"],
  wood_sky: ["#e8d6a8", "#c4b080", "#f6ecc8"],
  gel: ["#7ad4ff", "#3a9ad8", "#c0ecff"],
  bone: ["#e8e2d0", "#b8b098", "#fffaf0"],
  cloth: ["#e8d0a0", "#b8a070", "#fff0cc"],
  leaf: ["#52b043", "#2f7a30", "#8ee070"],
  blood: ["#e8424a", "#a82028", "#ff9aa0"],
  night: ["#4a3a6a", "#2c2244", "#8a70b8"],
  frost: ["#9ee8ff", "#5a8aa8", "#d8f8ff"],
  fire: ["#ff8a3a", "#b83a1a", "#ffd070"],
  stone: ["#7b8290", "#5a6070", "#969dab"],
  dark: ["#3a3a4a", "#1c1c28", "#6a6a80"],
  glow: ["#9affd8", "#3aa088", "#d8fff0"],
  gold: ["#f2cf4a", "#b8962a", "#fde88a"],
  sun: ["#ffd23a", "#c89a10", "#fff08a"],
  moss: ["#7f9a3a", "#4a5a18", "#a8c45a"],
};

/** Default icon art key per item kind (SCHEMA.md "Icon art keys"). */
const KIND_ART = {
  pick: "pickaxe", axe: "axe", hammer: "hammer", sword: "sword", spear: "spear", spinner: "spinner", boomerang: "boomerang", bow: "bow",
  gun: "gun", thrown: "thrown", staff: "staff", tome: "tome", summon: "summon", hook: "hook", wings: "wings", potion: "potion",
  food: "food", bomb: "bomb", bag: "bag", material: "lump",
};

/**
 * Pure function. Rarity of an item from its tier (plus an optional bonus for boss and event gear), capped at 6.
 *
 * @example rarityOf(4, 1) // 4
 */
export const rarityOf = (tier, bonus = 0) => Math.min(6, TIER_RARITY[tier] + bonus);

/**
 * Pure function. Default sell value of an item by kind and tier.
 *
 * @example valueOf("sword", 2) // 160
 */
export function valueOf(kind, tier) {
  if (["material", "block", "wall", "object"].includes(kind)) return MATERIAL_VALUE[tier];
  if (["ammo", "thrown", "bomb"].includes(kind)) return Math.max(1, Math.ceil(MATERIAL_VALUE[tier] / 4));
  if (["potion", "food"].includes(kind)) return MATERIAL_VALUE[tier] * 3;
  if (kind === "bag") return GEAR_VALUE[tier] * 2;
  if (kind === "consumable") return Math.ceil(GEAR_VALUE[tier] / 2);
  return GEAR_VALUE[tier];
}

/**
 * Pure function. Stack size of a kind (1 for gear).
 *
 * @example stackOf("potion") // 30
 */
export const stackOf = kind => STACK[kind] ?? 1;

/**
 * Pure function. Split the defence of a whole armour set (without its bonus) into head, body, legs.
 *
 * @example splitDefense(10) // [3, 4, 3]
 */
export function splitDefense(total) {
  const head = Math.round(total * 0.3);
  return [head, total - 2 * head, head];
}

/**
 * Pure function. Build one item. `stats` holds the kind specific fields plus the build options
 * `m` (palette name from PAL), `c` (explicit palette), `art` (icon art key), `icon` (full icon override), `rare` (rarity bonus), `value`.
 * `craft` is `[station, ingredients, n]` and stays on the item until `splitCrafts` removes it.
 *
 * @param {string} kind item kind (SCHEMA.md)
 * @param {string} key snake_case key
 * @param {string} name display name (max 3 words)
 * @param {number} tier 0..8
 * @param {string} desc one short line
 * @param {object} [stats] kind specific fields and build options
 * @param {[string, object, number?]|null} [craft] recipe
 * @returns {object} item (with the `craft` field if given)
 *
 * @example make("sword", "x_sword", "X Sword", 2, "Sharp", {m: "gloom", dmg: 22}, ["anvil", {gloomite_bar: 8}]).icon.art // "sword"
 */
export function make(kind, key, name, tier, desc, stats = {}, craft = null) {
  const {m, c, art, icon, rare = 0, value, ...rest} = stats;
  const palette = c ?? PAL[m];
  if (!icon && !palette) throw new Error(`item ${key}: needs an icon, a palette name (m) or a palette (c)`);
  const artKey = art ?? KIND_ART[kind];
  if (!icon && !artKey) throw new Error(`item ${key}: kind ${kind} has no default icon art, pass art`);
  const item = {
    key, name, desc, kind, tier, rarity: rarityOf(tier, rare), value: value ?? valueOf(kind, tier), stack: stackOf(kind),
    icon: icon ?? {art: artKey, c: palette}, ...rest,
  };
  if (craft) item.craft = {station: craft[0], in: craft[1], n: craft[2] ?? 1};
  return item;
}

/**
 * Pure function. Separate the recipes from a list of items built with `make`.
 *
 * @returns {{items: object[], recipes: {out: string, n: number, in: object, station: string}[]}}
 *
 * @example splitCrafts([make("material", "a", "A", 0, "x", {c: PAL.stone}, ["hand", {stone: 1}])]).recipes[0].out // "a"
 */
export function splitCrafts(list) {
  const items = [];
  const recipes = [];
  for (const entry of list) {
    const {craft, ...item} = entry;
    items.push(item);
    if (craft) recipes.push({out: item.key, n: craft.n, in: craft.in, station: craft.station});
  }
  return {items, recipes};
}

/**
 * Pure function. Crafting station for gear of a tier: workbench for the first metal, anvil up to T5, cogwright at T6, ember forge from T7.
 *
 * @example stationFor(6) // "cogwright"
 */
export const stationFor = tier => (tier === 0 ? "workbench" : tier <= 5 ? "anvil" : tier === 6 ? "cogwright" : "ember_forge");
