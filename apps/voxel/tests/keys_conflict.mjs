// No game action shares a key with an App.svelte command. The game's Input claims every bound key (it cancels the keydown), so the
// command's shortcut would never fire: J (Warp) died that way when the ship rocket launcher took KeyJ.
// Run: node tests/keys_conflict.mjs     Exit code 1 when a check fails.
import {readFileSync} from "node:fs";
import {ACTIONS, Input, chordOf} from "../src/game/input.js";

const source = readFileSync(new URL("../src/ui/App.svelte", import.meta.url), "utf8");
/** The single-key shortcuts of every command that the page handles itself (not `native: true`, which the game's Input handles). */
const commandKeys = [...source.matchAll(/\{id: "([\w-]+)"[^\n]*?keys: \["([A-Za-z0-9]+)"\][^\n]*/g)]
  .filter(m => !m[0].includes("native: true")).map(m => ({id: m[1], key: m[2]}));
const codeOf = key => /^[A-Z]$/.test(key) ? `Key${key}` : /^\d$/.test(key) ? `Digit${key}` : key;

let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };

check("found the page's commands", commandKeys.length >= 4, commandKeys.map(c => `${c.id}=${c.key}`).join());
for (const {id, key} of commandKeys) {
  const clash = ACTIONS.filter(a => a.key === codeOf(key)).map(a => a.id);
  check(`command ${id} (${key}) shares its key with no game action`, !clash.length, clash.join());
}
// CHORDS: a key pressed with Ctrl, Alt or Meta held is a different shortcut, never the plain key (Ctrl+V must not change the view, which V does). Shift is the Sneak key: it only
// separates the shortcuts of PLAIN_ACTIONS from the plain key. Driven through the real Input class with synthetic key events.
globalThis.window = new EventTarget(); globalThis.document = new EventTarget();
const surface = new EventTarget();
const input = new Input(surface, {canCapture: () => false});
input.scripted = true;
const key = (type, code, mods = {}) => { const e = Object.assign(new Event(type, {cancelable: true}), {code, repeat: false, ctrlKey: false, altKey: false, shiftKey: false, metaKey: false}, mods); window.dispatchEvent(e); return e; };
/** Presses a key with modifiers in one frame; returns what the actions read and whether the game swallowed the event (the browser would not paste, etc.). */
const press = (code, mods, actions) => {
  const e = key("keydown", code, mods), read = Object.fromEntries(actions.map(a => [a, input.wasPressed(a)]));
  const held = Object.fromEntries(actions.map(a => [a, input.isDown(a)]));
  key("keyup", code, mods); input.endFrame();
  return {read, held, swallowed: e.defaultPrevented};
};
const readOf = (code, mods, action) => press(code, mods, [action]);

check("chordOf names the modifiers in a fixed order", chordOf({code: "KeyV", metaKey: true, shiftKey: true, ctrlKey: true}) === "Ctrl+Shift+Meta");
check("pressing a modifier key alone has no chord", chordOf({code: "ShiftLeft", shiftKey: true}) === "");
check("plain V changes the view", readOf("KeyV", {}, "camera2").read.camera2 === true);
for (const mods of [{ctrlKey: true}, {altKey: true}, {metaKey: true}, {shiftKey: true}]) {
  const name = Object.keys(mods)[0].replace("Key", "");
  const r = readOf("KeyV", mods, "camera2");
  check(`${name}+V does not change the view`, r.read.camera2 === false && r.held.camera2 === false);
}
check("Ctrl+V is left to the browser (paste works)", readOf("KeyV", {ctrlKey: true}, "camera2").swallowed === false);
check("plain V is taken by the game", readOf("KeyV", {}, "camera2").swallowed === true);
for (const [action, code] of [["forward", "KeyW"], ["left", "KeyA"], ["back", "KeyS"], ["right", "KeyD"]]) {
  check(`Ctrl+${code} does not walk (${action})`, readOf(code, {ctrlKey: true}, action).held[action] === false);
  check(`Shift+${code} (sneaking) still walks (${action})`, readOf(code, {shiftKey: true}, action).held[action] === true);
}
check("Q drops one", readOf("KeyQ", {}, "drop").read.drop === true);
check("Ctrl+Q is its own chord: the whole stack, not Q", (r => r.drop === false)(readOf("KeyQ", {ctrlKey: true}, "drop").read));
{
  key("keydown", "KeyQ", {ctrlKey: true});
  check("Ctrl+Q reads as the Ctrl chord of Drop", input.wasPressed("drop", "Ctrl") === true && input.wasPressed("drop") === false);
  key("keyup", "KeyQ", {ctrlKey: true}); input.endFrame();
}
check("sneak + X still reloads or cycles ammo (a play control)", readOf("KeyX", {shiftKey: true}, "reload").read.reload === true);
check("Shift+E does not open the pack (a shortcut)", readOf("KeyE", {shiftKey: true}, "inventory").read.inventory === false);
{
  key("keydown", "AltLeft", {altKey: true}); key("keydown", "KeyW", {altKey: true});
  check("Alt then W is the Alt chord of Forward (the helm reads it), not plain Forward", input.isDown("forward") === false && input.isDown("forward", "Alt") === true);
  key("keyup", "KeyW", {altKey: true}); key("keyup", "AltLeft"); input.endFrame();
}
check("the Shift key itself still sneaks", (() => { key("keydown", "ShiftLeft", {shiftKey: true}); const on = input.isDown("sneak"); key("keyup", "ShiftLeft"); return on; })());
check("the Ctrl key itself is a plain press", (() => { input.bindings.sprint = "ControlLeft"; key("keydown", "ControlLeft", {ctrlKey: true}); const on = input.isDown("sprint"); key("keyup", "ControlLeft"); return on; })());
process.exit(failed ? 1 : 0);
