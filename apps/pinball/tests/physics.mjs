/*
  Scripted physics checks. Run: node tests/physics.mjs
  1. Tunnelling: thousands of fast shots at a flipper in a sealed pocket; no ball may end up under the flipper.
  2. Cradle: a ball dropped on a held-up flipper settles to rest there.
  3. Plunger: a full pull launches the ball out of the lane and onto the playfield.
  4. Ramp: a hard shot climbs a ramp and comes out of its exit; a weak shot rolls back out of the mouth.
  5. Soak: a full standard table with random flipping for many simulated minutes: no NaN, no escaped ball.
*/
import {World, bounce} from "../src/game/physics.js";
import {mulberry32} from "../src/game/geom.js";
import {frame, bottom, W, H, CX} from "../src/game/tables/common.js";

let failures = 0;
const check = (ok, message) => { if (!ok) { failures++; console.log("FAIL:", message); } else console.log("ok:  ", message); };
const FPS = 60;

/** Command. Runs a world for `seconds` at a fixed frame rate (or random frame times when `jitter`). */
function run(world, seconds, {rng, jitter = false, onFrame} = {}) {
  let t = 0;
  while (t < seconds) {
    const dt = jitter ? 1 / 144 + rng() * (1 / 20 - 1 / 144) : 1 / FPS;
    onFrame?.(t, dt);
    world.update(dt);
    t += dt;
  }
}

// ---- 1. Tunnelling ----------------------------------------------------------------------------------------------
function pocketTable() {
  return {
    name: "pocket",
    parts: [
      {type: "wall", pts: [[8, 0], [8, 1040], [240, 1040], [240, 0], [8, 0]], layer: 2},
      {type: "wall", pts: [[8, 926], [133, 926]], layer: 0},
      {type: "flipper", id: "f", x: 137, y: 930, side: "left"},
      {type: "post", x: 120, y: 700, r: 12},
      {type: "bumper", x: 150, y: 640, r: 24},
      {type: "plunger", x: 400, y: 950},
    ],
  };
}

function tunnelTest(shots, jitter) {
  const rng = mulberry32(jitter ? 7 : 3);
  let tunnelled = 0, worst = 0;
  for (let n = 0; n < shots; n++) {
    const world = new World(pocketTable());
    const x = 40 + rng() * 190, y = 560 + rng() * 330;
    const speed = rng() < 0.5 ? rng() * 7000 : rng() * 1500;
    const angle = (Math.PI / 2) + (rng() - 0.5) * Math.PI * 1.1;
    world.addBall(x, y, Math.cos(angle) * speed, Math.sin(angle) * speed);
    const pressAt = rng() * 1.4, releaseAt = pressAt + 0.05 + rng() * 0.6;
    run(world, 2.6, {rng, jitter, onFrame: t => { world.input.left = t > pressAt && t < releaseAt; }});
    for (const ball of world.balls) {
      if (Number.isNaN(ball.x)) { tunnelled++; continue; }
      worst = Math.max(worst, ball.y);
      if (ball.y > 990 && ball.x > 40 && ball.x < 240) tunnelled++;
    }
    const gone = world.events.filter(e => e.type === "escaped" || e.type === "drain").length;
    if (gone) tunnelled++;
  }
  check(tunnelled === 0, `tunnelling: ${shots} ${jitter ? "jittery-frame" : "60 fps"} shots at a swinging flipper, ${tunnelled} balls got through`);
}

// ---- 2. Cradle --------------------------------------------------------------------------------------------------
function cradleTest() {
  const table = {name: "cradle", parts: [...frame(), ...bottom()]};
  const world = new World(table);
  world.addBall(190, 820, 0, 0);
  world.input.left = true;
  run(world, 6);
  const ball = world.balls[0];
  const speed = ball ? Math.hypot(ball.vx, ball.vy) : Infinity;
  check(ball && speed < 40, `cradle: ball held on a raised flipper rests (speed ${speed.toFixed(1)} u/s, at ${ball?.x.toFixed(0)},${ball?.y.toFixed(0)})`);
}

// ---- 3. Plunger -------------------------------------------------------------------------------------------------
function plungerTest() {
  for (const pull of [0.45, 0.8, 1]) {
    const world = new World({name: "plunge", parts: [...frame(), ...bottom()]});
    const ball = world.serve();
    world.input.plunger = true;
    run(world, pull * 0.85);
    world.input.plunger = false;
    let maxY = Infinity, inField = false;
    run(world, 3, {onFrame: () => { maxY = Math.min(maxY, ball.y); if (ball.x < 460 && ball.y < 400) inField = true; }});
    check(pull < 0.6 || inField, `plunger: pull ${pull} -> highest point y=${maxY.toFixed(0)}, reached the playfield: ${inField}`);
  }
}

// ---- 4. Ramp ----------------------------------------------------------------------------------------------------
function rampTest() {
  const parts = [...frame(), ...bottom(), {type: "ramp", id: "r", pts: [[239, 640], [239, 520], [239, 400]], width: 54, height: 40, smooth: false}];
  let made = 0, rolledBack = 0;
  for (const speed of [400, 700, 1000, 1600, 2600]) {
    const world = new World({name: "ramp", parts});
    world.addBall(239, 760, 0, -speed);
    run(world, 3);
    const types = world.events.map(e => e.type);
    const result = types.includes("ramp") ? "made it" : types.includes("rampBack") ? "rolled back" : types.includes("rampEnter") ? "stuck on" : "never entered";
    if (result === "made it") made++; else if (result === "rolled back") rolledBack++;
    console.log(`     ramp shot at ${speed} u/s: ${result}`);
  }
  check(made >= 2 && rolledBack >= 1, `ramp: strong shots exit (${made}), weak shots roll back (${rolledBack})`);
}

// ---- 5. Soak ----------------------------------------------------------------------------------------------------
function soakTest(minutes) {
  const rng = mulberry32(11);
  const table = {name: "soak", parts: [...frame(), ...bottom(),
    {type: "bumper", x: 200, y: 420, r: 26}, {type: "bumper", x: 290, y: 440, r: 26}, {type: "bumper", x: 245, y: 520, r: 26},
    {type: "spinner", x: 240, y: 300, length: 50}, {type: "saucer", id: "s", x: 120, y: 480}, {type: "target", a: [60, 600], b: [60, 660]}]};
  const world = new World(table);
  let launches = 0, drains = 0, nans = 0, escaped = 0, frames = 0;
  world.serve();
  for (let i = 0; i < minutes * 60 * FPS; i++) {
    if (world.balls.length === 0) { world.serve(); drains++; }
    const ball = world.balls[0];
    const inLane = ball && ball.x > 470 && ball.y > 900;
    world.input.plunger = inLane && (frames % 120) < 60 + rng() * 40;
    if (inLane && !world.input.plunger && world.plunger.pull > 0) launches++;
    world.input.left = rng() < 0.08 ? !world.input.left : world.input.left;
    world.input.right = rng() < 0.08 ? !world.input.right : world.input.right;
    world.update(1 / FPS);
    frames++;
    for (const event of world.takeEvents()) {
      if (event.type === "escaped") escaped++;
      if (event.type === "saucer") setTimeout(() => {}, 0);
    }
    if (world.heldBalls().length && rng() < 0.03) world.kick("s");
    for (const b of world.balls) if (!Number.isFinite(b.x + b.y + b.vx + b.vy)) nans++;
  }
  check(nans === 0 && escaped === 0, `soak: ${minutes} simulated minutes, ${drains} drains, ${nans} NaN, ${escaped} escaped balls`);
}

// ---- 0. Bounce maths --------------------------------------------------------------------------------------------
const hit = bounce(0, 500, 0, -1, 0, 0, 0.5, 0);
check(Math.abs(hit.vy + 250) < 1e-9 && hit.impact === 500, "bounce: a ball falling on a floor leaves at half speed");
check(bounce(0, 50, 0, -1, 0, 0, 0.5, 0).vy === 0, "bounce: a slow touch does not bounce");

const t0 = Date.now();
tunnelTest(3000, false);
tunnelTest(3000, true);
cradleTest();
plungerTest();
rampTest();
soakTest(20);
console.log(`${failures === 0 ? "ALL OK" : failures + " FAILED"} in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
process.exit(failures ? 1 : 0);
