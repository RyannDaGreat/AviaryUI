/**
 * Armour: thirteen sets of three pieces (head, body, legs) with a set bonus each.
 * Set total defence (pieces + bonus) follows the SCHEMA.md tier table. Each class (melee, ranged, magic, summon) has at least two sets.
 */
import {make, splitDefense, stationFor} from "./kit.js";
import {KEY_MAT} from "./materials.js";

/** Per-class effects of each piece of a set of tier `tier`. Index 0 head, 1 body, 2 legs. */
const CLASS_PIECES = {
  explorer: () => [{light: [0.3, 0.25, 0.1]}, {magnet: 2}, {moveSpeed: 0.03}],
  miner: () => [{mine: 0.1}, {mine: 0.05}, {jump: 0.05}],
  melee: t => [{crit: t + 1}, {dmgMelee: scale(t)}, {moveSpeed: scale(t)}],
  ranged: t => [{crit: t + 1}, {dmgRanged: scale(t)}, {ammoSave: 2 * scale(t)}],
  magic: t => [{maxMana: 10 + 10 * t}, {dmgMagic: scale(t)}, {regenMana: 0.5 + 0.25 * t}],
  summon: t => [{dmgSummon: scale(t)}, {dmgSummon: scale(t)}, {moveSpeed: scale(t)}],
  all: t => [{crit: t + 1}, {dmgAll: scale(t)}, {moveSpeed: scale(t)}],
};

/**
 * Pure function. Size of a per-piece percentage bonus at a tier, two decimals.
 *
 * @example scale(5) // 0.06
 */
function scale(tier) {
  return Math.round((0.02 + 0.008 * tier) * 100) / 100;
}

/**
 * Set rows: id, name, tier, total defence, bonus defence, class, palette, piece names [head, body, legs],
 * ingredients per piece [head, body, legs], set bonus effects, bonus description, station override.
 */
const SETS = [
  ["hazel", "Hazel", 1, 5, 1, "explorer", "hazel", ["Hazel Hood", "Hazel Jerkin", "Hazel Leggings"],
    [{hazel_wood: 20}, {hazel_wood: 30}, {hazel_wood: 25}], {moveSpeed: 0.08, magnet: 3}, "Forager: 8% faster, loot flies to you", "workbench"],
  ["copper", "Copper", 1, 6, 1, "miner", "copper", ["Copper Cap", "Copper Mail", "Copper Greaves"],
    [{copper_bar: 8}, {copper_bar: 12}, {copper_bar: 10}], {mine: 0.15}, "Miner: digs 15% faster", "workbench"],
  ["ferrite", "Ferrite", 1, 8, 2, "melee", "ferrite", ["Ferrite Helm", "Ferrite Plate", "Ferrite Greaves"],
    [{ferrite_bar: 8}, {ferrite_bar: 12}, {ferrite_bar: 10}], {dmgMelee: 0.06, kb: 0.15}, "Brawler: +6% melee damage, hits push harder"],
  ["silvane", "Silvane", 1, 9, 1, "magic", "silvane", ["Silvane Circlet", "Silvane Mantle", "Silvane Leggings"],
    [{silvane_bar: 8, silk: 2}, {silvane_bar: 12, cloth: 4}, {silvane_bar: 10, silk: 2}], {maxMana: 30, manaCost: -0.08}, "Caster: +30 mana, spells cost 8% less"],
  ["aurel", "Aurel", 1, 10, 2, "ranged", "aurel", ["Aurel Visor", "Aurel Cuirass", "Aurel Cuisses"],
    [{aurel_bar: 8}, {aurel_bar: 12}, {aurel_bar: 10}], {dmgRanged: 0.08, ammoSave: 0.15}, "Marksman: +8% ranged damage, saves 15% of ammo"],
  ["gloom", "Gloom", 2, 12, 2, "melee", "gloom", ["Gloom Cowl", "Gloom Hauberk", "Gloom Greaves"],
    [{gloomite_bar: 8}, {gloomite_bar: 12, skulker_bone: 4}, {gloomite_bar: 10, skulker_bone: 3}], {crit: 7, moveSpeed: 0.06}, "Shade: +7% crit chance, quicker on your feet"],
  ["chitin", "Chitin", 3, 16, 2, "summon", "chitin", ["Chitin Mask", "Chitin Carapace", "Chitin Legplates"],
    [{wyrm_chitin: 6}, {wyrm_chitin: 10}, {wyrm_chitin: 8}], {minions: 1, dmgSummon: 0.1}, "Wyrm Tamer: one more minion, +10% summon damage"],
  ["comet", "Comet", 3, 16, 2, "magic", "comet", ["Comet Hood", "Comet Robe", "Comet Leggings"],
    [{cometite_bar: 8, silk: 2}, {cometite_bar: 12, cloth: 4}, {cometite_bar: 10, silk: 2}], {dmgMagic: 0.1, regenMana: 2}, "Stargazer: +10% magic damage, mana returns faster"],
  ["hivesteel", "Hivesteel", 4, 20, 3, "summon", "hive", ["Hivesteel Helm", "Hivesteel Plate", "Hivesteel Greaves"],
    [{hivesteel_bar: 8}, {hivesteel_bar: 12, guard_plate: 4}, {hivesteel_bar: 10, guard_plate: 2}], {minions: 1, dmgSummon: 0.12, regenHp: 1}, "Beekeeper: one more minion, +12% summon damage, slow regeneration"],
  ["rimesteel", "Rimesteel", 5, 26, 3, "ranged", "rime", ["Rimesteel Helm", "Rimesteel Coat", "Rimesteel Greaves"],
    [{rimesteel_bar: 8}, {rimesteel_bar: 12, rime_shard: 4}, {rimesteel_bar: 10, rime_shard: 2}], {dmgRanged: 0.12, crit: 6, ammoSave: 0.2}, "Frostshot: +12% ranged damage, +6% crit, 20% ammo saved"],
  ["cogmetal", "Cogmetal", 6, 32, 4, "melee", "cog", ["Cogmetal Helm", "Cogmetal Plate", "Cogmetal Greaves"],
    [{cogmetal_bar: 8}, {cogmetal_bar: 12, scrap_gear: 6}, {cogmetal_bar: 10, scrap_gear: 4}], {dmgMelee: 0.12, thorns: 0.25, kb: 0.2}, "Juggernaut: +12% melee damage, reflects a quarter of hits"],
  ["emberite", "Emberite", 7, 40, 5, "magic", "ember", ["Emberite Cowl", "Emberite Robe", "Emberite Greaves"],
    [{emberite_bar: 8}, {emberite_bar: 12, cinder_horn: 4}, {emberite_bar: 10, cinder_horn: 2}], {dmgMagic: 0.15, manaCost: -0.12, lavaTime: 5}, "Pyromancer: +15% magic damage, cheaper spells, a few seconds in lava"],
  ["null", "Nullstone", 8, 50, 6, "all", "void", ["Nullstone Helm", "Nullstone Plate", "Nullstone Greaves"],
    [{nullstone_bar: 8}, {nullstone_bar: 12}, {nullstone_bar: 10}], {dmgAll: 0.12, crit: 8, minions: 1, lifeSteal: 0.03}, "Voidborn: +12% all damage, +8% crit, one more minion, a little lifesteal"],
];

/** One line of flavour per set, shown on every piece. */
const FLAVOR = {
  hazel: "Smells of sawdust", copper: "Dented already", ferrite: "Plain and sturdy", silvane: "Light, cool and quiet", aurel: "Looks expensive, is",
  gloom: "Swallows the torchlight", chitin: "Still faintly warm", comet: "Dusted with star grit", hivesteel: "Sticky at the seams",
  rimesteel: "Frost never melts off", cogmetal: "Ticks when you walk", emberite: "Warm even in snow", null: "Does not reflect anything",
};

const SLOTS = ["head", "body", "legs"];
const SLOT_ART = {head: "helmet", body: "chestplate", legs: "greaves"};
/** Count of key material per piece: heads and legs 1, bodies 2. */
const KEY_COUNT = {head: 1, body: 2, legs: 1};

/** Build the three items of a set row. */
function piecesOf([id, , tier, total, bonusDef, cls, m, names, ingredients, , , station]) {
  const defense = splitDefense(total - bonusDef);
  const fx = CLASS_PIECES[cls](tier);
  return SLOTS.map((slot, i) => {
    const key = `${id}_${["helm", "body", "greaves"][i]}`;
    const keyMat = tier >= 2 && id !== "chitin" ? {[KEY_MAT[tier]]: KEY_COUNT[slot]} : {};
    return make("armor", key, names[i], tier, `${FLAVOR[id]} (${names[i].split(" ")[0]} set)`, {
      m, art: SLOT_ART[slot], slot, defense: defense[i], set: id, effects: fx[i],
    }, [station ?? stationFor(tier), {...ingredients[i], ...keyMat}]);
  });
}

export const ARMOR = SETS.flatMap(piecesOf);

export const ARMOR_SETS = Object.fromEntries(SETS.map(row => {
  const [id, name, , , bonusDef, , , names, , bonus, desc] = row;
  return [id, {name, pieces: piecesOf(row).map(p => p.key), bonus: {defense: bonusDef, ...bonus}, desc}];
}));
