// The loot rules (src/game/loot/rules.js): every container table belongs to a place (loot/places.js), holds only items that share a theme with it,
// stays inside the tier, quantity, chance and size rules, and ends up with its guaranteed basics. Prints one summary line per source.
// Run: node tests/loot_rules.mjs     Exit code 1 when any rule is broken.
import "../src/game/summon/register.js"; // the late items (the books of the shelves) exist only after this
import {TABLES, lootFor} from "../src/game/loot.js";
import {PLACES, needRolls, GEM_BEARERS} from "../src/game/loot/places.js";
import {ITEM_THEMES} from "../src/game/loot/itemthemes.js";
import {auditTable} from "../src/game/loot/rules.js";
import {ITEM, items} from "../src/game/items.js";
import {KINDS} from "../src/game/mobs.js";
import {BOSS_RARE} from "../src/game/dungeons/loot.js";

let failed = 0;
const fail = text => { failed++; console.log(`FAIL ${text}`); };

const knownThemes = new Set([...ITEM_THEMES.values()].flatMap(i => [...i.themes]).concat(["furniture"]));
console.log("table".padEnd(16), "place".padEnd(9), "stacks", "  P>=3", "  P>=4", "  P>=5", " coins", " why");
for (const name of Object.keys(TABLES)) {
  const place = PLACES[name];
  if (!place) { fail(`${name}: no row in loot/places.js (who owns this container?)`); continue; }
  if (!place.why || place.why.length < 20) fail(`${name}: the place has no reason`);
  for (const t of place.themes.split(" ").filter(Boolean)) if (!knownThemes.has(t)) fail(`${name}: unknown place theme "${t}"`);
  const {problems, summary} = auditTable(name, TABLES[name], place);
  const pct = p => `${(p * 100).toFixed(0)}%`.padStart(6);
  console.log(name.padEnd(16), `t${place.tier} ${place.size}`.padEnd(9), `${summary.stacks[0]}-${summary.stacks[1]}`.padStart(6), pct(summary.p3), pct(summary.p4), pct(summary.p5), summary.coins.toFixed(0).padStart(6), place.why.slice(0, 70));
  for (const p of problems) fail(`${name}: ${p}`);
}
for (const name of Object.keys(PLACES)) if (!TABLES[name]) fail(`${name}: a place row with no loot table`);

// the rolled containers: every stack is a real item, needs are present, and the same seed gives the same crate
for (const [name, place] of Object.entries(PLACES)) {
  if (!TABLES[name] || !TABLES[name].length) continue;
  for (let i = 0; i < 40; i++) {
    const slots = lootFor("loot-rules", i * 7, 20, i * 3, name), again = lootFor("loot-rules", i * 7, 20, i * 3, name);
    if (JSON.stringify(slots) !== JSON.stringify(again)) { fail(`${name}: the same crate rolled twice differs`); break; }
    const held = new Set(slots.filter(Boolean).map(s => items[s.id].key));
    for (const roll of needRolls(place.needs)) if (!roll.rows.some(r => held.has(r[0]))) { fail(`${name}: container ${i} has none of a guaranteed need (${roll.rows.map(r => r[0])})`); break; }
    if (!slots.some(Boolean)) { fail(`${name}: container ${i} is empty`); break; }
  }
}
// creature drops: a creature drops its own body and hoard; no machine parts, and a mined stone only from a creature named in GEM_BEARERS
const NEVER_DROPPED = new Set(["lens", "lens_fragment", "portal_gun", "zap_coil", "frost_spitter", "cinder_cannon", "spore_popper"]), STONES = new Set(["sunstone", "frostgem"]);
let dropRows = 0;
for (const [kind, def] of Object.entries(KINDS)) for (const [key] of def.drops ?? []) {
  dropRows++;
  if (ITEM[key] === undefined) fail(`drops: ${kind} drops "${key}", which is not an item`);
  if (NEVER_DROPPED.has(key)) fail(`drops: ${kind} drops ${key} (a machine or a part of one; creatures do not carry those)`);
  if (STONES.has(key) && !GEM_BEARERS[kind]) fail(`drops: ${kind} drops ${key} but is not in GEM_BEARERS (loot/places.js)`);
}
for (const kind of Object.keys(GEM_BEARERS)) if (!KINDS[kind]) fail(`GEM_BEARERS: "${kind}" is not a creature kind`);
for (const [boss, rows] of Object.entries(BOSS_RARE)) {
  if (!KINDS[boss]) fail(`BOSS_RARE: "${boss}" is not a creature kind`);
  for (const [key] of rows) { if (ITEM[key] === undefined) fail(`BOSS_RARE ${boss}: "${key}" is not an item`); if (["lens", "lens_fragment", "portal_gun"].includes(key)) fail(`BOSS_RARE ${boss}: ${key} is a Portal Gun part`); }
}
console.log(`drops: ${dropRows} rows of ${Object.keys(KINDS).length} creature kinds checked`);
for (const key of ITEM_THEMES.keys()) if (ITEM[key] === undefined) fail(`itemthemes: "${key}" is not an item`);
console.log(failed ? `${failed} problem(s)` : "loot rules: all tables ok");
process.exit(failed ? 1 : 0);
