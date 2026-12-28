// Weapon test: fires each weapon in a sandbox from three aims and checks that it behaves.
// Run: node tests/weapons.mjs            (all weapons)
//      node tests/weapons.mjs rollers    (one group, case-insensitive)
//      node tests/weapons.mjs mole,wheelie  (listed ids)
import assert from "node:assert/strict";
import {Game} from "../src/game/game.js";
import {WEAPONS, GROUPS} from "../src/game/weapons/index.js";
import {AIR} from "../src/game/terrain.js";

const FRAME = 1 / 60;
const MAX_SECONDS = 45;           // no shot may keep the turn open longer than this
const SHOT_MIN_ARSENAL = 50;      // the catalogue should hold at least this many weapons (the brief asks for 50+)
const AIMS = [{angle: 50, power: 70}, {angle: 80, power: 42}, {angle: 12, power: 100}, {angle: 135, power: 60}];
const GOOD_ICON = /^mdi:[a-z0-9-]+$/;
const GOOD_GROUPS = new Set(GROUPS.map((g) => g.id));

const arg = process.argv[2];
const chosen = !arg ? WEAPONS : WEAPONS.filter((w) => arg.toLowerCase().split(",").includes(w.id) || w.group.toLowerCase() === arg.toLowerCase());
if (!chosen.length) throw new Error("no weapons match " + arg);

/** Hash of the terrain mask, to compare two runs. */
const hash = (g) => { let h = 0; for (let i = 0; i < g.terrain.mask.length; i += 7) h = (Math.imul(h, 31) + g.terrain.mask[i]) | 0; return h; };

/** Fires one weapon once; returns what happened. */
function shoot(weaponId, aim) {
  const g = new Game({mode: "sandbox", seed: "wtest", theme: "hills", dummies: 2, players: [{name: "T"}]}, {replay: false});
  g.start();
  const me = g.tanks[0], index = me.weapons.findIndex((w) => w.id === weaponId);
  g.placeTank(me, 300, 0); g.placeTank(g.tanks[1], 800, 0); g.placeTank(g.tanks[2], 1000, 0);
  g.events.length = 0;
  const before = g.terrain.mask.slice(), hp = g.tanks.map((t) => t.hp), pos = {x: me.x, y: me.y};
  g.selectWeapon(index); g.setAim(aim.angle, aim.power);
  assert.ok(g.fire(), weaponId + ": fire() refused");
  let seconds = 0;
  while (g.phase === "busy" && seconds < MAX_SECONDS) { g.update(FRAME); seconds += FRAME; }
  assert.ok(g.phase !== "busy", weaponId + ": the turn never ended (" + MAX_SECONDS + " s): " + JSON.stringify({p: g.projectiles.length, f: g.flames.length, gr: g.grains.length, z: g.zones.length, t: g.timers.length}));
  let changed = 0;
  for (let i = 0; i < before.length; i++) if (before[i] !== g.terrain.mask[i]) changed++;
  for (const t of g.tanks) assert.ok(Number.isFinite(t.x) && Number.isFinite(t.y) && Number.isFinite(t.hp), weaponId + ": a tank has a bad number");
  const events = {};
  for (const e of g.events) events[e.t] = (events[e.t] ?? 0) + 1;
  const dmg = g.tanks.reduce((s, t, i) => s + (hp[i] - t.hp), 0);
  return {changed, dmg, events, seconds, moved: Math.hypot(me.x - pos.x, me.y - pos.y), shield: me.shield, hash: hash(g), alive: g.tanks.map((t) => t.alive)};
}

const rows = [];
for (const w of chosen) {
  assert.ok(GOOD_ICON.test(w.icon), w.id + ": icon must look like mdi:name");
  assert.ok(GOOD_GROUPS.has(w.group), w.id + ": unknown group");
  assert.ok(w.desc && w.desc.length <= 80 && !/[A-Z]{4,}/.test(w.desc), w.id + ": desc must be short plain text");
  assert.ok(["ballistic", "beam", "self", "none"].includes(w.ai.kind), w.id + ": ai.kind");
  let effect = false, worst = 0;
  for (const aim of AIMS) {
    const a = shoot(w.id, aim), b = shoot(w.id, aim);
    assert.equal(a.hash, b.hash, w.id + ": two identical shots gave different terrain (is something random outside g.rng?)");
    assert.deepEqual(a.events, b.events, w.id + ": two identical shots gave different events");
    if (a.changed || a.dmg || a.moved > 1 || a.shield || Object.keys(a.events).some((k) => !["fire", "turn", "land"].includes(k))) effect = true;
    worst = Math.max(worst, a.seconds);
    if (aim === AIMS[0]) rows.push({id: w.id, group: w.group, changed: a.changed, dmg: Math.round(a.dmg), s: +a.seconds.toFixed(1), events: Object.keys(a.events).filter((k) => !["fire", "turn"].includes(k)).join(",")});
  }
  assert.ok(effect, w.id + ": firing it from four aims changed nothing at all");
}
console.table(rows);
console.log("weapons tested:", chosen.length, "of", WEAPONS.length, "(a full catalogue should have at least " + SHOT_MIN_ARSENAL + ")");
if (!arg) assert.ok(WEAPONS.length >= SHOT_MIN_ARSENAL, "the catalogue has fewer than " + SHOT_MIN_ARSENAL + " weapons");
