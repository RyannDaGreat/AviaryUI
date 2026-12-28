// Street traffic (vehicles/lanes.js, vehicles/traffic.js; owner msg 144: "taxis and cars and people on it, without being too laggy"; review289 idea 21).
// Rules checked on the plain lane network: one-way streets that flip, crossing boxes held by one car at a time, gaps, turns on quarter circles, stopping for an
// obstacle (the player), no deadlock over minutes of simulated traffic, and nothing allocated by a step.
// Usage: node apps/voxel/tests/traffic.mjs   (exit code 1 when a check fails)
import {PITCH, RADIUS_BLOCKS} from "../src/game/structures/city.js";
import {lineOffsets, laneDirection, ringSpot, visibleLength, followSpeed, buildNetwork, newCar, spawnSpeed, stepCar, turnPose, releaseBox, firstAhead, brakeSpeed, BOX_HALF, CAR_HALF_LEN, MIN_GAP, STOP_GAP, EXIT_MARGIN, CRUISE, STUCK_SECONDS} from "../src/game/vehicles/lanes.js";
import {rng} from "../src/game/noise.js";
import {applyPose} from "../src/game/vehicles/traffic.js";
import {assemblyOrigin} from "../src/game/vehicles/drive.js";
import {carBlocks, CAR_COLOURS, TAXI_COLOUR} from "../src/game/vehicles/models.js";
import {ID} from "../src/game/blocks.js";

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };

const REACH = (RADIUS_BLOCKS + 0.5) * PITCH, DT = 1 / 30, SIM_SECONDS = 400, CHECK_RADIUS = 2.4;
const CX = 1000, CZ = -500;

// ---------- the network ----------
check("street offsets", JSON.stringify(lineOffsets(REACH)) === JSON.stringify([-55, -33, -11, 11, 33, 55]));
const offsets = lineOffsets(REACH);
check("neighbouring streets run opposite ways", offsets.every((c, i) => i === 0 || laneDirection(c) !== laneDirection(offsets[i - 1])));
const net = buildNetwork(CX, CZ, REACH);
check("12 lanes, 32 crossings", net.lines.length === 12 && net.boxes.length === 32, `${net.lines.length} lanes, ${net.boxes.length} boxes`);
check("every crossing is on two lanes that cross at right angles", net.lines.every(l => l.crossings.every(c => c.other.axis !== l.axis && c.other.crossings.some(o => o.box === c.box))));
check("crossings are in order", net.lines.every(l => l.crossings.every((c, i) => i === 0 || c.s > l.crossings[i - 1].s)));
const first = net.lines.find(l => l.axis === "z" && l.dir > 0);
check("firstAhead", first.crossings[firstAhead(first, CZ - 100)].s > CZ - 100 && firstAhead(first, CZ + 100) === -1);
const arc = [];
const mid = turnPose(0, 0, 0, -1, 1, 0, 0.5, arc).map(v => +v.toFixed(3));
check("a quarter turn bends from north-bound to east-bound", mid[2] > 0.6 && mid[2] < 0.8 && mid[3] < -0.6 && mid[3] > -0.8, `heading ${mid[2]}, ${mid[3]}`);
check("brakeSpeed stops in its gap", Math.abs(brakeSpeed(3) - 6) < 1e-9 && brakeSpeed(-1) === 0);

// ---------- where cars appear ----------
{
  const n = buildNetwork(0, 0, REACH), line = n.lines.find(l => l.axis === "z" && l.c === 11), rolls = [0, 0.25, 0.5, 0.75, 0.999];
  const spots = rolls.flatMap(r1 => rolls.map(r2 => ringSpot(line, line.lane + 3, 5, 40, 70, r1, r2))).filter(s => !Number.isNaN(s));
  check("ring spots lie 40 to 70 blocks from the player", spots.length > 10 && spots.every(s => { const d = Math.hypot(3, s - 5); return d >= 39.99 && d <= 70.01; }), `${spots.length} spots`);
  check("no ring spot when the street misses the ring", Number.isNaN(ringSpot(line, line.lane + 100, 0, 40, 70, 0.5, 0.5)));
  check("visibleLength is the chord cut to the paving", Math.abs(visibleLength(line, line.lane, 0, 20) - 40) < 1e-9 && visibleLength(line, line.lane + 30, 0, 20) === 0 && visibleLength(line, line.lane, 0, 500) <= 2 * line.half + 1e-9);
  check("a car cannot appear in a crossing or on another car", spawnSpeed(line, line.crossings[2].s, 8) === 0 && (() => { const c = newCar(line, line.centre, 8); line.cars.push(c); const r = spawnSpeed(line, line.centre + 3, 8); line.cars.length = 0; return r === 0; })());
  check("a car appears rolling when there is room, slower when it must stop soon", spawnSpeed(line, line.centre - line.dir * 70, 8) === 8 && spawnSpeed(line, line.crossings[2].s - line.dir * 8, 8) < 8);
  check("followSpeed", followSpeed(0, 0) === 0 && Math.abs(followSpeed(3, 0) - 6) < 1e-9 && followSpeed(0, 5) === 5);
}

// ---------- cars as blocks, and their pose ----------
{
  const boxOk = list => list.every(([x, y, z]) => Math.abs(x) <= 1 && z >= -2 && z <= 2 && y >= 0 && y <= 3);
  check("cars are 3 wide and 5 long, as lanes.js assumes", [...CAR_COLOURS, TAXI_COLOUR].every(c => boxOk(carBlocks(c, c === TAXI_COLOUR))));
  check("every car colour is a real block", [...CAR_COLOURS, TAXI_COLOUR].every(c => ID[`plaster_${c}`] > 0));
  check("a taxi is yellow with a lit roof sign, a car has none", carBlocks(TAXI_COLOUR, true).some(b => b[3] === ID.lumen) && !carBlocks("red").some(b => b[3] === ID.lumen));
  const pose = (hx, hz) => { const asm = {pos: [0, 0, 0], quat: [0, 0, 0, 1]}; applyPose({x: 10.5, z: -4.5, hx, hz}, asm, 57); return asm; };
  const same = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 1e-9);
  check("a car heading north has the assembly origin half a block off its middle", same(pose(0, -1).pos, [10, 57, -5]) && same(pose(0, -1).quat, [0, 0, 0, 1]));
  check("a car heading west or east matches the driving code's origin", [[-1, 0, Math.PI / 2], [1, 0, -Math.PI / 2], [0, 1, Math.PI]].every(([hx, hz, yaw]) => same(pose(hx, hz).pos, assemblyOrigin([10.5, 57, -4.5], yaw))));
}

// ---------- traffic simulation ----------
/** Query (test helper). Smallest distance between the bodies (three circles each) of two cars. */
const bodyGap = (a, b) => {
  if (Math.abs(a.x - b.x) > 8 || Math.abs(a.z - b.z) > 8) return Infinity; // far apart: the circles cannot be close
  let best = Infinity;
  for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) best = Math.min(best, Math.hypot(a.x + a.hx * i * 1.6 - b.x - b.hx * j * 1.6, a.z + a.hz * i * 1.6 - b.z - b.hz * j * 1.6));
  return best;
};

/** Command (test helper). Drives cars for `seconds` on a fresh network with a spawner and returns what was seen. `unstick` removes a car that has waited STUCK_SECONDS (traffic.js does the same, away from the player). */
function simulate({seconds, spawnEvery, spawnChance, unstick}) {
  const net = buildNetwork(CX, CZ, REACH), roll = rng(289), cars = [], ctx = {obstacles: [], turnChance: 0.4, roll};
  const out = {minGap: Infinity, worst: null, boxClash: 0, maxStill: 0, passed: 0, turned: 0, removed: 0, mostCars: 0};
  for (let t = 0, step = 0; t < seconds; t += DT, step++) {
    if (step % Math.round(spawnEvery / DT) === 0) for (const line of net.lines) if (roll() < spawnChance) {
      const s = line.centre - line.dir * (line.half - EXIT_MARGIN - 1), speed = spawnSpeed(line, s, CRUISE[0] + roll() * (CRUISE[1] - CRUISE[0]));
      if (speed < 3) continue;
      const car = newCar(line, s, speed);
      line.cars.push(car); cars.push(car);
    }
    for (let i = cars.length - 1; i >= 0; i--) {
      const car = cars[i], before = car.line, stays = stepCar(car, DT, ctx);
      if (car.line !== before && !car.turn) out.turned++;
      out.maxStill = Math.max(out.maxStill, car.still);
      const stuck = unstick && car.still > STUCK_SECONDS;
      if (!stays || stuck) { car.line.cars.splice(car.line.cars.indexOf(car), 1); releaseBox(car); cars.splice(i, 1); if (stays) out.removed++; else out.passed++; }
    }
    out.mostCars = Math.max(out.mostCars, cars.length);
    for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
      const g = bodyGap(cars[i], cars[j]);
      if (g < out.minGap) { out.minGap = g; out.worst = [cars[i].line.c, cars[j].line.c, +cars[i].x.toFixed(1), +cars[i].z.toFixed(1), +t.toFixed(1)]; }
    }
    for (const box of net.boxes) {
      let inside = 0;
      for (const car of cars) if (Math.abs(car.x - box.x) < BOX_HALF && Math.abs(car.z - box.z) < BOX_HALF) inside++;
      if (inside > 1) out.boxClash++;
    }
  }
  return out;
}

// the density traffic.js aims for (one car per ~40 blocks of street), then a rush hour three times as dense that jams on purpose
const normal = simulate({seconds: SIM_SECONDS, spawnEvery: 3, spawnChance: 0.6, unstick: false});
check("cars drove the whole district", normal.passed > 100, `${normal.passed} cars left the far end in ${SIM_SECONDS} s (most at once: ${normal.mostCars})`);
check("cars turned corners", normal.turned > 30, `${normal.turned} turns`);
check("no two cars overlap", normal.minGap > CHECK_RADIUS, `closest bodies ${normal.minGap.toFixed(2)} blocks apart (${JSON.stringify(normal.worst)})`);
check("one car at a time in a crossing", normal.boxClash === 0, `${normal.boxClash} frames with two car middles in one box`);
check("nobody waits long at normal density", normal.maxStill < STUCK_SECONDS / 2, `longest wait ${normal.maxStill.toFixed(1)} s`);
const jam = simulate({seconds: SIM_SECONDS, spawnEvery: 1.5, spawnChance: 0.6, unstick: true});
check("a rush hour jams but never overlaps and never boxes two cars in", jam.minGap > CHECK_RADIUS && jam.boxClash === 0, `${jam.mostCars} cars at once, closest ${jam.minGap.toFixed(2)}, ${jam.boxClash} box clashes`);
check("and the stuck-car rule keeps it flowing", jam.passed > 100, `${jam.passed} cars through, ${jam.removed} removed after ${STUCK_SECONDS} s`);

// ---------- stopping for the player ----------
{
  const n = buildNetwork(0, 0, REACH), line = n.lines.find(l => l.axis === "z" && l.dir > 0), car = newCar(line, -60, 8);
  line.cars.push(car);
  const player = {x: line.lane + 0.3, y: 0, z: -20};
  const c = {obstacles: [player], turnChance: 0, roll: () => 1};
  for (let t = 0; t < 20; t += DT) stepCar(car, DT, c);
  const gap = player.z - car.z - CAR_HALF_LEN;
  check("a car stops before the player", car.speed < 0.05 && gap > 0.3 && gap < STOP_GAP + 1.5, `stopped ${gap.toFixed(2)} blocks short`);
  c.obstacles = [];
  for (let t = 0; t < 4; t += DT) stepCar(car, DT, c);
  check("and drives on when the way is clear", car.speed > 2, `speed ${car.speed.toFixed(1)}`);
  const beside = {x: line.lane + 4, y: 0, z: car.z + 6}, c2 = {obstacles: [beside], turnChance: 0, roll: () => 1}, v0 = car.speed;
  for (let t = 0; t < 1; t += DT) stepCar(car, DT, c2);
  check("a walker on the pavement beside the lane does not stop it", car.speed >= v0);
}

// ---------- a player in the crossing keeps cars out ----------
{
  const n = buildNetwork(0, 0, REACH), line = n.lines.find(l => l.axis === "x" && l.dir > 0), cr = line.crossings[1];
  const car = newCar(line, cr.s - 40, 8);
  line.cars.push(car);
  const player = {x: cr.box.x + 0.5, y: 0, z: cr.box.z + 0.5};
  const c = {obstacles: [player], turnChance: 0, roll: () => 1};
  for (let t = 0; t < 20; t += DT) stepCar(car, DT, c);
  check("a car waits at a crossing while the player stands in it", car.speed < 0.05 && car.x < cr.box.x - BOX_HALF, `nose at ${(car.x + CAR_HALF_LEN - cr.box.x).toFixed(2)} from the middle`);
  check("and does not hold the box", car.holds === null && cr.box.owner === null);
}

// ---------- nothing is allocated by a step ----------
{
  const n = buildNetwork(0, 0, REACH), line = n.lines.find(l => l.axis === "z" && l.dir > 0), car = newCar(line, -70, 8);
  line.cars.push(car);
  const c = {obstacles: [{x: 99, y: 0, z: 99}], turnChance: 0.5, roll: () => 0.3};
  for (let i = 0; i < 2000; i++) stepCar(car, DT, c); // warm up
  globalThis.gc?.();
  const before = process.memoryUsage().heapUsed;
  for (let i = 0; i < 100000; i++) { car.line.cars.length || car.line.cars.push(car); if (!stepCar(car, DT, c)) { car.line.cars.length = 0; releaseBox(car); const l = n.lines[i % n.lines.length]; car.line = l; car.s = l.centre - l.dir * 50; car.next = firstAhead(l, car.s); l.cars.push(car); } }
  globalThis.gc?.();
  const grew = process.memoryUsage().heapUsed - before;
  check("a car step allocates nothing that stays", grew < 2e6, `heap grew ${(grew / 1e6).toFixed(2)} MB over 100000 steps (run with --expose-gc for a tight number)`);
}

console.log(failed ? `${failed} check(s) FAILED` : "all traffic checks passed");
process.exit(failed ? 1 : 0);
