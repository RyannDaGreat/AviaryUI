/**
 * Text of the performance panel and of the copied report. Pure functions over a profiler snapshot (profiler.js `publish`) and a context
 * (index.js `gatherContext`), so both can be tested in node.
 */
import {fmtMs, fps, ranked, topLines} from "./stats.js";
import {LAYERS} from "../deep/layers.js";

/** Systems listed on the panel before the rest are folded into one figure. */
const PANEL_TOP = 6;
/** Entries under this many ms per frame are not worth a line. */
const PANEL_FLOOR_MS = 0.05;
/** Systems listed in the copied report (all of them above the floor). */
const REPORT_TOP = 60;
/** Parts of the worst frame listed on the panel. */
const WORST_TOP = 5;

/**
 * Pure function. A name -> {ms} map as plain name -> ms numbers.
 *
 * @param {Record<string, {ms: number}>} byName
 * @returns {Record<string, number>}
 *
 * @example msOf({world: {ms: 2.5, max: 9}, mobs: {ms: 1, max: 2}}) // {world: 2.5, mobs: 1}
 */
export const msOf = byName => Object.fromEntries(Object.entries(byName).map(([k, v]) => [k, v.ms]));

/**
 * Pure function. The sum of a name -> ms map.
 *
 * @example total({a: 1, b: 2.5}) // 3.5
 */
export const total = byName => Object.values(byName).reduce((a, b) => a + b, 0);

/**
 * Pure function. A big count as text: 1.9M, 8.4k, 312.
 *
 * @param {number} n
 * @returns {string}
 *
 * @example short(1_900_000) // "1.9M"
 * @example short(8400) // "8.4k"
 * @example short(312) // "312"
 */
export const short = n => n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e4 ? `${(n / 1e3).toFixed(0)}k` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}k` : String(Math.round(n));

/**
 * Pure function. One line for a phase: its total and the biggest systems.
 *
 * @param {string} title - "update"
 * @param {Record<string, number>} ms - ms per frame by system
 * @param {number} top
 * @returns {string}
 *
 * @example phaseLine("update", {world: 2.1, mobs: 1, fx: 0.01}, 2) // "update 3.1 ms: world 2.1, mobs 1.0"
 */
export function phaseLine(title, ms, top) {
  const shown = ranked(ms, PANEL_FLOOR_MS);
  return `${title} ${fmtMs(total(ms))} ms: ${topLines(shown, top).join(", ")}`;
}

/**
 * Pure function. The frame line: interval, fps, CPU time, the worst 1%.
 *
 * @param {{interval: number, cpu: number, worst1: number, max: number}} f - snapshot.frame
 * @returns {string}
 *
 * @example frameLine({interval: 16.7, cpu: 9.1, worst1: 31, max: 48}) // "frame 16.7 ms (60 fps), cpu 9.1 ms, worst 1% 31.0 ms (32 fps), slowest 48.0 ms"
 */
export const frameLine = f => `frame ${fmtMs(f.interval)} ms (${fps(f.interval)} fps), cpu ${fmtMs(f.cpu)} ms, worst 1% ${fmtMs(f.worst1)} ms (${fps(f.worst1)} fps), slowest ${fmtMs(f.max)} ms`;

/**
 * Pure function. The GPU line, or the reason there is none.
 *
 * @param {{total: number, labels: Record<string, number>}|null} gpu - snapshot.gpu (null: the browser has no timer queries)
 * @returns {string}
 *
 * @example gpuLine({total: 11.2, labels: {scene: 6, shadows: 3.2, post: 2}}) // "gpu 11.2 ms: scene 6.0, shadows 3.2, post 2.0"
 * @example gpuLine(null) // "gpu time: this browser does not offer timer queries"
 */
export const gpuLine = gpu => gpu ? `gpu ${fmtMs(gpu.total)} ms: ${topLines(ranked(gpu.labels, PANEL_FLOOR_MS), PANEL_TOP).join(", ")}` : "gpu time: this browser does not offer timer queries";

/**
 * Pure function. The text of the panel under the debug line (about nine lines).
 *
 * @param {object|null} snap - profiler snapshot; null in the first second after opening
 * @returns {string}
 *
 * @example panelText(null) // "measuring ..."
 */
export function panelText(snap) {
  if (!snap) return "measuring ...";
  const {gl, counts, chunks, worstFrame} = snap;
  const worst = worstFrame.ms > 0 ? `worst frame ${fmtMs(worstFrame.ms)} ms: ${worstFrame.parts.slice(0, WORST_TOP).map(([n, ms]) => `${n} ${fmtMs(ms)}`).join(", ")}` : "";
  return [
    frameLine(snap.frame),
    phaseLine("update", msOf(snap.update), PANEL_TOP),
    phaseLine("draw", msOf(snap.draw), PANEL_TOP),
    gpuLine(snap.gpu),
    `${short(gl.calls)} calls, ${short(gl.triangles)} tris, ${short(gl.geometries)} geometries, ${short(gl.textures)} textures; lights ${counts.lights}, glowing blocks near ${counts.glow}`,
    `creatures ${counts.mobs}, shots ${counts.projectiles}, particles ${counts.particles}, drops ${counts.drops}; chunks ${chunks.columns} loaded, meshed ${chunks.mesh.toFixed(1)}/s, ${chunks.pending} jobs waiting`,
    worst,
  ].filter(Boolean).join("\n");
}

/**
 * Pure function. The full plain-text report the owner pastes: where, settings, browser, every number.
 *
 * @param {object} snap - profiler snapshot
 * @param {{header: string[], where: string[], settings: string[], browser: string[], memory: string}} ctx - from index.js gatherContext
 * @returns {string}
 *
 * @example reportText(null, {header: ["Penguin Voxel report"], where: [], settings: [], browser: [], memory: ""}) // "Penguin Voxel report\n\n(no timings yet: the panel was opened less than a second ago)"
 */
export function reportText(snap, ctx) {
  const block = (title, lines) => lines.length ? [`== ${title} ==`, ...lines, ""] : [];
  const head = [...ctx.header, ""];
  if (!snap) return [...head, "(no timings yet: the panel was opened less than a second ago)"].join("\n");
  const section = (title, byName) => {
    const rows = ranked(byName, PANEL_FLOOR_MS).slice(0, REPORT_TOP).map(([name, ms]) => `  ${fmtMs(ms).padStart(6)} ms  ${name}${snapMax(snap, title, name)}`);
    return [`${title}: ${fmtMs(total(byName))} ms per frame`, ...rows];
  };
  const gpu = snap.gpu ? [`gpu ${fmtMs(snap.gpu.total)} ms per frame`, ...ranked(snap.gpu.labels).map(([n, ms]) => `  ${fmtMs(ms).padStart(6)} ms  ${n}`)] : [gpuLine(null)];
  const {gl, counts, chunks, frame, worstFrame} = snap;
  return [
    ...head,
    ...block("where", ctx.where), ...block("settings", ctx.settings), ...block("browser", ctx.browser),
    "== timings (self time, mean over the last second; max is the slowest frame of that second) ==",
    frameLine(frame), `frames measured for the 1% figure: ${frame.samples}, p99 ${fmtMs(frame.p99)} ms`, "",
    ...section("update", msOf(snap.update)), "",
    ...section("draw", msOf(snap.draw)), "",
    ...section("other (game.frame)", msOf(snap.frameRest)), "",
    ...gpu, "",
    `worst frame of the last seconds: ${fmtMs(worstFrame.ms)} ms`, ...worstFrame.parts.slice(0, REPORT_TOP).map(([n, ms]) => `  ${fmtMs(ms).padStart(6)} ms  ${n}`), "",
    "== drawing ==",
    `draw calls ${gl.calls}, triangles ${gl.triangles}, points ${gl.points}, lines ${gl.lines}, geometries ${gl.geometries}, textures ${gl.textures}, shader programs ${gl.programs}`,
    `scene objects ${counts.sceneObjects}, chunk meshes ${counts.sections}`,
    `dynamic lights in use ${counts.lights}; light-giving blocks within 12 blocks ${counts.glow}`, "",
    "== things ==",
    `creatures ${counts.mobs}, shots ${counts.projectiles}, particles ${counts.particles}, drops ${counts.drops}`, "",
    "== chunks ==",
    `${chunks.columns} columns loaded; ${chunks.pending} jobs waiting or in flight on ${chunks.workers} workers`,
    `per second: ${chunks.gen.toFixed(1)} generated, ${chunks.deep.toFixed(1)} deep slabs, ${chunks.mesh.toFixed(1)} meshes sent, ${chunks.uploaded.toFixed(1)} meshes uploaded`, "",
    ...block("memory", ctx.memory ? ctx.memory.split("\n") : []),
  ].join("\n");
}

/**
 * Pure function. " (max 12.3)" for a system's slowest frame, or "".
 *
 * @example snapMax({update: {world: {ms: 1, max: 9.5}}}, "update", "world") // "  (slowest frame 9.5 ms)"
 * @example snapMax({update: {}}, "update", "nothing") // ""
 */
export function snapMax(snap, phase, name) {
  const key = phase.startsWith("other") ? "frameRest" : phase, entry = snap[key]?.[name];
  return entry ? `  (slowest frame ${fmtMs(entry.max)} ms)` : "";
}

/**
 * Pure function. The name of the deep layer at a height, or "above the deep".
 *
 * @param {number} y - world height in blocks
 * @param {Array<{name: string, top: number, bottom: number}>} [layers]
 * @returns {string}
 *
 * @example layerNameAt(-200) // "Crystal Depths"
 * @example layerNameAt(40) // "above the deep"
 */
export const layerNameAt = (y, layers = LAYERS) => layers.find(l => y <= l.top && y > l.bottom)?.name ?? "above the deep";
