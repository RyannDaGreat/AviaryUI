/**
 * What an item is for and how it is crafted: the text behind tooltips and the recipe lookup. Reads the item table, the recipes and the
 * block table; nothing here changes them. Indexes are built on first use (after every module has registered its items and recipes).
 */
import {items, ITEM, recipes, matchesTag} from "./items.js";
import {blocks} from "./blocks.js";
import {describeDef} from "./descriptions.js";
import {foodLine} from "./saturation.js";
import {KINDS} from "./mobs.js";
import {ANIMAL_KINDS} from "./animals.js";

/** Most names the "Used in" line lists before "+N more". */
export const USED_IN_SHOWN = 3;

/** Plain names of the recipe tags ("#plank"). */
const TAG_LABELS = {plank: "Any planks", log: "Any log", fluff: "Any wool", flower: "Any flower", stone: "Any stone"};

/** @type {{using: Map<string, object[]>, making: Map<string, object[]>, mined: Map<string, string[]>, dropped: Map<string, string[]>}|null} */
let index = null;

/** Pure function. The item keys a recipe ingredient stands for (one key, or every item a tag matches). @example ingredientKeys("#plank").includes("oak_planks") // true */
const ingredientKeys = spec => spec.startsWith("#") ? items.slice(1).filter(it => matchesTag(it.key, spec.slice(1))).map(it => it.key) : [spec];

/** Query. Builds the lookup tables once: recipes by ingredient, recipes by product, blocks that drop each item. */
function build() {
  const using = new Map(), making = new Map(), mined = new Map(), dropped = new Map();
  const push = (map, key, value) => { if (!map.has(key)) map.set(key, []); map.get(key).push(value); };
  for (const r of recipes) {
    push(making, r.out, r);
    for (const key of new Set(r.in.flatMap(([spec]) => ingredientKeys(spec)))) push(using, key, r);
  }
  for (const b of blocks) {
    const key = b.drop === undefined ? b.item : b.drop;
    if (key && ITEM[key] !== undefined && key !== b.item) push(mined, key, b.name);
  }
  for (const kind of [...Object.values(KINDS), ...Object.values(ANIMAL_KINDS)]) for (const [key] of kind.drops) push(dropped, key, kind.name);
  index = {using, making, mined, dropped};
  return index;
}
const tables = () => index ?? build();

/** Query. The description of an item: its own `desc`, else the table and family rules of descriptions.js, else "" (nothing is invented). */
export function itemDesc(id) {
  const d = items[id];
  return d.desc || describeDef(d);
}

/**
 * Query. Plain name of a crafting station: the name of the block that provides it.
 *
 * @example stationLabel("bench") // "workbench"
 * @example stationLabel("hand") // "hand"
 */
export function stationLabel(station) {
  if (station === "hand") return "hand";
  const b = blocks.find(bl => bl.station === station);
  return (b ? b.name : station).toLowerCase();
}

/** Query. Recipes that make an item key. @example recipesMaking("torch").length // 1 */
export const recipesMaking = key => tables().making.get(key) ?? [];

/** Query. Recipes that use an item key as an ingredient (tags count). @example recipesUsing("stick").length > 10 // true */
export const recipesUsing = key => tables().using.get(key) ?? [];

/** Query. Names of the blocks that drop an item when broken. @example minedFrom("copper_lump") // ["Copper Ore"] */
export const minedFrom = key => [...new Set(tables().mined.get(key) ?? [])];

/** Query. Names of the creatures that drop an item. @example droppedBy("jelly") // ["Puddlehop"] */
export const droppedBy = key => [...new Set(tables().dropped.get(key) ?? [])];

/** Pure function. Plain name of an ingredient spec. @example specName("#plank") // "Any planks" */
export const specName = spec => spec.startsWith("#") ? TAG_LABELS[spec.slice(1)] ?? `Any ${spec.slice(1)}` : items[ITEM[spec]].name;

/** Query. The item key to show for an ingredient spec: the key itself, or the first item a tag matches. @example specKey("#plank") // "oak_planks" */
export const specKey = spec => spec.startsWith("#") ? ingredientKeys(spec)[0] : spec;

/**
 * Query. Names of what an item is used in, each once, in recipe order.
 * @example usedInNames("copper_lump") // ["Copper Ingot"]
 */
export const usedInNames = key => [...new Set(recipesUsing(key).map(r => items[ITEM[r.out]].name))];

/**
 * Pure function. "Used in: A, B, C" with "+N more" when there are more than `shown`; "" for none.
 *
 * @example usedInLine(["Torch", "Rope"]) // "Used in: Torch, Rope"
 * @example usedInLine(["A", "B", "C", "D", "E"]) // "Used in: A, B, C, +2 more"
 * @example usedInLine([]) // ""
 */
export function usedInLine(names, shown = USED_IN_SHOWN) {
  if (!names.length) return "";
  const rest = names.length - shown;
  return `Used in: ${names.slice(0, shown).join(", ")}${rest > 0 ? `, +${rest} more` : ""}`;
}

/**
 * Pure function. "Made at: workbench" from the stations of an item's recipes; "" when it has no recipe.
 *
 * @example madeAtLine(["bench"], s => s) // "Made at: bench"
 * @example madeAtLine(["hand"], s => s) // "Made by hand"
 * @example madeAtLine(["hand", "bench"], s => s) // "Made by hand or at: bench"
 * @example madeAtLine([], s => s) // ""
 */
export function madeAtLine(stations, label) {
  const unique = [...new Set(stations)], at = unique.filter(s => s !== "hand").map(label).join(", ");
  if (!unique.length) return "";
  if (!at) return "Made by hand";
  return unique.includes("hand") ? `Made by hand or at: ${at}` : `Made at: ${at}`;
}

/**
 * Query. Everything a tooltip shows for an item: {name, desc, food, usedIn, madeAt, durability} (lines are "" when there is nothing to say).
 *
 * @example tipFor(ITEM.torch) // {name: "Torch", desc: "Light source. ...", usedIn: "Used in: ...", madeAt: "Made by hand", durability: ""}
 * @example tipFor(ITEM.buzz_smg).durability // "Durability: 600"
 */
export function tipFor(id) {
  const d = items[id];
  return {
    name: d.name, desc: itemDesc(id), usedIn: usedInLine(usedInNames(d.key)),
    madeAt: madeAtLine(recipesMaking(d.key).map(r => r.station), stationLabel), food: foodLine(d), durability: d.dur ? `Durability: ${d.dur}` : "",
  };
}
