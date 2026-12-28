/**
 * Loadouts: a plausible character for each tier 1..8, built from real items of that tier (data/items). Used by the boss test bot and by the
 * demo "boss arena with a geared character". `giveLoadout(game, tier)` replaces the player's pack, armour and accessories and sets hearts and stars.
 *
 * Fields: armor [head, body, legs] item keys; accessories (up to 5 item keys: boots first, then wings and charms); hotbar [{id, n}] (slot 0 is the main
 * weapon; ammo follows it); hearts and stars (heart and star crystals used: 100 + 20 per heart health, 20 + 20 per star mana); potions [{id, n}] (go to the pack).
 * Health by tier: hearts = 2 per tier (140 at tier 1 up to 380 at tier 7, 400 at tier 8): the world holds 42 heart crystals in a standard map and every boss drops 15 percent of one.
 */
import {ITEM} from "./items.js";
import {refreshStats} from "../core/player.js";

const HEARTS_PER_TIER = 2;  // see the header
const MAX_HEARTS = 15;  // stats.js MAX_HEARTS: 400 health
const MAX_STARS = 9;

const kit = (armor, accessories, weapon, ammo, hearts, potions, stars = 2) => ({
  armor, accessories, hotbar: [{id: weapon, n: 1}, {id: ammo, n: 999}], hearts, stars, potions,
});

export const LOADOUTS = {
  1: kit(["aurel_helm", "aurel_body", "aurel_greaves"], ["swiftfoot_boots", "cloudstep_sandals", "guard_pin", "quickdraw_charm", "falconer_ring"], "aurel_recurve", "ferrite_arrow", HEARTS_PER_TIER * 1, [{id: "lesser_heal", n: 8}]),
  2: kit(["gloom_helm", "gloom_body", "gloom_greaves"], ["swiftfoot_boots", "cloudstep_sandals", "guard_pin", "quickdraw_charm", "lifeband"], "gloom_bow", "gloom_arrow", HEARTS_PER_TIER * 2, [{id: "heal_potion", n: 8}]),
  3: kit(["comet_helm", "comet_body", "comet_greaves"], ["clockwork_boots", "galewings", "hunters_mark", "bulwark_shield", "heartbloom_locket"], "cometbow", "comet_arrow", HEARTS_PER_TIER * 3, [{id: "heal_potion", n: 10}]),
  4: kit(["hivesteel_helm", "hivesteel_body", "hivesteel_greaves"], ["clockwork_boots", "honeycomb_wings", "hunters_mark", "bulwark_shield", "heartbloom_locket"], "hivesteel_bow", "hive_arrow", HEARTS_PER_TIER * 4, [{id: "greater_heal", n: 8}]),
  5: kit(["rimesteel_helm", "rimesteel_body", "rimesteel_greaves"], ["stormtreads", "rimeplume_wings", "hoarfrost_pendant", "glacier_charm", "hunters_mark"], "rimesteel_bow", "rime_arrow", HEARTS_PER_TIER * 5, [{id: "greater_heal", n: 8}]),
  6: kit(["cogmetal_helm", "cogmetal_body", "cogmetal_greaves"], ["stormtreads", "clockwork_wings", "gearheart", "cinder_signet", "hoarfrost_pendant"], "rivet_gun", "cog_round", HEARTS_PER_TIER * 6, [{id: "greater_heal", n: 8}]),
  7: kit(["emberite_helm", "emberite_body", "emberite_greaves"], ["stormtreads", "phoenix_wings", "warden_signet", "phoenix_plume", "hollow_aegis"], "emberstring", "ember_arrow", HEARTS_PER_TIER * 7, [{id: "super_heal", n: 8}]),
  8: kit(["null_helm", "null_body", "null_greaves"], ["voidstep_boots", "voidpinions", "void_pendant", "eclipse_lens", "null_aegis"], "void_longbow", "void_arrow", MAX_HEARTS, [{id: "super_heal", n: 8}]),
};

/** Query. The loadout problems of the table (unknown items, too many accessories, bad ammo): empty when fine. @example loadoutProblems() // [] */
export function loadoutProblems() {
  const problems = [];
  for (const [tier, l] of Object.entries(LOADOUTS)) {
    const keys = [...l.armor, ...l.accessories, ...l.hotbar.map(h => h.id), ...l.potions.map(p => p.id)];
    for (const k of keys) if (!ITEM[k]) problems.push(`tier ${tier}: unknown item ${k}`);
    if (l.accessories.length > 5) problems.push(`tier ${tier}: more than 5 accessories`);
    l.armor.forEach((k, i) => { if (ITEM[k]?.slot !== ["head", "body", "legs"][i]) problems.push(`tier ${tier}: ${k} is not slot ${i}`); });
    const weapon = ITEM[l.hotbar[0].id], ammo = ITEM[l.hotbar[1].id];
    if (weapon?.ammo && ammo?.ammo !== weapon.ammo) problems.push(`tier ${tier}: ${ammo?.key} does not fit ${weapon.key}`);
    if (l.hearts > MAX_HEARTS || l.stars > MAX_STARS) problems.push(`tier ${tier}: too many hearts or stars`);
  }
  return problems;
}

/**
 * Command. Give the player the loadout of a tier: empties the pack, equips armour and accessories, sets hearts and stars, fills health and mana.
 * Does not touch position, flags or coins.
 *
 * @param {object} game
 * @param {number} tier 1..8
 */
export function giveLoadout(game, tier) {
  const l = LOADOUTS[tier];
  if (!l) throw new Error(`no loadout for tier ${tier}`);
  const p = game.player;
  p.inv.slots.fill(null);
  l.hotbar.forEach((h, i) => { p.inv.slots[i] = {id: h.id, n: h.n}; p.discovered.add(h.id); });
  for (const potion of l.potions) { p.inv.add(potion.id, potion.n); p.discovered.add(potion.id); }
  p.armor = [...l.armor];
  p.accessories = [...l.accessories, ...Array(5 - l.accessories.length).fill(null)];
  p.hearts = l.hearts; p.stars = l.stars;
  p.buffs.clear();
  p.selected = 0;
  p.hp = Infinity; p.mana = Infinity;  // refreshStats clamps both to the new caps, so they end full
  refreshStats(p);
}
