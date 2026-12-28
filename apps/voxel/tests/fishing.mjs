// Fishing (game/gaps/fishing): the items, recipes, descriptions, icons and sounds, the rules (their doctests, asserted), and the runtime against a
// stand-in game. No browser. Run: node tests/fishing.mjs
import assert from "node:assert/strict";
import {items, ITEM, recipes} from "../src/game/items.js";
import {blocks, ID} from "../src/game/blocks.js";
import {itemDesc} from "../src/game/describe.js";
import {MAX_DESC_WORDS} from "../src/game/descriptions.js";
import {iconPixels} from "../src/game/icons.js";
import {categoryOf} from "../src/game/hand.js";
import {Inventory} from "../src/game/inventory.js";
import {registerFishingSfx} from "../src/game/gaps/fishing/sounds.js";
import {WORM_CHANCE} from "../src/game/gaps/fishing/items.js";
import {
  CAST_RANGE, LINE_LIMIT, BITE_MIN, BITE_MAX, BAIT_WAIT_SHARE, BITE_WINDOW, FLIGHT_SECONDS, BOB_SIZE, BOB_RATE, TUG_RATE, DIP_DEPTH, ROD_TIP, CATCHES,
  waitSeconds, stepLine, reelResult, pickCatch, catchLine, bobberOffset, arcPoint, rodTip, columnSurface, lineHolds,
} from "../src/game/gaps/fishing/rules.js";
import {Fishing} from "../src/game/gaps/fishing/runtime.js";
import {FLOAT_HEIGHT} from "../src/game/gaps/fishing/view.js";
import {Gaps} from "../src/game/gaps/index.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };
const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} is not ${b}`);
const KEYS = ["string", "fishing_rod", "bait", "raw_fish", "raw_salmon", "cooked_fish", "cooked_salmon"];

test("every fishing item has a short description, an icon and a way to get it", () => {
  for (const key of KEYS) {
    const d = items[ITEM[key]];
    assert.ok(d, `${key} registered`);
    const text = itemDesc(d.id);
    assert.ok(text && text.split(/\s+/).length <= MAX_DESC_WORDS, `${key}: ${text}`);
    let opaque = 0;
    const px = iconPixels(d, 16);
    for (let i = 3; i < px.length; i += 4) if (px[i] > 100) opaque++;
    assert.ok(opaque > 40, `${key}: ${opaque} icon pixels`);
    if (!["raw_fish", "raw_salmon"].includes(key)) assert.ok(recipes.some(r => r.out === key), `${key} has a recipe (the raw fish are caught)`);
  }
});

test("standard names, and the names other games use as search words", () => {
  assert.deepEqual(KEYS.map(k => items[ITEM[k]].name), ["String", "Fishing Rod", "Bait", "Fish", "Salmon", "Cooked Fish", "Cooked Salmon"]);
  assert.ok(items[ITEM.bait].aliases.includes("worm"));
  assert.ok(items[ITEM.fishing_rod].aliases.includes("fishing pole"));
});

test("the rod is made at a bench from sticks and string; string from fiber; bait from raw meat; fish cook in the furnace like the raw meat does", () => {
  const made = out => recipes.find(r => r.out === out);
  assert.deepEqual(made("fishing_rod").in, [["stick", 3], ["string", 2]]);
  assert.equal(made("fishing_rod").station, "bench");
  assert.deepEqual(made("string").in, [["fiber", 3]]);
  assert.deepEqual(made("bait").in, [["chop", 1]]);
  for (const [raw, cooked] of [["raw_fish", "cooked_fish"], ["raw_salmon", "cooked_salmon"]]) {
    assert.deepEqual(made(cooked).in, [[raw, 1]]);
    assert.equal(made(cooked).station, made("grilled_chop").station, "same station as the grilled chop");
  }
});

test("the rod wears and is held pointed along the view; cooked fish are food; raw fish are not", () => {
  const rod = items[ITEM.fishing_rod];
  assert.equal(rod.stack, 1);
  assert.ok(rod.dur > 0);
  assert.equal(categoryOf(rod), "wand");
  assert.equal(items[ITEM.cooked_fish].kind, "food");
  assert.ok(items[ITEM.cooked_salmon].hunger > items[ITEM.cooked_fish].hunger);
  assert.ok(items[ITEM.cooked_salmon].hunger <= items[ITEM.grilled_chop].hunger);
  assert.notEqual(items[ITEM.raw_fish].kind, "food");
});

test("digging dirt or grass sometimes turns up a worm", () => {
  for (const id of [ID.dirt, ID.grass]) {
    const b = blocks[id];
    assert.equal(b.bonusDrop[0], "bait");
    assert.equal(b.bonusDrop[1], WORM_CHANCE);
  }
  assert.ok(WORM_CHANCE > 0 && WORM_CHANCE < 0.5);
});

test("every thing a line can pull up is an item, with a weight, and fish are most of it", () => {
  let fish = 0, total = 0;
  for (const [group, key, lo, hi, weight] of CATCHES) {
    assert.ok(ITEM[key], key);
    assert.ok(lo >= 1 && hi >= lo && weight > 0, key);
    assert.ok(["fish", "junk", "rare"].includes(group));
    total += weight; if (group === "fish") fish += weight;
  }
  assert.ok(fish / total > 0.6, `fish are ${(100 * fish / total).toFixed(0)} % of catches`);
});

test("rules: the wait, bait, the bite window and the escape", () => {
  assert.equal(waitSeconds(0, false), BITE_MIN);
  assert.equal(waitSeconds(1, false), BITE_MAX);
  close(waitSeconds(0.5, true), 5);
  assert.equal(BAIT_WAIT_SHARE, 0.4);
  assert.deepEqual(stepLine({phase: "wait", left: 3, baited: false}, 1, 0.5), {line: {phase: "wait", left: 2, baited: false}, event: null});
  assert.equal(stepLine({phase: "wait", left: 0.5, baited: false}, 1, 0.5).event, "bite");
  assert.deepEqual(stepLine({phase: "wait", left: 0.5, baited: false}, 1, 0.5).line, {phase: "bite", left: BITE_WINDOW, baited: false});
  const escaped = stepLine({phase: "bite", left: 0.2, baited: true}, 1, 0);
  assert.equal(escaped.event, "escaped");
  assert.deepEqual(escaped.line, {phase: "wait", left: 2, baited: true});
  assert.equal(reelResult({phase: "bite"}), "catch");
  assert.equal(reelResult({phase: "wait"}), "empty");
});

test("rules: what comes up, how it is said", () => {
  assert.deepEqual(pickCatch(0, 0), {group: "fish", key: "raw_fish", n: 1});
  assert.deepEqual(pickCatch(0.6, 0), {group: "fish", key: "raw_salmon", n: 1});
  assert.deepEqual(pickCatch(0.999, 0.999), {group: "rare", key: "tide_coin", n: 2});
  assert.deepEqual(pickCatch(0.9, 0.999, [["junk", "pebble", 2, 4, 1]]), {group: "junk", key: "pebble", n: 4});
  assert.equal(pickCatch(0.9, 0, [["junk", "pebble", 2, 4, 1]]).n, 2);
  // over many rolls the shares match the weights
  const seen = {};
  for (let i = 0; i < 1000; i++) { const c = pickCatch((i + 0.5) / 1000, 0); seen[c.group] = (seen[c.group] ?? 0) + 1; }
  assert.ok(seen.fish > 600 && seen.junk > 100 && seen.rare > 20 && seen.rare < 120, JSON.stringify(seen));
  assert.equal(catchLine("fish", "Salmon", 1), "You caught: Salmon");
  assert.equal(catchLine("junk", "Pebble", 3), "Junk on the line: Pebble x3");
  assert.equal(catchLine("rare", "Sunstone", 1), "A rare find: Sunstone");
});

test("rules: the bobber bobs while it waits and is pulled under by a bite", () => {
  assert.equal(bobberOffset("wait", 0), 0);
  close(bobberOffset("wait", Math.PI / 2 / BOB_RATE), BOB_SIZE);
  close(bobberOffset("bite", Math.PI / 2 / TUG_RATE), -DIP_DEPTH);
  for (let t = 0; t < 3; t += 0.01) assert.ok(bobberOffset("bite", t) <= 0 && bobberOffset("bite", t) >= -DIP_DEPTH - 1e-9);
});

test("rules: the arc, the rod tip, the water surface, the line length", () => {
  assert.deepEqual(arcPoint([0, 2, 0], [10, 1, 0], 0.5, 2), [5, 3.5, 0]);
  assert.deepEqual(arcPoint([0, 2, 0], [10, 1, 0], 1, 2), [10, 1, 0]);
  assert.deepEqual(arcPoint([0, 2, 0], [10, 1, 0], 0, 2), [0, 2, 0]);
  assert.deepEqual(rodTip([0, 0, 0], [0, 0, -1]), [ROD_TIP.right, ROD_TIP.up, -ROD_TIP.forward]);
  assert.deepEqual(rodTip([1, 2, 3], [1, 0, 0]).map(v => +v.toFixed(2)), [1.85, 1.94, 3.58]);
  close(columnSurface((x, y, z) => y <= 5 ? 8 : 0, 3, 2, 3), 5.9);
  close(columnSurface((x, y, z) => y === 5 ? 4 : 0, 3, 5, 3), 5.45);
  assert.equal(columnSurface(() => 0, 3, 5, 3), null);
  assert.equal(columnSurface(() => 8, 0, 0, 0) > 0, true, "a column of water with no end still ends (the climb is limited)");
  assert.equal(lineHolds([0, 0, 0], [10, 0, 5]), true);
  assert.equal(lineHolds([0, 0, 0], [LINE_LIMIT + 1, 0, 0]), false);
  assert.ok(LINE_LIMIT > CAST_RANGE);
});

test("the sounds register", () => {
  const names = [];
  registerFishingSfx((n, run) => { names.push(n); assert.equal(typeof run, "function"); }, {tone() {}, noise() {}});
  for (const n of ["rod_cast", "bobber_land", "bobber_bite", "reel_in", "fish_catch", "line_slack"]) assert.ok(names.includes(n), n);
});

/* ---------------------------------------------------------------- the runtime against a stand-in game */

/** Water from y 0 to 4 (a source at y 4, the surface at 4.9), air above, over a floor of stone at y -1. `over.rays` replaces the cast ray. */
function fakeGame(over = {}) {
  const log = {sounds: [], said: [], splashes: [], rings: [], drops: [], worn: 0, swings: 0, particles: 0, views: [], shown: 0, disposed: 0};
  const water = new Set(over.water ?? []);
  const cells = (x, y, z) => over.cell?.(x, y, z) ?? (y < 0 ? ID.stone : water.has(`${x},${z}`) && y <= 4 ? ID.water_8 : 0);
  const g = {
    log, held: items[ITEM.fishing_rod], inventory: new Inventory(),
    finds: {}, audio: {}, player: {dead: false, underwater: false, mode: over.mode ?? "survival", eye: [0.5, 6.6, 0.5], dir: [0, -0.6, 0.8], air: {events: []}, body: {x: 0.5, y: 5, z: 0.5}},
    world: {
      getBlock: cells, getLight: () => ({sky: 15, block: 0}),
      raycast: (eye, dir, range) => over.hit === undefined ? {x: 0, y: 4, z: 6, id: ID.water_8, nx: 0, ny: 1, nz: 0, t: 8} : over.hit,
    },
    hand: {swingNow() { log.swings++; }}, renderer: {scene: {}},
    fx: {water: {splash: (x, y, z, s) => log.splashes.push([x, y, z, s])}, ripples: {ring: (at, o) => log.rings.push([at, o])}},
    particles: {burst() { log.particles++; }},
    boats: over.boats,
    sound: (n, x, y, z) => log.sounds.push(n),
    say: t => log.said.push(t),
    drop: (key, n) => log.drops.push([key, n]),
  };
  g.interact = {get held() { return g.held; }, wearHeld: n => { log.worn += n; return false; }};
  // a stand-in view that records what it was asked to draw
  g.makeView = () => { const v = {show: (tip, at, light) => { log.shown++; v.last = {tip, at, light}; }, dispose: () => log.disposed++}; log.views.push(v); return v; };
  return g;
}
const rod = () => items[ITEM.fishing_rod];
/** A Fishing over a stand-in game; `rolls` is the list of numbers `random` gives, repeating the last one. */
function fishing(over = {}, rolls = [0]) {
  const g = fakeGame(over);
  let i = 0;
  const f = new Fishing(g, {random: () => rolls[Math.min(i++, rolls.length - 1)], makeView: g.makeView});
  return {g, f, run(seconds, dt = 0.05) { for (let t = 0; t < seconds - 1e-9; t += dt) f.update(dt); }};
}
const LAKE = Array.from({length: 40}, (_, i) => Array.from({length: 40}, (_, j) => `${i - 10},${j - 10}`)).flat();

test("a cast at water flies, lands with a plop and a splash, and waits", () => {
  const {g, f, run} = fishing({water: LAKE});
  assert.equal(f.use(rod()), true);
  assert.ok(f.out);
  assert.ok(g.log.sounds.includes("rod_cast"));
  assert.equal(g.log.swings, 1);
  assert.equal(f.readout(), null, "no readout while it flies");
  run(FLIGHT_SECONDS / 2);
  assert.equal(g.log.sounds.includes("bobber_land"), false, "still in the air");
  run(FLIGHT_SECONDS);
  assert.ok(g.log.sounds.includes("bobber_land"));
  assert.equal(g.log.splashes.length, 1);
  assert.equal(g.log.rings.length, 1);
  assert.deepEqual(f.readout(), {text: "Line out", note: "right click to reel in"});
  const at = g.log.views[0].last.at;
  close(at[1], 4.9 + FLOAT_HEIGHT, 0.05);
  assert.equal(g.log.views.length, 1, "one view for the line");
});

test("the bobber follows the arc while it flies: it starts at the rod tip and ends on the water", () => {
  const {g, f, run} = fishing({water: LAKE});
  f.use(rod());
  run(0.05);
  const start = g.log.views[0].last.at, tip = rodTip(g.player.eye, g.player.dir);
  assert.ok(Math.hypot(...start.map((v, i) => v - tip[i])) < 2, "near the tip at the start");
  run(FLIGHT_SECONDS);
  assert.ok(Math.abs(g.log.views[0].last.at[2] - 6) < 1.5, "lands where the view hit the water");
});

test("a bite dips the bobber with a sound; reeling in then lands a fish, wears the rod and puts the line away", () => {
  const {g, f, run} = fishing({water: LAKE}, [0]); // roll 0: the shortest wait, and the first row of the catch table (a fish)
  f.use(rod());
  run(FLIGHT_SECONDS + BITE_MIN - 0.2);
  assert.equal(g.log.sounds.includes("bobber_bite"), false, "not yet");
  run(0.5);
  assert.ok(g.log.sounds.includes("bobber_bite"));
  assert.equal(f.readout().text, "A bite!");
  assert.ok(g.log.said.includes("A bite! Right click now"));
  run(0.2); // reeling takes a moment into the bite
  assert.equal(f.use(rod()), true);
  assert.equal(g.inventory.count("raw_fish"), 1);
  assert.ok(g.log.said.includes("You caught: Fish"));
  assert.ok(g.log.sounds.includes("fish_catch") && g.log.sounds.includes("reel_in"));
  assert.equal(g.log.worn, 1);
  assert.equal(f.out, false);
  assert.equal(g.log.disposed, 1, "the view is freed");
  assert.equal(f.readout(), null);
});

test("reeling in before a bite brings the line back with nothing; a late reel finds the fish gone", () => {
  const early = fishing({water: LAKE});
  early.f.use(rod());
  early.run(FLIGHT_SECONDS + 1);
  early.f.use(rod());
  assert.equal(early.g.inventory.count("raw_fish"), 0);
  assert.equal(early.g.log.worn, 0, "the rod does not wear for nothing");
  assert.equal(early.f.out, false);
  const late = fishing({water: LAKE});
  late.f.use(rod());
  late.run(FLIGHT_SECONDS + BITE_MIN + BITE_WINDOW + 0.3);
  assert.ok(late.g.log.said.includes("It got away"));
  assert.ok(late.g.log.sounds.includes("line_slack"));
  assert.ok(late.f.out, "the line stays out and the wait starts again");
  assert.equal(late.f.readout().text, "Line out");
  late.run(BITE_MIN + 0.1);
  assert.equal(late.f.readout().text, "A bite!", "and a fish bites again");
});

test("a click right after the cast does not reel the line in", () => {
  const {f} = fishing({water: LAKE});
  f.use(rod());
  assert.equal(f.use(rod()), true, "the click is taken");
  assert.ok(f.out, "but the line stays");
});

test("bait on the hook is used up in survival and shortens the wait; creative keeps it", () => {
  const withBait = fishing({water: LAKE}, [0]);
  withBait.g.inventory.add(ITEM.bait, 2);
  withBait.f.use(rod());
  assert.equal(withBait.g.inventory.count("bait"), 1);
  assert.ok(withBait.g.log.said.includes("Bait on the hook"));
  withBait.run(FLIGHT_SECONDS + BITE_MIN * BAIT_WAIT_SHARE + 0.1);
  assert.equal(withBait.f.readout().text, "A bite!", "bitten after 40 % of the shortest wait");
  const plain = fishing({water: LAKE}, [0]);
  plain.f.use(rod());
  plain.run(FLIGHT_SECONDS + BITE_MIN * BAIT_WAIT_SHARE + 0.1);
  assert.equal(plain.f.readout().text, "Line out", "no bait: not yet");
  const creative = fishing({water: LAKE, mode: "creative"}, [0]);
  creative.g.inventory.add(ITEM.bait, 2);
  creative.f.use(rod());
  assert.equal(creative.g.inventory.count("bait"), 2);
  creative.run(FLIGHT_SECONDS + BITE_MIN * BAIT_WAIT_SHARE + 0.1);
  assert.equal(creative.f.readout().text, "A bite!", "bait still works in creative");
});

test("junk and rare finds come up too, and a full pack drops the catch at your feet", () => {
  const {g, f, run} = fishing({water: LAKE}, [0, 0, 0.8, 0]); // roll 0 for the wait, 0.8 picks a junk row
  f.use(rod());
  run(FLIGHT_SECONDS + BITE_MIN + 0.3);
  const full = g.inventory.slots.length;
  for (let i = 0; i < full; i++) g.inventory.slots[i] = {id: ITEM.stone, n: 1};
  f.use(rod());
  assert.equal(g.log.drops.length, 1, JSON.stringify(g.log.drops));
  assert.ok(CATCHES.some(r => r[1] === g.log.drops[0][0]));
  assert.ok(g.log.said.at(-1).startsWith("Junk on the line") || g.log.said.at(-1).startsWith("You caught"), g.log.said.at(-1));
});

test("no water to aim at, a head under water, or a boat under the crosshair: no cast", () => {
  const dry = fishing({water: LAKE, hit: {x: 0, y: 3, z: 3, id: ID.stone, t: 4}});
  assert.equal(dry.f.use(rod()), false);
  assert.equal(dry.f.out, false);
  assert.equal(dry.g.log.said.at(-1), "Aim at water to cast");
  const none = fishing({water: LAKE, hit: null});
  assert.equal(none.f.use(rod()), false);
  const under = fishing({water: LAKE});
  under.g.player.underwater = true;
  assert.equal(under.f.use(rod()), false);
  const boat = fishing({water: LAKE, boats: {riding: null, aim: () => ({t: 3})}});
  assert.equal(boat.f.use(rod()), false, "the click goes on to board the boat");
  assert.equal(boat.g.log.said.length, 0, "and no hint about aiming at water");
  assert.equal(boat.f.out, false);
  const riding = fishing({water: LAKE, boats: {riding: {}, aim: () => ({t: 3})}});
  assert.equal(riding.f.use(rod()), true, "from inside a boat the cast goes out");
  assert.equal(fishing({water: LAKE}).f.use(items[ITEM.string]), false, "only the rod casts");
  assert.equal(fishing({water: LAKE}).f.use(null), false);
});

test("the line comes in when the rod is put away, you die, walk too far, or the water goes", () => {
  const away = fishing({water: LAKE});
  away.f.use(rod()); away.run(FLIGHT_SECONDS + 0.2);
  away.g.held = items[ITEM.string]; away.f.update(0.05);
  assert.equal(away.f.out, false);
  assert.equal(away.g.log.disposed, 1);
  const dead = fishing({water: LAKE});
  dead.f.use(rod()); dead.run(FLIGHT_SECONDS + 0.2);
  dead.g.player.dead = true; dead.f.update(0.05);
  assert.equal(dead.f.out, false);
  const far = fishing({water: LAKE});
  far.f.use(rod()); far.run(FLIGHT_SECONDS + 0.2);
  far.g.player.eye = [0.5 + LINE_LIMIT + 5, 6.6, 0.5];
  far.f.update(0.05);
  assert.equal(far.f.out, false);
  assert.equal(far.g.log.said.at(-1), "The line pulled free");
  const dry = fishing({water: LAKE});
  dry.f.use(rod()); dry.run(FLIGHT_SECONDS + 0.2);
  dry.g.world.getBlock = (x, y, z) => y < 0 ? ID.stone : 0; // the lake is drained
  dry.f.update(0.05);
  assert.equal(dry.f.out, false);
  assert.equal(dry.g.log.said.at(-1), "The water is gone");
});

test("the bobber sits at the height of the water it floats on, also on a shallower cell", () => {
  const shallow = fishing({water: LAKE, cell: (x, y, z) => y < 0 ? ID.stone : y === 0 ? ID.water_4 : 0});
  shallow.g.world.raycast = () => ({x: 0, y: 0, z: 6, id: ID.water_4, nx: 0, ny: 1, nz: 0, t: 8});
  shallow.f.use(rod()); shallow.run(FLIGHT_SECONDS + 0.2);
  const water = blocks[ID.water_4].level;
  close(shallow.g.log.views[0].last.at[1], water / 8 * 0.9 + FLOAT_HEIGHT, 0.05);
});

test("clear forgets the line, and the Gaps seam passes the click, the readout and the frame through", () => {
  const g = fakeGame({water: LAKE}), gaps = new Gaps(g);
  gaps.fishing = new Fishing(g, {random: () => 0, makeView: g.makeView});
  assert.equal(gaps.use(null, rod()), true);
  assert.ok(gaps.fishing.out);
  for (let i = 0; i < 20; i++) gaps.update(0.05);
  assert.deepEqual(gaps.readout(), {text: "Line out", note: "right click to reel in"});
  gaps.clear();
  assert.equal(gaps.fishing.out, false);
  assert.equal(gaps.readout(), null);
  assert.equal(g.log.disposed, 1);
  assert.equal(gaps.use(null, items[ITEM.string]), false);
});

console.log(`${passed} fishing tests passed`);
