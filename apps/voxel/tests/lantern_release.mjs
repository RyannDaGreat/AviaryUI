// The lantern release of festival nights (finds/festive/lanternplan.js, lanterns.js), without a browser: the plan, the water search, the path of every lantern.
// Run: node tests/lantern_release.mjs     Exit code 1 when a check fails.
import {waterSpot, lanternPlan, lanternAt, lanternsEnd, LIFE, FADE, RELEASE_GAP, RELEASE_SPREAD, WATER_DISC} from "../src/game/finds/festive/lanternplan.js";
import {capShade, CAPACITY} from "../src/game/finds/festive/lanterns.js";
import {showPlan, festivalNight, FESTIVAL_EVERY} from "../src/game/finds/festive/show.js";
import {createTerrain} from "../src/game/terrain.js";
import {SEA} from "../src/game/constants.js";
import {allows} from "../src/game/universe/profiles.js";

let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };
const DAY = 720, SEED = 7, FESTIVAL = FESTIVAL_EVERY - 1;

// 1. plans: festival nights only, same plan every time, after the show
check("plan: an ordinary night has none", lanternPlan(SEED, 100, 100, 3, true, DAY) === null);
const wet = lanternPlan(SEED, 100, 100, FESTIVAL, true, DAY), dry = lanternPlan(SEED, 100, 100, FESTIVAL, false, DAY);
check("plan: a festival night has one, 24 to 36 lanterns", wet && wet.lanterns.length >= 24 && wet.lanterns.length <= 36, `(${wet.lanterns.length})`);
check("plan: the same plan twice", JSON.stringify(wet) === JSON.stringify(lanternPlan(SEED, 100, 100, FESTIVAL, true, DAY)));
const show = showPlan(SEED, 100, 100, FESTIVAL);
check("plan: the release starts after the last shell of the show", Math.abs(wet.start - (show.startTod * DAY + show.length + RELEASE_GAP)) < 1e-6);
check("plan: lanterns are let go within the release spread", wet.lanterns.every(l => l.delay >= 0 && l.delay < RELEASE_SPREAD));
check("plan: on water they start on the disc, float, and drift a little", wet.lanterns.every(l => Math.hypot(l.x, l.z) <= WATER_DISC && l.floatTime >= 24));
check("plan: on land they start on a ring round the plaza and rise at once", dry.lanterns.every(l => l.floatTime === 0 && Math.hypot(l.x, l.z) > 2.5 && Math.hypot(l.x, l.z) < 5));
check("plan: two towns differ", JSON.stringify(wet.lanterns[0]) !== JSON.stringify(lanternPlan(SEED, 400, 100, FESTIVAL, true, DAY).lanterns[0]));

// 2. the path of a lantern: hidden before its release, on the water, then rising to a height, then fading, then gone
{
  const o = [0, 0, 0, 0, 0], l = wet.lanterns[0], i = 0;
  check("path: not there before its release", lanternAt(wet, i, l.delay - 0.1, o) === false);
  check("path: floating just after: on water, near the surface, kindling", lanternAt(wet, i, l.delay + 1, o) && o[4] === 1 && Math.abs(o[1]) < 0.1 && o[3] > 0 && o[3] < 1);
  check("path: floats for its float time, still on the water just before it lifts", lanternAt(wet, i, l.delay + l.floatTime - 0.1, o) && o[4] === 1);
  let last = -1, rising = true;
  for (let r = 0.5; r < LIFE - FADE; r += 0.5) { lanternAt(wet, i, l.delay + l.floatTime + r, o); if (o[1] < last) rising = false; last = o[1]; }
  check("path: then it only climbs, off the water, to over 100 blocks", rising && o[4] === 0 && last > 100, `(${last.toFixed(0)} blocks)`);
  lanternAt(wet, i, l.delay + l.floatTime + LIFE - 1, o);
  check("path: it fades out at the end", o[3] > 0 && o[3] < 0.1);
  check("path: gone after its life", lanternAt(wet, i, l.delay + l.floatTime + LIFE + 0.1, o) === false);
  check("path: the end of the release is when the last has gone", lanternAt(wet, 0, lanternsEnd(wet) - wet.start + 1, o) === false);
  lanternAt(dry, 0, dry.lanterns[0].delay + 0.1, o);
  check("path: on land a lantern starts at hand height, not on water", o[1] > 1 && o[4] === 0);
  const all = dry.lanterns.map((_, k) => { lanternAt(dry, k, dry.lanterns[k].delay + 30, o); return o[1]; });
  check("path: on land they rise at once (every one is above head height after 30 s)", all.every(y => y > 20));
}

// 3. the water search on a made-up height function, and on the real terrain
check("water: finds the nearest ring with the whole disc wet", JSON.stringify(waterSpot((x, z) => x > 20 ? 10 : 50, 32, 0, 0)) === "[28,0]");
check("water: none on dry land", waterSpot(() => 50, 32, 0, 0) === null);
check("water: a thin stream is not enough (the disc must be water)", waterSpot((x, z) => Math.abs(x - 30) < 3 ? 10 : 50, 32, 0, 0) === null);
{
  const t = createTerrain("penguin"), found = [];
  let tried = 0;
  for (let x = -3000; x <= 3000; x += 150) for (let z = -3000; z <= 3000; z += 150) {
    tried++;
    const spot = waterSpot((px, pz) => t.profile(px, pz).h, SEA, x, z);
    if (spot) found.push(spot);
  }
  check("water: on the real terrain some plazas have water in reach and most do not", found.length > 5 && found.length < tried * 0.6, `(${found.length} of ${tried} sample points)`);
  check("water: every spot's centre is under the sea", found.every(([x, z]) => t.profile(x, z).h < SEA));
}

// 4. the drawing's pure helper and constants
check("draw: the cap shade colours 24 vertices, top and bottom dark", capShade(0.3).length === 72 && capShade(0.3)[8 * 3] === 0.3 && capShade(0.3)[0] === 1);
check("draw: the buffer holds far more than a release", CAPACITY >= 20 * wet.lanterns.length);

// 5. world profile: the home world has the festival, no other world lists it
check("profile: home has festival:lanterns, the Moon does not", allows("home", "festival:lanterns") && !allows("moon", "festival:lanterns"));
check("festival nights are still every seventh night", festivalNight(FESTIVAL) && !festivalNight(FESTIVAL + 1));

console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
