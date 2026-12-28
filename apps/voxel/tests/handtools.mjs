// Hand tools (game/gaps/handtools): the items, recipes, descriptions, icons and sounds, the rules, and the runtime against a stand-in game.
// No browser. Run: node tests/handtools.mjs
import assert from "node:assert/strict";
import {items, ITEM, recipes, TIERS} from "../src/game/items.js";
import {blocks, ID} from "../src/game/blocks.js";
import {itemDesc} from "../src/game/describe.js";
import {MAX_DESC_WORDS} from "../src/game/descriptions.js";
import {iconPixels} from "../src/game/icons.js";
import {categoryOf} from "../src/game/hand.js";
import {registerHandToolSfx} from "../src/game/gaps/handtools/sounds.js";
import {tillsTo, clockText, depthLine, spyFov, spyStep, recallHolds, RECALL_SECONDS, RECALL_MOVE_LIMIT, SPY_ZOOM} from "../src/game/gaps/handtools/rules.js";
import {HandTools} from "../src/game/gaps/handtools/runtime.js";
import {Gaps} from "../src/game/gaps/index.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };
const KEYS = ["flint", "flint_steel", "clock", "depth_meter", "spyglass", "magic_mirror", ...TIERS.map(t => `${t.key}_hoe`)];

test("every hand tool is an item with a short description, an icon and a recipe (the flint is found, not crafted)", () => {
  for (const key of KEYS) {
    const d = items[ITEM[key]];
    assert.ok(d, `${key} registered`);
    const text = itemDesc(d.id);
    assert.ok(text && text.split(/\s+/).length <= MAX_DESC_WORDS, `${key}: ${text}`);
    let opaque = 0;
    const px = iconPixels(d, 16);
    for (let i = 3; i < px.length; i += 4) if (px[i] > 100) opaque++;
    assert.ok(opaque > 40, `${key}: ${opaque} icon pixels`);
    if (key !== "flint") assert.ok(recipes.some(r => r.out === key), `${key} has a recipe`);
  }
  assert.equal(categoryOf(items[ITEM.spyglass]), "lens");
});

test("a hoe per tool tier, made like the other tools, with the tier's speed and wear", () => {
  for (const t of TIERS) {
    const d = items[ITEM[`${t.key}_hoe`]], r = recipes.find(x => x.out === d.key);
    assert.equal(d.tool, "hoe");
    assert.equal(d.dur, t.dur);
    assert.deepEqual(r.in[1], ["stick", 2]);
    assert.equal(r.in[0][1], 2);
  }
});

test("gravel sometimes drops a flint besides its pebbles", () => {
  const gravel = blocks[ID.gravel];
  assert.equal(gravel.drop, "pebble");
  assert.equal(gravel.bonusDrop[0], "flint");
  assert.ok(gravel.bonusDrop[1] > 0 && gravel.bonusDrop[1] < 1);
});

test("rules: soil tilling, the clock face, the depth reading, the zoom and the recall", () => {
  assert.equal(tillsTo("grass", true), "tilled");
  assert.equal(tillsTo("grass", false), null);
  assert.equal(tillsTo("stone", true), null);
  assert.equal(clockText(0), "06:00");
  assert.equal(clockText(0.25), "12:00");
  assert.equal(clockText(0.75), "00:00");
  assert.equal(clockText(0.99), "05:46");
  assert.deepEqual(depthLine(40, 60, 32), {text: "20 below the surface", note: "8 above sea level"});
  assert.equal(depthLine(61, 60, 32).text, "At the surface");
  assert.equal(depthLine(95, 60, 32).text, "35 above the surface");
  assert.equal(spyFov(0), 1);
  assert.equal(spyFov(1), SPY_ZOOM);
  assert.equal(spyStep(0.9, true, 1), 1);
  assert.equal(spyStep(0.1, false, 1), 0);
  assert.ok(recallHolds([0, 5, 0], [1, 5, 0]) && !recallHolds([0, 5, 0], [RECALL_MOVE_LIMIT + 1, 5, 0]));
});

test("the sounds register", () => {
  const names = [];
  registerHandToolSfx((n, run) => { names.push(n); assert.equal(typeof run, "function"); }, {tone() {}, noise() {}});
  for (const n of ["hoe_till", "flint_strike", "spyglass_open", "mirror_glow", "mirror_arrive", "mirror_fade", "gauge_tick", "clock_tick"]) assert.ok(names.includes(n), n);
});

/** A small stand-in game for the runtime: a few blocks, a player with a spawn, a pack, and recorded sounds, edits, messages, lit fires and particles. */
function fakeGame(over = {}) {
  const log = {sounds: [], sets: [], said: [], fires: [], worn: 0, lit: [], teleports: [], particles: 0};
  const blocksAt = new Map(over.blocksAt ?? []);
  const g = {
    log, timeOfDay: 0.25, held: null,
    player: {dead: false, spawn: [5, 40, 5], body: {x: 0, y: 50, z: 0}, teleport: (...p) => log.teleports.push(p)},
    world: {getBlock: (x, y, z) => blocksAt.get(`${x},${y},${z}`) ?? 0, terrain: {surfaceY: () => 60}},
    sim: {set: (x, y, z, id) => log.sets.push([x, y, z, id])},
    weather: {fires: {ignite: (x, y, z) => { log.fires.push([x, y, z]); return over.burns ?? true; }}},
    particles: {chips() { log.particles++; }, burst() { log.particles++; }, add() { log.particles++; }},
    input: {down: new Set(), isDown(a) { return this.down.has(a); }},
    hand: {swingNow() {}},
    sound: n => log.sounds.push(n),
    say: t => log.said.push(t),
  };
  g.interact = {get held() { return g.held; }, wearHeld: n => { log.worn += n; return false; }, light: t => log.lit.push([t.x, t.y, t.z])};
  return g;
}
const def = key => items[ITEM[key]];

test("a hoe tills grass with air above, wears one use, and leaves rock and covered soil alone", () => {
  const g = fakeGame({blocksAt: [["3,9,3", ID.stone]]}), h = new HandTools(g);
  assert.equal(h.use({x: 1, y: 9, z: 1, id: ID.grass}, def("iron_hoe")), true);
  assert.deepEqual(g.log.sets, [[1, 9, 1, ID.tilled]]);
  assert.equal(g.log.worn, 1);
  assert.ok(g.log.sounds.includes("hoe_till"));
  h.use({x: 2, y: 9, z: 2, id: ID.stone}, def("iron_hoe"));
  h.use({x: 3, y: 8, z: 3, id: ID.dirt}, def("iron_hoe")); // stone above it
  assert.equal(g.log.sets.length, 1, "only the first patch was tilled");
  assert.equal(h.use(null, def("pebble")), false, "not a hand tool");
});

test("flint and steel lights TNT through the fuse, sets burnable blocks alight, and only wears when something caught", () => {
  const g = fakeGame(), h = new HandTools(g);
  h.use({x: 4, y: 9, z: 4, id: ID.blast_keg}, def("flint_steel"));
  assert.deepEqual(g.log.lit, [[4, 9, 4]]);
  h.use({x: 1, y: 9, z: 1, id: ID.oak_planks}, def("flint_steel"));
  assert.deepEqual(g.log.fires, [[1, 9, 1]]);
  assert.equal(g.log.worn, 1);
  const cold = fakeGame({burns: false}), hc = new HandTools(cold);
  hc.use({x: 1, y: 9, z: 1, id: ID.stone}, def("flint_steel"));
  assert.equal(cold.log.worn, 0, "stone did not catch");
  assert.ok(cold.log.sounds.includes("flint_strike"), "it still strikes");
});

test("the clock and depth meter read out while held, and say it when used", () => {
  const g = fakeGame(), h = new HandTools(g);
  assert.equal(h.readout(), null);
  g.held = def("clock");
  assert.equal(h.readout().text, "12:00");
  h.use(null, def("clock"));
  assert.equal(g.log.said.at(-1), "It is 12:00");
  g.held = def("depth_meter");
  assert.equal(h.readout().text, "10 below the surface");
  h.use(null, def("depth_meter"));
  assert.equal(g.log.said.at(-1), "10 below the surface");
});

test("the spyglass closes its zoom while the use button is held and opens it on release", () => {
  const g = fakeGame(), h = new HandTools(g);
  g.held = def("spyglass");
  assert.equal(h.zoom, 1);
  g.input.down.add("use");
  for (let i = 0; i < 30; i++) h.update(0.05);
  assert.equal(h.zoom, SPY_ZOOM);
  assert.equal(g.log.sounds.filter(s => s === "spyglass_open").length, 1);
  g.input.down.clear();
  for (let i = 0; i < 30; i++) h.update(0.05);
  assert.equal(h.zoom, 1);
  g.held = def("clock"); g.input.down.add("use"); h.update(0.5);
  assert.equal(h.zoom, 1, "only the spyglass zooms");
});

test("the Magic Mirror takes you to your spawn after a still moment, and fades when you walk away or die", () => {
  const g = fakeGame(), h = new HandTools(g);
  h.use(null, def("magic_mirror"));
  assert.ok(g.log.sounds.includes("mirror_glow"));
  for (let t = 0; t < RECALL_SECONDS - 0.2; t += 0.1) h.update(0.1);
  assert.deepEqual(g.log.teleports, [], "not yet");
  for (let i = 0; i < 4; i++) h.update(0.1);
  assert.deepEqual(g.log.teleports, [[5, 40, 5]]);
  assert.ok(g.log.sounds.includes("mirror_arrive"));
  assert.equal(h.recall, null);
  // walking away
  const w = fakeGame(), hw = new HandTools(w);
  hw.use(null, def("magic_mirror"));
  w.player.body.x = RECALL_MOVE_LIMIT + 2;
  hw.update(0.1);
  assert.equal(hw.recall, null);
  assert.deepEqual(w.log.teleports, []);
  assert.ok(w.log.sounds.includes("mirror_fade"));
  // dying
  const d = fakeGame(), hd = new HandTools(d);
  hd.use(null, def("magic_mirror")); d.player.dead = true; hd.update(0.1);
  assert.equal(hd.recall, null);
});

test("the Gaps seam passes the click, the zoom and the readout through", () => {
  const g = fakeGame(), gaps = new Gaps(g);
  assert.equal(gaps.use({x: 1, y: 9, z: 1, id: ID.grass}, def("wood_hoe")), true);
  assert.equal(gaps.zoom, 1);
  assert.equal(gaps.readout(), null);
  gaps.clear();
});

console.log(`${passed} hand tool tests passed`);
