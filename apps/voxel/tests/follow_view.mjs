// Following a villager: the wheel zoom (zoomStep), the free cursor of the input, and the rule that keeps a dragged panel's title bar inside the window (panelpos.js).
// Run: node tests/follow_view.mjs     Exit code 1 on a failure.
import assert from "node:assert/strict";
import {zoomStep, pullIn, clearestYaw, frameAct, frameYaws, pointOf, probesOf, followSpot, cellsAround, raisedPitches, orbitOffset} from "../src/game/frontier/world/follow.js";
import {keepReachable, dragTo} from "../src/ui/panelpos.js";

{
  const probes = probesOf([10, 5, 20]);
  assert.equal(probes.length, 7, "the middle and six points round it");
  assert.deepEqual(probes[0], [10, 5, 20], "the first is the middle itself");
  assert.ok(probes.some(p => p[1] > 5) && probes.some(p => p[0] < 10) && probes.some(p => p[2] > 20), "above, to a side and in front of it");
}
let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

const out = zoomStep("orbit", 4, 1);
check(out.mode === "orbit" && out.distance > 4, `a notch down zooms out (${out.distance.toFixed(2)})`);
check(zoomStep("orbit", 4, -1).distance < 4, "a notch up zooms in");
check(zoomStep("orbit", 1000, 1).mode === "orbit", "no farthest distance");
check(zoomStep("orbit", 0.52, -1).mode === "eye", "zooming in through the head ends in the eyes");
check(zoomStep("eye", 4, -1).mode === "eye" && zoomStep("eye", 4, 1).mode === "orbit", "in the eyes the wheel up stays, the wheel down leaves");
check(clearestYaw(1, () => 4) === 1, "room behind the resident: the camera keeps the player's angle");
check(clearestYaw(0, yaw => (yaw === 0 ? 0.5 : yaw === 0.5 ? 1 : 3)) === -0.5, "a wall a hand's breadth behind: the camera goes round to the first angle with room");
check(clearestYaw(0, yaw => (yaw === 0 ? 0.5 : yaw === Math.PI ? 1.5 : 0.8)) === Math.PI, "room nowhere comfortable: the angle with the most room");
check(pullIn(4, Infinity) === 4, "nothing in the way: the camera stands where it was wanted");
check(Math.abs(pullIn(4, 2) - 1.7) < 1e-9, "a roof 2 blocks off pulls the camera in under it");
check(pullIn(4, 0.1) === 0.5, "never nearer than the head");
let s = {mode: "orbit", distance: 4};
for (let i = 0; i < 40 && s.mode === "orbit"; i++) s = zoomStep(s.mode, s.distance, -1);
check(s.mode === "eye", "enough notches in reach the eyes");

check(JSON.stringify(keepReachable({x: -50, y: 900}, {w: 200, h: 40}, {w: 1280, h: 720})) === JSON.stringify({x: 0, y: 680}), "a dragged bar stays inside the window");
check(JSON.stringify(dragTo({x: 100, y: 100}, {x: 120, y: 110}, {x: 170, y: 150}, {w: 200, h: 40}, {w: 1280, h: 720})) === JSON.stringify({x: 150, y: 140}), "a drag moves the panel by the pointer's travel");

// the camera frames the actor and the thing from the side, far enough back, with a clear line to both
{
  const a = [0, 1, 0], t = [10, 1, 0], f = frameAct(a, t, 1.5, 4, () => true);
  check(JSON.stringify(f.focus) === JSON.stringify([5, 1, 0]), "focus between them"); assert.ok(f.distance >= 5); assert.ok(Math.abs(Math.abs(Math.sin(f.yaw)) - 0) < 1e-9 || Math.abs(Math.cos(f.yaw)) < 1e-9, "across the line");
  assert.equal(frameAct(a, [90, 1, 0], 0, 4, () => true), null, "travelling: not framed");
  const blocked = frameAct(a, t, 1.5, 4, (cam, p) => cam[2] < 0 ? true : false);
  assert.ok(blocked && blocked.yaw !== f.yaw, "the first side is blocked: the other side is taken");
  assert.equal(pointOf({x: 3, y: 40, z: 5}).join(), "3.5,40.5,5.5");
  assert.equal(frameYaws(0, -1.5)[0] < 0, true);
}

// A tree stands between the camera and the hunter (hunt watch test: the camera ended inside trunks): the camera goes where the whole figure is in view and the lens touches nothing.
{
  const TRUNK = new Set(["0,1,3", "0,2,3", "0,3,3", "0,4,3"]), SHRUB = "1,1,3"; // a 4 block trunk 3 blocks behind the hunter (the camera's side is +z), beside it a one block stump
  const solidAt = (x, y, z) => TRUNK.has(`${x},${y},${z}`) || `${x},${y},${z}` === SHRUB;
  const clearLine = (camera, point) => { // a ray sampled every 0.1 block: no solid cell between
    const d = point.map((v, i) => v - camera[i]), len = Math.hypot(...d);
    for (let t = 0; t < len; t += 0.1) if (solidAt(...camera.map((v, i) => Math.floor(v + d[i] / len * t)))) return false;
    return true;
  };
  const clear = (camera, point) => probesOf(point).every(q => clearLine(camera, q)), open = camera => cellsAround(camera, 0.5).every(c => !solidAt(...c));
  const hunter = [0.5, 1.9, 0.5];
  assert.equal(clear([0.5, 2.5, 2.5], hunter), true, "test scene: a camera between the trunk and the hunter sees him");
  assert.equal(clear([0.5, 2.5, 4.5], hunter), false, "test scene: the trunk 3 blocks behind the hunter hides him from a camera on its far side");
  const cameraOf = (focus, s) => { const back = orbitOffset(s.yaw, s.pitch, -1); return focus.map((v, i) => v + back[i] * s.distance); };
  const spot = followSpot(hunter, 3.14, -0.3, 4, clear, open), camera = cameraOf(hunter, spot); // yaw 0 puts the camera at +z, beyond the trunk (the bad side); yaw 3.14 at -z, the open side
  assert.ok(clear(camera, hunter) && open(camera), `the camera stands where he is in view and the lens is free (${camera.map(v => v.toFixed(1))})`);
  const bad = followSpot(hunter, 0, -0.3, 4, clear, open);
  assert.ok(bad && (bad.yaw !== 0 || bad.distance < 4 || bad.pitch !== -0.3), "the player's own view (behind the trunk) is not kept");
  assert.ok(clear(cameraOf(hunter, bad), hunter) && open(cameraOf(hunter, bad)), "and the spot taken instead has him in view and a free lens");
  assert.equal(followSpot(hunter, 0, -0.3, 4, () => false, open), null, "nothing seen from anywhere: no spot (the caller keeps its pulled-in camera)");
  const act = frameAct(hunter, [0.5, 1.9, -9.5], 0, 4, clear, open);
  assert.ok(act && clear(cameraOf(act.focus, act), hunter) && open(cameraOf(act.focus, act)), "framing an act with the tree about: the camera has the hunter in view and a free lens");
  assert.deepEqual(cellsAround([3.5, 10.5, 3.5], 0.5), [[3, 10, 3]]);
  assert.equal(cellsAround([3.9, 10.5, 3.5], 0.5).length, 2);
  assert.ok(raisedPitches(-0.3)[1] < -0.3 && raisedPitches(-1.5).every(p => p >= -Math.PI / 2));
}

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
