// Checks that every recipe ingredient can be obtained in survival. Usage: node apps/voxel/tests/sources.mjs   (no browser needed)
// An item has a source when at least one of these is true: a recipe makes it; a block drops it (explicit `drop`, a leaf's sapling, or the block's own item for
// a block the world generators place); a creature drops it; a loot table holds it; a trader gives it; the player mines it as a plain block drop.
// Exit code 1 and a list when a recipe uses an item nothing can give. Also lists items that are no recipe's ingredient and have no source (information only).
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {items, ITEM, recipes, matchesTag} from "../src/game/items.js";
import {blocks} from "../src/game/blocks.js";
import {KINDS} from "../src/game/mobs.js";
import {ANIMAL_KINDS} from "../src/game/animals.js";
import {BOSSES} from "../src/game/enemies/bosses.js";
import {lootKeys} from "../src/game/loot.js";
import {SHOPS} from "../src/game/trades.js";
import {JOB_TRADES} from "../src/game/shops/jobtrades.js";
import {WOOLS} from "../src/game/farm/items.js";
import {CATCHES} from "../src/game/gaps/fishing/rules.js";

const GAME_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "../src/game");
/** Files that only define things (blocks, items, art): a mention there does not mean the world contains the block. */
const DEFINITION_FILE = /(^|\/)(blocks|items|descriptions|describe|craftlist|loot|trades)\.js$|tiles|textures|icons|blockdefs|palette|catalog|kit\.js/;

/** Query. Every .js file under a folder. */
const jsFiles = dir => fs.readdirSync(dir, {withFileTypes: true}).flatMap(e => e.isDirectory() ? jsFiles(path.join(dir, e.name)) : e.name.endsWith(".js") ? [path.join(dir, e.name)] : []);
const generatorText = jsFiles(GAME_DIR).filter(f => !DEFINITION_FILE.test(path.relative(GAME_DIR, f))).map(f => fs.readFileSync(f, "utf8")).join("\n");

/** Query. Whether the generators or structures mention a block key (as `ID.key`, `ID["key"]`, or a quoted string). */
const placedByWorld = key => new RegExp(`ID\\.${key}\\b|["'\`]${key}["'\`]`).test(generatorText);

const sourced = new Map();
const add = (key, why) => { if (ITEM[key] !== undefined && !sourced.has(key)) sourced.set(key, why); };
for (const r of recipes) add(r.out, "recipe");
for (const b of blocks) {
  if (b.id === 0) continue;
  if (b.drop && b.drop !== b.item) add(b.drop, `drop of ${b.key}`);
  if (b.bonusDrop) add(b.bonusDrop[0], `bonus drop of ${b.key}`); // flint from gravel, worms from dirt (gaps/)
  if (b.sapling) add(b.sapling, `leaf ${b.key}`);
  if (b.leafDrop) add(b.leafDrop[0], `leaf ${b.key}`);
  // `noItem` only means the item is registered later by the block's family (ltItem, gateItem, gardenItem, ...); `add` skips a key that has no item.
  if ((b.drop === undefined || b.drop === b.item) && b.hardness >= 0 && placedByWorld(b.key)) add(b.item, `block ${b.key} in the world`);
}
for (const kind of [...Object.values(KINDS), ...Object.values(ANIMAL_KINDS)]) for (const [key] of kind.drops) add(key, `creature ${kind.name}`);
for (const boss of Object.values(BOSSES)) for (const [key] of boss.drops ?? []) add(key, "boss");
// Dropped through `mobs.hooks.drop(`shard_${hue}`)` by the crystal enemies (enemies/crystal.js, enemies/bosses.js): a runtime key the scan cannot see.
for (const key of items.slice(1).map(it => it.key).filter(k => k.startsWith("shard_"))) add(key, "crystal enemy");
for (const key of lootKeys()) add(key, "loot");
for (const [, key] of CATCHES) add(key, "fishing"); // what a line can pull up (gaps/fishing/rules.js)
for (const row of Object.values(JOB_TRADES)) for (const [item] of row.sells) add(item, "trade");
for (const [look] of WOOLS) add(`wool_${look}`, "shears"); // wool from a sheared sheep (farm/uses.js)
add("egg", "laid by birds"); // farm/care.js
for (const shop of Object.values(SHOPS)) for (const o of shop.sells) add(o.get[0], "shop");
for (const key of ["seedling", "stick"]) add(key, "leaves");  // Game.dropBlock: any leaf block can drop a seedling or a stick

const keysOf = spec => spec.startsWith("#") ? items.slice(1).filter(it => matchesTag(it.key, spec.slice(1))).map(it => it.key) : [spec];
const missing = new Map();
for (const r of recipes) for (const [spec] of r.in) if (!keysOf(spec).some(k => sourced.has(k))) { if (!missing.has(spec)) missing.set(spec, []); missing.get(spec).push(r.out); }

console.log(`items ${items.length - 1}, recipes ${recipes.length}, items with a source ${sourced.size}`);
for (const [spec, outs] of missing) console.log(`FAIL no source for ${spec}, needed by ${outs.slice(0, 5).join(", ")}${outs.length > 5 ? ` and ${outs.length - 5} more` : ""}`);
const used = new Set(recipes.flatMap(r => r.in.flatMap(([spec]) => keysOf(spec))));
const unused = items.slice(1).filter(it => !sourced.has(it.key) && !used.has(it.key) && it.kind !== "block").map(it => it.key);
if (unused.length) console.log("no source and no recipe uses them (information):", unused.join(" "));
console.log(missing.size ? `${missing.size} ingredients have no source` : "sources: ok");
process.exit(missing.size ? 1 : 0);
