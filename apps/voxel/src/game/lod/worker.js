/**
 * Far terrain worker: owns its own terrain generator (terrain.js `createTerrain`) and sampler (sample.js), samples the cells of every
 * level and builds their meshes (build.js), so the main thread only uploads finished buffers.
 *
 * Messages in:
 * - {type: "init", gen, seed, palette, extras}: a new world (extras: the world's extras; a cube world takes its chart from them) (gen tags every answer, so answers for an old world are dropped).
 * - {type: "build", gen, id, layout}: the levels wanted now (layout.js `levelLayout`).
 * - {type: "forget", gen}: the main thread dropped its meshes; the next build sends every level.
 * Messages out:
 * - {type: "built", gen, id, count, levels: [{level, cell, x0, z0, n, morph, pos, alt, col, pcol, seam, idx, cells, quads, minY, maxY, samples, sampleMs, meshMs}]}:
 *   only the levels whose mesh changed; `count` is the number of levels in the layout.
 * - {type: "error", gen, message}: a build failed (the main thread throws it).
 */
import {createTerrain} from "../terrain.js";
import {buildStep} from "./build.js";
import {createSampler} from "./sample.js";

let sampler = null, gen = 0;
/** The layout of the last build and the sampled grid of each of its levels. */
let layout = null, grids = [];

self.onmessage = e => {
  const m = e.data;
  if (m.type === "init") {
    gen = m.gen; layout = null; grids = [];
    const terrain = createTerrain(m.seed, m.era); // no era: the oldest (default parameter)
    if (typeof terrain.lodSample !== "function" && typeof terrain.lodPoint !== "function") throw new Error(`far terrain: the generator of seed ${m.seed} has neither lodSample nor lodPoint`);
    if (typeof terrain.setExtras === "function") terrain.setExtras(m.extras);
    sampler = createSampler(terrain, m.palette);
    return;
  }
  if (m.gen !== gen) return; // a message for a world that is gone
  if (m.type === "forget") { layout = null; return; } // the main thread dropped its meshes: the next build remeshes every level (grids stay for reuse)
  if (m.type !== "build") throw new Error(`far terrain worker: unknown message ${m.type}`);
  try {
    const step = buildStep(layout, grids, m.layout, sampler.cell);
    grids = step.grids; layout = m.layout;
    const transfer = step.levels.flatMap(l => [l.pos.buffer, l.alt.buffer, l.col.buffer, l.pcol.buffer, l.seam.buffer, l.idx.buffer]);
    postMessage({type: "built", gen, id: m.id, count: m.layout.length, levels: step.levels}, transfer);
  } catch (err) { postMessage({type: "error", gen, message: err.stack ?? String(err)}); } // reported: the main thread throws it
};
