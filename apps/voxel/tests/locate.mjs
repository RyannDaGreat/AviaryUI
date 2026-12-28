// The locator (src/game/locate/, owner msg 313 R32): "being able to find where things are". Checks, without a browser:
//   1. the docstring examples of the locate files and of demomenu.js, run for real;
//   2. every icon the locator can give exists in the bundled icon set;
//   3. for several seeds, the nearest-instance query returns real instances: a biome point is that biome on the surface, and no closer sample of the lattice is; a structure point is a
//      real plan of the generator (planAt) and no closer plan exists; a creature point is a home biome; a place row gives a finite point or says "elsewhere" or "none";
//   4. the keywords a player types pick the right target (same matcher as Warp), and the Find tiles all exist;
//   5. the Demos menu: Featured is pinned near the top with the Vampire Castle in it, and the search finds demos by the Warp words.
// Run: node tests/locate.mjs [seeds...]     Exit code 1 when a check fails.
import {readFileSync} from "node:fs";
import "../src/game/universe/index.js"; // registers the atlas rows (the game imports it)
import {terrainFor, placeKindsIn, centreOf} from "../src/game/places.js";
import {planAt} from "../src/game/structures.js";
import {NATURAL} from "../src/game/structures/kinds.js";
import {BIOME, BIOMES} from "../src/game/biomes.js";
import {DEMO_GROUPS} from "../src/game/demos.js";
import {demoTargets} from "../src/game/warp/demos.js";
import {rankTargets} from "../src/game/warp/rank.js";
import * as math from "../src/game/locate/math.js";
import * as icons from "../src/game/locate/icons.js";
import * as targetsModule from "../src/game/locate/targets.js";
import * as search from "../src/game/locate/search.js";
import * as menu from "../src/game/demomenu.js";

const SEEDS = process.argv.slice(2).length ? process.argv.slice(2) : ["penguin", "alpha", "river", "stone-9", "tide7"];
/** Where each search starts (x, z): the middle and two far corners. */
const ORIGINS = [[0, 0], [2500, 1800], [-2200, -2600]];
/** A place row is sampled every this many rows (all 600 rows would take many minutes: some rare scenes search 25 s from a far origin; every row is run by tests/places_node.mjs). */
const PLACE_STRIDE = 12;
let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; if (!ok || process.env.VERBOSE) console.log(ok ? "ok  " : "FAIL", name, info); };
/** Runs a search generator to its end at once (the game spreads it over frames; a test has no frames to keep). */
const run = async (gen, budgetMs = Infinity) => { const end = performance.now() + budgetMs; for (let step = gen.next(); ; step = gen.next()) { if (step.done) return step.value; if (performance.now() > end) return TOO_SLOW; } };
const TOO_SLOW = Symbol("too slow");
/** A test run gives a place search this long; a rare scene can take a minute from a far origin (the game slices that over frames), and every row is run to the end by tests/places_node.mjs. */
const TEST_BUDGET_MS = 2500;
const skipped = [];

/* 1. docstring examples */
const scope = {BIOME, ...math, ...icons, ...targetsModule, ...search, ...menu};
for (const file of ["locate/math.js", "locate/icons.js", "locate/targets.js", "locate/search.js", "demomenu.js"]) {
  const source = readFileSync(new URL(`../src/game/${file}`, import.meta.url), "utf8");
  for (const [, expr, expected] of source.matchAll(/@example (.+?) \/\/ (\S[^\n]*?)(?:\s{2,}\(.*)?$/gm)) {
    let want; try { want = JSON.parse(expected.replace(/;$/, "")); } catch { continue; }
    const got = new Function(...Object.keys(scope), `return (${expr});`)(...Object.values(scope));
    check(`${file} example ${expr.slice(0, 70)}`, JSON.stringify(got) === JSON.stringify(want), `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
  }
}

/* 2. icons */
const mdi = JSON.parse(readFileSync(new URL("../node_modules/@iconify-json/mdi/icons.json", import.meta.url), "utf8"));
const have = new Set([...Object.keys(mdi.icons), ...Object.keys(mdi.aliases ?? {})]);
for (const icon of icons.allIcons()) check(`icon ${icon} exists`, icon.startsWith("mdi:") && have.has(icon.slice(4)));

/* 3. nearest instances, per seed */
const known = {charted: [], markers: [], spawn: [0, 64, 0]};
const counts = {found: 0, elsewhere: 0, none: 0};
for (const seed of process.env.QUICK ? [] : SEEDS) { // QUICK=1 skips the searches (keyword and menu checks only)
  const gen = terrainFor(seed), targets = targetsModule.locateTargets(gen, known), byId = new Map(targets.map(t => [t.id, t]));
  check(`${seed}: targets are listed once each`, byId.size === targets.length, `${targets.length} targets`);
  const wanted = targets.filter((t, i) => t.kind !== "place" || i % PLACE_STRIDE === 0);
  for (const [ox, oz] of seed === SEEDS[0] ? ORIGINS : ORIGINS.slice(0, 1)) {
    const from = {x: ox, z: oz};
    for (const t of wanted) {
      if (t.kind === "place" && !t.id.startsWith("structure:") && (ox || oz)) continue; // a far origin only for the cheap structure rows: the other rows are slow
      const where = `${seed} ${t.id} from ${ox},${oz}`;
      let found; const t0 = performance.now();
      try { found = await run(search.findNearest(t, gen, from), t.kind === "place" ? TEST_BUDGET_MS : Infinity); } catch (err) { check(`${where}: search runs`, false, err.message); continue; }
      if (process.env.TRACE) console.log("searched", where, `${(performance.now() - t0).toFixed(0)} ms`);
      if (found === TOO_SLOW) { skipped.push(t.id); continue; }
      if (!found) { counts.none++; if (t.kind !== "place") check(`${where}: a ${t.kind} is found`, false, "none within range"); continue; }
      if (found.elsewhere) { counts.elsewhere++; continue; }
      counts.found++;
      check(`${where}: a finite point`, [found.x, found.z].every(Number.isFinite), JSON.stringify(found));
      const d = Math.hypot(found.x - ox, found.z - oz);
      if (t.kind === "biome" || t.kind === "creature") {
        const ids = new Set(t.kind === "biome" ? [t.biome] : t.biomes);
        check(`${where}: the point is that biome`, ids.has(gen.biomeAt(Math.floor(found.x), Math.floor(found.z))), BIOMES[gen.biomeAt(found.x, found.z)]?.key);
        let closer = null; // no lattice sample (half the finder's own step) nearer than the answer is in the biome
        for (let x = ox - d; x <= ox + d && !closer; x += 24) for (let z = oz - d; z <= oz + d; z += 24) if (Math.hypot(x - ox, z - oz) < d - 40 && ids.has(gen.biomeAt(x, z))) { closer = [x, z]; break; }
        check(`${where}: nothing of it is nearer`, !closer, `${closer} is nearer than ${d.toFixed(0)}`);
      }
      if (t.kind === "place" && t.id.startsWith("structure:")) {
        const name = t.id.slice("structure:".length), cell = NATURAL.find(k => k.name === name).cell, ix = Math.floor(found.x / cell), iz = Math.floor(found.z / cell), plan = planAt(gen, name, ix, iz);
        check(`${where}: a real ${name} plan stands there`, !!plan && Math.hypot(centreOf(plan)[0] - found.x, centreOf(plan)[1] - found.z) < 1, plan ? "" : "no plan in that cell");
        let closer = null;
        const R = Math.ceil(d / cell) + 1;
        for (let jx = Math.floor(ox / cell) - R; jx <= Math.floor(ox / cell) + R && !closer; jx++) for (let jz = Math.floor(oz / cell) - R; jz <= Math.floor(oz / cell) + R; jz++) {
          const p = planAt(gen, name, jx, jz); if (!p) continue;
          const [px, pz] = centreOf(p); if (Math.hypot(px - ox, pz - oz) < d - 1) { closer = [px, pz]; break; }
        }
        check(`${where}: no ${name} is nearer`, !closer, `${closer} is nearer than ${d.toFixed(0)}`);
      }
    }
  }
}
console.log(`skipped as too slow for a test (${skipped.length}): ${skipped.join(" ")}`);
console.log(`searches: ${counts.found} found, ${counts.elsewhere} in another world, ${counts.none} none within range`);

/* 4. keywords */
const gen = terrainFor("penguin"), targets = targetsModule.locateTargets(gen, known);
const EXPECT = {
  "arcade": /arcade/, "massive coaster": /coaster/, "roller coaster": /coaster/, "linking book": /ages:library/, "backrooms": /liminal:seam|yellowrooms/, "back rooms": /liminal:seam|yellowrooms/,
  "vampire castle": /vampire/, "vampire": /vampire/, "castle": /castle|keep/, "desert": /biome:(dunes|mesa)/, "swamp": /biome:bog/, "forest": /biome:(woods|needle|weald|taiga)/, "snow": /biome:(frost|taiga)|frost|blizzard/,
  "mountain": /biome:peaks|mountain|peak/, "ocean": /biome:bay/, "mine": /mine/, "library": /librar/, "village": /village/, "city": /city/, "dinosaur": /dino/, "dinosaurs": /dino/, "dragon": /dragon/,
   "penguin": /waddler/, "waddler": /waddler/, "horse": /creature:horse/, "horses": /creature:horse/, "spawn": /spawn/, "home": /spawn|village/, "farm": /farm/, "lighthouse": /lighthouse/,
  "coster": /coaster/, "libary": /librar/, "castel": /castle|keep/, 
};
const FIRST_ONLY = new Set(["desert", "swamp", "forest", "snow", "ocean"]);  // a bare land word must guide to that land, not to a place that has the word in its name
for (const [word, want] of Object.entries(EXPECT)) {
  const pick = targetsModule.pickTarget(targets, word), top = pick && [pick.target, ...pick.others.slice(0, 4)].map(t => `${t.id} ${t.label}`.toLowerCase());
  check(`"${word}" guides to the right thing`, !!pick && top.slice(0, FIRST_ONLY.has(word) ? 1 : 3).some(s => want.test(s)), top?.join(" | ") ?? "nothing");
}
check("a word that names nothing picks nothing", targetsModule.pickTarget(targets, "qqqzzz") === null);
const tileIds = new Set(targets.map(t => t.id));
for (const p of targetsModule.QUICK_PICKS) check(`Find tile "${p.label}" has a target (${p.id})`, tileIds.has(p.id));
for (const p of targetsModule.QUICK_PICKS) check(`Find tile "${p.label}" label is one or two short words`, p.label.split(" ").length <= 2 && p.label.length <= 12);
check("every target has an icon and a name", targets.every(t => t.icon && t.label));
for (const id of ["yellowrooms:arrival", "age:kettle"]) check(`${id} has a way in on foot`, !!search.wayIn(id) && tileIds.has(search.wayIn(id).id));
const wayHits = [];
for (const id of ["yellowrooms:arrival", "age:kettle"]) { const t = byTarget(id); wayHits.push(await run(search.findNearest(t, gen, {x: 0, z: 0}))); }
check("a place in another world is said to be elsewhere", wayHits.every(h => h?.elsewhere), JSON.stringify(wayHits));
function byTarget(id) { return targets.find(t => t.id === id); }

/* 5. the Demos menu */
const demos = DEMO_GROUPS.flatMap(([, list]) => list), rows = menu.menuRows(DEMO_GROUPS, "date", []);
const vampireAt = rows.findIndex(r => r.value === "vampire_castle");
check("Vampire Castle is in the first screenful of the Demos menu", vampireAt >= 0 && vampireAt < 14, `row ${vampireAt}`);
check("Featured is pinned right after the three lead rows", rows[3].value === menu.FEATURED_LABEL && rows[3].disabled);
check("the Demos menu still lists every demo once after Featured", rows.filter(r => !r.kind && demos.some(d => d.id === r.value)).length === demos.length);
check("Recent lists the demos last played", menu.menuRows(DEMO_GROUPS, "date", ["ages", "arcade"]).some(r => r.value === menu.RECENT_LABEL));
const demoSearch = demoTargets(DEMO_GROUPS, []), found = q => menu.searchRows(rows, q, rankTargets, demoSearch).map(r => r.value);
for (const [q, id] of [["vampire", "vampire_castle"], ["vampir", "vampire_castle"], ["massive coaster", "great_coaster"], ["coaster", "great_coaster"], ["arcade", "arcade"], ["linking book", "ages"], ["backrooms", "yellowrooms"], ["dinosaur", "dino_valley"], ["castel", "castle"], ["fallen village", "fallen_village"], ["meteor", "meteor_site"]])
  check(`Demos search "${q}" finds ${id}`, found(q).slice(0, 8).includes(id), found(q).slice(0, 8).join(" "));
check("an empty Demos search keeps every row", found("").length === rows.length);
check("Demos search results are flat rows", menu.searchRows(menu.menuRows(DEMO_GROUPS, "group", []), "coaster", rankTargets, demoSearch).every(r => !r.section));
check("Warp lists the new place demos", ["fallen_village", "blight_patch", "meteor_site", "boat_pond", "fishing_pier"].every(id => demoTargets(DEMO_GROUPS, placeKindsIn(terrainFor("penguin"))).some(t => t.demo.id === id) || placeKindsIn(terrainFor("penguin")).some(r => r.id.length && demos.find(d => d.id === id)?.place === r.id)));

console.log(failed ? `${failed} check(s) failed` : "locate: all pass");
process.exit(failed ? 1 : 0);
