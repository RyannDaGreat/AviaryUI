// Warp rows and Demos menu names: one row per place in every world (the Places registry and the universe's atlas rows list the same places),
// and no two demos with the same name (the Demos menu shows names only).
// Run: node tests/warp_rows.mjs     Exit code 1 on a duplicate.
import {placeKindsIn} from "../src/game/places.js";
import {worldIds, HOME} from "../src/game/universe/profiles.js";
import {DEMOS} from "../src/game/demos.js";
import "../src/game/universe/index.js"; // registers the atlas rows

let failed = 0;
/** Command. Prints and counts a duplicate: a label that more than one entry has. @param {string} where @param {string[]} labels */
function reportDuplicates(where, labels) {
  const seen = new Set();
  for (const label of labels.map(l => l.toLowerCase())) {
    if (seen.has(label)) { console.log("FAIL", where, `"${label}" is listed twice`); failed++; }
    seen.add(label);
  }
}

for (const id of [HOME, ...worldIds()]) reportDuplicates(`Warp rows in ${id}:`, placeKindsIn(id === HOME ? {} : {age: {id}}).map(k => k.label));
reportDuplicates("Demos menu:", DEMOS.map(d => d.name));

// No dead ends: every world but home has the way out, and home has no such row.
const WAY_OUT = "Back to the main world";
for (const id of worldIds()) {
  const rows = placeKindsIn(id === HOME ? {} : {age: {id}}), has = rows.some(k => k.label === WAY_OUT);
  if (has && rows[0].label !== WAY_OUT) { console.log("FAIL", `${id}: the way out is not the first row`); failed++; }
  if (has === (id === HOME)) { console.log("FAIL", `${id}:`, has ? "home lists the way out of other worlds" : `no "${WAY_OUT}" row`); failed++; }
}
console.log(failed ? `${failed} duplicate(s)` : "ok: one Warp row per place, one demo per name");
process.exit(failed ? 1 : 0);
