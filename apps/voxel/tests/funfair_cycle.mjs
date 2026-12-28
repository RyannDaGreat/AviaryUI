// The funfair ride cycles (funfair/cycle.js): the tower climbs, hangs, falls and brakes to rest at the bottom without ever going under it or over the top; the ship
// never swings past its amplitude, is level when it stops, and riders are belted exactly while the ride moves.
// Run: node tests/funfair_cycle.mjs     Exit code 1 when a check fails.
import {TOWER, SHIP, RIDE_GRAVITY, towerPhases, towerAt, shipAt, shipPeriod, sampleCycle} from "../src/game/funfair/cycle.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };
const STEP = 1 / 60, EPS = 1e-6;

const phases = towerPhases(TOWER), total = phases.reduce((s, p) => s + p.seconds, 0);
check("the tower cycle has the six phases", phases.length === 6 && phases.every(p => p.seconds > 0), phases.map(p => `${p.name} ${p.seconds.toFixed(2)}`).join(", "));
let top = 0, low = Infinity, prev = towerAt(TOWER, 0).height, maxStep = 0, maxV = 0, beltedWhileLow = 0;
for (let t = 0; t < 3 * total; t += STEP) {
  const s = towerAt(TOWER, t);
  top = Math.max(top, s.height); low = Math.min(low, s.height);
  maxStep = Math.max(maxStep, Math.abs(s.height - prev)); maxV = Math.max(maxV, Math.abs(s.height - prev) / STEP); prev = s.height;
  if (s.phase === "load" && s.belted) beltedWhileLow++;
}
check("the ring tops out at the rise and never goes under the bottom", Math.abs(top - TOWER.rise) < 1e-3 && low >= 0, `top ${top.toFixed(3)} low ${low.toFixed(3)}`);
check("no jump in height between two frames (the fall joins the brake, the brake ends at rest)", maxStep < 1, `largest step ${maxStep.toFixed(3)} blocks (${maxV.toFixed(1)} blocks/s)`);
const fallStart = TOWER.load + TOWER.lift + TOWER.hold, free = Math.sqrt(2 * RIDE_GRAVITY * TOWER.rise * (1 - TOWER.brake));
check("it falls freely at gravity (height after 1 s of fall)", Math.abs(towerAt(TOWER, fallStart + 1).height - (TOWER.rise - RIDE_GRAVITY / 2)) < 1e-6);
check("the fall reaches the speed that the brake starts from", Math.abs(phases[3].seconds * RIDE_GRAVITY - free) < 1e-6, `${free.toFixed(1)} blocks/s`);
check("it stands at the bottom at the end of the brake", towerAt(TOWER, total - TOWER.unload - EPS).height < 0.05);
check("riders are belted while the ring is off the ground, free to leave while it loads and unloads", beltedWhileLow === 0 && towerAt(TOWER, fallStart + 1).belted && !towerAt(TOWER, total - 1).belted);
check("the cycle repeats", Math.abs(towerAt(TOWER, 5).height - towerAt(TOWER, 5 + total).height) < 1e-9);

let widest = 0, atEnds = 0;
const shipTotal = SHIP.load + SHIP.swing + SHIP.unload;
for (let t = 0; t < 2 * shipTotal; t += STEP) {
  const s = shipAt(SHIP, t);
  widest = Math.max(widest, Math.abs(s.angle));
  if ((s.phase === "load" || s.phase === "unload") && (Math.abs(s.angle) > 0 || s.belted)) atEnds++;
}
check("the ship swings nearly to its amplitude and never past it", widest <= SHIP.amplitude + EPS && widest > 0.9 * SHIP.amplitude, `${widest.toFixed(3)} of ${SHIP.amplitude}`);
check("the ship is level and unbelted while loading and unloading", atEnds === 0);
check("the swing is slow enough to ride: a period of 4 to 7 seconds", shipPeriod(SHIP) > 4 && shipPeriod(SHIP) < 7, `${shipPeriod(SHIP).toFixed(2)} s`);
check("sampleCycle wraps negative time", sampleCycle([{name: "a", seconds: 1}, {name: "b", seconds: 1}], -0.5).name === "b");

console.log(failed ? `${failed} check(s) failed` : "all checks pass");
process.exit(failed ? 1 : 0);
