// The Field Guide pages of the plague: the page list and its facts, what unlocks each page, and that the pages are saved. No browser.
// Usage: node apps/voxel/tests/plague_guide.mjs   (exit code 1 when a check fails)
import {ID} from "../src/game/blocks.js";
import {ITEM, items} from "../src/game/items.js";
import {plagueEntries, plagueSightings} from "../src/game/plague/guide.js";
import {ANTIDOTE} from "../src/game/plague/items.js";
import {PLAGUE, TURNS} from "../src/game/plague/rules.js";
import {FieldGuide, creatureEntry} from "../src/game/sundries/fieldguide.js";
import {KINDS} from "../src/game/mobs.js";
import {MAX_DESC_WORDS} from "../src/game/descriptions.js";

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };
const nameOf = k => (ITEM[k] !== undefined ? items[ITEM[k]].name : k);
const entries = plagueEntries(nameOf, k => KINDS[k].name), by = Object.fromEntries(entries.map(e => [e.key, e]));

check("nine pages, each with a picture that is an item", entries.length === 9 && entries.every(e => ITEM[e.icon] !== undefined), entries.map(e => e.key).join(" "));
check("the cure page names every ingredient of the real recipe and the station", ANTIDOTE.ins.every(([k]) => by.cure.facts[0].includes(nameOf(k))) && by.cure.facts[0].includes(ANTIDOTE.station), by.cure.facts[0]);
check("the sickness page gives the real incubation times", by.sickness.facts[0].includes(`${PLAGUE.incubation[0]} to ${PLAGUE.incubation[1]}`), by.sickness.facts[0]);
check("every turned kind is on the page of the turned", by.turned.facts.length === Object.keys(TURNS).length && by.turned.facts.some(f => /Gnome turns into a Zombie/i.test(f)), by.turned.facts.join(" | "));
check("each line is short", entries.every(e => e.blurb.split(/\s+/).length <= 3 * MAX_DESC_WORDS && e.facts.every(f => f.split(/\s+/).length <= MAX_DESC_WORDS + 4)), entries.flatMap(e => [e.blurb, ...e.facts]).filter(t => t.split(/\s+/).length > MAX_DESC_WORDS + 4 && t.length > 0).join(" || ").slice(0, 200));
check("a zombie and a rotted animal say what they carry", creatureEntry("zombie").facts.some(f => /Carries the plague/.test(f)) && creatureEntry("rot_pig").facts.some(f => /Plague Cure/.test(f)));

/* ---------- what unlocks a page ---------- */
const world = {getBlock: (x, y, z) => (x === 3 && y === 1 && z === 2 ? ID.pl_blight : 0)};
const game = (mobs = [], slots = [], cures = 0, w = world) => ({mobs: {list: mobs, cures}, inventory: {slots}, world: w});
const mob = (extra, x = 1) => ({removed: false, body: {x, z: 0}, ...extra});
const eye = {x: 0, y: 1, z: 0};
const seen = g => [...plagueSightings(g, eye, 16)].sort().join(",");
check("nothing special in sight: no page", seen(game([], [], 0, {getBlock: () => 0})) === "");
check("a sick creature shows the sickness and spread pages", seen(game([mob({plague: {}})], [], 0, {getBlock: () => 0})) === "sickness,spread");
check("a turned one shows the turned page, a fallen gnome the fallen page", seen(game([mob({was: {kind: "pig"}})], [], 0, {getBlock: () => 0})) === "spread,turned" && seen(game([mob({was: {kind: "gnome", fallen: true}})], [], 0, {getBlock: () => 0})) === "fallen,spread,turned");
check("a creature far away shows nothing", seen(game([mob({plague: {}}, 40)], [], 0, {getBlock: () => 0})) === "");
check("a cure done, or the cure in the pack, shows the cure page", seen(game([], [], 1, {getBlock: () => 0})) === "cure" && seen(game([], [{id: ITEM.antidote}], 0, {getBlock: () => 0})) === "cure");
const none = {getBlock: () => 0};
check("a hazmat piece in the pack shows the hazmat page", seen(game([], [{id: ITEM.hazmat_mask}], 0, none)) === "hazmat");
check("a sample or the doctor in sight shows the clinic page", seen(game([], [{id: ITEM.sample_runner}], 0, none)) === "clinic" && seen(game([mob({shop: "clinic"})], [], 0, none)) === "clinic");
check("a patient of an outbreak, or a barricade in the pack, shows the outbreak page", seen(game([mob({outbreak: "x"})], [], 0, none)) === "outbreak" && seen(game([], [{id: ITEM.pl_barricade}], 0, none)) === "outbreak");
check("sick soil within a few blocks shows the blight page", seen(game()) === "blight");

/* ---------- saved with the rest of the guide ---------- */
const guide = new FieldGuide({});
guide.plague.set("cure", {region: "Meadow", day: 2});
const again = new FieldGuide({}); again.start(JSON.parse(JSON.stringify(guide.toJSON())));
check("a seen page is saved and loaded", again.plague.get("cure")?.day === 2 && again.plague.size === 1);
const old = new FieldGuide({}); old.start({creatures: []});
check("a save from before the plague loads with no pages seen", old.plague.size === 0);

console.log(failed ? `${failed} failed` : "plague guide: ok");
process.exit(failed ? 1 : 0);
