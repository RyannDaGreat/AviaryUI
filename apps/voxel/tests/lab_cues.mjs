// Every device event of the test facility and the portals is a cue (testlab/cues.js, portalgun/cues.js). This test calls EVERY cue with a fake game and checks
// that each one asked for at least one sound, that the sound exists in the library, and that it is placed (x, y, z given) where it has a place. It then
// runs the real bridge and lift code against a fake world and checks the sounds of a whole bridge (build out, end cap, hum, retract) and a whole lift trip
// (chime, departure, motor, wind, joints, arrival) are requested. Prints the list of cue -> sound, and the pure helpers' doctests.
// Usage: node apps/voxel/tests/lab_cues.mjs [sound listing file to write]   (exit code 1 when a check fails)
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import * as THREE from "three";
import {SFX, loadSfxLibrary} from "../src/game/audio.js";
import {LAB_CUES} from "../src/game/testlab/cues.js";
import {PORTAL_CUES, ringOf} from "../src/game/portalgun/cues.js";
import {LabJuice, capHeight, easeOutBack} from "../src/game/testlab/juice.js";
import {Bridges, stepReach} from "../src/game/testlab/bridges.js";
import {Lift, cruise, motorAt, windAt} from "../src/game/testlab/lifts.js";
import {ringPoints} from "../src/game/effects/cues.js";
import {colourOf} from "../src/game/portals.js";
import {HYBRIDS} from "../src/game/sfx/arms.js";
import {ID} from "../src/game/blocks.js";

const {SFX_GROUPS} = await loadSfxLibrary();
let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };

/** A fake game: records every sound asked for, counts particles, kicks. */
function fakeGame() {
  const g = {sounds: [], particles: {added: 0, add() { this.added++; }, burst(p, rgb, n) { this.added += n; }}, kicks: [], listener: {x: 0, y: 0, z: 0}};
  g.sound = (name, x, y, z, o = {}) => g.sounds.push({name, x, y, z, o});
  g.kickFov = d => g.kicks.push(d);
  g.testlab = {juice: new LabJuice(new THREE.Scene())};
  return g;
}

const P = {c: [10, 5, 4.5], n: [-1, 0, 0], u: [0, 1, 0], r: [0, 0, 1], w: 1, h: 2};
const CELLS = [[3, 5, 3], [3, 6, 3], [3, 7, 3]];
const AT = [4.5, 5.2, 7.5];
/** Options each cue needs (the shapes the runtime passes). */
const OPTIONS = {
  button_down: {kind: "floor", cell: [4, 5, 7], id: "c1b0"}, button_up: {kind: "floor", cell: [4, 5, 7], id: "c1b0"},
  bridge_on: {dir: [1, 0]}, bridge_end: {dir: [1, 0]}, bridge_hum: {volume: 0.7},
  lift_run: {pitch: 1, volume: 0.8}, lift_wind: {volume: 0.5},
  gate_open: {cells: CELLS}, door_open: {cells: CELLS}, door_close: {cells: CELLS},
  chamber_solved: {eye: [4, 6.6, 7]}, cube_land: {strength: 0.8},
  portal_open: {P, rgb: [1, 0.2, 0.08]}, portal_close: {P, rgb: [1, 0.2, 0.08]}, portal_fizzle: {rgb: [0.12, 0.5, 1]},
  portal_enter: {P, rgb: [0.12, 0.5, 1]}, portal_exit: {P, rgb: [1, 0.2, 0.08]},
};
/** Cues that have no place by design: they are for the listener (the fanfare of a solved chamber). */
const UNPLACED = new Set(["chamber_solved"]);

const rows = [];
const tables = [["lab", LAB_CUES], ["portal", PORTAL_CUES]];
for (const [label, table] of tables) {
  for (const [name, run] of Object.entries(table)) {
    for (const variant of name.startsWith("button_") ? ["floor", "cube", "coop"] : [null]) {
      const g = fakeGame(), o = {...(OPTIONS[name] ?? {}), ...(variant ? {kind: variant} : {})};
      run(g, AT, o);
      const names = [...new Set(g.sounds.map(s => s.name))], missing = names.filter(n => !SFX[n]);
      const placed = g.sounds.every(s => s.x !== undefined);
      const tag = variant ? `${name}[${variant}]` : name;
      rows.push({tag, names, particles: g.particles.added, kicks: g.kicks});
      check(`${label} cue ${tag} requests a sound that exists`, names.length > 0 && missing.length === 0, `${names.join(",")}${missing.length ? " MISSING " + missing.join(",") : ""}`);
      check(`${label} cue ${tag} places its sound in the world`, UNPLACED.has(name) || placed);
    }
  }
}
{ // a far portal (no frame) only sounds; a cue with no `at` plays at the listener
  const g = fakeGame(); PORTAL_CUES.portal_open(g, null, {P: null, rgb: [1, 0, 0]});
  check("portal_open with no frame (a far portal) sounds and adds no particles", g.sounds.length === 1 && g.sounds[0].x === undefined && g.particles.added === 0);
}

// every cue is used by the runtime (no dead cue) and every runtime call names a cue that exists
const GAME = path.join(path.dirname(fileURLToPath(import.meta.url)), "../src/game");
const sources = [];
(function walk(dir) { for (const e of fs.readdirSync(dir, {withFileTypes: true})) { const p = path.join(dir, e.name); if (e.isDirectory()) walk(p); else if (p.endsWith(".js")) sources.push([p, fs.readFileSync(p, "utf8")]); } })(GAME);
const used = new Map();
for (const [file, text] of sources) {
  if (file.endsWith("/cues.js")) continue; // the tables and their docs name the cues; only calls from the runtime count
  for (const m of text.matchAll(/\b(labCue|portalCue)\(\s*[\w.]+,\s*([^,]+),/g)) for (const q of m[2].matchAll(/"(\w+)"/g)) used.set(q[1], [...(used.get(q[1]) ?? []), `${m[1]} in ${path.relative(GAME, file)}`]);
}
for (const [, table] of tables) for (const name of Object.keys(table)) check(`cue ${name} is called by the runtime`, used.has(name), (used.get(name) ?? []).join("; "));
for (const name of used.keys()) check(`the runtime's cue ${name} exists`, name in LAB_CUES || name in PORTAL_CUES);

// the hybrids and the library: every new device sound is registered, and every sound a cue plays belongs to a group
const lab = new Set([...(SFX_GROUPS.lab ?? []), ...(SFX_GROUPS.portalgun ?? [])]);
for (const r of rows) for (const n of r.names) check(`${n} is in a lab or portal group of the library`, lab.has(n) || SFX_GROUPS.weapon?.includes(n) || SFX_GROUPS.gate?.includes(n), "");
for (const name of Object.keys(HYBRIDS).filter(n => n.startsWith("lab_") || n === "pgun_enter" || n === "pgun_exit")) check(`hybrid ${name} sits over a registered sound`, !!SFX[name]);

// pure helpers
check("capHeight: a press sinks to 1/16 and rests", capHeight(true, 1).h === 1 / 16 && capHeight(true, 1).done && capHeight(true, 0).h === 3 / 16);
check("capHeight: a release springs back past 3/16 then settles", (() => { const peak = Math.max(...Array.from({length: 40}, (_, i) => capHeight(false, i * 0.005).h)); return peak > 3 / 16 && capHeight(false, 1).h === 3 / 16; })());
check("easeOutBack runs 0 to 1", easeOutBack(0) === 0 && easeOutBack(1) === 1);
check("stepReach grows, shrinks, and stops at the target", stepReach(0, 48, 0.1, 90, 220) === 9 && stepReach(47, 48, 0.1, 90, 220) === 48 && stepReach(30, 0, 0.1, 90, 220) === 8 && stepReach(3, 0, 0.1, 90, 220) === 0);
check("the motor is low and soft at the ends and fuller at cruise", motorAt(0).pitch < motorAt(0.5).pitch && motorAt(0).volume < motorAt(0.5).volume && cruise(0.5) === 1 && cruise(1) === 0);
check("the wind follows speed squared", windAt(11, 0.5) === 1 && windAt(5.5, 0.5) === 0.25);
check("ringPoints makes n points on the ellipse", ringPoints([0, 0, 0], [1, 0, 0], [0, 1, 0], 2, 1, 4).map(p => p.map(v => Math.round(v))).join("|") === "2,0,0|0,1,0|-2,0,0|0,-1,0");
check("ringOf has the opening's size plus a margin", ringOf(P).b === 1.15 && ringOf(P).a === 0.65);
check("colourOf: a gate is blue, a slot has its colour", colourOf({gate: true}, 0).join() === "0.3,0.8,1" && colourOf({}, 1).join() === "0.12,0.5,1");

// a whole bridge: built out, capped, humming, retracted (the real Bridges against a fake world)
{
  const g = fakeGame(), world = new Map();
  g.world = {getBlock: (x, y, z) => world.get(`${x},${y},${z}`) ?? 0, setBlock: (x, y, z, id) => id ? world.set(`${x},${y},${z}`, id) : world.delete(`${x},${y},${z}`)};
  g.portals = {list: [null, null]}; g.player = {body: {x: 5, y: 5, z: 0}};
  const b = new Bridges(g, [{id: "e1", x: 0, y: 5, z: 0, dir: [1, 0], chamber: 1, need: {}}]);
  b.update(() => false); // the site wakes with the emitter off
  b.update(() => true);
  const sizes = [];
  for (let i = 0; i < 100; i++) { b.step(0.05); sizes.push(b.emitters[0].cells.size); }
  const names = g.sounds.map(s => s.name), count = n => names.filter(x => x === n).length;
  check("a bridge grows cell by cell (not all at once)", sizes[0] > 0 && sizes[0] < sizes.at(-1) && sizes.every((v, i) => i === 0 || v >= sizes[i - 1]), `first ${sizes[0]} last ${sizes.at(-1)}`);
  check("a bridge is built to its full length", sizes.at(-1) === 48 * 3, String(sizes.at(-1)));
  check("building out asks for the charge-up once and the end cap once", count("lab_bridge_on") === 1 && count("lab_bridge_end") === 1, `on ${count("lab_bridge_on")} end ${count("lab_bridge_end")}`);
  check("a bridge hums while the visitor is near it", count("lab_bridge_hum") >= 1, String(count("lab_bridge_hum")));
  check("a bridge throws sparks (deck, head, shimmer)", g.particles.added > 100, String(g.particles.added));
  b.update(() => false);
  for (let i = 0; i < 100; i++) b.step(0.05);
  check("switching off asks for the retract once and leaves no cells", g.sounds.filter(s => s.name === "lab_bridge_off").length === 1 && b.emitters[0].cells.size === 0 && world.size === 0, `cells ${b.emitters[0].cells.size} blocks ${world.size}`);
  check("a bridge that is already on when the site wakes is built without a sound", (() => { const h = fakeGame(); h.world = g.world; h.portals = g.portals; h.player = g.player; const c = new Bridges(h, [{id: "e2", x: 0, y: 5, z: 0, dir: [1, 0], chamber: 1, need: {always: true}}]); c.update(() => true); c.step(0.01); return h.sounds.filter(s => s.name !== "lab_bridge_hum").length === 0 && c.emitters[0].cells.size === 144; })());
  void ID;
}

// a whole lift trip: the sounds the owner did not hear (the real Lift against a fake assembly)
{
  const g = fakeGame();
  const asm = {pos: [10, 49, 20], vel: [0, 0, 0], setPose(p) { this.pos = [...p]; }, setMotion({vel}) { this.vel = vel; }};
  g.assemblies = {createAssembly: () => asm, remove() {}};
  g.player = {body: {x: 11.5, y: 50.1, z: 21.5}};
  const lift = new Lift(g, {name: "a", x: 11, z: 21, half: 1, yTopFloor: 50, yBotFloor: 20, cells: 3});
  const trips = [];
  for (let t = 0; t < 40; t += 0.05) {
    const trip = lift.update(0.05);
    if (trip) trips.push(trip);
    asm.pos[1] += asm.vel[1] * 0.05; g.player.body.y = asm.pos[1] + 1.1; // the visitor rides
  }
  const names = g.sounds.map(s => s.name), count = n => names.filter(x => x === n).length;
  check("a lift trip starts down once", trips.join() === "down", trips.join());
  for (const [n, min] of [["lab_lift_chime", 1], ["lab_lift_depart", 1], ["lab_lift_run", 2], ["lab_lift_wind", 2], ["lab_lift_joint", 2], ["lab_lift_arrive", 1]]) check(`a lift trip requests ${n}`, count(n) >= min, `${count(n)} times`);
  check("the lift's sounds come from the car (positioned)", g.sounds.every(s => s.x !== undefined));
  check("the motor's pitch rises then falls over the trip", (() => { const runs = g.sounds.filter(s => s.name === "lab_lift_run").map(s => s.o.pitch); return runs.length >= 3 && Math.max(...runs) > runs[0] && Math.max(...runs) > runs.at(-1); })());
}

// the listing: cue -> sounds, and the sound table of the devices
console.log("\ncue -> sounds (particles added, fov kicks)");
for (const r of rows) console.log(`  ${r.tag.padEnd(22)} ${r.names.join(", ").padEnd(44)} ${String(r.particles).padStart(3)} particles${r.kicks.length ? `, fov +${r.kicks.join("+")}` : ""}`);
const out = process.argv[2];
if (out) {
  const group = n => ["lab", "portalgun", "gate"].find(k => SFX_GROUPS[k]?.includes(n)) ?? "other";
  const lines = ["sound\tgroup\tlayered with recordings\tplayed by cues"];
  const names = [...new Set([...(SFX_GROUPS.lab ?? []), ...(SFX_GROUPS.portalgun ?? []), ...(SFX_GROUPS.gate ?? [])])].sort();
  for (const n of names) lines.push([n, group(n), HYBRIDS[n] ? "yes" : "no", rows.filter(r => r.names.includes(n)).map(r => r.tag).join(" ") || "(not a cue: " + (n.startsWith("sados") ? "SADOS's voice" : "played directly") + ")"].join("\t"));
  fs.writeFileSync(out, lines.join("\n") + "\n");
  console.log(`wrote ${out} (${names.length} sounds)`);
}
console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
