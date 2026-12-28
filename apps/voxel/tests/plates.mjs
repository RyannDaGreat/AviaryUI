// Soldier armour (src/game/front/plates.js): the examples of its docstrings, and a soldier that wears a plate through a stream of hits.
// Run: node tests/plates.mjs     Exit code 1 on a failure.
import {ARMOR, armorOf, absorb, plateOf, armourHurt} from "../src/game/front/plates.js";
import {ENEMY_LOADOUTS} from "../src/game/front/loadouts.js";

let failed = 0;
const eq = (a, b, label) => { if (JSON.stringify(a) !== JSON.stringify(b)) { failed++; console.log("FAIL", label, JSON.stringify(a), "!=", JSON.stringify(b)); } else console.log("ok  ", label); };

eq(armorOf({role: "heavy", health: 70, look: {big: true}}), "plated", "a heavy is plated");
eq(armorOf({role: "line", health: 26, look: {}}), "vest", "a sturdy line soldier wears a vest");
eq(armorOf({role: "line", health: 16, look: {}}), "none", "a plain trooper is in cloth");
eq(armorOf({role: "scout", health: 30, look: {}}), "none", "a scout goes light");
eq(armorOf({role: "line", health: 16, look: {}, armor: "vest"}), "vest", "a row's own armour wins");
eq(armorOf({role: "heavy", health: 190, weight: 0, look: {big: true}}), "vest", "a boss gets a vest only");
eq(absorb(10, 4, 0.5, false), {damage: 2, plate: 6, broke: false}, "a body hit goes into the plate");
eq(absorb(10, 4, 0.5, true), {damage: 4, plate: 10, broke: false}, "a headshot goes past it");
eq(absorb(3, 4, 0.5, false), {damage: 2.5, plate: 0, broke: true}, "the hit that breaks it carries the rest through");
eq(absorb(0, 4, 0.5, false), {damage: 4, plate: 0, broke: false}, "no plate, flesh");
eq(plateOf("vest", 20), 6, "a vest soaks 30% of his health");

const rows = ENEMY_LOADOUTS.map(r => [r.id, armorOf(r)]);
console.log(rows.map(([id, a]) => `${id}:${a}`).join(" "));
eq(rows.some(([, a]) => a === "plated") && rows.some(([, a]) => a === "vest") && rows.some(([, a]) => a === "none"), true, "the roster has all three kinds");

// A plated soldier: body hits wear the plate, which breaks and leaves flesh; a headshot never touches it.
const calls = [];
const mobs = {hooks: {sound: (...a) => calls.push(["sound", a[0]]), particles: {burst: () => calls.push(["burst"])}}};
const soldier = () => ({body: {x: 0, y: 0, z: 0, h: 1.8}, bst: {plate: plateOf("plated", 70)}, hitHead: false});
let m = soldier(), taken = 0, hits = 0;
while (m.bst.plate > 0) { taken += armourHurt(m, 5, "plated", mobs); hits++; }
eq(hits, 7, "35 points of plate break on the 7th 5-point body hit");
near: { const flesh = 7 * 5 * ARMOR.plated.body; eq(Math.abs(taken - flesh) < 1e-9, true, `those hits reached his health at ${ARMOR.plated.body} (${taken.toFixed(1)})`); }
eq(armourHurt(m, 5, "plated", mobs), 5, "after the break a body hit is whole");
m = soldier(); m.hitHead = true;
eq([armourHurt(m, 5, "plated", mobs), m.bst.plate], [5, 35], "a headshot does full damage and leaves the plate");
eq(calls.some(([k, n]) => k === "sound" && n === "impact_metal") && calls.some(([k]) => k === "burst"), true, "the break rings and sparks");

console.log(failed ? `${failed} failed` : "plates: ok");
process.exit(failed ? 1 : 0);
