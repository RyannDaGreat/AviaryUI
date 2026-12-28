// The Field Guide page of the cave folk (deep/folk/guide.js): one entry per kind of folk, what shows one, and that it is saved. No browser.
// Run: node tests/folk_guide.mjs     Exit code 1 when a check fails.
import {ITEM, items} from "../src/game/items.js";
import {ROLES, CAMPS} from "../src/game/deep/folk/roles.js";
import {folkEntries, folkSightings} from "../src/game/deep/folk/guide.js";
import {FieldGuide} from "../src/game/sundries/fieldguide.js";
import {BIOMES} from "../src/game/deep/biomes/index.js";
import {MAX_DESC_WORDS} from "../src/game/descriptions.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };
const nameOf = k => items[ITEM[k]].name, nookName = id => BIOMES.find(b => b.id === id).name;
const entries = folkEntries(nameOf, nookName);

check("one entry per kind of folk, each with a picture that is an item", entries.length === Object.keys(ROLES).length && entries.every(e => ITEM[e.icon] !== undefined), entries.map(e => e.key).join(" "));
check("each entry names the nooks of its camps, by their display names", entries.every(e => Object.keys(CAMPS).filter(n => CAMPS[n].role === e.key).every(n => e.facts[0].includes(nookName(n)))));
check("what an entry sells is what the role sells", entries.every(e => ROLES[e.key].sells.every(([k]) => e.facts[1].includes(nameOf(k)))));
check("each line is short", entries.every(e => e.blurb.split(/\s+/).length <= 3 * MAX_DESC_WORDS), entries.map(e => e.blurb.split(/\s+/).length).join(","));

const eye = {x: 0, z: 0}, person = (shop, x = 3) => ({removed: false, folk: {id: "folk:0,-300,0", nook: "fossil_gallery"}, shop, body: {x, z: 0}});
const seen = list => [...folkSightings({mobs: {list}}, eye, 16)].sort().join(",");
check("a trader in sight shows its entry", seen([person("folk_fossil_hunter")]) === "fossil_hunter");
check("a guard (no shop) shows nothing", seen([person(null)]) === "");
check("a trader far away shows nothing, a village shopkeeper shows nothing", seen([person("folk_fossil_hunter", 40)]) === "" && seen([{removed: false, shop: "bakery", body: {x: 1, z: 0}}]) === "");

const guide = new FieldGuide({});
check("the guide has the folk page", guide.entries.folk.length === entries.length);
guide.folk.set("mole_miner", {region: "Clockwork Ruins", day: 4});
const again = new FieldGuide({}); again.start(JSON.parse(JSON.stringify(guide.toJSON())));
check("a seen entry is saved and loaded", again.folk.get("mole_miner")?.day === 4 && again.folk.size === 1);
const old = new FieldGuide({}); old.start({creatures: []});
check("a save from before the cave folk loads with nothing seen", old.folk.size === 0);

if (failed) { console.log(`${failed} checks FAILED`); process.exit(1); }
console.log("all folk guide checks passed");
