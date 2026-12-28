// Moon dust without a browser: the storm schedule (dustrules.js), kick-ups, the dirt on the visor and hand, the sky glow (sky.js dustSky), the HUD snapshot
// and the runtime against a fake game (dust.js: kick-ups into the sprite pool, haze, the lock wiping the visor).
// Run: node tests/dust.mjs     Exit code 1 when a check fails.
import {stormTarget, easeStorm, fogLeft, kickGrains, landGrains, stepDirt, handTint, stormText, STORM_SLOT, STORM_BAND, STORM_EASE, WEAR_RATE, BURST_MAX, HAZE_FOG_PULL} from "../src/game/space/dustrules.js";
import {airlessSky, dustSky} from "../src/game/space/sky.js";
import {skyState} from "../src/game/render.js";
import {Dust} from "../src/game/space/dust.js";
import {registerDustSfx} from "../src/game/space/dustsounds.js";

let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };

/* ---------- the storm ---------- */
const slots = Array.from({length: 64}, (_, k) => k * STORM_SLOT);
const dawn = slots.map(t => stormTarget(0, t));
check("storm: needs the terminator (none at noon or midnight, whatever the slot)", slots.every(t => stormTarget(0.25, t) === 0 && stormTarget(0.75, t) === 0));
check("storm: about half the slots are stormy at dawn", dawn.filter(v => v > 0).length > 16 && dawn.filter(v => v > 0).length < 48, `${dawn.filter(v => v > 0).length} of 64`);
check("storm: strengths stay in 0..1 and the stormy ones are at least 0.45", dawn.every(v => v >= 0 && v <= 1) && dawn.filter(v => v > 0).every(v => v >= 0.45 - 1e-9));
check("storm: dawn and dusk are alike", slots.every(t => Math.abs(stormTarget(0, t) - stormTarget(0.5, t)) < 1e-9));
check("storm: the same for every caller (pure)", stormTarget(0.01, 123456) === stormTarget(0.01, 123456));
check("storm: fades out away from the terminator", (() => { const t = slots[dawn.findIndex(v => v > 0.9)] ?? slots[dawn.findIndex(v => v > 0)]; return stormTarget(0.0, t) > stormTarget(0.03, t) && stormTarget(0.03, t) > stormTarget(0.06, t) && stormTarget(0.1, t) === 0; })());
check("storm: the band is as documented (gone by sin 0.3, which is about 0.048 of a day)", STORM_BAND[1] === 0.3 && stormTarget(Math.asin(STORM_BAND[1]) / (2 * Math.PI) + 1e-6, slots[dawn.findIndex(v => v > 0)]) === 0);
check("easeStorm: arrives in STORM_EASE seconds, never overshoots", easeStorm(0, 1, STORM_EASE) === 1 && easeStorm(0.95, 1, 3) === 1 && easeStorm(0.5, 0, 100) === 0 && easeStorm(0.3, 0.3, 1) === 0.3);
check("fogLeft: 1 with no storm, the rest is what the pull leaves", fogLeft(0) === 1 && Math.abs(fogLeft(1) - (1 - HAZE_FOG_PULL)) < 1e-12);

/* ---------- kick-ups and the visor ---------- */
check("kickGrains: none when slow, grows with speed", kickGrains(0.5, 1) === 0 && kickGrains(4, 1) > kickGrains(2, 1));
check("landGrains: none for a hop, many for a fall, capped", landGrains(1) === 0 && landGrains(6) > landGrains(3) && landGrains(1e6) === BURST_MAX);
check("dirt: kicks and storms add, 0..1", stepDirt(0, {grains: 20, storm: 0, sheltered: false}, 0.1) > 0 && stepDirt(0, {grains: 0, storm: 1, sheltered: false}, 1) > 0 && stepDirt(0.99, {grains: 999, storm: 1, sheltered: false}, 9) === 1);
check("dirt: the lock wipes it, no grains count there", Math.abs(stepDirt(0.5, {grains: 50, storm: 1, sheltered: true}, 2) - (0.5 - 2 * WEAR_RATE)) < 1e-12 && stepDirt(0.05, {grains: 0, storm: 0, sheltered: true}, 9) === 0);
check("handTint: clean is white, dirty is dark and warm", handTint(0).every(v => v === 1) && handTint(1).every(v => v < 0.4) && handTint(1)[0] > handTint(1)[2]);
check("stormText: nothing, haze, storm", stormText(0) === "" && stormText(0.3) === "Dust haze" && stormText(0.9).startsWith("Dust storm"));

/* ---------- the sky ---------- */
{
  const low = airlessSky(skyState(0), [0, 0.03, 1]), night = airlessSky(skyState(0), [0, -0.6, 1]);
  check("dustSky: no storm gives the same sky object", dustSky(low, 0) === low);
  const hazy = dustSky(low, 1);
  check("dustSky: a low sun lights the horizon warm, and the glow is red before blue", hazy.horizon.x > 0.05 && hazy.horizon.x > hazy.horizon.z, `${hazy.horizon.x.toFixed(3)} ${hazy.horizon.z.toFixed(3)}`);
  check("dustSky: a storm in the night sky lights nothing (no sun to catch)", dustSky(night, 1).horizon.length() === 0);
  check("dustSky: the sun's light is dimmed, the input is not changed", hazy.lightColor.x < low.lightColor.x && low.horizon.x === 0);
}

/* ---------- the runtime against a fake game ---------- */
{
  const added = [], heard = [];
  const body = {x: 0, y: 10, z: 0, vx: 0, vy: 0, vz: 0, onGround: true};
  const g = {
    backdrop: false, timeOfDay: 0, loading: false,
    world: {terrain: {cube: {atmosphere: null}, gravityScale: 0.3}, topY: () => 9},
    player: {body, landedVy: 0},
    space: {inSpace: false, clock: 0, radiation: {exposure: 1}, ship: null},
    fx: {sprites: {add: s => added.push(s)}, tint: () => 1},
    sound: (name, x, y, z, o) => heard.push([name, o]),
  };
  const dust = new Dust(g);
  check("Dust.on: the Moon on foot", dust.on === true);
  g.world.terrain = {cube: {atmosphere: {}}}; check("Dust.on: not on a world with air", dust.on === false); g.world.terrain = {cube: {atmosphere: null}, gravityScale: 0.3};
  g.space.inSpace = true; check("Dust.on: not in space", dust.on === false); g.space.inSpace = false;
  g.timeOfDay = 0.25; dust.update(0.1);
  check("noon, standing still: nothing thrown, no storm", added.length === 0 && dust.level === 0);
  body.vx = 4; dust.update(1);
  check("walking throws grains that fall in the Moon's gravity", added.length >= 3 && added.every(s => Math.abs(s.grav - 22 * 0.3) < 1e-9 && s.v[1] > 0 && s.drag === undefined), `${added.length} grains`);
  check("walking dirties the visor a little", dust.dirt > 0 && dust.dirt < 0.1, dust.dirt.toFixed(4));
  added.length = 0; body.vx = 0; body.onGround = false; body.vy = 5; dust.wasGround = true; dust.update(0.05);
  check("a jump throws a burst", added.length === 8, `${added.length}`);
  added.length = 0; body.onGround = true; body.vy = 0; g.player.landedVy = -6; dust.update(0.05);
  check("a landing throws a burst bigger with the fall", added.length === landGrains(6) && added.length > 8, `${added.length}`);
  g.player.landedVy = 0;
  // a storm: force it
  added.length = 0; const before = dust.dirt;
  dust.command(); for (let i = 0; i < 400; i++) dust.update(0.05);
  check("a forced storm builds to the top", Math.abs(dust.level - 1) < 1e-9, dust.level.toFixed(3));
  check("haze motes float up and drift (no fall), and crackles play", added.some(s => s.size > 1 && s.grav === undefined && s.v[1] > 0) && heard.some(([n]) => n === "moon_dust_crackle"), `${added.length} sprites, ${heard.length} sounds`);
  check("the storm dirties the visor", dust.dirt > before + 0.1, dust.dirt.toFixed(3));
  check("hud: the dirt, the storm and a line", (() => { const h = dust.hud(); return h.visor === dust.dirt && h.storm === dust.level && h.text.startsWith("Dust storm"); })());
  // the lock
  g.space.radiation.exposure = 0; for (let i = 0; i < 400; i++) dust.update(0.05);
  check("in shelter the visor wipes clean, and no motes appear", dust.dirt === 0);
  const n = added.length; dust.update(0.05);
  check("in shelter nothing is thrown", added.length === n);
  check("command: off gives the clock back, a bad number throws", (() => { dust.command("off"); let threw = false; try { dust.command("x"); } catch { threw = true; } return dust.forced === null && threw; })());
  g.world.terrain = {}; dust.update(0.1);
  check("leaving the Moon resets everything", dust.level === 0 && dust.dirt === 0 && dust.hud() === null);
  let threw = false; try { dust.command(); } catch { threw = true; }
  check("command: off the Moon says so", threw);
}

/* ---------- the sound is registered ---------- */
{
  const names = [];
  registerDustSfx((name, run, wet) => { names.push(name); check("sfx: a function and a small wet share", typeof run === "function" && typeof wet === "number"); }, {noise() {}, grains() {}});
  check("sfx: moon_dust_crackle", names.join() === "moon_dust_crackle");
}

console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
