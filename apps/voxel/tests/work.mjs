// Village work (owner msg 253; src/game/work/): the field cycle, the plow team's schedule, the hive growth bonus, the leash, and the homestead
// structure (planned, drawn, grounded, with its prop record). No browser.
// Run: node tests/work.mjs     (exit code 1 on a failure)
import {LiteWorld} from "./lite_world.mjs";
import {ID} from "../src/game/blocks.js";
import {planAt} from "../src/game/structures.js";
import {CS} from "../src/game/constants.js";
import {groundingReport, describeReport, isMostlyClean} from "../src/game/structures/grounding.js";
import {ROWS, LENGTH, CYCLE_DAYS, HARVEST, PLOW, SOW, cycleDay, cellStage, passAt, passPosition, workingHours, leashPoints, leashSag, dogOffset, hiveFactor, beeAt, LEASH_LENGTH} from "../src/game/work/rules.js";
import {oxAt, farmerAt, commuteAt, passEnd} from "../src/game/work/schedule.js";
import {growthFactor, addHive, removeHive, clearHives} from "../src/game/work/hives.js";
import {beekeeperSteps, hitPerson, commutePoint} from "../src/game/work/scenes.js";

let failures = 0;
const check = (ok, what, info = "") => { if (!ok) failures++; console.log(`${ok ? "ok  " : "FAIL"} ${what}${info ? `  ${info}` : ""}`); };
const DAY = 720, near = (a, b, e = 1e-6) => Math.abs(a - b) < e;

// ---------- the field cycle ----------
check(cycleDay(720, DAY, 0) === 1 && cycleDay(0, DAY, 2) === 2 && near(cycleDay(3 * DAY + 72, DAY, 0), 0.1), "cycleDay wraps at three days");
{
  const order = ["ripe", "grass", "tilled", "sprout", "young", "ripe"];
  let bad = 0;
  for (let r = 0; r < ROWS; r++) for (let i = 0; i < LENGTH; i++) {
    const seen = [];
    for (let c = 0; c < CYCLE_DAYS; c += 0.002) { const s = cellStage(r, i, c); if (seen[seen.length - 1] !== s) seen.push(s); }
    if (seen.join() !== order.join()) { bad++; console.log("     row", r, "cell", i, seen.join()); }
  }
  check(bad === 0, `every one of ${ROWS * LENGTH} cells goes ripe, grass, tilled, sprout, young, ripe in that order, once`);
}
check(cellStage(0, 0, 0.01) === "ripe" && cellStage(0, 0, 0.08) === "grass" && cellStage(0, 0, 0.15) === "tilled" && cellStage(0, 0, 0.5) === "sprout" && cellStage(0, 0, 1.4) === "young" && cellStage(0, 0, 2.5) === "ripe", "cellStage at the documented days");
check(passAt(PLOW.start + PLOW.per * 0.5).pass === "plow" && passAt(0.6) === null && passAt(HARVEST.start).pass === "harvest" && passAt(SOW.start).pass === "sow", "passAt names the pass");
{
  // the plow reaches a cell's row exactly when the cell turns from grass to tilled
  const row = 3, i = 5, p = passAt(PLOW.start + PLOW.per * row + PLOW.per * 0.5 * 0.7);
  check(p.row === row && cellStage(row, i, PLOW.start + PLOW.per * row + 1e-4) !== "tilled" && cellStage(row, i, PLOW.start + PLOW.per * (row + 1)) === "tilled", "a row is tilled once the plow has passed it");
}
check(passPosition({row: 0, u: 0.35}).x === 6 && passPosition({row: 1, u: 0.35}).dir === -1 && passPosition({row: 0, u: 0.99}).turning, "rows alternate direction and turn at the headland");
check(workingHours(0.2) && !workingHours(0.7) && commuteAt(0.2) === 1 && commuteAt(0.7) === null && commuteAt(0.024) > 0 && commuteAt(0.024) < 1, "working hours and the walk in");

// ---------- the people ----------
{
  let jump = 0, prevF = null, prevO = null, jumpO = 0;
  const DT = 0.2; // seconds
  for (let t = 0; t < CYCLE_DAYS * DAY; t += DT) {
    const c = t / DAY, f = farmerAt(c, DAY), o = oxAt(c, DAY);
    if (prevF) jump = Math.max(jump, Math.hypot(f.x - prevF.x, f.v - prevF.v) / DT);
    if (prevO) jumpO = Math.max(jumpO, Math.hypot(o.x - prevO.x, o.v - prevO.v) / DT);
    prevF = f; prevO = o;
  }
  check(jump < 4, "the farmer never moves faster than a brisk walk (no jumps)", `${jump.toFixed(2)} blocks/s at most`);
  check(jumpO < 2, "the ox never moves faster than a walk", `${jumpO.toFixed(2)} blocks/s at most`);
}
check(oxAt(PLOW.start + 0.01, DAY).state === "plow" && oxAt(0.5, DAY).state === "rest" && oxAt(passEnd(PLOW) + 0.002, DAY).state === "return", "the ox rests, plows, and walks back");
check(["harvest", "plow", "sow"].every(n => { const c = { harvest: HARVEST, plow: PLOW, sow: SOW }[n]; return farmerAt(c.start + c.per * 2.5, DAY).state === n; }), "the farmer cuts, follows the plow and sows");
{
  const before = farmerAt(PLOW.start + 0.001, DAY), ox = oxAt(PLOW.start + 0.001, DAY);
  check(ox.x - before.x > 3 && ox.x - before.x < 5, "the plowman walks behind the ox", `${(ox.x - before.x).toFixed(1)} blocks`);
}
check(commutePoint([0, 0], [10, 0], 0.5, true, 0).x === 5 && commutePoint([0, 0], [10, 0], 1, true, 1.5).yaw === 1.5, "commutePoint walks from the gate");
{
  const steps = beekeeperSteps({stands: [[10, 0], [14, 0]], patches: [[20, 5, 0], [22, 5, 0]], home: [0, 0]});
  check(steps.map(s => s.work).join() === ",hive,flowers,hive,flowers", "the beekeeper visits a hive and a bed in turn", steps.length);
}
check(hitPerson([0, 1, 5], [0, 0, -1], {x: 0, y: 0, z: 0}, 10) === 4.55 && hitPerson([3, 1, 5], [0, 0, -1], {x: 0, y: 0, z: 0}, 10) === null && hitPerson([0, 1, 5], [0, 0, -1], {x: 0, y: 0, z: 0}, 2) === null, "a click hits a person in front of it only");

// ---------- hives ----------
clearHives();
check(growthFactor(5, 5) === 1, "no hive, no bonus");
addHive(0, 0);
check(growthFactor(5, 5) === 0.7 && growthFactor(40, 0) === 1, "a crop within 10 blocks of a hive grows in 0.7 of the time");
removeHive(0, 0);
check(growthFactor(5, 5) === 1 && hiveFactor(0, 0, [[3, 4]]) === 0.7, "a removed hive stops it");

// ---------- leash and bees ----------
{
  const pts = leashPoints([0, 1, 0], [2, 1, 0], 2, 0.4);
  check(pts.length === 3 && pts[0][0] === 0 && pts[2][0] === 2 && near(pts[1][1], 0.6), "the leash runs from the hand to the collar and sags in the middle");
  check(leashSag(LEASH_LENGTH, LEASH_LENGTH) === 0 && leashSag(1.4, 2.8) === 0.7, "a taut leash does not sag");
  let worst = 0;
  for (let t = 0; t < 600; t += 0.5) { const o = dogOffset(t); worst = Math.max(worst, Math.hypot(o.side, o.ahead)); }
  check(worst <= LEASH_LENGTH + 1e-9, "the dog never strays past the leash", `${worst.toFixed(2)} of ${LEASH_LENGTH}`);
  const b = beeAt(3, 12, [0, 5, 0], [10, 5, 0]);
  check(b.length === 3 && b.every(Number.isFinite) && b[0] > -1 && b[0] < 11, "a bee flies between its hive and its flowers");
}

// ---------- the homestead structure ----------
{
  const SEEDS = ["alpha", "beta", "gamma"], found = [];
  for (const seed of SEEDS) {
    const world = new LiteWorld(seed), bare = new LiteWorld(seed, []);
    for (let r = 0; r <= 14 && found.filter(f => f.seed === seed).length < 2; r++) for (let ix = -r; ix <= r; ix++) for (let iz = -r; iz <= r; iz++) {
      if (Math.max(Math.abs(ix), Math.abs(iz)) !== r) continue;
      const plan = planAt(world.terrain, "homestead", ix, iz);
      if (plan) found.push({seed, world, bare, plan});
    }
  }
  check(found.length >= 3, `homesteads are planned in the land`, `${found.length} in ${SEEDS.length} seeds`);
  check(found.every(f => planAt(f.world.terrain, "homestead", Math.floor(f.plan.centre[0] / 96), Math.floor(f.plan.centre[1] / 96)) === f.plan), "a plan is the same when asked twice");
  let bad = 0, props = 0, hives = 0, tilled = 0;
  for (const {world, bare, plan} of found) {
    const report = groundingReport(world, {rect: plan.rect, baseline: bare, margin: 16, stride: 2});
    if (!isMostlyClean(report, 0.05)) { bad++; console.log(`     ${plan.rect.join(",")}: ${describeReport(report)}`); }
    const [x0, z0, x1, z1] = plan.rect;
    for (let cz = z0 >> 4; cz <= z1 >> 4; cz++) for (let cx = x0 >> 4; cx <= x1 >> 4; cx++) {
      const spawns = world.terrain.generateColumn(cx, cz, []).spawns ?? [];
      for (const s of spawns) if (s.kind === "@prop" && s.prop === "homestead") {
        props++;
        const ok = s.hives.length === 3 && s.patches.length === 3 && s.stands.length === 3 && ["wheat", "carrot", "potato"].includes(s.crop) && s.field.u.length === 2 && Number.isFinite(s.field.origin[0]);
        check(ok, "the prop record carries the field, hives, stands and flower beds");
        for (const [hx, hy, hz] of s.hives) if (world.getBlock(hx, hy, hz) === ID.beehive) hives++;
        const [px, pz] = [s.field.origin[0] + s.field.u[0] * 0.5 + s.field.v[0] * 0.5, s.field.origin[1] + s.field.u[1] * 0.5 + s.field.v[1] * 0.5];
        if (world.getBlock(Math.floor(px), s.field.y, Math.floor(pz)) === ID.tilled) tilled++;
      }
    }
  }
  check(bad === 0, `${found.length} homesteads sit in the land (at most 5% bad samples)`, `${bad} not`);
  check(props === found.length && hives === 3 * found.length && tilled === found.length, "each homestead has one prop, three Beehive blocks and tilled soil under the first cell", `${props} props, ${hives} hives, ${tilled} fields`);
}

if (failures) { console.log(`${failures} check(s) failed`); process.exit(1); }
console.log("all work checks passed");
