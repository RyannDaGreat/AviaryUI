// Unit checks of the test facility (src/game/testlab). Usage: node apps/voxel/tests/testlab.mjs   (no browser needed)
// Covers the pure helpers (arcs, bridge trace, wall cells, lines, voice) and that the plan is deterministic and complete. Exit code 1 on the first failure.
import assert from "node:assert/strict";
import {ballistic, inBox, mirrorFacingEW, wallCells, exitCell, traceBridge, facilityZones} from "../src/game/testlab/geometry.js";
import {pickLine, captionSeconds, CHAMBER_LINES, GENERAL_LINES, NOTES} from "../src/game/testlab/lines.js";
import {voiceOf, syllablesOf} from "../src/game/testlab/overseer.js";
import {planLab} from "../src/game/testlab/plan.js";
import {ID} from "../src/game/blocks.js";
import {TIER_Y, DEEP_TIER} from "../src/game/testlab/constants.js";
import {padArrow, arrowAzimuth, throwAzimuth, padAzimuth} from "../src/game/testlab/padmarks.js";

const EPS = 1e-9;

// ballistic: reaches the landing at the flight time, peaks at the apex
{
  const {vel, time} = ballistic([0, 0, 0], [10, 0, 0], 4);
  assert.equal(time.toFixed(2), "1.03");
  assert.deepEqual(vel.map(v => +v.toFixed(1)), [9.7, 15.5, 0]);
  const g = 30, y = vel[1] * time - 0.5 * g * time * time;
  assert.ok(Math.abs(y) < EPS, "lands at the launch height");
  assert.ok(Math.abs(vel[1] * vel[1] / (2 * g) - 4) < EPS, "peaks at the apex");
  assert.throws(() => ballistic([0, 5, 0], [1, 0, 0], 4), /apex/);
}
assert.equal(inBox({x0: 0, y0: 0, z0: 0, x1: 2, y1: 2, z1: 2}, [2.9, 1, 0.1]), true);
assert.equal(inBox({x0: 0, y0: 0, z0: 0, x1: 2, y1: 2, z1: 2}, [3.1, 1, 0.1]), false);
assert.deepEqual([2, 1, 0, 7].map(mirrorFacingEW), [6, 7, 0, 1]);

// wall cells and portal exit mapping
const A = {c: [10, 6, 4.5], n: [-1, 0, 0], r: [0, 0, 1]}, B = {c: [0, 6, 8.5], n: [1, 0, 0], r: [0, 0, -1]}; // 1 by 2 Portal Gun portals
assert.deepEqual(wallCells(A).cells, [[10, 5, 4], [10, 6, 4]]);
assert.equal(wallCells(A).y0, 5);
assert.equal(wallCells({c: [1, 1, 1], n: [0, 1, 0], r: [1, 0, 0]}), null);
assert.equal(exitCell(A, B, [10, 5, 4]).join(), "0,5,8");

// bridge: a straight run, a run stopped by a wall, a run through a portal pair
{
  assert.equal(traceBridge({at: [0, 5, 0], dir: [1, 0], width: 3, free: x => x < 4}).length, 9);
  assert.equal(traceBridge({at: [0, 5, 0], dir: [1, 0], width: 3, free: () => false}).length, 0);
  // a 3-wide strip walking east into a wall at x = 10 that carries portal A (faces west), linked to B (faces east, at x = 0 z = 8)
  const wall = new Set(); for (let y = 0; y < 12; y++) for (let z = -6; z < 20; z++) wall.add(`10,${y},${z}`);
  const free = (x, y, z) => !wall.has(`${x},${y},${z}`) && !(x >= 0 && x < 1 && z >= 6 && z < 11 && y < 12 && false);
  const cells = traceBridge({at: [5, 5, 4], dir: [1, 0], width: 3, free, portals: [A, B]});
  const xs = cells.map(c => c[0]);
  assert.ok(xs.includes(9), "reaches the wall");
  assert.ok(cells.some(c => c[2] > 6 && c[0] <= 2), "comes out of the exit portal heading east at z about 8: " + JSON.stringify(cells.filter(c => c[0] <= 4)));
}

// lines and voice
assert.equal(pickLine(["a", "b", "c"], 4), "b");
assert.equal(captionSeconds("one two three four five", 0.4, 2), 2);
assert.equal(captionSeconds("a b c d e f g h i j k l", 0.4, 2).toFixed(1), "4.8");
assert.equal(voiceOf("gate").sound, voiceOf("Gate").sound);
assert.ok(voiceOf("gate").pitch >= 0.85);
assert.deepEqual(syllablesOf("I am SADOS.").map(v => v.sound).slice(2), ["sados_say", "sados_dos"], "the steward's name is said Say Dos");
assert.equal(syllablesOf("one two three").length, 3);
assert.deepEqual(facilityZones({rooms: [{x0: 0, y0: 10, z0: 0, x1: 4, y1: 16, z1: 4}], lifts: []}, 2, 6)[0], {kind: "room", x0: -2, y0: 4, z0: -2, x1: 6, y1: 18, z1: 6});
for (const [k, c] of Object.entries(CHAMBER_LINES)) for (const f of ["name", "enter", "win", "fail", "wander", "idle"]) assert.ok(c[f] && (typeof c[f] === "string" || c[f].length), `lines of chamber ${k} lack ${f}`);
assert.ok(Object.keys(CHAMBER_LINES).length === 24, "24 chambers have lines (nine upstairs, six in the Old Annex, nine in the co-op wing)");
assert.ok(NOTES.length >= 8 && Object.keys(GENERAL_LINES).length > 0);

// plan: deterministic, every chamber has a need that its devices can meet, and the entrance shaft joins the hall
{
  const a = planLab({seed: 1}, {ox: 0, oz: 0, L: 60, coop: false}), b = planLab({seed: 1}, {ox: 0, oz: 0, L: 60, coop: false});
  assert.equal(JSON.stringify(a.lab.ops), JSON.stringify(b.lab.ops), "plan is deterministic");
  const lab = a.lab;
  assert.equal(lab.chambers.length, 15);
  assert.ok(lab.lifts.length >= 5 && lab.notes.length >= 12 && lab.buttons.length >= 15);
  const deep = lab.lifts.find(l => l.name === "deep");
  assert.ok(deep && deep.yTopFloor === TIER_Y[2] && deep.yBotFloor === TIER_Y[DEEP_TIER] && deep.speed > 0, "the Deep Lift joins tier 3 and the Old Annex");
  assert.equal(lab.rooms.filter(r => r.kind === "end").length, 1, "one end room");
  assert.equal(lab.rooms.find(r => r.kind === "end").tier, TIER_Y.length - 1, "the end room is on the last tier");
  for (let t = 1; t < TIER_Y.length; t++) assert.ok(lab.lifts.some(l => l.yBotFloor === TIER_Y[t]), `a lift reaches tier ${t + 1}`);
  const placed = [], recorder = {inside: () => true, hits: () => true, set: () => {}, fill: () => {}, get: () => 0, groundAt: () => 60, mb: key => placed.push(key)};
  a.parts[2].draw(recorder);
  assert.ok(placed.includes("door_vault"), "the vault door of the ruin");
  assert.ok(lab.ops.some(o => o.key === "lab_case"), "the case that holds the emitter");
  assert.ok(ID.lab_panel_white !== undefined && ID.lab_panel_dark !== undefined);
  // inside the facility: the hall, a pit, the entrance lift shaft and the ruin count; open ground beside the ruin and a cave under the footprint do not
  const inside = p => lab.zones.some(z => inBox(z, p)), hall = lab.rooms.find(r => r.kind === "hall"), ch1 = lab.rooms.find(r => r.kind === "chamber" && r.n === 1);
  assert.ok(inside([hall.x0 + 2, hall.y0, hall.z0 + 2]), "the hall is inside");
  assert.ok(inside([ch1.x0 + 5, ch1.y0 - 3, ch1.z0 + 5]), "a pit of chamber 1 is inside");
  assert.ok(inside([0.5, 50, 0.5]), "the entrance shaft is inside");
  assert.ok(inside([0.5, 61, 0.5]), "the ruin is inside");
  assert.ok(!inside([40, 61, -40]), "open ground away from the ruin is outside");
  assert.ok(!inside([40, 0.5 * (TIER_Y[2] + TIER_Y[3]), 0]), "a cave between the annex and the Old Annex is outside");
}
// entrances and the co-op wing
{
  const gen = {seed: 1, surfaceY: () => 60};
  const corn = planLab(gen, {ox: 0, oz: 0, L: 60, entry: "cornfield"}), rain = planLab(gen, {ox: 0, oz: 0, L: 60, entry: "rainforest"});
  assert.equal(corn.lab.entrance, "cornfield"); assert.equal(rain.lab.entrance, "rainforest");
  assert.ok(corn.parts.length === 3 && rain.parts.length === 4, "cornfield: field, under, door; rainforest: ground, under, ruin, forest");
  const intake = rain.lab.rooms.find(r => r.kind === "intake");
  assert.ok(intake && rain.lab.trap, "the rainforest has an intake room and a weed mat");
  assert.ok(rain.lab.ops.some(o => o.key === "water_8" && o.y1 === TIER_Y[0] - 1), "the intake pool's water reaches the floor surface");
  assert.ok(rain.lab.trap.y === 60 && rain.lab.trap.x0 >= intake.x0 && rain.lab.trap.x1 <= intake.x1, "the weed mat is over the intake room");
  assert.ok(rain.view.x < rain.lab.ox && Math.abs(rain.view.x - rain.lab.trap.x0) < 8, "the rainforest arrival looks at the weed mat");
  const coop = planLab(gen, {ox: 0, oz: 0, L: 60});
  assert.ok(coop.lab.coop && coop.lab.chambers.length === 24, "the co-op wing adds chambers 16 to 24 where the ground covers it");
  assert.deepEqual(coop.lab.chambers.filter(c => c.n >= 16).map(c => c.players), [1, 1, 1, 2, 2, 2, 2, 3, 3]);
  assert.ok(coop.lab.doors.length >= 7 && coop.lab.rooms.filter(r => r.kind === "link").length === 6, "doors and the six links to the tiers");
  assert.ok(coop.lab.ops.every(o => [o.x0, o.y0, o.z0, o.x1, o.y1, o.z1].every(Number.isInteger)), "every block write is on whole cells");
  assert.equal(coop.lab.cases.length, 6, "a gun case per player in each lobby: 1 + 2 + 3");
  assert.ok(!planLab({seed: 1, surfaceY: () => 40}, {ox: 0, oz: 0, L: 60}).lab.coop, "no wing where the ground is too low to cover it");
  for (const ch of coop.lab.chambers) assert.ok(ch.need.buttons?.length || ch.need.lamp, `chamber ${ch.n} has a rule`);
  for (const d of coop.lab.doors) assert.ok(d.buttons.every(id => coop.lab.buttons.some(b => b.id === id)), `door of chamber ${d.chamber} listens to real buttons`);
}
// launch pads: the arrow of every placed pad (annex and co-op wing, and pads facing every way) points along its real throw
{
  const angleGap = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  const pads = planLab({seed: 1, surfaceY: () => 60}, {ox: 0, oz: 0, L: 60}).lab.pads;
  for (const ch of [4, 12, 15, 22]) assert.ok(pads.some(p => p.chamber === ch), `chamber ${ch} has a pad`);
  assert.equal(pads.filter(p => p.chamber === 12).length, 2);
  const ring = Array.from({length: 24}, (_, i) => { const a = i * Math.PI / 12; return {x: 3, y: 10, z: 5, target: [3.5 - 9 * Math.sin(a), 10, 5.5 - 9 * Math.cos(a)], apex: 14}; });
  for (const p of [...pads, ...ring]) {
    assert.ok(angleGap(arrowAzimuth(padArrow(p)), throwAzimuth(p)) < EPS, `the arrow of the pad at ${p.x},${p.z} points along its throw`);
    assert.ok(angleGap(padAzimuth(p), throwAzimuth(p)) < EPS, "padAzimuth is the bearing of the throw");
  }
  assert.ok(Math.abs(padAzimuth({x: 0, z: 0, target: [0.5, 0, -5.5]})) < EPS, "north is yaw 0");
  assert.ok(Math.abs(padAzimuth({x: 0, z: 0, target: [-4.5, 0, 0.5]}) - Math.PI / 2) < EPS, "west is yaw pi/2");
  console.log(`testlab: ${pads.length} pads, every arrow points along its throw`);
}
console.log("testlab: ok");
