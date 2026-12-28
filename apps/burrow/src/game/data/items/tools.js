/**
 * Tools: a pickaxe, axe and hammer for each of the twelve grades, plus the special drills and saws.
 * Pick power numbers come from SCHEMA.md; axes and hammers use the same number for the same grade (each swing removes `power` hit points).
 */
import {make} from "./kit.js";
import {KEY_MAT, METALS} from "./materials.js";

/**
 * Query. Bar item key of a metal id from the METALS table; throws on an unknown id.
 *
 * @example barOf("copper") // "copper_bar"
 */
function barOf(id) {
  const metal = METALS.find(m => m.id === id);
  if (!metal) throw new Error(`unknown metal ${id}`);
  return metal.bar;
}

/** Reach of the tools of grade number `idx` in tiles: 4.5 at the start, a little more per grade. */
const REACH_BASE = 4.5;
const REACH_PER_GRADE = 0.2;

/** Grade table: [id, display name, tier, power, station, material ingredient (per bar count), descs for pick, axe, hammer]. */
const GRADES = [
  ["flint", "Flint", 0, 30, "workbench", null, ["Chips stone, mostly", "Takes a tree down in a few swings", "Good for knocking walls out"]],
  ["copper", "Copper", 1, 35, "workbench", "copper", ["Bends before it breaks", "Light and quick", "Warm in the hand"]],
  ["ferrite", "Ferrite", 1, 40, "anvil", "ferrite", ["The first real digger", "Splits trunks cleanly", "Heavy and honest"]],
  ["silvane", "Silvane", 1, 50, "anvil", "silvane", ["Rings through the rock", "Light as a whistle", "Taps walls free"]],
  ["aurel", "Aurel", 1, 55, "anvil", "aurel", ["Gold bites deeper than you would think", "A woodcutter's luxury", "Shiny and loud"]],
  ["gloom", "Gloom", 2, 65, "anvil", "gloom", ["Eats the dark and the dirt", "Hums as it chops", "Cold on the swing"]],
  ["comet", "Comet", 3, 80, "anvil", "comet", ["Hits like it fell from the sky", "Leaves a spark on every cut", "Stars in the strike"]],
  ["hivesteel", "Hivesteel", 4, 95, "anvil", "hive", ["Hums through hard stone", "Sticky edge, clean cut", "Buzzes on contact"]],
  ["rimesteel", "Rimesteel", 5, 110, "anvil", "rime", ["Frost splits any rock", "Frozen sap flies off", "Cracks walls with a chill"]],
  ["cogmetal", "Cogmetal", 6, 130, "cogwright", "cog", ["Geared for the long haul", "Chain-driven edge", "Piston-assisted"]],
  ["emberite", "Emberite", 7, 150, "ember_forge", "ember", ["Melts the stone it hits", "Chars as it cuts", "Glows after every swing"]],
  ["null", "Nullstone", 8, 180, "ember_forge", "void", ["Stone parts before it lands", "Cuts without a sound", "Leaves nothing standing"]],
];

/**
 * Pure function. The three tools (pick, axe, hammer) of one grade row; `idx` is the grade number (0 = flint).
 * From tier 2 each tool also asks for the boss material of its tier (2 for the pick, 1 for the others).
 *
 * @example toolsOf(GRADES[1], 1).map(t => t.key) // ["copper_pick", "copper_axe", "copper_hammer"]
 */
const toolsOf = ([id, name, tier, power, station, metal, [pickDesc, axeDesc, hammerDesc]], idx) => {
  const key = tier >= 2 ? KEY_MAT[tier] : null;
  const bar = metal ? barOf(metal) : "flint";
  const pal = metal ?? id;
  const reach = Math.round((REACH_BASE + idx * REACH_PER_GRADE) * 10) / 10;
  const extra = key ? {[key]: 1} : {};
  const handle = {"tag:wood": 4};
  return [
    make("pick", `${id}_pick`, `${name} Pick`, tier, pickDesc,
      {m: pal, power, speed: 28 - idx, dmg: 4 + idx, reach, art: "pickaxe"}, [station, {[bar]: 10, ...handle, ...(key ? {[key]: 2} : {})}]),
    make("axe", `${id}_axe`, `${name} Axe`, tier, axeDesc,
      {m: pal, power, speed: 30 - idx, dmg: 5 + idx, reach}, [station, {[bar]: 8, ...handle, ...extra}]),
    make("hammer", `${id}_hammer`, `${name} Hammer`, tier, hammerDesc,
      {m: pal, power, speed: 34 - idx, dmg: 6 + idx, reach}, [station, {[bar]: 8, ...handle, ...extra}]),
  ];
};

/** Special diggers: fast, ranged by the engine's reach, each from a boss material. */
const SPECIAL = [
  make("axe", "hive_saw", "Honeycomb Saw", 4, "A buzzing saw that never gets stuck",
    {m: "hive", power: 110, speed: 14, dmg: 14, reach: 5, art: "axe"}, ["anvil", {hivesteel_bar: 12, royal_jelly: 3, "tag:wood": 6}]),
  make("pick", "cog_drill", "Cogwork Drill", 6, "Hold the button and the ground gives up",
    {m: "cog", power: 140, speed: 12, dmg: 22, reach: 5.5, art: "pickaxe", rare: 1}, ["cogwright", {cogmetal_bar: 14, master_cog: 4, ferrite_bar: 6}]),
  make("axe", "ember_saw", "Ember Chainsaw", 7, "Trees do not argue with it",
    {m: "ember", power: 170, speed: 12, dmg: 28, reach: 5.5, art: "axe", rare: 1}, ["ember_forge", {emberite_bar: 14, warden_ember: 3, cogmetal_bar: 6}]),
  make("pick", "void_drill", "Voidbore", 8, "Digs holes in the world, and then some",
    {m: "void", power: 200, speed: 12, dmg: 34, reach: 6, art: "pickaxe", rare: 1}, ["ember_forge", {nullstone_bar: 14, void_heart: 3, emberite_bar: 6}]),
];

export const TOOLS = [...GRADES.flatMap(toolsOf), ...SPECIAL];

/** The twelve grades in order (for upgrade recipes): [id, name, tier, power, station, metal id, descs]. */
export const TOOL_GRADES = GRADES;
