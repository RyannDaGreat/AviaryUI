// Water kinds (waters/kinds.js, owner msg 340: "murky pond or something pretty ... potable versus nasty swamp water"): which kind a water is by place, how the depth reaches the
// mesh, and what you can drink. Pure picks, a real generator, and a meshed sloping sea bed.
// Run: node tests/water_kinds.mjs     Exit code 1 when a check fails.
import {SEAS, SEA, depthOfCode, decodeSea, underwaterFog, potable} from "../src/game/waters/seas.js";
import {pickWaterKind, regionKind, waterAreaAt, fixedKindOfSeed, drinkVerdict, viewWaterKind, RIVER_SPEED, AGE_KIND} from "../src/game/waters/kinds.js";
import {BIOME} from "../src/game/biomes.js";
import {createTerrain} from "../src/game/terrain.js";
import {meshColumn} from "../src/game/mesher.js";
import {ID} from "../src/game/blocks.js";
import {RW} from "../src/game/light.js";
import {CS, LEGACY_H as H, SEA as SEA_LEVEL} from "../src/game/constants.js";

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };

const area = (over = {}) => ({sea: SEA.open, biome: BIOME.FLATS, temp: 0, humid: 0, roll: 0.9, fetch: 0, rocky: false, taint: false, ...over});
const body = (over = {}) => ({y: SEA_LEVEL, measure: 0.3, speed: 0, covered: false, ...over});
const kindKey = (a, b) => SEAS[pickWaterKind(a, b)].key;

// the rules, one by one
check("swamp biome: a pond at sea level is swamp water", kindKey(area({biome: BIOME.BOG}), body()) === "swamp");
check("swamp biome: even a big enclosed lake is swamp water", kindKey(area({biome: BIOME.BOG}), body({measure: 1})) === "swamp");
check("a mountain lake is spring water: clear", kindKey(area({biome: BIOME.PEAKS}), body({y: 90, measure: 0.8})) === "spring" && SEAS[SEA.spring].vis >= 3 * SEAS[SEA.pond].vis);
check("a cold high lake is glacial melt", kindKey(area({temp: -0.4, biome: BIOME.TAIGA}), body({y: 80})) === "glacial");
check("a big open sea-level body is the sea basin's look", kindKey(area({sea: SEA.lagoon, fetch: 0.8}), body({measure: 1})) === "lagoon");
check("the sea off a bog is swamp water", kindKey(area({biome: BIOME.BOG, sea: SEA.deep, fetch: 0.8}), body({measure: 1})) === "swamp");
check("a big enclosed sea-level body is a lake, not the sea", kindKey(area({fetch: 0.02}), body({measure: 1})) === "lake");
check("a small plain pond is a pond or a murky pond", ["pond", "murky"].includes(kindKey(area(), body({measure: 0.2}))));
check("fast water is a river", kindKey(area(), body({speed: RIVER_SPEED + 0.1, y: 50})) === "river");
check("a roof over the water makes a cave pool, in any biome", ["peaks", "bog", "flats"].every((_, i) => kindKey(area({biome: [BIOME.PEAKS, BIOME.BOG, BIOME.FLATS][i]}), body({covered: true})) === "cave"));
check("water beside a sick patch is tainted", kindKey(area({taint: true}), body({y: 40})) === "tainted");
check("the open sea stays the sea beside a sick patch", kindKey(area({taint: true, fetch: 0.9}), body({measure: 1})) === "open");
check("a small pool on a rocky shore is a tide pool", kindKey(area({rocky: true, fetch: 0.5}), body({measure: 0.2})) === "tidepool");
check("an oasis is oasis water, a frost lake glacial, a desert pool hot or plain", regionKind(area({biome: BIOME.OASIS}), 0.2) === SEA.oasis && regionKind(area({biome: BIOME.FROST}), 0.2) === SEA.glacial && [SEA.hotspring, SEA.pond].includes(regionKind(area({biome: BIOME.DUNES}), 0.2)));
check("no area (an assembly): pond when small, lake when big", pickWaterKind(null, body({measure: 0.1})) === SEA.pond && pickWaterKind(null, body({measure: 0.9})) === SEA.lake);
check("another world has one fixed kind", pickWaterKind({fixed: SEA.glow}, body({covered: true, y: 400})) === SEA.glow);
check("an Age seed gives its kind, a home seed none, an unlisted Age the classic water", fixedKindOfSeed("age:lowtide:x") === SEA.brine && fixedKindOfSeed("penguin") === null && fixedKindOfSeed("age:moon:x") === SEA.open);
check("every Age kind names a real kind", Object.values(AGE_KIND).every(k => SEAS[k]));
check("the same inputs give the same kind", Array.from({length: 50}, (_, i) => pickWaterKind(area({roll: i / 50}), body({measure: i / 50}))).join() === Array.from({length: 50}, (_, i) => pickWaterKind(area({roll: i / 50}), body({measure: i / 50}))).join());

// clarity: the owner's gradient, clear spring > lake > pond > murky pond > swamp, and the fog follows
const order = ["spring", "lake", "pond", "murky", "swamp"].map(k => SEAS[SEA[k]].vis);
check("clarity falls from spring to lake, pond, murky pond and swamp", order.every((v, i) => i === 0 || v < order[i - 1]), order.join(" > "));
check("underwater fog gets thicker with the murk", ["spring", "lake", "pond", "murky", "swamp"].map(k => underwaterFog(SEA[k]).density).every((d, i, a) => i === 0 || d > a[i - 1]));
check("every kind has a visibility above 0, colours as hex and a temperature", SEAS.every(k => k.vis > 0 && /^#[0-9a-f]{6}$/.test(k.color) && /^#[0-9a-f]{6}$/.test(k.shallow) && Number.isFinite(k.temp)));

// the drink rule: clear springs, mountain lakes and rivers are safe; swamp and the sea are not
const safe = ["spring", "lake", "river", "cave", "glacial", "oasis"], unsafe = ["open", "lagoon", "swamp", "murky", "pond", "tainted", "hotspring", "tidepool", "brine"];
check("spring, lake, river, cave pool, glacial melt and oasis water are potable", safe.every(k => potable(SEA[k]) && drinkVerdict(SEA[k]).safe));
check("sea, pond, swamp, tainted and hot spring water are not", unsafe.every(k => !potable(SEA[k]) && !drinkVerdict(SEA[k]).safe));
check("boiling fixes pond and swamp water, not the sea or tainted water", drinkVerdict(SEA.swamp).boilFixes && drinkVerdict(SEA.pond).boilFixes && !drinkVerdict(SEA.open).boilFixes && !drinkVerdict(SEA.tainted).boilFixes);
check("every kind has a plain line about drinking it", SEAS.every((_, i) => drinkVerdict(i).line.length > 10));

// a real generator: swamp regions give swamp water, mountain lakes are clear, and the answer is the same every time
const terrain = createTerrain("penguin");
const names = Object.fromEntries(SEAS.map((k, i) => [i, k.key]));
const found = {};
const RANGE = 1800, STEP = 24;
for (let x = -RANGE; x <= RANGE; x += STEP) for (let z = -RANGE; z <= RANGE; z += STEP) {
  const p = terrain.profile(x, z);
  if (p.h >= SEA_LEVEL - 3) continue;
  const a = waterAreaAt(terrain, x, z);
  if (a.biome === BIOME.BOG && !a.taint && terrain.openFetchAt(x, z) < 0.12 && !found.bog) found.bog = {x, z, a};
  if (a.biome === BIOME.OASIS && !found.oasis) found.oasis = {x, z, a};
}
check("a bog region on a real seed holds swamp water", found.bog && SEAS[pickWaterKind(found.bog.a, body({measure: 0.5}))].key === "swamp", found.bog ? `at ${found.bog.x},${found.bog.z}` : "no bog lake found");
check("an oasis region on a real seed holds oasis water", found.oasis && SEAS[pickWaterKind(found.oasis.a, body({measure: 0.2}))].key === "oasis", found.oasis ? `at ${found.oasis.x},${found.oasis.z}` : "no oasis found");
const again = waterAreaAt(terrain, found.bog.x, found.bog.z);
check("the area is deterministic", again.sea === found.bog.a.sea && again.biome === found.bog.a.biome && again.roll === found.bog.a.roll && again.taint === found.bog.a.taint);
const t0 = performance.now();
for (let i = 0; i < 2000; i++) { const a = waterAreaAt(terrain, i * 5, -i * 3); pickWaterKind(a, body({measure: 1})); }
const perAsk = (performance.now() - t0) / 2000 * 1000;
check("one area and pick costs well under 200 microseconds (a mesh job asks 16 times)", perAsk < 200, `${perAsk.toFixed(1)} us`);

// the camera under water gets the same kind: a pond under a roof is a cave pool
const roofed = viewWaterKind(terrain, (x, y) => y <= 20, (x, y) => y > 30, 10, 15, 10);
check("the camera's kind: water under a roof is a cave pool", roofed === SEA.cave, names[roofed]);
check("the camera's kind: a fixed world gives its kind", viewWaterKind({seed: "age:glow:s"}, () => true, () => false, 0, 5, 0) === SEA.glow);

// the mesher: a sea bed that slopes down away from the shore: the depth code of the surface only grows with the depth
/** The bed under the centre column (region x CS .. 2 CS - 1) is 1 block deep at its first cell and one block deeper per cell. */
const FLOOR_AT = x => SEA_LEVEL - Math.min(MAX_BED, 1 + Math.max(0, x - CS)), MAX_BED = 14;
const idx = (x, y, z) => (y * RW + z) * RW + x;
function slopeEd(areaAt) {
  const r = new Uint16Array(RW * RW * H);
  for (let x = 0; x < RW; x++) for (let z = 0; z < RW; z++) { r[idx(x, FLOOR_AT(x), z)] = ID.stone; for (let y = FLOOR_AT(x) + 1; y <= SEA_LEVEL; y++) r[idx(x, y, z)] = ID.water_8; }
  const sections = meshColumn(r, new Uint8Array(RW * RW * H).fill(15), new Uint8Array(RW * RW * H), {y0: 0, syLo: 0, syHi: 2, floorY: 0, areaAt});
  const byX = new Map();
  for (const mesh of sections.map(s => s.bl).filter(Boolean)) for (let v = 0; v < mesh.ed.length / 4; v++) {
    if (Math.abs(mesh.pos[v * 3 + 1] - (SEA_LEVEL + 1)) > 0.2 && Math.abs(mesh.pos[v * 3 + 1] - SEA_LEVEL) > 0.2) continue; // the top face vertices (the surface is 7/8 of the cell or the whole)
    const px = Math.round(mesh.pos[v * 3]), code = mesh.ed[v * 4];
    if (mesh.ed[v * 4 + 1] === 255 && mesh.ed[v * 4 + 2] === 255) continue; // a side face: no shore data
    byX.set(px, Math.max(byX.get(px) ?? 0, code));
  }
  return byX;
}
const seaArea = () => area({sea: SEA.deep, fetch: 0.9});
const ramp = slopeEd(seaArea);
const xs = [...ramp.keys()].sort((a, b) => a - b), depths = xs.map(x => decodeSea(ramp.get(x)).depth), styles = new Set(xs.map(x => decodeSea(ramp.get(x)).style));
check("the sloping sea bed is meshed as the sea basin's kind", styles.size === 1 && styles.has(SEA.deep), [...styles].map(s => names[s]).join());
check("the ocean depth ramp is monotonic: deeper bed, deeper code, never back", depths.length >= 10 && depths.every((d, i) => i === 0 || d >= depths[i - 1]), `${depths.length} columns, ${depths[0].toFixed(1)} .. ${depths[depths.length - 1].toFixed(1)} blocks`);
check("the shallow edge is shallow and the far end is deep", depths[0] < 2 && depths[depths.length - 1] >= depthOfCode(5), `${depths[0].toFixed(1)} -> ${depths[depths.length - 1].toFixed(1)}`);
check("meshing twice gives the same bytes", JSON.stringify([...slopeEd(seaArea)]) === JSON.stringify([...ramp]));

console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
