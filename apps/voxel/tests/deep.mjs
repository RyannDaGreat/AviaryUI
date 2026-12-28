// Checks of the deep band generator (src/game/deep/) without a browser:
//  - slab independence: a column generated in the engine's 64-block slabs equals the same column cut at other slab bounds (16, 32 and 48 rows, offset);
//  - palettes (owner msg 282i: a layer is plain background, never a whole band of crystal or lava): a cell well inside a layer that lies in no biome, and no biome
//    within BIOME_NEAR blocks, uses only that layer's plain palette (deep/layers.js); a cell near a biome uses at most BIOME_PALETTE;
//  - the bedrock floor at MIN_Y; shafts open from the surface band's caves down into the deep within a radius of the origin;
//  - the Places finders (deep/places.js) return open standing spots that pass the arrival checks;
//  - generation time per 64-block slab, by layer, and the share of 16^3 sections that are one block (cost no memory).
// Run: node tests/deep.mjs     Exit code 1 when a check fails.
import {createTerrain} from "../src/game/terrain.js";
import {blocks, ID} from "../src/game/blocks.js";
import {CS, MIN_Y, DEEP_SLAB} from "../src/game/constants.js";
import {GenWorld} from "../src/game/genworld.js";
import {arrivalProblems} from "../src/game/arrival.js";
import {CAMP_BLOCK_KEYS} from "../src/game/deep/folk/site.js";
import {LAYERS, BIOME_PALETTE, inPalette, checkLayers, deepFogAt} from "../src/game/deep/layers.js";
import {biomeSpans, spanAt} from "../src/game/deep/biomes/index.js";
import {layerBounds, layerAt} from "../src/game/deep/index.js";
import {DEEP_PLACES} from "../src/game/deep/places.js";
import {shaftsNear, shaftCell, SHAFT_NONE, SHAFT_AIR, SHAFT_RAMP, SHAFT_REACH} from "../src/game/deep/shafts.js";
import {levelOf, lineOffset} from "../src/game/deep/mine.js";
import {caveValue, closing} from "../src/game/deep/shape.js";
import {ribSpans, inSpire, SEA_Y} from "../src/game/deep/underworld.js";

const SEED = "penguin";
/** Columns checked: around the origin, far away in four directions, and the columns of the Places spots (added below). */
const COLUMNS = [[0, 0], [3, -2], [-9, 14], [25, 7], [-30, -21], [61, -48]];
/** Cells this close (blocks) to a layer boundary are not checked against a palette (decorations may reach across a boundary). */
const PALETTE_MARGIN = 16;
/** A cell within this many blocks (every direction) of a biome may carry the biome's blocks: decorations reach past the rim of a lens (a tall crystal, a giant fungus). */
const BIOME_NEAR = 24;
/** Undermere (vast/undermere/) is a built cavern city in the Crystal Depths; it places its own blocks, outside both palettes. */
const STRUCTURE_KEY = /^(um_|deep_brick|slate_tile)/;
/** The cave folk camps (deep/folk/site.js) are structures too: the blocks they build (post, stall, props, lanterns, rails, bridge deck) stand in any layer a nook lies in. */
const CAMP_KEYS = new Set(CAMP_BLOCK_KEYS);
/** Shafts must open from y 0 into the deep within this distance of the origin (blocks), at least this many. */
const OPEN_RADIUS = 400, OPEN_LEAST = 2;
/** Generation time per 64-block slab that fails the check (ms): three times the aim of 8 ms, so a busy machine does not fail it. */
const SLAB_MS_FAIL = 24, SLAB_MS_AIM = 8;

const gen = createTerrain(SEED);
let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

/* ---------- pure helpers ---------- */
check("layer table runs from 0 to MIN_Y", checkLayers(LAYERS, MIN_Y).length === 0);
check("lineOffset", lineOffset(8) === 0 && lineOffset(10) === 2 && lineOffset(23) === -1);
check("levelOf", levelOf(-36) === 0 && levelOf(-34) === 0 && levelOf(-33) === -1 && levelOf(-60) === 1);
check("shaftCell", shaftCell({x: 0, z: 0, r: 3, bottom: -50, phase: 0}, 40, -10, 40) === SHAFT_NONE && shaftCell({x: 0, z: 0, r: 4, bottom: -50, phase: 0}, 0, -20, 0) === SHAFT_AIR && shaftCell({x: 0, z: 0, r: 3, bottom: -50, phase: 0}, 0, -80, 0) === SHAFT_NONE);
check("caveValue", caveValue(0.9, 0.9, 1, 1, 0.2, 0) > 0 && caveValue(-0.5, -0.5, 1, 1, 0.2, 0) <= 0 && caveValue(-0.5, -0.5, 0, 0, 0.2, 0.1) > 0);
check("closing", closing(-160, -100, -160, false, false) > 1 && closing(-130, -100, -160, false, false) === 0);
check("ribSpans", ribSpans({x: 0, z: 0, cos: 1, sin: 0, ribs: [0], span: 20, height: 40, thick: 3}, 0, 0)[0][1] > SEA_Y + 30 && ribSpans({x: 0, z: 0, cos: 1, sin: 0, ribs: [0], span: 20, height: 40, thick: 3}, 10, 0).length === 0);
check("inSpire", inSpire({x: 0, z: 0, r: 4}, 0, -950, 0, -1000, -900) && !inSpire({x: 0, z: 0, r: 4}, 9, -950, 0, -1000, -900));

/* ---------- Places finders (their columns join the column checks) ---------- */
const world = new GenWorld(gen), spots = [];
for (const p of DEEP_PLACES) {
  const t0 = performance.now(), s = p.find(gen, 0, 0), ms = performance.now() - t0;
  if (!s) { check(`place ${p.id} found`, false); continue; }
  const b = (dy) => blocks[world.getBlock(Math.floor(s.x), s.y + dy, Math.floor(s.z))];
  const standing = b(-1).solid && !b(-1).liquid && !b(0).solid && !b(1).solid && !b(0).liquid && !b(1).liquid;
  const layer = layerAt(gen.seed, Math.floor(s.x), s.y, Math.floor(s.z));
  const want = p.id.replace("deep_", ""), layerOk = !["flooded", "underworld"].includes(want) || layer?.id === want; // a region biome spot may lie in any layer
  const problems = p.id === "deep_shaft" ? [] : arrivalProblems(world, [s.x, s.y, s.z], s.yaw, 0);
  check(`place ${p.id}`, standing && layerOk && !problems.length, `${JSON.stringify({x: s.x, y: s.y, z: s.z, yaw: +s.yaw.toFixed(2)})} ${layer?.name ?? ""} ${problems.join("; ")} ${ms.toFixed(0)} ms`);
  spots.push([Math.floor(s.x / CS), Math.floor(s.z / CS)]);
}

/* ---------- slab independence, palettes, floor, time, uniform sections ---------- */
const slabTimes = LAYERS.map(() => []);
let sections = 0, uniform = 0;
const badPalette = new Map();
for (const [cx, cz] of new Map([...COLUMNS, ...spots].map(c => [c.join(), c])).values()) {
  const whole = new Uint16Array(CS * CS * -MIN_Y);
  for (let y0 = MIN_Y; y0 < 0; y0 += DEEP_SLAB) {
    const t0 = performance.now(), {blocks: b} = gen.generateDeep(cx, cz, y0, y0 + DEEP_SLAB), ms = performance.now() - t0;
    slabTimes[LAYERS.findIndex(l => y0 + DEEP_SLAB / 2 >= l.bottom)].push(ms);
    whole.set(b, (y0 - MIN_Y) * CS * CS);
  }
  const at = y => (y - MIN_Y) * CS * CS;
  // the brief's own case: [-128, -64) and [-64, 0) separately against [-128, 0) at once, then bounds the engine never uses
  const pairs = [[[-128, -64], [-64, 0]], [[-128, 0]], [[-96, -32]], [[-80, -64], [-64, -48]], [[-1024, -976]], [[-896, -880], [-880, -832]], [[-416, -384], [-384, -352]], [[-176, -144], [-144, -112]]];
  let differ = 0, where = "";
  for (const parts of pairs) for (const [a, b] of parts) {
    const {blocks: got} = gen.generateDeep(cx, cz, a, b);
    for (let i = 0; i < got.length; i++) if (got[i] !== whole[at(a) + i]) { differ++; if (!where) where = `y ${a + Math.floor(i / (CS * CS))}: ${blocks[got[i]].key} vs ${blocks[whole[at(a) + i]].key}`; }
  }
  check(`column ${cx},${cz} is the same in any slabs`, differ === 0, differ ? `${differ} cells differ, first at ${where}` : "");
  // palettes, floor
  const SIDE = CS + 2 * BIOME_NEAR, spans = biomeSpans(gen.seed, cx * CS - BIOME_NEAR, cz * CS - BIOME_NEAR, SIDE);
  /** Whether a biome holds a cell within BIOME_NEAR blocks: the cell itself, and the six cells BIOME_NEAR away along each axis. */
  const nearBiome = (x, y, z) => [[0, 0, 0], [BIOME_NEAR, 0, 0], [-BIOME_NEAR, 0, 0], [0, BIOME_NEAR, 0], [0, -BIOME_NEAR, 0], [0, 0, BIOME_NEAR], [0, 0, -BIOME_NEAR]]
    .some(([dx, dy, dz]) => spanAt(spans, (z + dz + BIOME_NEAR) * SIDE + (x + dx + BIOME_NEAR), y + dy) >= 0);
  for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
    const wx = cx * CS + x, wz = cz * CS + z, bounds = layerBounds(gen.seed, wx, wz);
    if (whole[at(MIN_Y) + z * CS + x] !== ID.bedrock) badPalette.set("floor not bedrock", (badPalette.get("floor not bedrock") ?? 0) + 1);
    for (let y = MIN_Y; y < 0; y++) {
      const l = bounds.findIndex(bot => y >= bot), top = l === 0 ? 0 : bounds[l - 1];
      if (y > top - PALETTE_MARGIN || (l < LAYERS.length - 1 && y < bounds[l] + PALETTE_MARGIN)) continue;
      const key = blocks[whole[at(y) + z * CS + x]].key, near = nearBiome(x, y, z);
      if (STRUCTURE_KEY.test(key) || CAMP_KEYS.has(key) || inPalette(LAYERS[l].palette, key) || (near && inPalette(BIOME_PALETTE, key))) continue;
      const name = `${LAYERS[l].id}${near ? " (near a biome)" : " (plain)"}: ${key}`;
      badPalette.set(name, (badPalette.get(name) ?? 0) + 1);
    }
  }
  for (let s0 = MIN_Y; s0 < 0; s0 += CS) {
    const first = whole[at(s0)];
    sections++;
    if (whole.subarray(at(s0), at(s0 + CS)).every(id => id === first)) uniform++;
  }
}
check("the plain background of every layer keeps to its palette, biome cells to the biome palette, and the floor is bedrock", badPalette.size === 0, [...badPalette].map(([k, n]) => `${k} x${n}`).join(", "));
LAYERS.forEach((l, i) => {
  const t = slabTimes[i].slice(1), mean = t.reduce((s, v) => s + v, 0) / Math.max(1, t.length), max = Math.max(...t);
  check(`generation time ${l.name}`, mean < SLAB_MS_FAIL, `${mean.toFixed(1)} ms mean, ${max.toFixed(1)} ms max per ${DEEP_SLAB}-block slab (aim ${SLAB_MS_AIM} ms; ${t.length} slabs)`);
});
console.log(`info uniform sections: ${uniform} of ${sections} (${(100 * uniform / sections).toFixed(0)}%) are a single block`);

/* ---------- shafts open from the surface band into the deep ---------- */
let open = 0, sky = 0;
const shafts = shaftsNear(gen.seed, -OPEN_RADIUS, -OPEN_RADIUS, OPEN_RADIUS, OPEN_RADIUS);
for (const s of shafts) {
  let opens = false;
  for (let dz = -SHAFT_REACH; dz <= SHAFT_REACH && !opens; dz++) for (let dx = -SHAFT_REACH; dx <= SHAFT_REACH && !opens; dx++) {
    const x = Math.floor(s.x) + dx, z = Math.floor(s.z) + dz;
    if (shaftCell(s, x, -1, z) !== SHAFT_AIR || world.getBlock(x, 0, z) !== 0 || world.getBlock(x, -1, z) !== 0) continue;
    let y = 1;
    while (y < 128 && world.getBlock(x, y, z) === 0) y++;
    if (y >= 128 || world.topY(x, z) < y) { sky++; continue; } // reached the sky through the carving: not a cave
    opens = true;
  }
  if (opens) open++;
}
check(`shafts open from the caves into the deep within ${OPEN_RADIUS} blocks`, open >= OPEN_LEAST && sky === 0, `${open} of ${shafts.length} open, ${sky} cells open to the sky`);
void SHAFT_RAMP;

// the fog of the deep sky: each layer's own colour at its middle, a blend between, no jump at a boundary
{
  const mid = l => (l.top + l.bottom) / 2, same = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 1e-9);
  check("deep fog: every layer has a fog colour", LAYERS.every(l => Array.isArray(l.fog) && l.fog.length === 3));
  check("deep fog: a layer's middle has its own colour", LAYERS.every(l => same(deepFogAt(mid(l)), l.fog)));
  check("deep fog: above the first middle and under the floor", same(deepFogAt(-1), LAYERS[0].fog) && same(deepFogAt(MIN_Y), LAYERS[LAYERS.length - 1].fog));
  let jump = 0;
  for (let y = 0; y > MIN_Y; y--) jump = Math.max(jump, ...deepFogAt(y).map((v, i) => Math.abs(v - deepFogAt(y - 1)[i])));
  check("deep fog: no jump from one block to the next", jump < 0.002, `largest step ${jump.toFixed(5)}`);
}

console.log(failed ? `${failed} checks FAILED` : "all deep checks passed");
process.exit(failed ? 1 : 0);
