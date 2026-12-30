// Following a villager: the wheel zoom (zoomStep), the free cursor of the input, and the rule that keeps a dragged panel's title bar inside the window (panelpos.js).
// Run: node tests/follow_view.mjs     Exit code 1 on a failure.
import {zoomStep, pullIn} from "../src/game/frontier/world/follow.js";
import {keepReachable, dragTo} from "../src/ui/panelpos.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

const out = zoomStep("orbit", 4, 1);
check(out.mode === "orbit" && out.distance > 4, `a notch down zooms out (${out.distance.toFixed(2)})`);
check(zoomStep("orbit", 4, -1).distance < 4, "a notch up zooms in");
check(zoomStep("orbit", 1000, 1).mode === "orbit", "no farthest distance");
check(zoomStep("orbit", 0.52, -1).mode === "eye", "zooming in through the head ends in the eyes");
check(zoomStep("eye", 4, -1).mode === "eye" && zoomStep("eye", 4, 1).mode === "orbit", "in the eyes the wheel up stays, the wheel down leaves");
check(pullIn(4, Infinity) === 4, "nothing in the way: the camera stands where it was wanted");
check(Math.abs(pullIn(4, 2) - 1.7) < 1e-9, "a roof 2 blocks off pulls the camera in under it");
check(pullIn(4, 0.1) === 0.5, "never nearer than the head");
let s = {mode: "orbit", distance: 4};
for (let i = 0; i < 40 && s.mode === "orbit"; i++) s = zoomStep(s.mode, s.distance, -1);
check(s.mode === "eye", "enough notches in reach the eyes");

check(JSON.stringify(keepReachable({x: -50, y: 900}, {w: 200, h: 40}, {w: 1280, h: 720})) === JSON.stringify({x: 0, y: 680}), "a dragged bar stays inside the window");
check(JSON.stringify(dragTo({x: 100, y: 100}, {x: 120, y: 110}, {x: 170, y: 150}, {w: 200, h: 40}, {w: 1280, h: 720})) === JSON.stringify({x: 150, y: 140}), "a drag moves the panel by the pointer's travel");

// The input: the free cursor needs no pointer lock, a drag looks, release (a menu) drops it and capture (the menu closing) brings it back.
const events = [];
globalThis.document = {pointerLockElement: null, addEventListener() {}, removeEventListener() {}, exitPointerLock() { events.push("exit"); }};
globalThis.window = {addEventListener() {}, removeEventListener() {}};
const {Input} = await import("../src/game/input.js");
const surface = {addEventListener() {}, removeEventListener() {}, requestPointerLock() { events.push("lock"); }};
const lockStates = [];
const input = new Input(surface, {canCapture: () => true, onLockChange: l => lockStates.push(l)});
input.setFreeCursor(true);
check(input.free && input.active() && lockStates.at(-1) === true && !events.includes("lock"), "free cursor: input live, no lock asked, the game told the pointer is in use");
input.mouseDown({button: 0, preventDefault() {}}); input.mouseMove({movementX: 10, movementY: 0});
check(input.look.dx === 10, "free cursor: a drag on the view looks");
input.mouseUp({button: 0}); input.mouseMove({movementX: 10, movementY: 0});
check(input.look.dx === 10, "free cursor: moving without the button does not look");
input.release();
check(!input.free && !input.active() && lockStates.at(-1) === false, "a menu opening drops the free cursor");
input.capture();
check(input.free && input.active() && !events.includes("lock"), "the menu closing brings it back (follow still wants it)");
input.setFreeCursor(false);
check(!input.free && !input.freeWanted && events.includes("lock"), "leaving asks for the pointer lock again");
console.log(failed ? `${failed} failed` : "follow view: ok");
process.exit(failed ? 1 : 0);
