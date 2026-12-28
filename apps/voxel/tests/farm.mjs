// Creature uses (farm/): the info card of every registered kind, the uses table, riding stats, and the farm items.
// Usage: node apps/voxel/tests/farm.mjs   (no browser needed; exit code 1 when a check fails)
import {KINDS} from "../src/game/mobs.js";
import {installMobShading} from "../src/game/shaders/mob.js";
import {USES, cardOf, canDo, temperOf, dangerLine, rideStats, TEMPER_WORDS} from "../src/game/farm/uses.js";
import {items, ITEM, recipes} from "../src/game/items.js";
import {WOOLS} from "../src/game/farm/items.js";
import {between, timeBetween, nameOf} from "../src/game/farm/care.js";
import {recolour} from "../src/game/animals.js";
import * as THREE from "three";
import fs from "node:fs";

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0});

let failed = 0;
const check = (name, ok, detail = "") => { if (!ok) { failed++; console.log("FAIL", name, detail); } };
const BANNED = fs.readFileSync(new URL("../../../agents/ai_words.txt", import.meta.url), "utf8").split("\n").filter(l => l.trim() && !l.startsWith("#") && !l.includes(".*"));
const banned = new RegExp(`\\b(${BANNED.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\w*").join("|")})`, "i");

/* ---------- every registered kind has a card ---------- */
const kinds = Object.keys(KINDS);
for (const kind of kinds) {
  const def = KINDS[kind], card = cardOf(kind, def, null);
  check(`${kind}: title is the name`, card.title === def.name, card.title);
  check(`${kind}: temperament is one of three`, card.temper in TEMPER_WORDS, card.temper);
  check(`${kind}: temperament word and note`, card.temperWord.length > 0 && card.temperNote.length > 0);
  check(`${kind}: hostile kinds say hostile`, !def.hostile || card.temper === "hostile");
  check(`${kind}: nothing hostile is called passive`, !(def.hostile && card.temper === "passive"));
  check(`${kind}: uses is a list`, Array.isArray(card.uses));
  for (const line of [card.temperNote, card.danger, ...card.uses]) check(`${kind}: no banned word`, !banned.test(line), line);
}
console.log(`cards: ${kinds.length} kinds`);

/* ---------- the table points at real things ---------- */
const waiting = Object.keys(USES).filter(k => !KINDS[k]);
if (waiting.length) console.log("uses entries for kinds the world does not have yet:", waiting.join(" "));
for (const kind of Object.keys(USES)) {
  const u = USES[kind];
  if (u.ride) check(`${kind}: ride numbers`, u.ride.speed > 0 && u.ride.jump > 0 && u.ride.seat > 0);
  if (u.temper) check(`${kind}: temper is neutral`, u.temper === "neutral");
  if (KINDS[kind]?.hostile && u.temper) check(`${kind}: a hostile kind needs no temper`, false);
}

/* ---------- the examples of the pure functions ---------- */
check("temperOf passive", temperOf("sheep", {}) === "passive");
check("temperOf neutral", temperOf("lion", {}) === "neutral");
check("temperOf hostile", temperOf("zombie", {hostile: true}) === "hostile");
check("dangerLine", dangerLine({danger: 4}) === "Danger 4 of 5: Perilous", dangerLine({danger: 4}));
check("dangerLine none", dangerLine({danger: 0}) === "" && dangerLine({}) === "");
check("canDo horse rides", canDo("horse", {}).some(l => l.startsWith("Ride:")));
check("canDo sheep shears", canDo("sheep", {}).some(l => l.startsWith("Shear:")));
check("canDo goat milks", canDo("goat", {}).some(l => l.startsWith("Milk:")));
check("a kind with no entry still lists catching", canDo("no_such_kind", {}).length === 1);
check("a boss cannot be caught", canDo("no_such_kind", {boss: true}).length === 0);
check("name of a named animal", cardOf("sheep", {name: "Sheep"}, null, "Dolly").title === "Dolly, Sheep");

/* ---------- horses differ ---------- */
const horse = USES.horse.ride, speeds = new Set();
for (let id = 1; id <= 40; id++) {
  const s = rideStats(horse, id);
  speeds.add(s.speed.toFixed(3));
  check(`horse ${id}: stats in range`, s.speed > horse.speed * 0.8 && s.speed < horse.speed * 1.2 && s.jump > horse.jump * 0.8 && s.jump < horse.jump * 1.2);
  check(`horse ${id}: same stats every time`, rideStats(horse, id).speed === s.speed);
}
check("horses differ from each other", speeds.size > 20, String(speeds.size));

/* ---------- the farm items, their recipes and what the table points at ---------- */
const FARM_ITEMS = ["saddle", "shears", "lead", "name_tag", "milk_pail", "wheat", "wool_white", "wool_cream", "wool_charcoal", "egg", "fried_egg"];
for (const key of FARM_ITEMS) {
  check(`item ${key} exists`, ITEM[key] !== undefined);
  const d = items[ITEM[key]];
  check(`item ${key}: description of at most 12 words`, d && d.desc && d.desc.split(/\s+/).length <= 12, d?.desc);
  check(`item ${key}: no banned word`, !banned.test(`${d?.name} ${d?.desc}`), d?.desc);
}
check("milk_pail leaves a pail", items[ITEM.milk_pail].leaves === "pail" && ITEM.pail !== undefined);
const sheepLooks = ["white", "cream", "charcoal"];
for (const look of sheepLooks) check(`shearing a ${look} sheep gives an item`, ITEM[USES.sheep.shear.replace("{look}", look)] !== undefined);
for (const [, , , fluff] of WOOLS) check(`wool makes the block ${fluff}`, ITEM[fluff] !== undefined);
const recipeOut = new Set(recipes.map(r => r.out));
for (const key of ["saddle", "shears", "lead", "name_tag", "fiber", "fried_egg", "fluff_white", "fluff_gray"]) check(`a recipe makes ${key}`, recipeOut.has(key));
check("every kind in a breed list is food that exists", Object.values(USES).every(u => (u.breed ?? []).every(k => ITEM[k] !== undefined)));
check("every kind that gives eggs lays the item egg", ITEM.egg !== undefined);

/* ---------- the pure helpers of care.js ---------- */
check("between low", between([1, 3], 0) === 1);
check("between high", between([1, 3], 0.999) === 3);
check("timeBetween", timeBetween([180, 300], 0.5) === 240);
check("nameOf own name", nameOf({name: "Dolly", def: {name: "Sheep"}}) === "Dolly");
check("nameOf kind", nameOf({def: {name: "Sheep"}}) === "Sheep");

/* ---------- a recoloured part keeps its skin (animals.js recolour: the dog's carried item) ---------- */
{
  const mesh = {geometry: new THREE.BoxGeometry(0.14, 0.14, 0.14)}, m = {kind: "dog", variant: {look: "brown"}, def: KINDS.dog, model: {parts: {carry: {children: [mesh]}}}};
  recolour(m, "carry", [0.14, 0.14, 0.14], "#c04030");
  check("a recoloured part has the skin attribute", !!mesh.geometry.getAttribute("skin"));
  check("a recoloured part is the shared cached geometry", mesh.geometry.userData.shared === true);
  const again = {geometry: new THREE.BoxGeometry(0.14, 0.14, 0.14)};
  recolour({...m, model: {parts: {carry: {children: [again]}}}}, "carry", [0.14, 0.14, 0.14], "#c04030");
  check("the same colour gives the same geometry", again.geometry === mesh.geometry);
}

console.log(failed ? `${failed} failed` : "farm: ok");
process.exit(failed ? 1 : 0);
