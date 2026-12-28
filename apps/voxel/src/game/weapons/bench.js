/**
 * The Gunsmith Bench: a crafting block (station "gunsmith") where the gun upgrades are made, and the Repair Kit that fixes a worn gun. The upgrades are attachments
 * like the Scope and the Suppressor (weapons/data.js ATTACHMENTS, weapons/progress.js `tuned`): keep one in the pack and a gun of enough level uses it. One of each
 * slot counts. They are merged into ATTACHMENTS when the items register (last in items.js), so older ids never move. Blocks.js calls `registerBenchBlock`, items.js
 * `registerBenchItems`; both at their very end.
 */
import {hex, lighten, darken} from "../textures/color.js";
import {ATTACHMENTS} from "./data.js";

/** Upgrades, same fields as ATTACHMENTS plus shares that `tuned` reads: `dmgShare`, `spreadShare`, `kickShare` (less kick), `reloadShare` (faster reload). */
export const BENCH_ATTACHMENTS = {
  match_barrel: {name: "Match Barrel", slot: "barrel", level: 2, spreadShare: 0.3, dmgShare: 0.05, c1: "#5a5e68", desc: "Keep it packed. Guns of level 2 or more shoot tighter.", recipe: [[["iron_ingot", 3], ["slag_steel", 1]], "gunsmith"]},
  laser_sight: {name: "Laser Sight", slot: "sight", level: 3, spreadShare: 0.2, c1: "#6a2a2a", desc: "Keep it packed. Guns of level 3 or more spread less.", recipe: [[["iron_ingot", 1], ["copper_ingot", 2], ["glow_dust", 2]], "gunsmith"]},
  recoil_buffer: {name: "Recoil Buffer", slot: "stock", level: 4, kickShare: 0.4, c1: "#4a4e48", desc: "Keep it packed. Guns of level 4 or more kick less.", recipe: [[["iron_ingot", 2], ["rope", 2], ["jelly", 2]], "gunsmith"]},
  speed_loader: {name: "Speed Loader", slot: "loader", level: 6, reloadShare: 0.25, c1: "#8a7a3a", desc: "Keep it packed. Guns of level 6 or more reload faster.", recipe: [[["iron_ingot", 2], ["copper_ingot", 2], ["fiber", 2]], "gunsmith"]},
  heavy_receiver: {name: "Heavy Receiver", slot: "receiver", level: 8, dmgShare: 0.15, c1: "#3a3e48", desc: "Keep it packed. Guns of level 8 or more hit harder.", recipe: [[["slag_steel", 3], ["iron_ingot", 3], ["copper_ingot", 2]], "gunsmith"]},
};

/** The repair kit: how much of a gun's wear one kit puts right (a share of its full wear). */
export const REPAIR_SHARE = 0.6;
/** Item definition fields of the kit, and its recipe. */
export const REPAIR_KIT = {name: "Repair Kit", desc: "Right click to mend your most worn gun.", recipe: [[["iron_ingot", 1], ["fiber", 2], ["coal", 1]], "gunsmith"], stack: 8};
/** The bench itself: recipe at the ordinary workbench. */
export const BENCH_RECIPE = [["#plank", 4], ["iron_ingot", 3], ["rope", 1]];

/**
 * Pure function. The pack stack of the gun that is worn most, as {index, share} where share is its durability left (0..1), or null when none is worn.
 *
 * @param {Array<{id: number, dur?: number}|null>} slots - pack slots
 * @param {Array<{kind: string, dur?: number}>} defs - item definitions by id
 * @returns {{index: number, share: number}|null}
 *
 * @example mostWorn([{id: 0, dur: 300}, null, {id: 0, dur: 450}], [{kind: "gun", dur: 600}]) // {index: 0, share: 0.5}
 * @example mostWorn([{id: 0, dur: 600}], [{kind: "gun", dur: 600}]) // null
 * @example mostWorn([{id: 1, dur: 5}], [{kind: "gun", dur: 600}, {kind: "tool", dur: 100}]) // null (a tool is not a gun)
 */
export function mostWorn(slots, defs) {
  let best = null;
  slots.forEach((s, index) => {
    const d = s && defs[s.id];
    if (!d || d.kind !== "gun" || !d.dur || s.dur === undefined || s.dur >= d.dur) return;
    const share = s.dur / d.dur;
    if (!best || share < best.share) best = {index, share};
  });
  return best;
}

/**
 * Command (mends a stack, uses up a kit, says what it did). Right click with a Repair Kit in hand: the gun in the pack that is most worn gets REPAIR_SHARE of its wear back.
 *
 * @param {object} g - game (inventory, items by id through `defs`, player, say, sound)
 * @param {Array<object>} defs - item definitions by id
 * @returns {boolean} true (the click is used)
 */
export function repairGun(g, defs) {
  const worn = mostWorn(g.inventory.slots, defs);
  if (!worn) { g.say("Nothing to mend"); return true; }
  const stack = g.inventory.slots[worn.index], d = defs[stack.id];
  stack.dur = Math.min(d.dur, stack.dur + Math.round(d.dur * REPAIR_SHARE));
  if (g.player.mode === "survival") g.inventory.takeOne(g.inventory.selected);
  g.sound("pickup", undefined, undefined, undefined, {volume: 0.5});
  g.say(`Mended ${d.name}`);
  return true;
}

/* ---------- the block ---------- */

/** Command. Registers the Gunsmith Bench block late and without an automatic item (the item comes from `registerBenchItems`). @param {Function} def - the registry's def(key, name, tiles, options) */
export function registerBenchBlock(def) {
  def("gunsmith_bench", "Gunsmith Bench", {top: "gunsmith_top", bottom: "oak_planks", side: "gunsmith_side"}, {late: true, noItem: true, gsItem: true, hardness: 1.5, tool: "axe", sound: "metal", color: "#5a5a58", cat: "function", station: "gunsmith",
    desc: "A bench with a vice. Make gun upgrades and repair kits here."});
}

const STEEL = [112, 116, 124], DARKWOOD = [74, 58, 44], WOOD = [110, 88, 62], OIL = [30, 32, 38];
const painters = {
  gunsmith_top: (t, c, r) => {
    t.each(() => { const v = r(); return v < 0.2 ? darken(WOOD, 0.15) : v > 0.85 ? lighten(WOOD, 0.1) : WOOD; });
    t.rect(1, 1, 5, 14, STEEL); t.rect(1, 1, 5, 1, lighten(STEEL, 0.3)); t.rect(3, 4, 1, 8, OIL); // the vice
    t.rect(8, 3, 6, 2, DARKWOOD); t.rect(8, 11, 6, 2, DARKWOOD); t.rect(9, 7, 4, 2, OIL); t.set(10, 7, [200, 70, 50]); // a rack and a dark stain
  },
  gunsmith_side: (t, c, r) => {
    t.each(() => { const v = r(); return v < 0.2 ? darken(DARKWOOD, 0.1) : DARKWOOD; });
    for (let i = 0; i < 16; i++) { t.set(i, 0, lighten(STEEL, 0.1)); t.set(i, 15, darken(DARKWOOD, 0.3)); }
    for (const x of [2, 6, 10, 13]) { t.rect(x, 3, 1, 8, STEEL); t.rect(x - 1, 3, 3, 1, STEEL); } // a pegboard of hanging tools
    t.rect(4, 12, 8, 2, OIL); t.rect(5, 12, 6, 1, STEEL);
  },
};
/** Pure function (builds painters). The tile painters of the bench. @example Object.keys(benchTileRecipes()) // ["gunsmith_top", "gunsmith_side"] */
export const benchTileRecipes = () => ({...painters});

/**
 * Command. Registers the bench item, the upgrades and the repair kit (ATTACHMENTS gets the upgrades), and their recipes.
 *
 * @param {Function} item - items.js `item` @param {Function} R - items.js `R` @param {object[]} blocks - the block registry
 */
export function registerBenchItems(item, R, blocks) {
  for (const b of blocks) if (b.gsItem) item(b.key, b.name, "block", {block: b.id, cat: b.cat, desc: b.desc});
  R("gunsmith_bench", 1, BENCH_RECIPE, "bench");
  Object.assign(ATTACHMENTS, BENCH_ATTACHMENTS);
  for (const [key, a] of Object.entries(BENCH_ATTACHMENTS)) { item(key, a.name, "gadget", {stack: 1, desc: a.desc, icon: {kind: "wpn_attach", c1: a.c1, style: key}}); R(key, 1, a.recipe[0], a.recipe[1]); }
  item("repair_kit", REPAIR_KIT.name, "gadget", {stack: REPAIR_KIT.stack, repair: true, desc: REPAIR_KIT.desc, icon: {kind: "wpn_kit", c1: "#8a6a3a", style: "repair_kit"}});
  R("repair_kit", 2, REPAIR_KIT.recipe[0], REPAIR_KIT.recipe[1]);
}

/** Painter of the repair kit icon (icons.js `wpn_kit`): a box with a handle and a wrench. */
export function paintKit(p, ic) {
  const c = hex(ic.c1), hi = lighten(c, 0.35), lo = darken(c, 0.35);
  p.rect(2, 6, 12, 8, c); p.rect(2, 6, 12, 1, hi); p.rect(2, 13, 12, 1, lo); p.rect(6, 3, 4, 1, lo); p.rect(5, 4, 1, 2, lo); p.rect(10, 4, 1, 2, lo);
  p.rect(7, 9, 2, 3, [200, 204, 212]); p.rect(6, 8, 4, 1, [200, 204, 212]); p.rect(4, 8, 1, 3, [58, 62, 72]); p.rect(11, 8, 1, 3, [58, 62, 72]);
}
