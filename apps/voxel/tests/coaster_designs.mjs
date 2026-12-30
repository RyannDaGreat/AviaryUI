// The pieces of the coaster variety: the style variation of ground coasters (coasters/course.js varyStyle) and the designs of the spiral hell coaster (coasters/spiral.js designOf) are deterministic, cover their ranges and leave the classic design as it was.
// Run: node tests/coaster_designs.mjs     Exit code 1 when a check fails.
import {varyStyle, STYLES, VARIATION} from "../src/game/coasters/course.js";
import {designOf, CLASSIC, flySpiral, pickFrom, DESIGN_RANGES} from "../src/game/coasters/spiral.js";
import {varySky, SKY, SKY_VARIATION} from "../src/game/coasters/sky.js";
import {terrainFor} from "../src/game/places.js";
import {UNIVERSE_SEED} from "../src/game/universe/seed.js";
import {rng} from "../src/game/noise.js";
import {yawOf, stationHeight} from "../src/game/coasters/hell.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

/* ---- style variation ---- */
{
  const a = varyStyle(STYLES.ridge, rng(7)), b = varyStyle(STYLES.ridge, rng(7)), c = varyStyle(STYLES.ridge, rng(8));
  check("varyStyle: the same stream gives the same style, another stream another", JSON.stringify(a) === JSON.stringify(b) && JSON.stringify(a) !== JSON.stringify(c));
  check("varyStyle: the strict styles (wooden, inverted, launch) and the styles without drops come back untouched", ["wooden", "inverted", "launch", "sky", "hell"].every(k => varyStyle(STYLES[k], rng(3)) === STYLES[k]));
  const counts = new Set(Array.from({length: 200}, (_, k) => varyStyle(STYLES.ridge, rng(k)).drops[0]));
  check("varyStyle: the drop counts of a ridge coaster cover the whole range", [...counts].sort().join() === "1,2,3,4", [...counts].sort().join());
  check("varyStyle: never fewer than one drop", Array.from({length: 200}, (_, k) => varyStyle(STYLES.hyper, rng(k)).drops[0]).every(n => n >= 1) && VARIATION.extraDrops[0] === -1);
}

/* ---- spiral designs ---- */
{
  const R = DESIGN_RANGES;
  const d1 = designOf(rng(11)), d2 = designOf(rng(11)), d3 = designOf(rng(12));
  check("designOf: deterministic", JSON.stringify(d1) === JSON.stringify(d2) && JSON.stringify(d1) !== JSON.stringify(d3));
  check("designOf: pickFrom stays in its range", pickFrom(() => 0, R.reach) === R.reach[0] && pickFrom(() => 0.9999, R.reach) === R.reach[1]);
  check("designOf: the first thing over the lava is the loop named loop2 (where the hoops start)", Array.from({length: 50}, (_, k) => designOf(rng(k)).design.run[0]).every(f => f.kind === "loop" && f.name === "loop2"));
  const lengths = new Set(Array.from({length: 40}, (_, k) => designOf(rng(k)).design.sky.turns + "|" + designOf(rng(k)).design.run.length));
  check("designOf: the designs differ in their elements", lengths.size > 4, `${lengths.size} different (sky turns | run features)`);
  const gen = terrainFor(UNIVERSE_SEED), ground = (x, z) => gen.surfaceY(Math.round(x), Math.round(z)), at = {x: -999.5, z: 600.5, yaw: yawOf(1.5), y: stationHeight(ground(-1000, 600)), ground, side: 1, reach: 450};
  const same = (A, B) => A.pts.length === B.pts.length && A.pts.every((p, i) => p.every((v, k) => v === B.pts[i][k]));
  check("flySpiral: the default design is the classic one, to the last digit", same(flySpiral(at).turtle, flySpiral({...at, design: CLASSIC}).turtle));
}

/* ---- varySky ---- */
{
  const low = varySky(() => 0), high = varySky(() => 0.9999), V = SKY_VARIATION;
  check("varySky: the lowest draw halves the arches and the highest nearly doubles them", Math.abs(low.bulge[1] - SKY.bulge[1] * V.bulgeScale[0]) < 1e-9 && high.bulge[1] > SKY.bulge[1] * 1.7);
  check("varySky: crazy share, loop drop and tunnel share stay in their ranges", [low, high].every(s => s.crazyShare >= V.crazyShare[0] && s.crazyShare <= V.crazyShare[1] && s.loopDrop >= V.loopDrop[0] && s.loopDrop <= V.loopDrop[1] && s.tunnelShare >= V.tunnelShare[0] && s.tunnelShare <= V.tunnelShare[1]));
  check("varySky: deterministic, and different seeds differ", JSON.stringify(varySky(rng(5))) === JSON.stringify(varySky(rng(5))) && JSON.stringify(varySky(rng(5))) !== JSON.stringify(varySky(rng(6))));
  check("varySky: leaves SKY itself alone", SKY.crazyShare === 0.3 && SKY.bulge[1] === 70);
}

console.log(failed ? `${failed} check(s) failed` : "all checks pass");
process.exit(failed ? 1 : 0);
