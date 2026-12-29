// Every Age has a readable display name (the book, the arrival card, the Warp list, the Field Guide and the item names show it): no id, no snake_case,
// no lower-case start, no duplicates; every book block and item carries it. No browser.
// Run: node tests/age_names.mjs     Exit code 1 when a check fails.
import {AGES, HOME} from "../src/game/ages/catalog.js";
import {BELT_AGES} from "../src/game/space/ages.js";
import {LIMINAL_AGES} from "../src/game/liminal/catalog.js";
import {LOWTIDE_AGE} from "../src/game/worlds/lowtide/age.js";
import {CINDER_AGE} from "../src/game/worlds/cinder/age.js";
import {FRONT_AGE} from "../src/game/front/age.js";
import {FRONTIER_AGE} from "../src/game/frontier/world/age.js";
import {AMATERIA_AGE} from "../src/game/worlds/amateria/age.js";
import {AGE_PLACES} from "../src/game/ages/places.js";
import {ageById} from "../src/game/ages/catalog.js";
import {blocks, ID} from "../src/game/blocks.js";
import {items, ITEM} from "../src/game/items.js";

let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };

const ALL = [HOME, ...AGES, ...BELT_AGES, LOWTIDE_AGE, CINDER_AGE, FRONT_AGE, FRONTIER_AGE, AMATERIA_AGE, ...LIMINAL_AGES];
/** Pure function. Whether a name reads as a name: a capital first letter, only letters, spaces and a few marks (a colon and brackets: "Backrooms: The Stacks", "The Lantern Lands (main world)", names295), no underscores, not the raw id (a one word name may match its id in other case: Noonwatch). */
const readable = (name, id) => typeof name === "string" && /^[A-Z][A-Za-z' :()-]*[a-z)]$/.test(name) && !name.includes("_") && name !== id;

console.log(`${ALL.length} Ages`);
for (const a of ALL) console.log(`  ${a.id.padEnd(12)} ${a.name}`);
check("ids are unique", new Set(ALL.map(a => a.id)).size === ALL.length);
check("names are unique", new Set(ALL.map(a => a.name)).size === ALL.length);
for (const a of ALL) check(`${a.id}: a readable name`, readable(a.name, a.id), JSON.stringify(a.name));
for (const a of ALL) check(`${a.id}: a blurb of its own and a page to read`, typeof a.blurb === "string" && a.blurb.length > 10 && a.pages?.length >= 1 && a.blurb !== a.name);
for (const a of ALL) check(`${a.id}: found by id`, ageById(a.id) === a);
check("no Age text still says the craters are square", ALL.every(a => !/square crater/i.test(`${a.blurb} ${a.pages.join(" ")}`)));
for (const a of AGES) check(`${a.id}: the Warp row is labelled with the name`, AGE_PLACES.find(p => p.id === `age:${a.id}`)?.label === a.name);
for (const a of [HOME, ...AGES, ...BELT_AGES.filter(w => w.cube)]) {
  const key = `link_book_${a.id}`, item = `book_${a.id}`;
  if (ID[key] !== undefined) check(`${a.id}: the lectern block is named for the Age`, blocks[ID[key]].name.endsWith(a.name), blocks[ID[key]].name);
  if (ITEM[item] !== undefined) check(`${a.id}: the book item is named for the Age`, items[ITEM[item]].name.endsWith(a.name), items[ITEM[item]].name);
}
console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
