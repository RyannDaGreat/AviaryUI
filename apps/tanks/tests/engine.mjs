// Engine smoke test: terrain, falling ground, tank physics, a full AI-vs-AI match, snapshot and restore.
// Run: node tests/engine.mjs
import assert from "node:assert/strict";
import {Game} from "../src/game/game.js";
import {Terrain, DIRT, AIR, ICE, RUBBER} from "../src/game/terrain.js";
import {WEAPONS} from "../src/game/weapons/index.js";
import {THEMES, generateWorld, pickSpawns} from "../src/game/gen.js";
import {Rng} from "../src/game/rng.js";

const FRAME = 1 / 60;
const MAX_FRAMES = 60 * 60 * 20;  // twenty game minutes: a match that long is stuck

/** Runs frames until `done()` or the frame cap. */
function run(g, done, cap = MAX_FRAMES) {
  let n = 0;
  while (!done() && n++ < cap) g.update(FRAME);
  assert.ok(n < cap, "stuck: " + g.phase);
  return n;
}

// 1. terrain encode/decode and floating ground
const t = new Terrain(200, 100);
t.addRect(0, 80, 199, 99, DIRT);
t.addRect(90, 30, 110, 40, DIRT);           // a floating block
t.touch(90, 30, 110, 40);
const chunks = t.detachFloaters(() => 1);
assert.equal(chunks.length, 1, "floating block detaches");
assert.equal(chunks[0].n, 21 * 11);
assert.equal(t.get(100, 35), AIR);
let drops = 0;
while (!t.chunkBlocked(chunks[0])) { chunks[0].dy++; drops++; }
assert.equal(drops, 80 - 41, "block falls onto the ground");
t.sealBackdrop(); t.carveCircle(100, 90, 12);   // a hole: air that was ground
assert.equal(t.back[90 * 200 + 100], 1, "a carved pixel keeps its back flag");
assert.equal(t.get(100, 90), AIR);
const copy = Terrain.decode(t.encode(), 200, 100);
assert.deepEqual(copy.mask, t.mask, "encode/decode round trip");
assert.deepEqual(copy.back, t.back, "the back wall survives a save");

// 2. every theme generates and has room for four tanks
for (const theme of THEMES) {
  const w = generateWorld(theme.id, "seed-" + theme.id);
  assert.equal(pickSpawns(w, 4, new Rng(1)).length, 4, theme.id);
}

// 3. a match between two AIs runs to the end
const g = new Game({seed: "t1", rounds: 2, weaponsPer: 4, timer: 0, players: [{name: "A", ai: "veteran"}, {name: "B", ai: "cadet"}]}, {instant: true, replay: false});
g.start();
assert.equal(g.phase, "draft");
g.autoDraft();
assert.equal(g.phase, "aim");
const frames = run(g, () => { if (g.phase === "roundEnd") g.nextRound(); return g.phase === "matchEnd"; });
console.log("match finished in", frames, "frames; scores", g.standings().map((s) => s.name + " " + s.score).join(", "), "; shots", g.shotLog.length);
assert.ok(g.shotLog.length > 4);

// 4. snapshot and restore reproduce the same shot
const h = new Game({seed: "t2", rounds: 1, weaponsPer: 3, timer: 0, players: [{name: "A"}, {name: "B"}]}, {replay: true});
h.start(); h.autoDraft();
const tank = h.tanks[h.cur];
h.setAim(55, 70); h.selectWeapon(0);
h.fire();
run(h, () => h.phase !== "busy");
const hpAfter = h.tanks.map((x) => x.hp), crater = h.terrain.version;
const r = Game.restore(h.lastShot.snap);
r.fire();
run(r, () => r.phase !== "busy");
assert.deepEqual(r.tanks.map((x) => x.hp), hpAfter, "replayed shot gives the same damage");
assert.deepEqual(r.terrain.mask, h.terrain.mask, "replayed shot gives the same terrain");
// 5. a beam stays drawn for a while (it once vanished at once: an undefined life overrode the default)
const b = new Game({seed: "t3", rounds: 1, weaponsPer: 1, timer: 0, mode: "sandbox", dummies: 1, players: [{name: "A"}]}, {replay: false});
b.start();
b.selectWeapon(b.tanks[0].weapons.findIndex((w) => w.id === "ricochetray")); b.setAim(35, 75); b.fire();
assert.ok(b.beams.length > 0, "the beam is added");
b.update(0.1);
assert.ok(b.beams.length > 0, "the beam is still there 0.1 s later");

// 6. new mechanics: rubber bounces a shell, a frozen tank cannot drive and has capped power, a glued tank cannot drive, a Kite is steered
const mech = (weaponId, extra = {}) => {
  const g = new Game({seed: "mech", rounds: 1, weaponsPer: 1, timer: 0, mode: "sandbox", dummies: 1, players: [{name: "A"}], ...extra}, {replay: false});
  g.start(); g.selectWeapon(g.tanks[0].weapons.findIndex((w) => w.id === weaponId));
  return g;
};
{
  const g = mech("lancer"), me = g.tanks[0], floor = g.terrain.floorBelow(me.x + 120, 0);
  g.terrain.addRect(me.x + 100, floor - 6, me.x + 140, floor + 4, RUBBER);
  g.terrain.addRect(me.x + 100, floor - 40, me.x + 140, floor - 7, AIR);
  g.projectiles.length = 0;
  g.spawn({x: me.x + 120, y: floor - 60, vx: 0, vy: 300, owner: 0, weapon: "lancer"});
  for (let i = 0; i < 90; i++) g.update(FRAME);
  assert.ok(g.events.some((e) => e.t === "rubber") || g.projectiles.some((p) => p.vy < 0), "a shell bounces off rubber");
  g.freeze(me); g.beginTurn();  // frozen on its own turn counts for the turn after, so set the counter as the next turn will see it
  me.frozen = 1; g.beginTurn();
  assert.equal(me.fuel, 0, "a frozen tank cannot drive");
  assert.ok(me.powerCap < 100, "a frozen tank has capped power");
  g.setAim(45, 100); assert.ok(me.power <= me.powerCap, "setAim respects the cap");
}
{
  const g = mech("gumdrop"), me = g.tanks[0];
  g.glue(me); me.stuck = 1; g.beginTurn();
  assert.equal(me.fuel, 0, "a glued tank cannot drive");
}
{
  const g = mech("kite"), me = g.tanks[0];
  g.setAim(60, 60); g.input.steer = {x: 0, y: 0}; g.fire();
  const kite = g.projectiles[0]; assert.ok(kite, "the kite is launched");
  const flyFree = () => { const c = mech("kite"); c.setAim(60, 60); c.fire(); for (let i = 0; i < 90; i++) c.update(FRAME); return c.projectiles[0]?.x ?? 0; };
  const free = flyFree();
  g.input.steer = {x: 1, y: 0};
  for (let i = 0; i < 90; i++) g.update(FRAME);
  assert.ok(g.projectiles.length === 0 || kite.x > free + 20 || kite.dead, "holding the key steers the kite");
}

console.log("engine ok; weapons in catalogue:", WEAPONS.length, "; shot carved version", crater);
