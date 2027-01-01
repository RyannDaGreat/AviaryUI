// Every item draws an icon. A food with no picture in icons.js throws when the item sheet is built, which stops the game loading, and a parse
// check cannot see that. Run: node tests/icons.mjs
import "../src/game/summon/register.js"; // registers the items added last (coins, husbandry): they are items too, and one with no painter stops the game loading
import {items} from "../src/game/items.js";
import {iconPixels} from "../src/game/icons.js";

/** Pixels per side of the test icons (any size draws the same pictures). */
const CELL = 32, ALPHA = 3, STRIDE = 4;
let failed = 0;
const check = (name, ok, detail = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, detail); };

const broken = [], blank = [];
for (const it of items.slice(1)) {
  try {
    const px = iconPixels(it, CELL);
    if (!px.some((v, i) => i % STRIDE === ALPHA && v > 0)) blank.push(it.key);
  } catch (e) { broken.push(`${it.key} (${e.message})`); }
}
const SHOWN = 5; // failures listed in full; one bad tile breaks every block icon, so the list can be huge
check(`every one of ${items.length - 1} items draws an icon`, broken.length === 0, `${broken.length} broken: ${broken.slice(0, SHOWN).join("; ")}`);
check("no icon is empty", blank.length === 0, blank.join(", "));
const foods = items.filter(it => it?.icon?.kind === "food");
check(`all ${foods.length} foods have a picture, moon cheese among them`, foods.some(it => it.key === "moon_cheese") && foods.every(it => !broken.some(b => b.startsWith(it.key + " "))));
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
