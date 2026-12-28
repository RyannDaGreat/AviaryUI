// Every code path that writes `.visible` on a named part of a gnome model, run on real built gnome models (no browser): the astronaut suit
// (space/crew/look.js dress), the trade gear and poses (occupations/gear.js + poses.js), the camp and meal gear (alive/life.js). An undefined part
// here is the owner's "GameHiddenError: Cannot set properties of undefined (setting 'visible')" (hiddenerr295).
// Run: node apps/voxel/tests/model_parts295.mjs   Exit code 1 when a check fails.
import * as THREE from "three";
import {Mobs} from "../src/game/mobs.js";
import {installMobShading} from "../src/game/shaders/mob.js";
import {OCCUPATIONS, GOODS} from "../src/game/occupations/table.js";
import {ensureGear} from "../src/game/occupations/gear.js";
import {poseOf, applyPose} from "../src/game/occupations/poses.js";
import {ROLES as STAFF_ROLES} from "../src/game/leisure/staff.js";
import {TIERS} from "../src/game/space/crew/wealth.js";
import {dress, undress, rig, carry, NO_HAT} from "../src/game/space/crew/look.js";

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0});

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };

const GNOMES = 60; // seeds: hats, hair, outfits and builds all vary with the seed
const ACTS = [null, "write", "plant", "water", "bake", "hammer", "cast", "mine", "crank", "hand", "pick", "put", "tidy", "mop", "repair", "polish", "stir", "eat"];
const world = {minY: -64, seed: "penguin", terrain: {}, column: () => null, raycast: () => null, topY: () => 0, getBlock: () => 0, getLight: () => ({sky: 15, block: 0})};
const hooks = {sound: () => {}, drop: () => {}, particles: {add: () => {}, burst: () => {}}, shoot: () => {}, hurtPlayer: () => {}, say: () => {}};
const mobs = new Mobs(new THREE.Scene(), world, hooks);
const gnome = i => mobs.spawn("gnome", i * 3, 0, 0, {home: [i * 3, 0], spawnKey: `parts295:${i}`});
const set = (m, P) => (name, rx = 0, ry = 0, rz = 0) => { if (!P[name]) throw new Error(`no part "${name}"`); P[name].rotation.set(rx, ry, rz); };
/** Runs fn and returns the error message, or "" */
const failure = fn => { try { fn(); return ""; } catch (e) { return e.message; } };

const people = Array.from({length: GNOMES}, (_, i) => gnome(i));
const partsOf = people.map(m => Object.keys(m.model.parts).filter(k => !k.startsWith("g_")).sort().join());
check("gnome models were built", people.every(m => m.model.parts.head && m.model.parts.body), `${new Set(partsOf).size} distinct part sets in ${GNOMES}`);

/* ---------- the astronaut suit: every rank on every look ---------- */
const astronaut = i => mobs.spawn("gnome", i * 3, 0, 5, {home: [i * 3, 5], spawnKey: `parts295:astro${i}`, hat: NO_HAT}); // as space/crew/visit.js spawns one
check("an astronaut gnome is spawned bare headed", Array.from({length: GNOMES}, (_, i) => astronaut(i)).every(m => m.appearance.look.hat === "none"));
for (const tier of TIERS) {
  const errors = new Set(people.map((m, i) => failure(() => { const model = astronaut(500 + i).model; dress(model, tier); carry(model, "flag"); undress(model); })));
  errors.delete("");
  check(`astronaut suit "${tier.title}" fits every gnome look`, errors.size === 0, [...errors].join(" | "));
}
check("a plain gnome rigs to carry a thing", people.every(m => !failure(() => { rig(m.model); carry(m.model, "crate"); })));

/* ---------- trade gear: every trade, every act, every carried good ---------- */
const gearSets = [
  ...Object.entries(OCCUPATIONS).map(([id, o]) => [`trade ${id}`, o.tools ?? [], o.good ? [o.good] : []]),
  ...Object.entries(STAFF_ROLES).map(([id, r]) => [`rec hall ${id}`, r.tool ? [r.tool] : [], r.goods ?? []]),
];
for (const [name, tools, carries] of gearSets) {
  const errors = new Set(people.map((m, i) => failure(() => {
    const P = gnome(1000 + i).model.parts, names = ensureGear({parts: P}, tools, carries);
    for (const act of ACTS) for (const carryGood of [null, ...Object.keys(GOODS)]) applyPose(P, poseOf(act, 1.3, 6, {carry: carryGood}), names, set(null, P), 2);
  })));
  errors.delete("");
  check(`${name}: gear and every pose on every gnome look`, errors.size === 0, [...errors].join(" | "));
}

/* ---------- camp and meal gear (alive/life.js asks for these three goods) ---------- */
{
  const errors = new Set(people.map((m, i) => failure(() => {
    const P = gnome(2000 + i).model.parts, names = ensureGear({parts: P}, [], ["stew", "bread", "fish"]);
    for (const act of ["put", "eat", "stir"]) for (const carryGood of [null, "stew", "bread", "fish"]) applyPose(P, poseOf(act, 1, 3, {carry: carryGood}), names, set(null, P), 1);
  })));
  errors.delete("");
  check("camp and meal gear and poses on every gnome look", errors.size === 0, [...errors].join(" | "));
}

process.exit(failed ? 1 : 0);
