// The directional lights (flashlights/): beam maths (cone, falloff, range), the tank state machines (burn, feed, charge, dim), the runtime on a fake game
// (toggle, refill, auto feed, daylight charge, Magma Lantern heat and water), recipes, the shader text, ids and saves.
// Run (from apps/voxel): node tests/flashlights.mjs     Exit code 1 when a check fails.
import assert from "node:assert/strict";
import "../src/game/summon/register.js";
import {items, ITEM, recipes} from "../src/game/items.js";
import {Inventory} from "../src/game/inventory.js";
import {LIGHTS, LIGHT_KEYS, coneOf, focusSteps} from "../src/game/flashlights/table.js";
import {
  solidAngle, effectiveAngle, peakIntensity, spotRange, coneTerm, windowTerm, spotIrradiance, beamReach, easeToward, rad, smoothstep, EMIN, SPOT_SOFT, SPOT_ROLL, SPOT_SLACK,
} from "../src/game/flashlights/beam.js";
import {burnTank, chargeTank, dimOf, feedChoice, eatItem, autoFeedChoice, sunShare, AUTO_FEED_AT} from "../src/game/flashlights/fuel.js";
import {Flashlights, makeSpot, lightColor, flickerOf} from "../src/game/flashlights/index.js";
import {LIGHTING_GLSL, SPOT_SLOTS} from "../src/game/shaders/lighting.js";
import {resolveShortcut} from "../src/game/shortcuts.js";
import {LIGHT_RECIPES} from "../src/game/flashlights/items.js";

let count = 0;
const test = (name, fn) => { fn(); count++; console.log("ok  ", name); };
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} vs ${b}`);

// ---- beam maths
test("solid angle: whole sphere 4 pi, hemisphere 2 pi, narrower is smaller", () => {
  near(solidAngle(180), 4 * Math.PI); near(solidAngle(90), 2 * Math.PI); assert.ok(solidAngle(10) < solidAngle(20));
});
test("the same power is brighter in a narrower cone and reaches farther", () => {
  const wide = peakIntensity(1, 18, 46), tight = peakIntensity(1, 3, 9);
  assert.ok(tight > wide * 10); assert.ok(spotRange(tight) > spotRange(wide) * 2);
});
test("range is the distance where the light falls to EMIN", () => {
  for (const I of [5, 64, 300]) { const R = spotRange(I); near(I / (R * R + SPOT_SOFT * SPOT_SOFT), EMIN, 1e-9); }
  assert.equal(spotRange(0), 0);
});
const cone = (inner, outer) => [Math.cos(rad(outer)), Math.cos(rad(inner))];
test("cone term: 1 on the axis, 0 outside the outer angle, half way across the soft edge, never negative", () => {
  const [co, ci] = cone(6, 14);
  assert.equal(coneTerm(1, co, ci), 1); assert.equal(coneTerm(Math.cos(rad(20)), co, ci), 0);
  { const e = coneTerm(Math.cos(rad(10)), co, ci); assert.ok(e > 0.4 && e < 0.9, String(e)); }
  for (let a = 0; a <= 180; a += 3) assert.ok(coneTerm(Math.cos(rad(a)), co, ci) >= 0);
});
test("cone term is monotone: farther off axis is never brighter", () => {
  const [co, ci] = cone(5, 14); let last = 2;
  for (let a = 0; a <= 30; a += 0.5) { const v = coneTerm(Math.cos(rad(a)), co, ci); assert.ok(v <= last + 1e-12); last = v; }
});
test("window ends the light exactly at the range", () => { assert.equal(windowTerm(0, 50), 1); assert.equal(windowTerm(50, 50), 0); assert.equal(windowTerm(80, 50), 0); });
const spot = {pos: [0, 0, 0], dir: [0, 0, -1], range: 80, cosOuter: Math.cos(rad(14)), cosInner: Math.cos(rad(6)), intensity: 64, hit: 1e6, normalWeight: 0.9};
test("falloff: light falls with distance along the axis, and is 0 at and past the range", () => {
  let last = Infinity;
  for (const d of [2, 5, 10, 20, 40, 70]) { const e = spotIrradiance(spot, [0, 0, -d], [0, 0, 1]); assert.ok(e < last, `d=${d}`); last = e; }
  assert.equal(spotIrradiance(spot, [0, 0, -80], [0, 0, 1]), 0); assert.equal(spotIrradiance(spot, [0, 0, -120], [0, 0, 1]), 0);
});
test("a point inside the cone is lit, outside is dark, behind the lamp is dark", () => {
  assert.ok(spotIrradiance(spot, [0, 0, -10], [0, 0, 1]) > 0.3);
  assert.equal(spotIrradiance(spot, [10, 0, -10], [-1, 0, 0]), 0); // 45 degrees off the axis
  assert.equal(spotIrradiance(spot, [0, 0, 10], [0, 0, -1]), 0);
});
test("a surface facing away from the lamp gets (almost) nothing; one facing it gets the full light", () => {
  const front = spotIrradiance(spot, [0, 0, -10], [0, 0, 1]), back = spotIrradiance(spot, [0, 0, -10], [0, 0, -1]);
  assert.ok(back < front * 0.15, `${back} vs ${front}`);
});
test("the soft shoulder never lets the light pass 1 / SPOT_ROLL", () => {
  const hot = {...spot, intensity: 1e6}; assert.ok(spotIrradiance(hot, [0, 0, -3], [0, 0, 1]) < 1 / SPOT_ROLL + 1e-9);
});
test("a wall stops the beam: lit up to the hit, dark a little behind it", () => {
  const w = {...spot, hit: 20};
  assert.ok(spotIrradiance(w, [0, 0, -19], [0, 0, 1]) > 0); near(spotIrradiance(w, [0, 0, -20 - SPOT_SLACK - 1], [0, 0, 1]), 0);
});
test("beamReach: first solid hit, a clear way is the full range, see-through things are stepped past", () => {
  assert.equal(beamReach(() => ({t: 12}), () => false, [0, 0, 0], [0, 0, -1], 60), 12);
  assert.equal(beamReach(() => null, () => false, [0, 0, 0], [0, 0, -1], 60), 60);
  let n = 0; const r = beamReach(() => (n++ ? {t: 30} : {t: 4}), h => h.t === 4, [0, 0, 0], [0, 0, -1], 60);
  assert.ok(r > 33 && r < 35, String(r));
  assert.ok(beamReach(() => ({t: 1, id: 1}), () => true, [0, 0, 0], [0, 0, -1], 500) <= 500); // a fence of see-through blocks cannot loop for ever
});
test("easeToward approaches without overshooting and takes the target when there is no value yet", () => {
  assert.equal(easeToward(NaN, 7, 0.1, 10), 7); const v = easeToward(0, 10, 0.1, 10); assert.ok(v > 0 && v < 10); near(easeToward(5, 5, 1, 10), 5);
});
test("smoothstep matches GLSL at the edges and the middle", () => { assert.equal(smoothstep(0, 1, -1), 0); assert.equal(smoothstep(0, 1, 2), 1); near(smoothstep(0, 1, 0.5), 0.5); });

// ---- the table: every stat reasoned, ranges follow from power and cone
test("table: every light has the fields the runtime reads, and an item", () => {
  for (const k of LIGHT_KEYS) {
    const d = LIGHTS[k];
    assert.ok(["beam", "aura"].includes(d.mode) && ["hand", "hotbar"].includes(d.carry), k);
    assert.ok(d.power > 0 && d.color.length === 3 && d.level > 0, k);
    assert.ok(d.focus || d.cone, k);
    for (const [inner, outer] of d.focus ?? [d.cone]) assert.ok(outer > inner - 1e-9 && outer <= 180 && inner >= 0, k);
    assert.ok(d.obtain && d.pro && d.con && d.technique, `${k} has its guide text`);
    assert.ok(ITEM[k] > 0 && items[ITEM[k]].light === k, k);
  }
});
test("table: the kinds differ as designed (one hotbar lamp, a strong spot, a focus light, an aura, a no-fuel light)", () => {
  assert.deepEqual(LIGHT_KEYS.filter(k => LIGHTS[k].carry === "hotbar"), ["mushroom_lamp"]);
  assert.ok(LIGHT_KEYS.filter(k => LIGHTS[k].mode === "aura").length >= 2);
  assert.ok(focusSteps(LIGHTS.prism_spotlight) === 3 && focusSteps(LIGHTS.miner_flashlight) === 1);
  assert.ok(!LIGHTS.magma_lantern.tank && !LIGHTS.magma_lantern.feed && LIGHTS.sun_lens.charge);
  const range = k => { const [a, b] = coneOf(LIGHTS[k], 1); return spotRange(peakIntensity(LIGHTS[k].power, a, b)); };
  assert.ok(range("sun_lens") > range("miner_flashlight") && range("miner_flashlight") > range("mushroom_lamp"), "sun lens > flashlight > aura");
});
test("table: the Prism Spotlight's focus steps run from wide and short to tight and long", () => {
  const R = [0, 1, 2].map(i => { const [a, b] = coneOf(LIGHTS.prism_spotlight, i); return spotRange(peakIntensity(LIGHTS.prism_spotlight.power, a, b)); });
  assert.ok(R[0] < R[1] && R[1] < R[2], R.join(" "));
});

// ---- tank state machines
test("burn: down by burn * dt, never below 0, no tank no burn", () => {
  assert.equal(burnTank(100, {burn: 1.6}, 10), 84); assert.equal(burnTank(3, {burn: 1}, 10), 0); assert.equal(burnTank(5, {}, 10), 5);
});
test("charge: by sun and time, capped at the full tank, nothing at night, not for a fed light", () => {
  const lens = LIGHTS.sun_lens;
  assert.equal(chargeTank(100, lens, 1, 10), 120); assert.equal(chargeTank(100, lens, 0, 10), 100); assert.equal(chargeTank(lens.tank - 1, lens, 1, 10), lens.tank);
  assert.equal(chargeTank(100, LIGHTS.miner_flashlight, 1, 10), 100);
});
test("sun share: noon open sky 1, cave 0, night 0", () => { assert.equal(sunShare(1, 15), 1); assert.equal(sunShare(1, 0), 0); assert.equal(sunShare(0, 15), 0); });
test("dim: full above the threshold, fading to 0 at empty", () => {
  const d = LIGHTS.miner_flashlight; assert.equal(dimOf(d.tank, d), 1); assert.equal(dimOf(0, d), 0);
  const mid = dimOf(d.tank * d.dimBelow / 2, d); near(mid, 0.5); assert.equal(dimOf(0, LIGHTS.magma_lantern), 1);
});
test("feed: the first item the pack has, small first; eating adds its seconds up to the full tank", () => {
  const m = LIGHTS.mushroom_lamp, have = new Set(["glowcap", "moon_spore"]);
  assert.equal(feedChoice(m, k => have.has(k) ? 3 : 0), "moon_spore"); assert.equal(feedChoice(m, () => 0), null);
  assert.equal(eatItem(5, m, "glowcap"), 95); assert.equal(eatItem(m.tank - 1, m, "glowcap"), m.tank);
});
test("auto feed: a Mushroom Lamp eats when low, a Miner's Flashlight never feeds itself", () => {
  assert.ok(autoFeedChoice(AUTO_FEED_AT, LIGHTS.mushroom_lamp, () => 4)); assert.equal(autoFeedChoice(AUTO_FEED_AT + 1, LIGHTS.mushroom_lamp, () => 4), null);
  assert.equal(autoFeedChoice(0, LIGHTS.miner_flashlight, () => 4), null); assert.equal(autoFeedChoice(0, LIGHTS.mushroom_lamp, () => 0), null);
});
test("a Mushroom Lamp lasts as long as the mushrooms do: the tank never ends while it can eat", () => {
  const m = LIGHTS.mushroom_lamp; let tank = m.tank, pack = 5, eaten = 0;
  for (let s = 0; s < 1000; s++) { const eat = autoFeedChoice(tank, m, () => pack); if (eat && pack > 0) { pack--; eaten++; tank = eatItem(tank, m, eat); } tank = burnTank(tank, m, 1); if (pack > 0) assert.ok(tank > 0, `dark at ${s}`); }
  assert.equal(pack, 0); assert.ok(eaten === 5 && tank === 0, `${eaten} ${tank}`); // out of mushrooms it dims and goes dark
});
test("colour drift and gutter", () => {
  const m = LIGHTS.mushroom_lamp, a = lightColor(m, 0), b = lightColor(m, 1 / (2 * m.drift));
  assert.deepEqual(a, m.color); b.forEach((v, i) => near(v, m.colorB[i], 1e-9)); assert.deepEqual(lightColor(LIGHTS.miner_flashlight, 5), LIGHTS.miner_flashlight.color);
  assert.equal(flickerOf({}, 1, 3), 1); for (let t = 0; t < 5; t += 0.1) { const f = flickerOf({flicker: 0.12}, 0.2, t); assert.ok(f > 0 && f <= 1); }
});
test("makeSpot: dim lowers intensity and range; the aura cone is 1 everywhere", () => {
  const args = {focus: 0, t: 0, pos: [0, 0, 0], dir: [0, 0, -1], hit: 1e6}, full = makeSpot(LIGHTS.miner_flashlight, {...args, dim: 1}), dimmed = makeSpot(LIGHTS.miner_flashlight, {...args, dim: 0.3});
  assert.ok(dimmed.intensity < full.intensity * 0.35 && dimmed.range < full.range);
  const aura = makeSpot(LIGHTS.magma_lantern, {...args, dim: 1});
  for (const c of [1, 0, -1]) assert.equal(coneTerm(c, aura.cosOuter, aura.cosInner), 1);
});

// ---- the runtime on a fake game
function fakeGame({mode = "survival", water = false, day = 0.25} = {}) {
  const hurt = [], said = [], ignited = [], sounds = [];
  const g = {
    inventory: new Inventory(), player: {mode, dead: false, inWater: water, yaw: 0, pitch: 0, eye: [0, 10, 0], dir: [0, 0, -1], body: {x: 0, y: 9, z: 0}},
    input: {pressed: new Set(), wasPressed(a) { return this.pressed.has(a); }}, openCrate: null, timeOfDay: day,
    world: {getLight: () => ({sky: 15}), raycast: () => null}, weather: {fires: {ignite: (x, y, z) => { ignited.push([x, y, z]); return false; }}},
    say: m => said.push(m), sound: n => sounds.push(n), hurtPlayer: (...a) => { hurt.push(a); return true; },
  };
  g.hurt = hurt; g.said = said; g.ignited = ignited; g.sounds = sounds; g.fl = new Flashlights(g);
  return g;
}
const give = (g, key, n = 1, dur) => g.inventory.add(ITEM[key], n, dur);
const holdFirst = g => { g.inventory.selected = 0; };

test("runtime: a Miner's Flashlight switches on, burns, lights a spot, and is dark when put away", () => {
  const g = fakeGame(); give(g, "miner_flashlight", 1, 100); holdFirst(g);
  g.fl.toggle(); g.fl.update(1);
  assert.equal(g.fl.spots().length, 1); assert.equal(g.inventory.slots[0].dur, 99); assert.ok(g.fl.level() > 0);
  g.inventory.selected = 3; g.fl.update(1); assert.equal(g.fl.spots().length, 0); assert.equal(g.inventory.slots[0].dur, 99); // not held: dark, no burn
});
test("runtime: an empty tank takes one Grub Oil from the pack when switched on, else says what it needs", () => {
  const g = fakeGame(); give(g, "miner_flashlight", 1, 0); holdFirst(g);
  g.fl.toggle(); assert.equal(g.fl.on, false); assert.ok(/empty/i.test(g.said.at(-1)) && /Grub Oil/.test(g.said.at(-1)));
  give(g, "grub_oil", 2); g.fl.toggle(); assert.equal(g.fl.on, true); assert.equal(g.inventory.slots[0].dur, LIGHTS.miner_flashlight.feed.items.grub_oil); assert.equal(g.inventory.count("grub_oil"), 1);
});
test("runtime: burning to empty switches it off and says so", () => {
  const g = fakeGame(); give(g, "miner_flashlight", 1, 2); holdFirst(g); g.fl.toggle();
  g.fl.update(1); assert.equal(g.fl.spots().length, 1); g.fl.update(5); assert.equal(g.fl.spots().length, 0); assert.equal(g.fl.on, false); assert.ok(/ran out/.test(g.said.at(-1)));
});
test("runtime: creative mode burns nothing", () => {
  const g = fakeGame({mode: "creative"}); give(g, "miner_flashlight", 1, 100); holdFirst(g); g.fl.toggle(); g.fl.update(30); assert.equal(g.inventory.slots[0].dur, 100);
});
test("runtime: the Mushroom Lamp is lit from any hotbar slot, eats a mushroom when low, and the next frame it is full", () => {
  const g = fakeGame(); give(g, "mushroom_lamp", 1, 5); give(g, "glowcap", 3); g.inventory.selected = 8; // lamp in slot 0, not held
  g.fl.update(0.5); assert.equal(g.fl.spots().length, 1); assert.equal(g.inventory.count("glowcap"), 2); assert.ok(g.inventory.slots[0].dur > 90);
  assert.ok(g.said.some(m => /eats a Glowcap/.test(m)));
});
test("runtime: out of mushrooms the Mushroom Lamp dims, then goes dark; in the pack (not the hotbar) it is out", () => {
  const g = fakeGame(); give(g, "mushroom_lamp", 1, 10); g.inventory.selected = 8;
  g.fl.update(1); const bright = g.fl.spots()[0].intensity; g.fl.update(7); const low = g.fl.spots()[0].intensity; assert.ok(low < bright);
  g.fl.update(5); assert.equal(g.fl.spots().length, 0);
  const h = fakeGame(); h.inventory.slots[20] = {id: ITEM.mushroom_lamp, n: 1, dur: 100}; h.fl.update(1); assert.equal(h.fl.spots().length, 0); assert.equal(h.inventory.slots[20].dur, 100);
});
test("runtime: the Sun Lens charges in daylight in the hotbar, not at night, not in a cave, not from the pack", () => {
  const lens = LIGHTS.sun_lens, run = (opts, sky = 15, slot = 0) => {
    const g = fakeGame(opts); g.world.getLight = () => ({sky}); g.inventory.slots[slot] = {id: ITEM.sun_lens, n: 1, dur: 10}; g.fl.update(10); return g.inventory.slots[slot].dur;
  };
  assert.ok(run({day: 0.25}) > 10 + lens.charge.recharge * 5, "noon charges"); assert.equal(run({day: 0.75}), 10); assert.equal(run({day: 0.25}, 0), 10); assert.equal(run({day: 0.25}, 15, 20), 10);
});
test("runtime: the Sun Lens beam is dim on a flat charge and strong on a full one", () => {
  const spotAt = dur => { const g = fakeGame({day: 0.75}); give(g, "sun_lens", 1, dur); holdFirst(g); g.fl.on = true; g.fl.update(0.01); return g.fl.spots()[0]; };
  assert.ok(spotAt(LIGHTS.sun_lens.tank).intensity > spotAt(20).intensity * 3);
});
test("runtime: the Magma Lantern never burns down, tries to ignite blocks near you, and in water it burns you and goes out", () => {
  const g = fakeGame(); give(g, "magma_lantern"); holdFirst(g); g.fl.toggle(); g.fl.update(0.6);
  assert.equal(g.fl.spots().length, 1); assert.ok(g.ignited.length > 50, "scans the blocks round the player"); assert.equal(g.inventory.slots[0].dur, undefined);
  g.player.inWater = true; g.fl.update(0.1); assert.equal(g.fl.on, false); assert.equal(g.hurt.length, 1); assert.equal(g.hurt[0][0], LIGHTS.magma_lantern.wetHurt); assert.equal(g.fl.spots().length, 0);
});
test("runtime: the Prism Spotlight's focus starts in the middle and steps tight, wide, middle; the spot follows", () => {
  const g = fakeGame(); give(g, "prism_spotlight", 1, 500); holdFirst(g); g.fl.on = true;
  const cos = () => { g.fl.update(0.01); return g.fl.spots()[0].cosOuter; }, c1 = cos();
  g.fl.cycleFocus(); const c2 = cos(); g.fl.cycleFocus(); const c3 = cos(); g.fl.cycleFocus(); const c4 = cos();
  assert.ok(c2 > c1 && c3 < c1 && c4 === c1, [c1, c2, c3, c4].join(" ")); // starts in the middle: tight (larger cosine = narrower), wide, middle again
});
test("runtime: R with a Spotlight in hand is Focus (the shortcut table), with another item it stays Sprint", () => {
  const g = fakeGame(); give(g, "prism_spotlight", 1, 500); holdFirst(g); g.input.pressed.add("sprint"); const was = g.fl.focus; g.fl.update(0.01); assert.notEqual(g.fl.focus, was);
  const h = fakeGame(); give(h, "miner_flashlight", 1, 500); holdFirst(h); h.input.pressed.add("sprint"); h.fl.update(0.01); assert.equal(h.fl.focus, 1);
  assert.equal(resolveShortcut("sprint", g.fl.shortcutContext()), "focus"); assert.equal(resolveShortcut("sprint", {...g.fl.shortcutContext(), gun: true}), "reload"); // priority: a gun beats the focus (they are never in one hand anyway)
  assert.equal(resolveShortcut("lamp", h.fl.shortcutContext()), "toggleLight"); assert.equal(resolveShortcut("lamp", fakeGame().fl.shortcutContext()), null);
});
test("runtime: two lights at once: the hand light is spot 0 and the hotbar lamp spot 1; a beam finds the wall in front of it", () => {
  const g = fakeGame(); g.world.raycast = () => ({t: 9.5, id: 1}); give(g, "miner_flashlight", 1, 500); give(g, "mushroom_lamp", 1, 100); holdFirst(g); g.fl.on = true;
  g.fl.update(0.5); const [a, b] = g.fl.spots(); assert.ok(a.cosInner > 0.9 && b.cosOuter < -1, "beam first, aura second"); assert.ok(a.hit < 20, `hit ${a.hit}`);
  assert.ok(g.fl.spots().length <= SPOT_SLOTS);
});
test("runtime: a dead or spectating player lights nothing", () => {
  const g = fakeGame(); give(g, "mushroom_lamp", 1, 100); g.player.dead = true; g.fl.update(1); assert.equal(g.fl.spots().length, 0);
  const h = fakeGame({mode: "spectator"}); give(h, "mushroom_lamp", 1, 100); h.fl.update(1); assert.equal(h.fl.spots().length, 0);
});

// ---- recipes, ids, saves, shader text
test("recipes: every light is craftable at a station that exists, from items that exist", () => {
  const stations = new Set(recipes.map(r => r.station));
  for (const [out, station, ins] of LIGHT_RECIPES) {
    assert.ok(recipes.some(r => r.out === out), `${out} has a recipe`); assert.ok(stations.has(station), station);
    for (const [k] of ins) assert.ok(ITEM[k] !== undefined, `${out} needs ${k}`);
  }
  assert.deepEqual(LIGHT_RECIPES.map(r => r[0]), LIGHT_KEYS);
});
test("feed items exist", () => { for (const k of LIGHT_KEYS) for (const f of Object.keys(LIGHTS[k].feed?.items ?? {})) assert.ok(ITEM[f] !== undefined, `${k} feeds on ${f}`); });
test("ids: the lights are one run of items in table order, after the spawn eggs (registered last, so no saved id moved)", () => {
  const first = ITEM[LIGHT_KEYS[0]]; assert.deepEqual(items.slice(first, first + LIGHT_KEYS.length).map(i => i.key), LIGHT_KEYS); assert.ok(first > ITEM.egg_glowmoth);
});
test("a new light is full; the tank (dur) is saved and loaded with the pack", () => {
  const inv = new Inventory(); inv.add(ITEM.miner_flashlight, 1); inv.add(ITEM.sun_lens, 1); inv.add(ITEM.magma_lantern, 1);
  assert.equal(inv.slots[0].dur, LIGHTS.miner_flashlight.tank); assert.equal(inv.slots[2].dur, undefined);
  inv.slots[0].dur = 321.5; inv.slots[1].dur = 0;
  const back = new Inventory(); back.fromJSON(JSON.parse(JSON.stringify(inv.toJSON())));
  assert.equal(back.slots[0].dur, 321.5); assert.equal(back.slots[1].dur, 0); assert.equal(back.slots[1].id, ITEM.sun_lens); assert.equal(back.slots[2].dur, undefined);
});
test("an empty light stays in its slot (dur 0), it is not removed like a broken tool", () => {
  const inv = new Inventory(); inv.add(ITEM.miner_flashlight, 1, 0); assert.ok(inv.slots[0] && inv.slots[0].dur === 0);
});
test("shader: the spot term is in the shared light, with the same constants as beam.js, and the uniforms", () => {
  for (const s of ["vec3 spotLight(", "uSpotA[", "uSpotD[", "spotLight(p, Nb) * dayGain", `#define SCOUNT ${SPOT_SLOTS}`, "#define SCOUNT 1", SPOT_ROLL.toFixed(2), (SPOT_SOFT * SPOT_SOFT).toFixed(2), SPOT_SLACK.toFixed(2)]) assert.ok(LIGHTING_GLSL.includes(s), s);
  assert.ok(SPOT_SLOTS >= 2);
});

console.log(`${count} checks passed`);
