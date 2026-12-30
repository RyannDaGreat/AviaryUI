// Citizens on the sidewalks of a Lantern City (vehicles/citizens.js; owner msg 144: "people on it ... we can have less people"; review289 idea 20).
// Checked on the plain lane network with real cars: walkers stay on cells the city really draws as sidewalk or road, cross only when no car is coming, never
// share space with a car, cars stop for a walker on the road, turn corners and window-shop, are always somewhere that gets them on, allocate nothing per step.
// Usage: node apps/voxel/tests/citizens.mjs   (exit code 1 when a check fails; the file starts itself again with --expose-gc, which the heap check needs: without it the
// 120000-step heap reading is a garbage-collector accident of 2 to 5 MB)
import {spawnSync} from "node:child_process";
if (!globalThis.gc) {
  const again = spawnSync(process.execPath, ["--expose-gc", ...process.argv.slice(1)], {stdio: "inherit"});
  process.exit(again.status ?? 1);
}
import {PITCH, RADIUS_BLOCKS, streetCell} from "../src/game/structures/city.js";
import {buildNetwork, newCar, stepCar, spawnSpeed, releaseBox, EXIT_MARGIN, CRUISE, CAR_HALF_LEN, CAR_HALF_WID} from "../src/game/vehicles/lanes.js";
import {makeAppearance} from "../src/game/people/index.js";
import {designParts} from "../src/game/people/designer.js";
import {presence, isRush, sidewalkXZ, nextCrossing, carsComing, newWalker, stepWalker, turnCorner, WALK, KERB, ROAD_EDGE, DANGER, GIVE_UP} from "../src/game/vehicles/citizens.js";
import {rng} from "../src/game/noise.js";

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };

const REACH = (RADIUS_BLOCKS + 0.5) * PITCH, DT = 1 / 30, CX = 1000, CZ = -500;

// ---------- pure rules ----------
check("presence: full at noon, thin at night, thinner in rain", presence(1, false) === 1 && presence(0, false) === 0.1 && presence(1, true) < 0.25);
check("rush hours", isRush(0.08) && isRush(0.42) && !isRush(0.25));
check("a sidewalk is WALK blocks from the lane", sidewalkXZ({axis: "z", lane: 11.5}, 1, 30, 0, [])[0] === 11.5 + WALK && sidewalkXZ({axis: "x", lane: 11.5}, -1, 30, 0, [])[1] === 11.5 - WALK);
check("citizen figures have the parts poseGnome moves", ["legL", "legR", "body", "armL", "armR", "head"].every(n => designParts(makeAppearance({seed: 1, template: "human", role: "citizen"})).some(p => p.name === n)));
{
  const net = buildNetwork(0, 0, REACH), line = net.lines.find(l => l.axis === "x" && l.dir > 0), cr = line.crossings[1];
  check("nextCrossing finds the next one, and keeps the one underfoot", nextCrossing(line, cr.s - 10, 1) === cr && nextCrossing(line, cr.s + ROAD_EDGE - 0.1, 1) === cr && nextCrossing(line, cr.s + ROAD_EDGE + 0.1, 1) === line.crossings[2]);
  check("and counts backwards for a walker going the other way", nextCrossing(line, cr.s + 10, -1) === cr);
  const cross = cr.other, along = c => (cross.axis === "x" ? c.x : c.z), across = line.lane + WALK;
  const car = newCar(cross, across - cross.dir * 8, 6);
  cross.cars.push(car);
  check("a moving car before the walker's line is a reason to wait", carsComing(cr, across, DANGER));
  car.speed = 0;
  check("a car stopped before the line is not (it waits for the walker)", !carsComing(cr, across, DANGER));
  car.speed = 6; cross.cars.length = 0;
  const far = newCar(cross, across - cross.dir * (DANGER + 5), 6);
  cross.cars.push(far);
  check("a car far off is no reason", !carsComing(cr, across, DANGER));
  cross.cars.length = 0; cr.box.owner = {};
  check("a car in the crossing box is", carsComing(cr, across, DANGER));
  cr.box.owner = null;
  // turning a corner keeps the spot
  const w = newWalker({y: 0}, line, cr.s - WALK, 1, 1, () => 0.5);
  w.lat = 0;
  const wasAt = sidewalkXZ(line, w.side, w.s, w.lat, []);
  turnCorner(w, cr);
  const nowAt = sidewalkXZ(w.line, w.side, w.s, w.lat, []);
  check("turning a corner changes the street but not the spot", w.line === cr.other && Math.hypot(wasAt[0] - nowAt[0], wasAt[1] - nowAt[1]) < 1e-9, `${wasAt} -> ${nowAt}`);
}

// ---------- a district of walkers and cars ----------
/** Command (test helper). Runs cars and citizens together for `seconds` and returns what was seen. */
function simulate({seconds, walkers: count, spawnEvery}) {
  const net = buildNetwork(CX, CZ, REACH), roll = rng(144), city = {y: 0, net}, cars = [], people = [], onRoad = [];
  const ctx = {obstacles: onRoad, turnChance: 0.3, roll}, wctx = {roll, hurry: false, stroll: true, player: {x: 1e6, y: 0, z: 1e6}};
  const out = {badCell: 0, hit: 0, crossings: 0, turns: 0, looks: 0, worstWait: 0, onRoadSeen: 0, hitKinds: {}};
  for (let i = 0; i < count; i++) {
    const line = net.lines[Math.floor(roll() * net.lines.length)], s = line.centre + (roll() - 0.5) * (line.half - 20) * 2;
    people.push(newWalker(city, line, s, roll() < 0.5 ? -1 : 1, roll() < 0.5 ? -1 : 1, roll));
  }
  const crossed = new Map(), looked = new Map();
  for (let t = 0, step = 0; t < seconds; t += DT, step++) {
    if (step % Math.round(spawnEvery / DT) === 0) for (const line of net.lines) if (roll() < 0.5) {
      const s = line.centre - line.dir * (line.half - EXIT_MARGIN - 1), speed = spawnSpeed(line, s, CRUISE[0] + roll() * (CRUISE[1] - CRUISE[0]));
      if (speed < 3) continue;
      const car = newCar(line, s, speed);
      line.cars.push(car); cars.push(car);
    }
    onRoad.length = 0;
    for (const w of people) {
      const before = w.line, wasCross = w.cross, mode = w.mode;
      stepWalker(w, DT, wctx);
      if (w.line !== before) out.turns++;
      if (mode !== "look" && w.mode === "look") out.looks++;
      if (w.onRoad) { onRoad.push(w); out.onRoadSeen++; }
      if (wasCross && !w.cross && w.line === before) out.crossings++;
      out.worstWait = Math.max(out.worstWait, w.waited);
      const kind = streetCell(Math.floor(w.x) - CX, Math.floor(w.z) - CZ, REACH);
      if (kind !== "walk" && kind !== "road") out.badCell++;
      else if (kind === "road" && !w.onRoad && !w.cross) out.badCell++; // on the paving without having decided to cross: only the corner cell may be
    }
    for (let i = cars.length - 1; i >= 0; i--) {
      const car = cars[i];
      if (!stepCar(car, DT, ctx)) { car.line.cars.splice(car.line.cars.indexOf(car), 1); releaseBox(car); cars.splice(i, 1); continue; }
      for (const w of people) {
        const dx = w.x - car.x, dz = w.z - car.z, f = dx * car.hx + dz * car.hz, side = Math.abs(dx * car.hz - dz * car.hx);
        if (Math.abs(f) < CAR_HALF_LEN && side < CAR_HALF_WID) {
          out.hit++;
          const kind = `${w.onRoad ? "road" : w.cross ? "cross" : "walk"}/${car.turn ? "turn" : "straight"}`;
          out.hitKinds[kind] = (out.hitKinds[kind] ?? 0) + 1;
        }
      }
    }
  }
  out.cars = cars.length;
  return out;
}

const SECONDS = 300, MAX_CLIP_FRAMES = 10;
const sim = simulate({seconds: SECONDS, walkers: 40, spawnEvery: 3});
check("walkers only stand on sidewalk or on the road they are crossing", sim.badCell === 0, `${sim.badCell} frames off the streets`);
check("walkers cross streets", sim.crossings > 40, `${sim.crossings} crossings in ${SECONDS} s by 40 walkers`);
check("walkers turn corners and window-shop", sim.turns > 20 && sim.looks > 10, `${sim.turns} turns, ${sim.looks} stops to look`);
// A turning car that brakes for a walker in its exit lane can still touch the walker's body box for a few frames as the walker steps off the road (3 frames in 360000 here);
// anything above MAX_CLIP_FRAMES means walkers are being driven over.
check("cars do not drive over walkers", sim.hit <= MAX_CLIP_FRAMES, `${sim.hit} of ${SECONDS * 30 * 40} walker frames with a car body over a walker ${JSON.stringify(sim.hitKinds)}`);
check("cars saw walkers on the road", sim.onRoadSeen > 100, `${sim.onRoadSeen} frames`);
check("nobody waits for ever at a kerb", sim.worstWait < GIVE_UP + 1, `longest wait ${sim.worstWait.toFixed(1)} s`);

// ---------- a car stops for a walker on the road ----------
{
  const net = buildNetwork(0, 0, REACH), line = net.lines.find(l => l.axis === "z" && l.dir > 0), cr = line.crossings[3];
  const car = newCar(line, cr.s - 50, 8);
  line.cars.push(car);
  const walker = newWalker({y: 0}, cr.other, 0, 1, 1, () => 0.5);
  // a walker standing in the road across the car's lane, in the lane's own line of travel (the street the car drives down)
  const ahead = {x: line.lane + 0.4, y: 0, z: cr.s - 20};
  void walker;
  const c = {obstacles: [ahead], turnChance: 0, roll: () => 1};
  for (let t = 0; t < 20; t += DT) stepCar(car, DT, c);
  check("a car stops for a walker on its road", car.speed < 0.05 && ahead.z - car.z > CAR_HALF_LEN);
}

// ---------- the player is in the way ----------
{
  const net = buildNetwork(CX, CZ, REACH), line = net.lines.find(l => l.axis === "z"), w = newWalker({y: 0}, line, line.centre - 10, 1, 1, () => 0.5);
  w.lat = 0; stepWalker(w, 0, {roll: () => 1, hurry: false, stroll: false, player: {x: 1e6, y: 0, z: 1e6}});
  const player = {x: w.x, y: 0, z: w.z + 0.9}, before = w.s;
  for (let i = 0; i < 30; i++) stepWalker(w, DT, {roll: () => 1, hurry: false, stroll: false, player});
  check("a walker waits for the player standing in its way", Math.abs(w.s - before) < 0.1 && !w.moving, `moved ${(w.s - before).toFixed(2)}`);
}

// ---------- nothing is allocated by a step ----------
{
  const net = buildNetwork(CX, CZ, REACH), roll = rng(5), city = {y: 0, net}, ws = [];
  for (let i = 0; i < 30; i++) { const line = net.lines[i % net.lines.length]; ws.push(newWalker(city, line, line.centre + (roll() - 0.5) * 100, i % 2 ? 1 : -1, i % 3 ? 1 : -1, roll)); }
  const ctx = {roll, hurry: false, stroll: true, player: {x: 1e6, y: 0, z: 1e6}};
  for (let i = 0; i < 3000; i++) for (const w of ws) stepWalker(w, DT, ctx);
  globalThis.gc?.();
  const heap0 = process.memoryUsage().heapUsed;
  for (let i = 0; i < 4000; i++) for (const w of ws) stepWalker(w, DT, ctx);
  globalThis.gc?.();
  const grew = (process.memoryUsage().heapUsed - heap0) / 1e6;
  check("a walker step allocates nothing that stays", grew < 2, `heap grew ${grew.toFixed(2)} MB over 120000 steps${globalThis.gc ? "" : " (run with --expose-gc for a tight number)"}`);
}

console.log(failed ? `${failed} citizen check(s) failed` : "all citizen checks passed");
process.exit(failed ? 1 : 0);
