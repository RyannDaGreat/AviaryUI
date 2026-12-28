// Seas: the big waters of the home world have different looks (colour, clarity, swell, temperature). Pure pick rules, the byte the mesher writes into
// water faces, basin sizes on a real generator, and a meshed pool that carries its sea look.
// Run: node tests/seas.mjs     Exit code 1 when a check fails.
import {SEAS, SEA, DEPTH_LEVELS, MAX_DEPTH, depthCode, depthOfCode, pickSea, seaIdAt, seaCode, decodeSea, glslSeaTable, underwaterFog, SEAS_TINT} from "../src/game/waters/seas.js";
import {createTerrain} from "../src/game/terrain.js";
import {meshColumn} from "../src/game/mesher.js";
import {ID} from "../src/game/blocks.js";
import {RW} from "../src/game/light.js";
import {CS, LEGACY_H as H} from "../src/game/constants.js";

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };

// the byte: every kind and depth code round trips, and it stays below the "no data" value
for (let style = 0; style < SEAS.length; style++) for (const depth of [0, 0.5, 4, 16, 100]) {
  const code = seaCode(style, depth), back = decodeSea(code);
  if (back.style !== style || back.depth !== depthOfCode(depthCode(depth)) || code >= 255) { check(`code ${style} ${depth}`, false, `${code} -> ${JSON.stringify(back)}`); break; }
}
check("every kind's code stays under 255 (the no-data value)", seaCode(SEAS.length - 1, MAX_DEPTH) < 255, `max ${seaCode(SEAS.length - 1, MAX_DEPTH)}`);
check("the depth code is monotonic in the depth", Array.from({length: 400}, (_, i) => depthCode(i / 10)).every((c, i, a) => i === 0 || c >= a[i - 1]));
check("open sea is the classic look: the tile colour in the deep, classic fog", SEAS_TINT[0].every(v => v === 1) && SEAS[0].vis === 14 && underwaterFog(0).density === 0.07);
check("every kind has a drink rule", SEAS.every(k => ["safe", "boil", "salt", "no"].includes(k.drink)));

// the pick follows the climate
check("a cold basin is grey, milk or open", [SEA.grey, SEA.milk, SEA.open].includes(pickSea(-0.4, 0, 0.5)));
check("a warm dry basin is lagoon or open", [SEA.lagoon, SEA.open].includes(pickSea(0.3, 0, 0.5)));
check("a warm wet basin can be tea water", pickSea(0.3, 0.4, 0) === SEA.tea);
check("a mild basin is open, deep or kelp", [SEA.open, SEA.deep, SEA.kelp].includes(pickSea(0, 0, 0.7)));
const rolls = Array.from({length: 100}, (_, i) => i / 100);
check("every sea look can be picked somewhere", SEAS.slice(0, SEA.spring).every((_, id) => [[-0.4, 0], [0, 0], [0.3, 0], [0.3, 0.4]].some(([t, h]) => rolls.some(r => pickSea(t, h, r) === id))));

// a real generator: the looks differ across the world, a basin is big, and a point always gives the same look
const terrain = createTerrain(7);
const climateAt = terrain.climateAt;
const looks = new Map(), at = (x, z) => seaIdAt(terrain.seed, climateAt, x, z);
const STEP = 400, RANGE = 12000;
for (let x = -RANGE; x <= RANGE; x += STEP) for (let z = -RANGE; z <= RANGE; z += STEP) { const id = at(x, z); looks.set(id, (looks.get(id) ?? 0) + 1); }
check("a 24 km square holds at least 4 different seas", looks.size >= 4, [...looks].map(([id, n]) => `${SEAS[id].key}:${n}`).join(" "));
check("the same point gives the same look", at(1234, -5678) === at(1234, -5678));
let runs = 0, total = 0, last = -1, run = 0;
for (let x = -RANGE; x <= RANGE; x += 50) { const id = at(x, 300); if (id !== last) { if (run) { runs++; total += run; } last = id; run = 0; } run += 50; }
check("a sea basin is at least 600 blocks wide on average", total / runs >= 600, `${Math.round(total / runs)} blocks over ${runs} runs`);
const cost0 = performance.now();
for (let i = 0; i < 4000; i++) at(i * 7, i * 13);
const microseconds = (performance.now() - cost0) / 4000 * 1000;
check("one look costs well under 50 microseconds", microseconds < 50, `${microseconds.toFixed(1)} us`);

// shader table and underwater fog
const glsl = glslSeaTable();
check("the shader table has one row per kind", glsl.includes(`SEA_OPT[${SEAS.length}]`) && glsl.includes(`SEA_DEEP[${SEAS.length}]`) && glsl.includes(`SEA_SHALLOW[${SEAS.length}]`) && (glsl.match(/vec4\(/g) ?? []).length === SEAS.length);
check("a murkier water thickens the underwater fog", underwaterFog(SEA.milk).density > underwaterFog(SEA.open).density && underwaterFog(SEA.lagoon).density < underwaterFog(SEA.open).density && underwaterFog(SEA.swamp).density > underwaterFog(SEA.murky).density);

// a meshed pool carries its look in the ed byte of every water face
const FLOOR = 20, TOP = 24, POOL = 14;
const idx = (x, y, z) => (y * RW + z) * RW + x;
function poolEd(areaAt) {
  const r = new Uint16Array(RW * RW * H);
  for (let x = CS; x < CS + POOL; x++) for (let z = CS; z < CS + POOL; z++) { r[idx(x, FLOOR, z)] = ID.stone; for (let y = FLOOR + 1; y <= TOP; y++) r[idx(x, y, z)] = ID.water_8; }
  const sections = meshColumn(r, new Uint8Array(RW * RW * H).fill(15), new Uint8Array(RW * RW * H), {y0: 0, syLo: 0, syHi: 1, floorY: 0, areaAt});
  const codes = new Set();
  for (const mesh of sections.map(s => s.bl).filter(Boolean)) for (let v = 0; v < mesh.ed.length; v += 4) codes.add(mesh.ed[v]);
  return codes;
}
const fixed = kind => () => ({fixed: kind});
const plain = poolEd(null), tea = poolEd(fixed(SEA.tea));
check("a pool meshed with no area is a lake or a pond", [...plain].every(c => [SEA.lake, SEA.pond].includes(decodeSea(c).style)) && plain.size > 0, [...plain].join(","));
check("a pool meshed in tea water carries the tea look", [...tea].every(c => decodeSea(c).style === SEA.tea) && tea.size > 0, [...tea].join(","));
check("a pool's depth codes run from shallow (the edge) to deep", Math.max(...[...tea].map(c => decodeSea(c).depth)) > Math.min(...[...tea].map(c => decodeSea(c).depth)), [...tea].map(c => decodeSea(c).depth.toFixed(1)).join(","));
const seenAreas = new Set();
poolEd((x, z) => { seenAreas.add(`${x},${z}`); return {fixed: x < 8 ? SEA.lagoon : SEA.grey}; });
check("the mesher asks for the area by world position, a few times per column, not per cell", seenAreas.size >= 2 && seenAreas.size <= 16, `${seenAreas.size} asks`);

console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
