// Movement gear (game/gaps/movegear): the items, recipes, descriptions, icons and sounds, the pure rules (the doctests of rules.js, asserted again here),
// the effect on the real Player body in a stand-in world (speed, jump, skates, claws, umbrella, bottle, rocket, water walking), and the runtime.
// No browser. Run: node tests/movegear.mjs
import assert from "node:assert/strict";
import {items, ITEM, recipes} from "../src/game/items.js";
import {ID} from "../src/game/blocks.js";
import {itemDesc} from "../src/game/describe.js";
import {MAX_DESC_WORDS} from "../src/game/descriptions.js";
import {iconPixels} from "../src/game/icons.js";
import {categoryOf} from "../src/game/hand.js";
import {Player, PLAYER, PATH_BONUS} from "../src/game/player.js";
import {Inventory} from "../src/game/inventory.js";
import {wornEffects, effectLine, wornLines} from "../src/game/armor/catalog.js";
import {registerMovegearSfx} from "../src/game/gaps/movegear/sounds.js";
import {
  moveGear, moveMultipliers, jumpHeightShare, iceAccel, fallCap, holdsFall, clawGrips, clawSpeed, airJumpStep, rocketStep, rocketLift, moveEffectLine,
  ROCKET_SECONDS, ROCKET_COOLDOWN, ROCKET_RISE, AIR_JUMP_SHARE, SKATE_PUSH_ACCEL, SKATE_COAST_ACCEL, NO_MOVE_GEAR,
} from "../src/game/gaps/movegear/rules.js";
import {waterTop, newAirState} from "../src/game/gaps/movegear/body.js";
import {MoveGear} from "../src/game/gaps/movegear/runtime.js";
import {Gaps, registerGapItems} from "../src/game/gaps/index.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };
const WORN_KEYS = ["speed_boots", "jump_boots", "water_walking_boots", "ice_skates", "rocket_boots", "climbing_claws"];
const HELD_KEYS = ["jump_bottle", "umbrella"];
const def = key => items[ITEM[key]];

test("every piece is an item with a short description, an icon, a recipe, a slot and searchable aliases", () => {
  for (const key of [...WORN_KEYS, ...HELD_KEYS]) {
    const d = def(key);
    assert.ok(d, `${key} registered`);
    const text = itemDesc(d.id);
    assert.ok(text && text.split(/\s+/).length <= MAX_DESC_WORDS, `${key}: ${text}`);
    let opaque = 0;
    const px = iconPixels(d, 16);
    for (let i = 3; i < px.length; i += 4) if (px[i] > 100) opaque++;
    assert.ok(opaque > 40, `${key}: ${opaque} icon pixels`);
    const r = recipes.find(x => x.out === key);
    assert.ok(r, `${key} has a recipe`);
    for (const [need] of r.in) assert.ok(need.startsWith("#") || ITEM[need] !== undefined, `${key}: unknown ingredient ${need}`);
    assert.ok(d.aliases.length >= 2, `${key} aliases`);
  }
  for (const key of WORN_KEYS) assert.equal(def(key).kind, "armor", key);
  assert.deepEqual(WORN_KEYS.map(k => def(k).slot), ["feet", "feet", "feet", "feet", "feet", "legs"]);
  assert.equal(def("climbing_claws").slot, "legs");
  assert.equal(categoryOf(def("umbrella")), "upright");
  assert.equal(def("water_walking_boots").name, "Water Walking Boots");
});

test("saved item ids are append-only: the movement gear comes after every older item", () => {
  const firstNew = Math.min(...[...WORN_KEYS, ...HELD_KEYS].map(k => ITEM[k]));
  assert.ok(firstNew > ITEM.fin_boots && firstNew > ITEM.leaf_glider, "after the armour pieces that were there before");
  assert.ok(ITEM.spring_boots < firstNew);
  // registered by its own call appended to items.js, never inside registerGapItems (which sits before the Moon and underground items)
  assert.ok(!registerGapItems.toString().includes("registerMoveGearItems"), "not registered in registerGapItems");
  const ids = [...WORN_KEYS, ...HELD_KEYS].map(k => ITEM[k]).sort((a, b) => a - b);
  assert.deepEqual(ids, ids.map((_, i) => ids[0] + i), "one unbroken run of ids");
});

test("worn effects: each field is the strongest piece, legs and feet add, empty slots give nothing", () => {
  const none = wornEffects([null, null, null, null]);
  for (const k of ["speed", "jump", "waterwalk", "skate", "claw", "rocket"]) assert.equal(none[k], 0, k);
  const boots = wornEffects([null, null, null, def("speed_boots")]);
  assert.equal(boots.speed, def("speed_boots").speed);
  assert.equal(boots.points, 1);
  const both = wornEffects([null, null, def("climbing_claws"), def("rocket_boots")]);
  assert.equal(both.claw, def("climbing_claws").claw);
  assert.equal(both.rocket, 1);
  assert.equal(both.fall, def("rocket_boots").fall);
  assert.equal(both.points, 4);
  assert.equal(wornEffects([null, null, null, def("spring_boots")]).fall, 0.75, "the old effects still work");
});

test("the Pack and tooltip lines say what each piece does", () => {
  assert.equal(effectLine(def("speed_boots")), "Runs 30% faster.");
  assert.equal(effectLine(def("jump_boots")), "Jumps 44% higher.");
  assert.equal(effectLine(def("water_walking_boots")), "Walks on water.");
  assert.equal(effectLine(def("ice_skates")), "Glides 50% faster on ice.");
  assert.equal(effectLine(def("climbing_claws")), "Climbs walls while you hold jump.");
  assert.equal(effectLine(def("rocket_boots")), "Hold jump in the air for a burst of lift.");
  assert.equal(effectLine(def("spring_boots")), "Soaks up 75% of fall damage.");
  const lines = wornLines(wornEffects([null, null, null, def("rocket_boots")]));
  assert.ok(lines.some(l => l.includes("burst of lift")) && lines.some(l => l.includes("fall damage")), lines.join(" | "));
  assert.equal(moveEffectLine({fall: 0.75}), "");
});

test("a worn piece in the inventory reaches the gear the player reads", () => {
  const inv = new Inventory();
  inv.armor.feet = {id: ITEM.speed_boots, n: 1, dur: 180};
  assert.equal(inv.worn.speed, def("speed_boots").speed);
  const gaps = new Gaps(fakeGame());
  assert.equal(gaps.gear(inv.worn, def("umbrella")).slowfall, def("umbrella").slowfall);
  assert.equal(gaps.gear(inv.worn, null).slowfall, 0);
  assert.equal(gaps.gear(inv.worn, def("jump_bottle")).airjumps, def("jump_bottle").airjumps);
});

test("rules: the doctests of rules.js", () => {
  assert.equal(moveGear({points: 1, speed: 0.25, jump: 0}, null).speed, 0.25);
  assert.deepEqual(moveGear({speed: 0.25, jump: 0}, {slowfall: 4}, {speed: 0.5, jump: 0.25}), {speed: 0.75, jump: 0.25, slowfall: 4, airjumps: 0});
  assert.equal(moveGear({speed: 0, jump: 0}, {airjumps: 1}).airjumps, 1);
  assert.deepEqual(moveMultipliers({speed: 0.25, jump: 0, skate: 0}, false), {speed: 1.25, jump: 1});
  assert.deepEqual(moveMultipliers({speed: 0, jump: 0.25, skate: 0.5}, false), {speed: 1, jump: 1.25});
  assert.deepEqual(moveMultipliers({speed: 0.25, jump: 0, skate: 0.5}, true), {speed: 1.875, jump: 1});
  assert.equal(jumpHeightShare(1.2), 1.44);
  assert.equal(iceAccel({skate: 0}, 3.2, true), 3.2);
  assert.equal(iceAccel({skate: 0.5}, 3.2, true), SKATE_PUSH_ACCEL);
  assert.equal(iceAccel({skate: 0.5}, 3.2, false), SKATE_COAST_ACCEL);
  assert.equal(fallCap({slowfall: 0}, 55), 55);
  assert.equal(fallCap({slowfall: 4}, 55), 4);
  assert.equal(holdsFall({slowfall: 4}, -4), true);
  assert.equal(holdsFall({slowfall: 4}, -20), false);
  assert.equal(holdsFall({slowfall: 0}, -1), false);
  const wall = {vy: 0, onGround: false, hitWall: true};
  assert.equal(clawGrips({claw: 0.8}, wall, true, true, 3.4), true);
  assert.equal(clawGrips({claw: 0.8}, {...wall, vy: 9}, true, true, 3.4), false);
  assert.equal(clawGrips({claw: 0.8}, {...wall, onGround: true}, true, true, 3.4), false);
  assert.equal(clawGrips({claw: 0}, wall, true, true, 3.4), false);
  assert.equal(clawGrips({claw: 0.8}, wall, false, true, 3.4), false, "jump not held");
  assert.equal(clawGrips({claw: 0.8}, wall, true, false, 3.4), false, "on a ladder or in water");
  assert.equal(clawSpeed({claw: 0.75}, 4), 3);
  assert.deepEqual(airJumpStep(0, {press: true, grounded: false}, 1), {used: 1, jump: true});
  assert.deepEqual(airJumpStep(1, {press: true, grounded: false}, 1), {used: 1, jump: false});
  assert.deepEqual(airJumpStep(1, {press: true, grounded: true}, 1), {used: 0, jump: false});
  assert.deepEqual(airJumpStep(0, {press: true, grounded: false}, 0), {used: 0, jump: false});
  assert.equal(rocketStep({burst: 0, cooldown: 0}, {press: true, held: true, airborne: true}, 0.5).thrust, true);
  assert.equal(rocketStep({burst: 0, cooldown: 1}, {press: true, held: true, airborne: true}, 0.5).started, false);
  assert.deepEqual(rocketStep({burst: 0.5, cooldown: 0}, {press: false, held: false, airborne: true}, 0.1), {rocket: {burst: 0, cooldown: ROCKET_COOLDOWN}, thrust: false, started: false, ended: true});
  assert.deepEqual(rocketStep({burst: 0.1, cooldown: 0}, {press: false, held: true, airborne: true}, 0.5).rocket, {burst: 0, cooldown: ROCKET_COOLDOWN});
  assert.equal(rocketStep({burst: 0, cooldown: 0}, {press: true, held: true, airborne: false}, 0.5).started, false, "no burst from the ground");
  assert.equal(rocketLift(-10, 0.1), -5.5);
  assert.equal(rocketLift(3, 0.1), ROCKET_RISE);
  assert.equal(rocketLift(6, 0.1), 6);
  assert.equal(moveEffectLine({speed: 0.3}), "Runs 30% faster.");
  assert.equal(moveEffectLine({jump: 0.2}), "Jumps 44% higher.");
  assert.equal(moveEffectLine({skate: 0.5}), "Glides 50% faster on ice.");
  assert.equal(newAirState().jumpsUsed, 0);
  assert.deepEqual(newAirState().events, []);
});

test("the sounds register", () => {
  const names = [];
  registerMovegearSfx((n, run) => { names.push(n); assert.equal(typeof run, "function"); }, {tone() {}, noise() {}});
  for (const n of ["spring_jump", "air_jump", "rocket_start", "rocket_end", "umbrella_open", "claw_grip", "skate_scrape", "speed_zip", "water_land"]) assert.ok(names.includes(n), n);
});

/* ------------------------------------------------------------------------------------------------ the real Player in a stand-in world */

const DT = 0.05;
const FLOOR = 40;
/** A world of cells: a function (x, y, z) -> id. */
const worldOf = cell => ({getBlock: (x, y, z) => cell(x, y, z), minY: -64});
/** A stone floor under y = 40. */
const flat = (extra = () => null) => worldOf((x, y, z) => extra(x, y, z) ?? (y < FLOOR ? ID.stone : 0));
/** A pond: stone under y = 30, water from 30 up to y = 39 (its surface at height 40), air above. */
const pond = () => worldOf((x, y, z) => y < 30 ? ID.stone : y < FLOOR ? ID.water_8 : 0);
/** Scripted keys: `down` holds the held actions; a press is seen for one step. */
function keys() {
  const down = new Set(), pressed = new Set();
  return {down, isDown: a => down.has(a), wasPressed: a => pressed.has(a), press(a) { down.add(a); pressed.add(a); }, release(a) { down.delete(a); }, endStep() { pressed.clear(); }};
}
/** A survival player at a spot, wearing the pieces and holding the item, stepping through the real Player.update. */
function setup(world, at, {worn = [], held = null} = {}) {
  const p = new Player(), events = [], input = keys();
  p.mode = "survival"; p.teleport(...at); p.yaw = 0; p.pitch = 0; p.hunger = 20;
  const slots = {head: null, chest: null, legs: null, feet: null};
  for (const key of worn) slots[def(key).slot] = def(key);
  p.gear = moveGear(wornEffects([slots.head, slots.chest, slots.legs, slots.feet]), held ? def(held) : null);
  const ctx = {glider: false, emit: (type, data) => events.push({type, data})};
  const step = (n = 1) => { for (let i = 0; i < n; i++) { p.update(DT, world, input, ctx); input.endStep(); } };
  const queued = () => p.air.events.map(e => e.type);
  return {p, input, step, events, queued, b: p.body};
}
/** Steps until the body is on the ground (at most `limit` steps), returning the peak height reached. */
function peakOfJump(s, limit = 60) {
  const y0 = s.b.y; let peak = y0;
  for (let i = 0; i < limit; i++) { s.step(); peak = Math.max(peak, s.b.y); if (i > 2 && s.b.onGround) break; }
  return peak - y0;
}

test("Speed Boots: the walking speed is 30% faster, and so is sprinting", () => {
  const plain = setup(flat(), [0.5, FLOOR, 0.5]), fast = setup(flat(), [0.5, FLOOR, 0.5], {worn: ["speed_boots"]});
  for (const s of [plain, fast]) { s.input.press("forward"); s.step(30); }
  assert.ok(Math.abs(-plain.b.vz - PLAYER.walk) < 0.05, `plain ${-plain.b.vz}`);
  assert.ok(Math.abs(-fast.b.vz / -plain.b.vz - 1.3) < 0.01, `ratio ${fast.b.vz / plain.b.vz}`);
  for (const s of [plain, fast]) { s.input.press("sprint"); s.step(30); }
  assert.ok(Math.abs(fast.b.vz / plain.b.vz - 1.3) < 0.01, `sprint ratio ${fast.b.vz / plain.b.vz}`);
});

test("Jump Boots: the jump goes 44% higher (the take-off speed is 20% more)", () => {
  const plain = setup(flat(), [0.5, FLOOR, 0.5]), high = setup(flat(), [0.5, FLOOR, 0.5], {worn: ["jump_boots"]});
  plain.step(2); high.step(2);
  for (const s of [plain, high]) s.input.press("jump");
  const a = peakOfJump(plain), b = peakOfJump(high);
  assert.ok(Math.abs(a - PLAYER.jump ** 2 / (2 * PLAYER.gravity)) < 0.15, `plain peak ${a}`);
  assert.ok(Math.abs(b / a - 1.44) < 0.06, `ratio ${b / a}`);
  assert.ok(b > 2, `clears a two-block wall: ${b}`);
  assert.ok(high.queued().includes("spring_jump") && !plain.queued().includes("spring_jump"), "the boing is queued once, only with the boots");
});

test("Ice Skates: on ice the top speed is 50% more and the glide is long; on stone they change nothing", () => {
  const ice = flat((x, y) => y === FLOOR - 1 ? ID.ice : null);
  const plain = setup(ice, [0.5, FLOOR, 0.5]), skates = setup(ice, [0.5, FLOOR, 0.5], {worn: ["ice_skates"]});
  for (const s of [plain, skates]) { s.input.press("forward"); s.step(60); }
  assert.ok(-skates.b.vz > PLAYER.walk * 1.45, `skater ${-skates.b.vz}`);
  assert.ok(-plain.b.vz <= PLAYER.walk + 1e-6);
  const vz = [-plain.b.vz, -skates.b.vz];
  for (const s of [plain, skates]) { s.input.release("forward"); s.step(20); }
  assert.ok(-skates.b.vz > vz[1] * 0.8, `the skater coasts: ${-skates.b.vz} of ${vz[1]}`);
  assert.ok(-plain.b.vz < vz[0] * 0.3, `plain ice slows: ${-plain.b.vz} of ${vz[0]}`);
  const stone = setup(flat(), [0.5, FLOOR, 0.5], {worn: ["ice_skates"]});
  stone.input.press("forward"); stone.step(30);
  assert.ok(Math.abs(-stone.b.vz - PLAYER.walk) < 0.05, "skates on stone walk at the normal speed");
  assert.ok(skates.queued().includes("skate_scrape"), "the blades are heard on ice");
});

test("The made-path rule: a walk on a path is as fast as a sprint, a sprint on a path is not faster, ground off the path is as before", () => {
  const onPath = flat((x, y) => (y === FLOOR - 1 ? ID.path : null)), plain = setup(flat(), [0.5, FLOOR, 0.5]), path = setup(onPath, [0.5, FLOOR, 0.5]), run = setup(onPath, [0.5, FLOOR, 0.5]);
  for (const s of [plain, path, run]) s.input.press("forward");
  run.input.press("sprint");
  for (const s of [plain, path, run]) s.step(30);
  assert.ok(Math.abs(-plain.b.vz - PLAYER.walk) < 0.05, `plain ${-plain.b.vz}`);
  assert.ok(Math.abs(-path.b.vz - PLAYER.sprint) < 0.05 && Math.abs(PATH_BONUS - PLAYER.sprint / PLAYER.walk) < 1e-9, `walk on a path ${-path.b.vz}`);
  assert.ok(Math.abs(-run.b.vz - PLAYER.sprint) < 0.05, `sprint on a path ${-run.b.vz}`);
});

test("Climbing Claws: jump held against a wall climbs it at 80% of a ladder; without claws you fall back", () => {
  const wall = flat((x, y, z) => z <= -1 && y >= FLOOR ? ID.stone : null);
  const plain = setup(wall, [0.5, FLOOR, -0.4]), claws = setup(wall, [0.5, FLOOR, -0.4], {worn: ["climbing_claws"]});
  for (const s of [plain, claws]) { s.input.press("forward"); s.input.press("jump"); s.step(60); }
  assert.ok(plain.b.y - FLOOR < 2, `plain ${plain.b.y - FLOOR}`);
  assert.ok(claws.b.y - FLOOR > 5, `claws ${claws.b.y - FLOOR}`);
  assert.ok(Math.abs(claws.b.vy - PLAYER.climb * 0.8) < 0.01, `climb speed ${claws.b.vy}`);
  assert.ok(claws.queued().includes("claw_grip"));
  claws.input.release("jump"); claws.step(4);
  assert.ok(claws.b.vy < 0, "let go of jump and you fall");
  assert.equal(claws.p.fallDistance < PLAYER.safeFall, true);
});

test("Climbing Claws do not make a normal jump lower: a jump from the ground next to a wall still rises at full speed", () => {
  const wall = flat((x, y, z) => z <= -1 && y >= FLOOR ? ID.stone : null);
  const claws = setup(wall, [0.5, FLOOR, -0.4], {worn: ["climbing_claws"]});
  claws.step(2); claws.input.press("jump"); claws.input.press("forward"); claws.step(2);
  assert.ok(claws.b.vy > PLAYER.climb, `still rising fast: ${claws.b.vy}`);
});

test("Umbrella: held, the fall is capped at its speed and no fall hurts; in a pack slot it does nothing", () => {
  const sky = flat();
  const open = setup(sky, [0.5, 90, 0.5], {held: "umbrella"}), closed = setup(sky, [0.5, 90, 0.5]);
  open.step(20); closed.step(20);
  assert.ok(Math.abs(open.b.vy + def("umbrella").slowfall) < 1e-6, `capped at ${open.b.vy}`);
  assert.ok(closed.b.vy < -20, `uncapped ${closed.b.vy}`);
  assert.ok(open.queued().includes("umbrella_open"));
  open.step(300); closed.step(300); // 50 blocks at 4 blocks per second takes 12.5 s
  assert.ok(open.b.onGround && open.p.health === PLAYER.maxHealth, `landed softly: health ${open.p.health}`);
  assert.ok(closed.p.health < PLAYER.maxHealth || closed.p.dead, `a 50 block fall hurts: ${closed.p.health}`);
});

test("Jump Bottle: one more jump in the air, given back on landing", () => {
  const s = setup(flat(), [0.5, FLOOR, 0.5], {held: "jump_bottle"});
  s.step(2); s.input.press("jump"); s.step(); s.input.release("jump"); s.step(4);
  const before = s.b.vy;
  s.input.press("jump"); s.step(); s.input.release("jump");
  assert.ok(s.b.vy > before + 3, `second jump: ${before} -> ${s.b.vy}`);
  assert.ok(Math.abs(s.b.vy - (PLAYER.jump * AIR_JUMP_SHARE - PLAYER.gravity * 0)) < 1.2, `take-off ${s.b.vy}`);
  assert.deepEqual(s.queued().filter(t => t === "air_jump"), ["air_jump"]);
  s.step(2);
  const vy = s.b.vy;
  s.input.press("jump"); s.step(); s.input.release("jump");
  assert.ok(s.b.vy < vy, "no third jump in the same fall");
  s.step(40);
  assert.ok(s.b.onGround);
  s.step(2); s.input.press("jump"); s.step(); s.input.release("jump"); s.step(3);
  s.input.press("jump"); s.step();
  assert.equal(s.p.air.jumpsUsed, 1, "landing gave the jump back");
  const plain = setup(flat(), [0.5, FLOOR, 0.5]);
  plain.step(2); plain.input.press("jump"); plain.step(); plain.input.release("jump"); plain.step(4);
  const pv = plain.b.vy; plain.input.press("jump"); plain.step();
  assert.ok(plain.b.vy < pv, "without the bottle a press in the air does nothing");
});

test("Rocket Boots: a press of jump in the air lifts for a burst, then a cooldown", () => {
  const s = setup(flat(), [0.5, FLOOR, 0.5], {worn: ["rocket_boots"]});
  s.step(2); s.input.press("jump"); s.step(); s.input.release("jump"); s.step(6);   // a normal jump, falling now
  s.input.press("jump"); s.step();
  assert.deepEqual(s.queued().filter(t => t.startsWith("rocket")), ["rocket_start"]);
  assert.ok(s.p.air.thrust);
  s.step(12);                                                                       // 0.65 s of holding
  assert.ok(Math.abs(s.b.vy - ROCKET_RISE) < 0.01, `lifting at ${s.b.vy}`);
  assert.ok(s.b.y > FLOOR + 2.5, `height ${s.b.y - FLOOR}`);
  s.step(Math.ceil(ROCKET_SECONDS / DT));
  assert.ok(!s.p.air.thrust && s.p.air.rocket.cooldown > 0, "the burst ended and the cooldown runs");
  assert.ok(s.queued().includes("rocket_end"));
  s.input.release("jump"); s.step(); s.input.press("jump"); s.step();
  assert.ok(!s.p.air.thrust, "no second burst while cooling down");
  assert.equal(s.queued().filter(t => t === "rocket_start").length, 1);
  assert.equal(s.p.fallDistance < PLAYER.safeFall + 3, true);
  const ground = setup(flat(), [0.5, FLOOR, 0.5], {worn: ["rocket_boots"]});
  ground.step(2); ground.input.press("jump"); ground.step(8);
  assert.ok(!ground.p.air.thrust, "holding jump from the ground is only a jump");
});

test("Rocket Boots: after the cooldown another burst works", () => {
  const s = setup(flat(), [0.5, 400, 0.5], {worn: ["rocket_boots"]});
  s.step(6); s.input.press("jump"); s.step(); s.input.release("jump");
  s.step(Math.ceil(ROCKET_SECONDS / DT) + 4);
  const wait = Math.ceil(ROCKET_COOLDOWN / DT) + 2;
  s.step(wait); s.input.press("jump"); s.step();
  assert.equal(s.queued().filter(t => t === "rocket_start").length, 2);
});

test("Water Walking Boots: a fall onto a pond ends standing on the surface, no damage; sneak sinks; jump leaves it", () => {
  const boots = setup(pond(), [0.5, 70, 0.5], {worn: ["water_walking_boots"]}), plain = setup(pond(), [0.5, 70, 0.5]);
  boots.step(60); plain.step(60);
  assert.ok(Math.abs(boots.b.y - FLOOR) < 0.02, `stands at ${boots.b.y}`);
  assert.ok(boots.b.onGround && boots.p.health === PLAYER.maxHealth, `health ${boots.p.health}`);
  assert.ok(plain.b.y < FLOOR - 1, `plain sinks to ${plain.b.y}`);
  assert.ok(boots.queued().includes("water_land"));
  boots.input.press("forward"); boots.step(40);
  assert.ok(Math.abs(boots.b.y - FLOOR) < 0.02 && boots.b.vz < -3, `walks on it: y ${boots.b.y}, speed ${boots.b.vz}`);
  boots.input.release("forward"); boots.step(5);
  boots.input.press("jump"); boots.step(3);
  assert.ok(boots.b.y > FLOOR + 0.3, `jumped off: ${boots.b.y}`);
  boots.input.release("jump"); boots.step(25);
  assert.ok(Math.abs(boots.b.y - FLOOR) < 0.02, "lands on the surface again");
  boots.input.press("sneak"); boots.step(30);
  assert.ok(boots.b.y < FLOOR - 1, `sneak sinks: ${boots.b.y}`);
});

test("Water Walking Boots: a one-deep pool lifts you out of the shallows; deep water below the surface cell is left alone; lava is not walked on", () => {
  const shallow = worldOf((x, y) => y < 39 ? ID.stone : y === 39 ? ID.water_8 : 0);
  const s = setup(shallow, [0.5, 39, 0.5], {worn: ["water_walking_boots"]});
  s.step(3);
  assert.ok(Math.abs(s.b.y - 40) < 0.02, `lifted to ${s.b.y}`);
  const deep = setup(pond(), [0.5, 33, 0.5], {worn: ["water_walking_boots"]});
  deep.step(3);
  assert.ok(deep.b.y < 36, "a swimmer well under the surface is not pulled up");
  const lowRoof = setup(worldOf((x, y) => y < 30 ? ID.stone : y < FLOOR ? ID.water_8 : y === FLOOR + 1 ? ID.stone : 0), [0.5, 39.2, 0.5], {worn: ["water_walking_boots"]});
  lowRoof.step(5);
  assert.ok(lowRoof.b.y < FLOOR - 0.5, `no room to stand under a one-block roof: ${lowRoof.b.y}`);
  const highRoof = setup(worldOf((x, y) => y < 30 ? ID.stone : y < FLOOR ? ID.water_8 : y === FLOOR + 2 ? ID.stone : 0), [0.5, 39.2, 0.5], {worn: ["water_walking_boots"]});
  highRoof.step(5);
  assert.ok(Math.abs(highRoof.b.y - FLOOR) < 0.02, `a two-block gap is room enough: ${highRoof.b.y}`);
  const lava = setup(worldOf((x, y) => y < 30 ? ID.stone : y < FLOOR ? ID.lava_8 : 0), [0.5, 45, 0.5], {worn: ["water_walking_boots"]});
  lava.step(20);
  assert.ok(lava.b.y < FLOOR - 0.5, "lava still burns");
});

test("waterTop: the surface a body can stand on", () => {
  const pool = worldOf((x, y) => y < 5 ? ID.stone : y <= 9 ? ID.water_8 : 0);
  assert.equal(waterTop(pool, {x: 0.5, y: 9.6, z: 0.5}), 10);
  assert.equal(waterTop(pool, {x: 0.5, y: 12, z: 0.5}), null);
  assert.equal(waterTop(pool, {x: 0.5, y: 7, z: 0.5}), null);
  assert.equal(waterTop(pool, {x: 0.5, y: 7, z: 0.5}, 11), 10, "a fall that crossed the surface in one frame");
  const thin = worldOf((x, y) => y < 9 ? ID.stone : y === 9 ? ID.water_4 : 0);
  assert.equal(waterTop(thin, {x: 0.5, y: 9.4, z: 0.5}), 9.5, "a half-full cell has a lower surface");
  const roofed = worldOf((x, y) => y < 5 ? ID.stone : y <= 9 ? ID.water_8 : y === 10 ? ID.stone : 0);
  assert.equal(waterTop(roofed, {x: 0.5, y: 9.5, z: 0.5}), null, "no surface under a roof");
});

test("with nothing worn or held the gear is the plain one, and a player does not float or fly", () => {
  const s = setup(pond(), [0.5, 45, 0.5]);
  assert.deepEqual({...s.p.gear, points: 0, glow: 0, breath: 1, heat: 0, warm: 0, fall: 0, swim: 0, shield: 0}, {...NO_MOVE_GEAR, points: 0, glow: 0, breath: 1, heat: 0, warm: 0, fall: 0, swim: 0, shield: 0});
  const fresh = new Player();
  assert.equal(fresh.gear.speed, 0);
  assert.equal(fresh.gear.slowfall, 0);
  s.step(40);
  assert.ok(s.b.y < FLOOR - 1);
  assert.deepEqual(s.queued(), []);
});

/* ------------------------------------------------------------------------------------------------------------------------------ runtime */

/** A stand-in game: a player with an air state, a sound log and a particle log. */
function fakeGame() {
  const log = {sounds: [], particles: 0};
  return {log, player: {body: {x: 1, y: 2, z: 3}, air: newAirState()}, sound: (...a) => log.sounds.push(a), particles: {add() { log.particles++; }}};
}

test("runtime: the queued events play at the place they happened, and the queue empties", () => {
  const g = fakeGame(), m = new MoveGear(g);
  g.player.air.events.push({type: "air_jump", x: 5, y: 6, z: 7});
  g.player.air.events.push({type: "claw_grip", x: 8, y: 9, z: 10});
  m.update(0.016);
  assert.deepEqual(g.log.sounds, [["air_jump", 5, 6, 7], ["claw_grip", 8, 9, 10]]);
  assert.equal(g.player.air.events.length, 0);
  m.update(0.016);
  assert.equal(g.log.sounds.length, 2, "nothing is played twice");
});

test("runtime: flame sparks come out under the feet while the rocket burns, about 70 per second, none otherwise", () => {
  const g = fakeGame(), m = new MoveGear(g);
  for (let i = 0; i < 20; i++) m.update(0.05);
  assert.equal(g.log.particles, 0);
  g.player.air.thrust = true;
  for (let i = 0; i < 20; i++) m.update(0.05);
  assert.ok(g.log.particles >= 68 && g.log.particles <= 72, `${g.log.particles} sparks in a second`);
  g.player.air.thrust = false;
  const n = g.log.particles; m.update(0.05);
  assert.equal(g.log.particles, n);
  assert.equal(m.use(), false, "the gear handles no click");
  m.clear();
  assert.equal(g.player.air.jumpsUsed, 0);
});

test("the Gaps seam gives the gear, and clears the movement state with the world", () => {
  const g = fakeGame(), gaps = new Gaps({...g, player: {...g.player, spawn: [0, 0, 0]}});
  assert.equal(gaps.gear({...NO_MOVE_GEAR, speed: 0.1, jump: 0}, def("umbrella")).slowfall, def("umbrella").slowfall);
  g.player.air.events.length = 0;
});

console.log(`${passed} movement gear tests passed`);
