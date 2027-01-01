/**
 * World worker: generates columns and builds their light and meshes. Messages in:
 *   {type: "gen", id, cx, cz, seed, extras}           -> {type: "gen", id, cx, cz, secs, surf, biomes, spawns}
 * Out, besides the answers: {type: "beat"} every BEAT_MS while a job runs (a sign of life, no answer: the page ignores it except for its watchdog).
 *   {type: "deep", id, cx, cz, seed, y0, y1, extras}  -> {type: "deep", id, cx, cz, y0, y1, secs, spawns}
 *   {type: "mesh", id, cx, cz, cols, y0, h, syLo, syHi, floorY, skyIn, skyFloor, seed?}   (seed: the sea looks of the water, waters/seas.js)
 *                                                     -> {type: "mesh", id, cx, cz, syLo, syHi, light, sections, sites, vis}
 * (`vis`: one Uint16 per section syLo..syHi, the face joins of cull.js)
 * `secs` are [section index, cells or uniform id] pairs (column.js sectionize: all-air sections are left out).
 * A mesh job's `cols` are the 3 x 3 neighbouring columns as flat arrays of `h` layers from world y `y0` (row-major by z then x,
 * the centre at index 4); `skyIn` (Uint8Array RW * RW or null for open sky) is the sky light falling in through the top.
 * (a mesh message may also carry `skyFloor`: assemblies hang in open air, so their sky light never drops below it; and `lamps`, light sources
 * that are not blocks: Int32Array [region index, packed r << 8 | g << 4 | b, ...], World.lampsIn)
 */
import {createTerrain} from "./terrain.js";
import {ERA_OLD} from "./world/era.js";
import {computeLight, RW, RSY} from "./light.js";
import {meshColumn, packCentreLight, builderBytes, releaseBuilders} from "./mesher.js";
import {scanSites} from "./effects/sites.js";
import {sectionize} from "./column.js";
import {CS} from "./constants.js";
import {OPAQUE} from "./blocks.js";
import {faceJoins} from "./cull.js";
import {scratch, isAllocationFailure} from "./memory.js";
import {waterAreaAt, fixedKindOfSeed} from "./waters/kinds.js";
import {setUnderworldDesigns, takeDesignedHere} from "./coasters/plan.js";

/** A job that takes longer than this many milliseconds says so in the console, with its kind and column (a stuck or very slow generator shows up here; the page's watchdog reports a job that never ends). */
const LONG_JOB_MS = 5000;
/** A generating worker tells the page it is alive at most this often (milliseconds), from inside the generation loop. The page's watchdog (health.js stallMs) restarts a worker only after a much longer silence, so one beat in this time is plenty; it only has to be shorter than that. */
const BEAT_MS = 2000;
let lastBeat = 0;

/** Command (posts a message, at most once per BEAT_MS). Tells the page this worker is busy, not stuck: the page's watchdog counts any message as a sign of life. */
function beat() {
  const now = performance.now();
  if (now - lastBeat < BEAT_MS) return;
  lastBeat = now;
  self.postMessage({type: "beat"});
}

const terrains = new Map();

/**
 * Command (adds the designs to the terrain's table). The terrain object for a seed and a world era (one per world); `designs` are the Underworld courses the page designed ahead (coasters/plan.js setUnderworldDesigns), which this thread replays instead of searching.
 *
 * @param {{[cell: string]: object|null}} [designs] - a job's table (a world before ERA_UNDERWORLD sends none)
 */
function terrainFor(seed, era = ERA_OLD, designs) {
  const key = `${era}|${seed}`;
  if (!terrains.has(key)) terrains.set(key, createTerrain(seed, era));
  if (designs) setUnderworldDesigns(terrains.get(key), designs);
  return terrains.get(key);
}

/** Query. The water area function of a world's seed (waters/kinds.js), for the mesher: what the place says about its water (sea basin, biome, climate). An Age or cube world has one fixed kind of water (AGE_KIND); a world without a climate has no area. */
const areaLooks = new Map();
function areaLookFor(seed, era) {
  if (!areaLooks.has(seed)) {
    const t = terrainFor(seed, era), fixed = fixedKindOfSeed(seed), area = {fixed};
    areaLooks.set(seed, fixed !== null ? () => area : t.climateAt ? (x, z) => waterAreaAt(t, x, z) : null);
  }
  return areaLooks.get(seed);
}

/**
 * Command. Copies the nine columns into the region array (a scratch array of this thread, memory.js: every cell is written, so it is not cleared).
 * @param {Array<Uint16Array|null>} cols - flat columns of h layers; null is an empty (all air) column, which an assembly alone in the world has eight of
 * @param {number} h
 * @returns {{region: Uint16Array, top: number}} the region (exactly RSY * h cells) and its highest layer with a non-air block in any of the nine columns, -1 when all are air
 */
function assemble(cols, h) {
  const region = scratch.get("region", Uint16Array, RSY * h);
  let top = -1;
  for (let dz = 0; dz < 3; dz++) for (let dx = 0; dx < 3; dx++) {
    const col = cols[dz * 3 + dx];
    for (let y = 0; y < h; y++) for (let z = 0; z < CS; z++) {
      const dst = (y * RW + dz * CS + z) * RW + dx * CS;
      if (col) { const src = (y * CS + z) * CS; region.set(col.subarray(src, src + CS), dst); } else region.fill(0, dst, dst + CS);
    }
    if (col) for (let i = col.length - 1; i >= 0 && Math.floor(i / (CS * CS)) > top; i--) if (col[i] !== 0) { top = Math.floor(i / (CS * CS)); break; }
  }
  return {region, top};
}

/** Query. The transferable buffers of a list of [sy, cells|id] sections. */
const sectionBuffers = secs => secs.filter(([, v]) => typeof v !== "number").map(([, v]) => v.buffer);

/**
 * Command (allocates; uses and grows the thread's scratch arrays). Runs one job.
 * @param {object} m - the message
 * @returns {{reply: object, transfer: ArrayBuffer[]}}
 */
function runJob(m) {
  if (m.type === "gen") {
    const out = terrainFor(m.seed, m.era, m.designs).generateColumn(m.cx, m.cz, m.extras, beat);
    const secs = sectionize(out.blocks, 0);
    return {reply: {type: "gen", id: m.id, cx: m.cx, cz: m.cz, secs, surf: out.surf, biomes: out.biomes, spawns: out.spawns, designedHere: takeDesignedHere()}, transfer: sectionBuffers(secs)};
  }
  if (m.type === "deep") {
    const out = terrainFor(m.seed, m.era, m.designs).generateDeep(m.cx, m.cz, m.y0, m.y1, m.extras);
    const secs = sectionize(out.blocks, m.y0);
    return {reply: {type: "deep", id: m.id, cx: m.cx, cz: m.cz, y0: m.y0, y1: m.y1, secs, spawns: out.spawns, designedHere: takeDesignedHere()}, transfer: sectionBuffers(secs)};
  }
  if (m.type === "mesh") {
    const {region: r, top} = assemble(m.cols, m.h);
    const {sky, blk} = computeLight(r, m.h, m.skyIn ?? null, top, m.lamps ?? null);
    // assemblies (assembly/): they hang in open air, so the sky light never drops below `skyFloor` (no pitch-black undersides)
    if (m.skyFloor) for (let i = 0; i < sky.length; i++) if (sky[i] < m.skyFloor) sky[i] = m.skyFloor;
    const sections = meshColumn(r, sky, blk, {y0: m.y0, syLo: m.syLo, syHi: m.syHi, floorY: m.floorY, cx: m.cx, cz: m.cz, areaAt: m.seed === undefined ? null : areaLookFor(m.seed, m.era)});
    const light = packCentreLight(sky, blk, m.y0, m.syLo, m.syHi);
    const sites = scanSites(r, m.y0, m.syLo * CS, m.syHi * CS + CS - 1); // water falls and vents, for the effects (effects/)
    // cave culling (cull.js): which faces of each section of the centre column are joined through open cells
    const vis = Uint16Array.from({length: m.syHi - m.syLo + 1}, (_, k) => faceJoins(r, ((m.syLo + k) * CS - m.y0) * RSY + CS * RW + CS, RSY, RW, OPAQUE));
    const transfer = [light.buffer, sites.buffer, vis.buffer];
    for (const s of sections) for (const layer of [s.op, s.bl]) if (layer) transfer.push(layer.pos.buffer, layer.uvw.buffer, layer.lt.buffer, layer.ed.buffer, layer.idx.buffer);
    return {reply: {type: "mesh", id: m.id, cx: m.cx, cz: m.cz, syLo: m.syLo, syHi: m.syHi, light, sections, sites, vis}, transfer};
  }
  throw new Error(`unknown worker message ${m.type}`);
}

/** Command. Gives back what this thread holds between jobs (scratch arrays, mesh builders), to make room for a retry. @returns {number} bytes given back */
function freeScratch() {
  const before = scratch.bytes() + builderBytes();
  scratch.release(); releaseBuilders();
  return before - scratch.bytes() - builderBytes();
}

/** Query. What this thread holds between jobs, for the page's memory readout. */
const heldBytes = () => ({scratch: scratch.bytes(), builders: builderBytes()});

self.onmessage = event => {
  const m = event.data, t0 = performance.now();
  lastBeat = 0; beat(); // a job that starts is a sign of life too (the first call of a new terrain can be long before its loops begin)
  let job;
  try { job = runJob(m); }
  catch (err) {
    if (!isAllocationFailure(err)) throw err;
    // the browser would not give an array: give back this thread's scratch and try the same job once more; a second failure goes to the page, loudly
    console.warn(`[worker] ${m.type} job ${m.id} for column ${m.cx},${m.cz}: ${err.message}; freed ${freeScratch()} bytes of scratch, trying once more`);
    try { job = runJob(m); }
    catch (again) {
      if (!isAllocationFailure(again)) throw again;
      self.postMessage({type: "oom", id: m.id, job: m.type, cx: m.cx, cz: m.cz, what: again.what, bytes: again.bytes, message: again.message, held: heldBytes()});
      return;
    }
  }
  const ms = performance.now() - t0;
  if (ms > LONG_JOB_MS) console.warn(`[worker] ${m.type} job ${m.id} for column ${m.cx},${m.cz} took ${(ms / 1000).toFixed(1)} s`);
  self.postMessage({...job.reply, ms, held: heldBytes()}, job.transfer);
};

self.postMessage({type: "started"});  // this worker's modules are loaded and it takes jobs: the loading bar counts it (world.js workersStarted)
