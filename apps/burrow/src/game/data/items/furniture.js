/**
 * Styled furniture and decor. One generic tile (chair, table, bed, bookcase, chest, banner, painting, statue, vase, trophy) draws up to four styles;
 * each style is its own item that `place`s the tile with `state` (0..3) and an icon `{tile, state}`. State 0 is the generic item from tileitems.js.
 * Wood styles: hazel (state 0, the generic item), rimefir (1), mire (2), sky (3).
 */
import {make} from "./kit.js";

const W = "tag:wood";

/** Wood styles in state order, without the base style: [state, key suffix, name prefix, wood item]. */
const WOOD_STYLES = [[1, "rimefir", "Rimefir", "rimefir_wood"], [2, "mire", "Mire", "mirewood"], [3, "sky", "Skywood", "skywood"]];

/** Wood furniture types: [tile, display noun, wood count, extra ingredients, desc]. */
const WOOD_TYPES = [
  ["chair", "Chair", 4, {}, "Same chair, other wood"],
  ["table", "Table", 8, {}, "Same table, other wood"],
  ["bed", "Bed", 10, {cloth: 5}, "A bed in a different style"],
  ["bookcase", "Bookcase", 20, {silk: 6}, "A shelf in a different style"],
  ["chest", "Chest", 8, {}, "A chest in a different style"],
];

const woodVariants = WOOD_TYPES.flatMap(([tile, noun, count, extra, desc]) =>
  WOOD_STYLES.map(([state, suffix, prefix, wood]) =>
    make("object", `${tile}_${suffix}`, `${prefix} ${noun}`, 1, desc,
      {icon: {tile, state}, place: tile, state, value: 8}, ["sawmill", {[wood]: count, ...extra}])));

/** Decor row: [tile, state, key, name, desc, station, ingredients]. */
const DECOR = [
  ["banner", 1, "banner_blue", "Blue Banner", "A cold-coloured flag", "loom", {cloth: 3, frostbell: 1}],
  ["banner", 2, "banner_green", "Green Banner", "A mossy flag", "loom", {cloth: 3, bogcap: 1}],
  ["banner", 3, "banner_gold", "Gold Banner", "A sunny flag", "loom", {cloth: 3, sunpetal: 1}],
  ["painting", 1, "painting_frost", "Frost Painting", "A white field and a pine", "workbench", {[W]: 4, silk: 2, frostbell: 1}],
  ["painting", 2, "painting_dunes", "Dune Painting", "Sand, sun, nothing else", "workbench", {[W]: 4, silk: 2, straw: 1}],
  ["painting", 3, "painting_deep", "Deep Painting", "A cave, painted by a cave dweller", "workbench", {[W]: 4, silk: 2, glow_dust: 1}],
  ["statue", 1, "statue_penguin", "Penguin Statue", "It looks very pleased with itself", "workbench", {stone: 30, coal: 2}],
  ["statue", 2, "statue_jelly", "Jelly Statue", "A smug lump of stone", "workbench", {stone: 30, dew_gel: 4}],
  ["statue", 3, "statue_star", "Star Statue", "Points at something", "workbench", {stone: 30, glow_dust: 4}],
  ["vase", 1, "vase_gold", "Gold Vase", "Gold trim, no flowers", "workbench", {glass: 4, aurel_bar: 1}],
  ["vase", 2, "vase_green", "Green Vase", "Green like a pond", "workbench", {glass: 4, emerald_gem: 1}],
  ["vase", 3, "vase_rose", "Rose Vase", "Pink like a sunrise", "workbench", {glass: 4, ruby_gem: 1}],
].map(([tile, state, key, name, desc, station, ing]) =>
  make("object", key, name, 1, desc, {icon: {tile, state}, place: tile, state, value: 10}, [station, ing]));

/** Boss trophies: the four lighter ones are states of `trophy`, the three late ones states of `trophy_b`. Dropped by the boss (10%), not crafted. */
const TROPHIES = [
  ["vigil", "Vigil", 2, "trophy", 0], ["tunnelmaw", "Tunnelmaw", 3, "trophy", 1], ["amberwing", "Amberwing", 4, "trophy", 2], ["rimeheart", "Rimeheart", 5, "trophy", 3],
  ["gearwright", "Gearwright", 6, "trophy_b", 0], ["pyrrhos", "Pyrrhos", 7, "trophy_b", 1], ["sovereign", "Sovereign", 8, "trophy_b", 2],
].map(([boss, name, tier, tile, state]) =>
  make("object", `trophy_${boss}`, `${name} Trophy`, tier, `A trophy of ${name}`, {icon: {tile, state}, place: tile, state, value: 400 * tier, rare: 1}));

export const FURNITURE = [...woodVariants, ...DECOR, ...TROPHIES];
