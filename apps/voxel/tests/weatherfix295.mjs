// Weather pattern scale must not shrink as the weather clock grows (the old drift multiplied a position-dependent wind direction by the clock and sheared rain into thin stripes).
// Usage: node apps/voxel/tests/weatherfix295.mjs   (exit code 1 when a check fails)
import {createModel, driftOffset} from "../src/game/weather/model.js";

const SITE = {humid: 0, cold: 0, arid: 0, harbour: 0};
const HOUR = 3600, TIMES = [0, HOUR, 5 * HOUR, 50 * HOUR];
const MAP_CELL = 64; // blocks per weather-map texel (weather/map.js); clouds read the model at the texel centre
const RAIN_MIN = 0.05, COVER_CLOUD = 0.5; // a point is rainy above RAIN_MIN; a texel counts as having cloud above COVER_CLOUD
const POINTS = 6000, WORLD = 40000, STRIPE_STEP = 4, STRIPE_LINES = 40, STRIPE_SPAN = 4000;
const STRIPE_MIN_RATIO = 0.5; // the median rain stripe at any time must stay above this share of the one at t = 0
const BAD_MAX = 0.02; // rainy points whose map texel has no cloud
let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };

/** Query-free measure: [share of rainy points with a cloud-free texel, median rain stripe length in blocks along x] at a clock time. */
function measure(seed, t) {
  const m = createModel(seed), clock = {t, tod: 0.3};
  let rainy = 0, bad = 0;
  for (let k = 0; k < POINTS; k++) {
    const x = ((k * 7919) % WORLD) - WORLD / 2, z = ((k * 104729) % WORLD) - WORLD / 2;
    if (m.sample(x, z, clock, SITE).rain < RAIN_MIN) continue;
    rainy++;
    if (m.sample((Math.floor(x / MAP_CELL) + 0.5) * MAP_CELL, (Math.floor(z / MAP_CELL) + 0.5) * MAP_CELL, clock, SITE).cover < COVER_CLOUD) bad++;
  }
  const runs = [];
  for (let s = 0; s < STRIPE_LINES; s++) {
    const z = s * 997 - WORLD / 2; let run = 0;
    for (let x = -STRIPE_SPAN; x < STRIPE_SPAN; x += STRIPE_STEP) {
      if (m.sample(x, z, clock, SITE).rain > RAIN_MIN) run += STRIPE_STEP; else if (run) { runs.push(run); run = 0; }
    }
  }
  runs.sort((a, b) => a - b);
  return {rainy, bad: bad / rainy, stripe: runs[runs.length >> 1]};
}

for (const seed of [777, 12345]) {
  const base = measure(seed, 0);
  for (const t of TIMES) {
    const r = measure(seed, t);
    check(`seed ${seed} t=${t / HOUR}h: rain with a cloud-free map cell <= ${BAD_MAX}`, r.bad <= BAD_MAX, `share ${r.bad.toFixed(3)} of ${r.rainy}`);
    check(`seed ${seed} t=${t / HOUR}h: rain stripe stays wide`, r.stripe >= STRIPE_MIN_RATIO * base.stripe, `median ${r.stripe} blocks (t=0: ${base.stripe})`);
  }
}

// determinism and boundedness of the drift
check("drift is deterministic", JSON.stringify(driftOffset(5, 12345)) === JSON.stringify(driftOffset(5, 12345)));
{
  const [x0, z0] = driftOffset(5, 0), [x1, z1] = driftOffset(5, 1000);
  const speed = Math.hypot(x1 - x0, z1 - z0) / 1000;
  check("drift speed is about the model's 2.6 blocks/s", speed > 2 && speed < 3.2, speed.toFixed(2));
}

if (failed) { console.log(`${failed} check(s) FAILED`); process.exit(1); }
console.log("all checks passed");
