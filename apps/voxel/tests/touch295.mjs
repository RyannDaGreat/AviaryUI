/**
 * Touch controls (game/touch/): the stick, tap and hold, the pad layouts, the device rules, the Input hooks, and that every game action has a touch path.
 * Run: node tests/touch295.mjs
 */
import assert from "node:assert/strict";
import {stickVector, stickDirections, stickSprints, fingerPhase, isTap, lookGain, ringCentre, STICK_DEADZONE, SPRINT_PUSH} from "../src/game/touch/math.js";
import {controlContext, padsFor, sheetActions, CONTEXTS, MAIN, SIDE, GAP} from "../src/game/touch/pads.js";
import {deviceOfPointer, firstDevice, padsShown} from "../src/game/touch/mode.js";
import {ACTIONS, walkAxis, Input} from "../src/game/input.js";
import {applyLayout, movePad} from "../src/game/touch/pads.js";
import {nextState, AutoQuality, SLOW_FRAME, FAST_FRAME, DROP_AFTER, RISE_AFTER, STALL} from "../src/game/autoquality.js";
import {firstSettings, DEFAULT_SETTINGS} from "../src/game/settings.js";

let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.deepEqual(a, b, msg); checks++; };
const near = (a, b, msg, tol = 1e-9) => ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);

// stick maths
eq(stickVector(0, 0, 50), {x: 0, y: 0, push: 0, raw: 0}, "centre");
near(stickVector(0, -50, 50).y, 1, "full forward");
near(stickVector(50, 0, 50).x, 1, "full right");
near(stickVector(0, 50, 50).y, -1, "full back");
eq(stickVector(0, -50 * STICK_DEADZONE, 50).y, 0, "dead zone edge is zero");
ok(stickVector(0, -50 * 0.5, 50).y > 0 && stickVector(0, -50 * 0.5, 50).y < 0.5, "push grows from zero (dead zone stretched out)");
near(Math.hypot(stickVector(100, -100, 50).x, stickVector(100, -100, 50).y), 1, "diagonal far push is length 1");
near(stickVector(0, -100, 50).raw, 2, "raw passes 1");
for (let r = 0.2; r <= 1; r += 0.1) { const a = stickVector(0, -r * 50, 50).y, b = stickVector(0, -(r + 0.05) * 50, 50).y; ok(b >= a, "monotonic"); }

// digital actions and sprint hysteresis
eq(stickDirections({x: 0, y: 1}, {}).forward, true, "forward on");
eq(stickDirections({x: 0, y: 0.4}, {forward: true}).forward, true, "forward kept");
eq(stickDirections({x: 0, y: 0.4}, {}).forward, false, "forward not yet");
eq(stickDirections({x: 0, y: 0.2}, {forward: true}).forward, false, "forward off");
eq(stickSprints(SPRINT_PUSH + 0.01, {x: 0, y: 1}, false), true, "sprint");
eq(stickSprints(1.0, {x: 0, y: 1}, false), false, "full ring is not a sprint");
eq(stickSprints(1.5, {x: 1, y: 0}, false), false, "sideways is not a sprint");

// tap, hold, look
eq(fingerPhase(2, 100), "wait", "wait"); eq(fingerPhase(2, 400), "hold", "hold"); eq(fingerPhase(30, 100), "look", "look");
eq(isTap(3, 120), true, "tap"); eq(isTap(3, 400), false, "long press is not a tap"); eq(isTap(20, 100), false, "drag is not a tap");
near(lookGain(2), 2 * lookGain(1), "look gain scales");
eq(ringCentre(10, 0, 400, 60), 60, "ring pulled in left"); eq(ringCentre(395, 0, 400, 60), 340, "ring pulled in right");

// contexts and pads
eq(controlContext({}), "foot", "foot"); eq(controlContext({helmKind: "plane"}), "air", "plane"); eq(controlContext({helmKind: "boat"}), "water", "boat");
eq(controlContext({helmKind: "drive", driving: true}), "ground", "car"); eq(controlContext({ride: {coaster: false}}), "cart", "cart"); eq(controlContext({ride: {coaster: true}}), "coaster", "coaster");
eq(controlContext({seated: true}), "seat", "seated"); eq(controlContext({helmKind: "mystery"}), "air", "unknown helm");
eq(controlContext({boating: true, riding: true}), "boat", "a rowboat"); eq(padsFor("boat", {}).length, 5, "rowboat pads: Get out and the menu row");
const ids = list => list.map(p => p.id);
const rects = (pads, width, height) => pads.map(p => { const e = p.right, b = p.top === undefined ? p.bottom : height - p.top - p.size; return {id: p.id, x0: width - e - p.size, x1: width - e, y0: b, y1: b + p.size}; });
const overlap = (a, b) => a.x0 < b.x1 - 1e-9 && b.x0 < a.x1 - 1e-9 && a.y0 < b.y1 - 1e-9 && b.y0 < a.y1 - 1e-9;
const STATES = [{}, {creative: true}, {creative: true, flying: true}, {ammo: true}, {creative: true, ammo: true}];
for (const context of CONTEXTS) for (const state of STATES) {
  const pads = padsFor(context, state), list = ids(pads);
  eq(new Set(list).size, list.length, `unique ids in ${context} ${JSON.stringify(state)}`);
  for (const [w, h] of [[40, 12], [16.7, 8.4]]) { // a roomy screen, and an iPhone SE held sideways (667 x 335 CSS px under the app bar, 40 px units)
    const r = rects(pads, w, h);
    for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) ok(!overlap(r[i], r[j]), `${context} ${JSON.stringify(state)} ${w}x${h}: ${r[i].id} overlaps ${r[j].id}`);
  }
  for (const p of pads) ok(p.size >= SIDE, `${p.id} is at least a side button`);
}
ok(MAIN > SIDE && GAP > 0, "sizes");
eq(ids(padsFor("foot", {})), ["jump", "mine", "place", "sneak", "ride", "menu", "actions", "chat", "pack"], "foot pads");
eq(padsFor("foot", {flying: true, creative: true}).find(p => p.id === "jump").label, "Up", "flying jump is Up");
eq(padsFor("foot", {flying: true, creative: true}).find(p => p.id === "sneak").how, "hold", "flying sneak is held");
eq(padsFor("foot", {}).find(p => p.id === "sneak").how, "latch", "walking sneak latches");
eq(padsFor("air", {}).find(p => p.id === "mine").label, "Fire", "plane fires");
eq(ids(padsFor("coaster", {})), ["sneak", "menu", "actions", "chat", "pack"], "coaster needs one button");

// what a pad can fit: the foot layout must fit the screen of a small phone in landscape (844 x 390 CSS px, kit square 40 px, pad size 1, bar 40 px + hotbar)
{
  const unit = 40, width = 667, height = 375 - 40; // an iPhone SE in landscape, minus the app bar
  const r = rects(padsFor("foot", {creative: true, ammo: true}), width / unit, height / unit);
  for (const p of r) ok(p.x0 >= 0 && p.y0 >= 0 && p.y1 <= height / unit, `${p.id} fits an iPhone SE landscape`);
}

// every action has a touch path: a pad, the More sheet, the stick, the hotbar, or an app button
const everyPad = new Set();
for (const context of CONTEXTS) for (const state of STATES) padsFor(context, state).forEach(p => p.action && everyPad.add(p.action));
const photoPads = padsFor("foot", {photo: true}); photoPads.forEach(p => everyPad.add(p.action));
const onSheet = new Set(sheetActions(ACTIONS, padsFor("foot", {})).map(a => a.id));
const BY_STICK = new Set(["forward", "back", "left", "right", "sprint"]); // the stick; sprint also by pushing it far
const BY_HOTBAR = id => id.startsWith("slot");
const BY_APP = new Set(["inventory", "chat", "fullscreen"]); // the Pack and Chat pad buttons; the Fullscreen tile of the More sheet
const untouched = ACTIONS.filter(a => !everyPad.has(a.id) && !onSheet.has(a.id) && !BY_STICK.has(a.id) && !BY_HOTBAR(a.id) && !BY_APP.has(a.id)).map(a => a.id);
eq(untouched, [], "every action has a touch path");

// devices
eq(deviceOfPointer("touch"), "touch", "touch"); eq(deviceOfPointer("pen"), "touch", "pen"); eq(deviceOfPointer("mouse"), "mouse", "mouse");
eq(firstDevice({coarse: true, hover: false, maxTouchPoints: 5}), "touch", "phone"); eq(firstDevice({coarse: false, hover: true, maxTouchPoints: 0}), "mouse", "desktop");
eq(firstDevice({coarse: false, hover: false, maxTouchPoints: 5}), "touch", "iPad desktop site"); eq(firstDevice({coarse: true, hover: true, maxTouchPoints: 10}), "mouse", "touch laptop");
eq(padsShown("auto", "touch"), true, "auto touch"); eq(padsShown("auto", "keyboard"), false, "auto keyboard"); eq(padsShown("on", "mouse"), true, "on"); eq(padsShown("off", "touch"), false, "off");

// the Input hooks (a fake document: Input only needs these on the window)
globalThis.window = globalThis; globalThis.addEventListener = () => {}; globalThis.removeEventListener = () => {}; globalThis.requestAnimationFrame = fn => fn();
globalThis.document = {addEventListener() {}, removeEventListener() {}, pointerLockElement: null, exitPointerLock() {}};
const surface = {addEventListener() {}, removeEventListener() {}};
let lock = null;
const input = new Input(surface, {canCapture: () => true, onLockChange: l => { lock = l; }});
input.touchMode = true;
ok(!input.active(), "not live before capture");
input.capture(); ok(input.active() && lock === true, "touch capture goes live with no pointer lock");
input.setAction("jump", true); ok(input.isDown("jump") && input.wasPressed("jump"), "held action reads down and pressed");
input.endFrame(); input.setAction("jump", true); ok(input.isDown("jump") && !input.wasPressed("jump"), "a repeated hold is not a new press");
input.setAction("jump", false); ok(!input.isDown("jump"), "released");
input.tapAction("lamp"); ok(input.wasPressed("lamp"), "tap presses"); // the fake rAF ran at once, so it is released again
input.tapAction("drop", "Ctrl"); ok(input.wasPressed("drop", "Ctrl") && !input.wasPressed("drop"), "a chord tap is its own shortcut");
eq(walkAxis(input, "forward", "back"), 0, "no push");
input.stick.y = 0.4; near(walkAxis(input, "forward", "back"), 0.4, "analog push");
input.stick.y = 0; input.setAction("forward", true); eq(walkAxis(input, "forward", "back"), 1, "a key or held action is full speed");
input.setAction("forward", false);
input.lookPixels(10, -5, 2); near(input.look.dx, 20, "look x"); near(input.look.dy, -10, "look y");
input.release(); ok(!input.active() && lock === false, "release goes dormant"); eq(input.heldActions.size, 0, "release forgets holds");
eq(walkAxis({isDown: a => a === "back"}, "forward", "back"), -1, "stand-in input");

// the first visit on a phone starts light
eq(firstSettings({coarse: true, hover: false}).viewDistance, 4, "phone view distance"); eq(firstSettings({coarse: false, hover: true}).viewDistance, DEFAULT_SETTINGS.viewDistance, "desktop default");

// the layout editor: positions snap to the grid, stay on screen, and survive left-handed play
const view = {unit: 40, width: 800, height: 400, handed: "right"};
const jump = padsFor("foot", {}).find(p => p.id === "jump");
eq(JSON.stringify(movePad(jump, {x: -80, y: -40}, view)), JSON.stringify({right: jump.right + 2, bottom: jump.bottom + 1}), "move left and up");
eq(movePad(jump, {x: 4000, y: 0}, view).right, 0, "stops at the right edge");
eq(movePad(jump, {x: -4000, y: 0}, view).right, 800 / 40 - jump.size, "stops at the left edge");
eq(movePad(jump, {x: 7, y: 0}, view).right % GAP, 0, "snaps to the grid");
eq(movePad(jump, {x: 80, y: 0}, {...view, handed: "left"}).right, jump.right + 2, "left-handed counts from the left edge");
const menu = padsFor("foot", {}).find(p => p.id === "menu");
eq(movePad(menu, {x: 0, y: 40}, view).top, menu.top + 1, "the menu row moves by top");
eq(applyLayout(padsFor("foot", {}), {jump: {right: 3, bottom: 3}}).find(p => p.id === "jump").bottom, 3, "layout overrides a pad");
eq(applyLayout(padsFor("foot", {}), {}).find(p => p.id === "mine").bottom, padsFor("foot", {}).find(p => p.id === "mine").bottom, "no entry, the default place");

// automatic resolution: slow frames step the scale down, fast ones up (slower), stalls are ignored, the floor holds
const aq = new AutoQuality();
let changed = 0;
for (let t = 0; t < DROP_AFTER + 0.2; t += SLOW_FRAME * 1.5) changed += aq.update(SLOW_FRAME * 1.5, 0.1);
eq(changed, 1, "one step down after 3 s of slow frames"); near(aq.scale, 0.9, "down 10%");
for (let t = 0; t < 40; t += 0.01) aq.update(0.01, 0.1) && 0;
eq(aq.scale, 1, "back at the setting after fast frames, never above it");
aq.update(STALL * 2, 0.1); eq(aq.state.slow, 0, "a stall counts for nothing");
const low = new AutoQuality(); for (let t = 0; t < 600; t += 0.05) low.update(0.05, 0.3); near(low.scale, 0.3, "the floor holds");
ok(FAST_FRAME < SLOW_FRAME && RISE_AFTER > DROP_AFTER, "hysteresis: a gap between the thresholds, recovery slower than the drop");
ok(DEFAULT_SETTINGS.autoQuality === false && firstSettings({coarse: true, hover: false}).autoQuality === true, "auto resolution starts on for phones only");

console.log(`touch295: ${checks} checks passed`);
