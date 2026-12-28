// The Moon's craters are round (owner msg R24 via ages295: "square craters" was the complaint): the bowl depends on the distance from the middle, not on the bearing,
// the rims are ragged, the plain has dark patches and the crater floors are dark dust. No browser.
// Run: node tests/moon_craters.mjs     Exit code 1 when a check fails.
import {craterDepth, rimFactor, shackletonAt} from "../src/game/space/terrain.js";
import {createTerrain} from "../src/game/terrain.js";
import {cubeWorld} from "../src/game/space/worlds.js";
import {makeChart, chartToExtra} from "../src/game/space/cube.js";
import {ID} from "../src/game/blocks.js";
import {CS} from "../src/game/constants.js";

let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };
const moon = cubeWorld("moon"), S = moon.shackleton, L = moon.landmark, N = moon.N;
const BEARINGS = 24, TURN = 2 * Math.PI;
/** Pure function. Points on a circle of radius r round (x, z): `BEARINGS` of them. */
const ring = (x, z, r) => Array.from({length: BEARINGS}, (_, k) => [x + r * Math.cos(TURN * k / BEARINGS), z + r * Math.sin(TURN * k / BEARINGS)]);
const spread = values => Math.max(...values) - Math.min(...values);

/* ---------- the profile ---------- */
check("craterDepth: a bowl, a rim, the plain", craterDepth(0, 20) === -7 && craterDepth(20, 20) === 2 && craterDepth(40, 20) === 0);
check("craterDepth: a higher rim lobe is higher, the bowl does not change", craterDepth(20, 20, 1.45) > craterDepth(20, 20, 0.55) && craterDepth(10, 20, 1.45) === craterDepth(10, 20, 0.55));
check("craterDepth: big craters have a central peak, small ones do not", craterDepth(0, 40) > -Math.round(40 * 0.35) && craterDepth(0, 20) === -Math.round(20 * 0.35));
check("rimFactor: lobes round the rim, never a clean ring", (() => { const f = Array.from({length: 64}, (_, k) => rimFactor(TURN * k / 64, 0.3)); return spread(f) > 0.8 && Math.min(...f) > 0; })());

/* ---------- the terrain ---------- */
{
  const t = createTerrain("age:moon:penguin"), chart = makeChart(N, moon.arrival.face, 0, 0); t.chart = chart;
  const cx = chart.ox + N / 2, cz = chart.oz + N / 2;
  // the great crater: its middle is 170 blocks north or south of the pad on the chart; the one with the deeper middle is it
  const middles = [[cx + L.du, cz + L.dv], [cx + L.du, cz - L.dv]], deep = middles.map(([x, z]) => t.craterOffset(x, z));
  const [mx, mz] = middles[deep[0] < deep[1] ? 0 : 1];
  check("great crater: the middle is a deep bowl", Math.min(...deep) < -L.r * 0.2, JSON.stringify(deep));
  const bowl = ring(mx, mz, L.r * 0.9).map(([x, z]) => t.craterOffset(x, z));
  check("great crater: a circle in the bowl is level (a square crater would be 10 blocks lower on the diagonals)", spread(bowl) <= 1, JSON.stringify(bowl));
  const outside = ring(mx, mz, L.r * 1.4).map(([x, z]) => t.craterOffset(x, z));
  check("great crater: nothing past 1.3 radii on any bearing (a square one reached 1.8 on the diagonals)", outside.every(v => v === 0), JSON.stringify(outside));
  const rim = ring(mx, mz, L.r * 1.05).map(([x, z]) => t.craterOffset(x, z));
  check("great crater: the rim is ragged (ejecta lobes)", spread(rim) >= 2, JSON.stringify(rim));
  // Shackleton: a round floor and round walls
  const sc = makeChart(N, S.face, 0, 0); t.chart = sc;
  const sx = sc.ox + N / 2, sz = sc.oz + N / 2, want = shackletonAt(S.r * 0.7, S).dh;
  const wall = ring(sx, sz, S.r * 0.7).map(([x, z]) => t.craterOffset(x, z));
  check("Shackleton: a circle on the wall is level, to a step", spread(wall) <= 3 && wall.every(v => Math.abs(v - want) <= 3), `want ${want} ${JSON.stringify(wall)}`);
  const floor = ring(sx, sz, S.r * S.floor * 0.9).map(([x, z]) => t.craterOffset(x, z));
  check("Shackleton: the floor is flat all round", floor.every(v => v === -S.depth), JSON.stringify(floor));
  check("Shackleton: the cheese lies on the round floor", Math.hypot(70, 72) < S.r * S.floor);
  // the top blocks: dark dust on the crater floors and in patches on the plain
  t.chart = chart;
  const top = (x, z) => { const col = t.generateColumn(Math.floor(x / CS), Math.floor(z / CS), [chartToExtra(chart)]), lx = ((Math.floor(x) % CS) + CS) % CS, lz = ((Math.floor(z) % CS) + CS) % CS, h = col.surf[lz * CS + lx]; return col.blocks[(h * CS + lz) * CS + lx]; };
  const floorTops = ring(mx, mz, L.r * 0.4).map(([x, z]) => top(x, z));
  check("great crater floor: dark regolith (moon glass grows there too)", floorTops.every(id => id === ID.regolith_dark || id === ID.moon_glass) && floorTops.some(id => id === ID.regolith_dark), JSON.stringify(floorTops));
  const sample = []; for (let i = 0; i < 40; i++) for (let j = 0; j < 40; j++) sample.push(top(cx + 300 + i * 20, cz + 300 + j * 20)); // 800 by 800 blocks of plain
  const dark = sample.filter(id => id === ID.regolith_dark).length, light = sample.filter(id => id === ID.regolith).length;
  check("the plain has both light dust and dark patches (not one flat colour)", dark > sample.length * 0.05 && light > sample.length * 0.3, `dark ${dark} light ${light} of ${sample.length}`);
}
console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
