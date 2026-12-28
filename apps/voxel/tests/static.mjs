// The Moon's static electricity without a browser: the rules (staticrules.js) and the runtime against a fake game (staticfx.js: sparks off metal blocks and a
// ship's hull, the charged suit, the hum, nothing when sheltered, nothing off the Moon).
// Run: node tests/static.mjs     Exit code 1 when a check fails.
import {BASE_CHARGE, SPARK_RATE, SUIT_FROM, SUIT_RATE, HUM_FROM, BOLT_SPECKS, chargeOf, sparkCount, suitRate, isMetal, boltPoints} from "../src/game/space/staticrules.js";
import {StaticFx} from "../src/game/space/staticfx.js";
import {registerStaticSfx} from "../src/game/space/staticsounds.js";
import {blocks, ID} from "../src/game/blocks.js";

let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };

/* ---------- rules ---------- */
check("charge: a little in plain daylight, full in the worst storm", chargeOf(0) === BASE_CHARGE && chargeOf(1) === 1 && chargeOf(0.5) > chargeOf(0.2));
check("sparkCount: scales with charge and time", sparkCount(1, 1) === SPARK_RATE && sparkCount(0.5, 2) === SPARK_RATE && sparkCount(0, 5) === 0);
check("suitRate: none until SUIT_FROM, SUIT_RATE at the top, rising between", suitRate(SUIT_FROM) === 0 && suitRate(0) === 0 && suitRate(1) === SUIT_RATE && suitRate(0.65) > suitRate(0.5));
check("isMetal: the block's own sound decides", isMetal(blocks[ID.ship_kit]) && isMetal(blocks[ID.forge]) && !isMetal(blocks[ID.regolith]) && !isMetal(blocks[ID.glass]) && !isMetal(undefined));
{
  const pts = boltPoints([1, 2, 3], [0, 1, 0], 0.8, 5, Math.random);
  check("boltPoints: starts at the origin, ends about a length away, jitter small", pts.length === 5 && pts[0].every((c, i) => c === [1, 2, 3][i]) && Math.abs(pts[4][1] - 2.8) < 0.15 && pts.every(p => Math.abs(p[0] - 1) < 0.15));
  check("boltPoints: the doc example (no jitter at 0.5)", JSON.stringify(boltPoints([0, 0, 0], [0, 1, 0], 1, 3, () => 0.5)) === JSON.stringify([[0, 0, 0], [0, 0.5, 0], [0, 1, 0]]));
  check("BOLT_SPECKS is a sensible range", BOLT_SPECKS[0] >= 2 && BOLT_SPECKS[1] > BOLT_SPECKS[0]);
}

/* ---------- runtime ---------- */
{
  const added = [], heard = [];
  const metal = ID.forge, rock = ID.regolith;
  // a world of regolith with a 5 by 5 plate of forge blocks lying in the open at height 10 (x and z from 1 to 5)
  const inPlate = (x, y, z) => y === 10 && x >= 1 && x <= 5 && z >= 1 && z <= 5;
  const world = {getBlock: (x, y, z) => inPlate(x, y, z) ? metal : y < 10 ? rock : 0};
  const hullShell = Int32Array.from([0, 0, 0, ID.ship_kit, 1, 0, 0, ID.regolith]); // one metal cell and one not
  const ship = {kind: "spaceship", pos: [0, 10, 0], shellCells: () => hullShell, toWorld: l => [l[0] + 20, l[1] + 10, l[2]], dirToWorld: d => d};
  const dust = {on: true, level: 0};
  const g = {
    world, player: {body: {x: 3, y: 10, z: 3}, eye: [3, 11.6, 3]},
    space: {dust, radiation: {exposure: 1}, ship: null},
    assemblies: {list: []},
    fx: {sprites: {add: s => added.push(s)}},
    sound: (name, x, y, z, o) => heard.push(name),
  };
  const fx = new StaticFx(g);
  for (let i = 0; i < 4000; i++) fx.update(0.016);
  const calm = fx.sparks;
  check("a metal block near the player sparks, even with no storm", calm > 0, `${calm} sparks in 64 s`);
  check("the sparks are blue bolts of a few specks, short-lived", added.length >= calm * BOLT_SPECKS[0] && added.every(s => s.rgb[2] > s.rgb[0] && s.life < 0.5 && s.size < 0.1));
  check("each spark ticks, quietly", heard.filter(n => n === "moon_spark").length > 0);
  check("a bolt starts on an open face of the plate (the first speck is on the plate's surface, not inside rock)", (() => { const firsts = added.filter((s, i) => i % 1 === 0); return firsts.some(s => s.p[1] > 10 && s.p[1] <= 11.1 && s.p[0] > 0.4 && s.p[0] < 6.6 && s.p[2] > 0.4 && s.p[2] < 6.6); })());
  // storm: more sparks, the suit sparks, the hum plays
  added.length = 0; heard.length = 0; dust.level = 1; fx.sparks = 0;
  for (let i = 0; i < 4000; i++) fx.update(0.016);
  check("a storm makes more sparks", fx.sparks > calm * 2, `${fx.sparks} vs ${calm}`);
  check("a storm sparks the suit round the eye", added.some(s => Math.hypot(s.p[0] - 3, s.p[1] - 11.6, s.p[2] - 3) < 1.2 && s.size < 0.06));
  check("a storm hums the metal", heard.includes("moon_static_hum") && HUM_FROM < 1);
  // a ship
  g.assemblies.list.push(ship); added.length = 0; fx.sparks = 0; dust.level = 0;
  world.getBlock = () => rock; // no world metal now: only the ship can spark
  for (let i = 0; i < 6000; i++) fx.update(0.016);
  check("a ship's metal hull sparks, its other cells do not", fx.sparks > 0 && added.every(s => s.p[0] > 19 && s.p[0] < 22), `${fx.sparks} sparks`);
  // shelter and off the Moon
  g.space.radiation.exposure = 0; added.length = 0; fx.sparks = 0; g.assemblies.list.length = 0; world.getBlock = (x, y, z) => inPlate(x, y, z) ? metal : 0;
  for (let i = 0; i < 2000; i++) fx.update(0.016);
  check("under a roof: nothing", fx.sparks === 0 && added.length === 0);
  g.space.radiation.exposure = 1; dust.on = false;
  for (let i = 0; i < 2000; i++) fx.update(0.016);
  check("off the Moon: nothing", fx.sparks === 0 && added.length === 0);
  fx.reset(); check("reset forgets", fx.sparks === 0 && fx.last === null);
}
{
  const names = [];
  registerStaticSfx((name, run, wet) => { names.push(name); check("sfx: a function and a small wet share", typeof run === "function" && typeof wet === "number"); }, {noise() {}, tone() {}});
  check("sfx: moon_spark and moon_static_hum", names.join() === "moon_spark,moon_static_hum");
}

console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
