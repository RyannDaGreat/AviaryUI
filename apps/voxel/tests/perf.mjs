// The performance panel (game/perf/), no browser: frame statistics, the panel and report text, and the profiler's wrappers on a fake game
// (self time with nesting, "closed means no wrapper left", methods on a prototype restored by deleting the own copy, the worst frame).
// Run: node tests/perf.mjs     Exit code 1 when a check fails.
import assert from "node:assert/strict";
import {percentile, worstMean, Ring, fmtMs, fps, ranked, topLines} from "../src/game/perf/stats.js";
import {panelText, reportText, phaseLine, frameLine, gpuLine, short, msOf, layerNameAt} from "../src/game/perf/report.js";
import {Profiler, at, isForeign} from "../src/game/perf/profiler.js";

let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };
const same = (name, got, want) => { try { assert.deepEqual(got, want); check(name, true); } catch { check(name, false, `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`); } };

// ---- stats ----
same("percentile median", percentile([5, 1, 3, 2, 4], 50), 3);
same("percentile p99 sees the spike", percentile([1, 2, 3, 4, 100], 99), 100);
check("percentile of nothing is NaN", Number.isNaN(percentile([], 50)));
same("worstMean takes the slowest tenth", worstMean([10, 10, 10, 10, 10, 10, 10, 10, 10, 90], 0.1), 90);
same("worstMean is never fewer than one frame", worstMean([16, 17, 18], 0.01), 18);
same("worstMean of 1% of 200 frames is the 2 slowest", worstMean(Array.from({length: 200}, (_, i) => i < 198 ? 16 : 50), 0.01), 50);
const ring = new Ring(3); for (const v of [1, 2, 3, 4]) ring.push(v);
same("ring keeps the last three", [...ring.values()].sort(), [2, 3, 4]);
same("fmtMs", [fmtMs(3.14159), fmtMs(250.4), fmtMs(NaN)], ["3.1", "250", "-"]);
same("fps", [fps(16.67), fps(100), fps(0)], [60, 10, 0]);
same("ranked drops the small and sorts", ranked({mobs: 0.2, world: 3.5, light: 0.01}, 0.05), [["world", 3.5], ["mobs", 0.2]]);
same("topLines folds the rest", topLines([["world", 3.5], ["mobs", 0.2], ["fx", 0.1]], 2), ["world 3.5", "mobs 0.2", "(1 more) 0.1"]);

// ---- text ----
same("short", [short(1_900_000), short(8400), short(312)], ["1.9M", "8.4k", "312"]);
same("phaseLine", phaseLine("update", {world: 2.1, mobs: 1, fx: 0.01}, 2), "update 3.1 ms: world 2.1, mobs 1.0");
same("frameLine", frameLine({interval: 16.7, cpu: 9.1, worst1: 31, max: 48}), "frame 16.7 ms (60 fps), cpu 9.1 ms, worst 1% 31.0 ms (32 fps), slowest 48.0 ms");
same("gpuLine", gpuLine({total: 11.2, labels: {scene: 6, shadows: 3.2, post: 2}}), "gpu 11.2 ms: scene 6.0, shadows 3.2, post 2.0");
check("gpuLine says when the browser has no timers", /does not offer/.test(gpuLine(null)));
same("msOf", msOf({world: {ms: 2.5, max: 9}}), {world: 2.5});
same("layerNameAt", [layerNameAt(-200), layerNameAt(40), layerNameAt(-1000)], ["Crystal Depths", "above the deep", "The Underworld"]);
same("panelText before the first window", panelText(null), "measuring ...");
same("at", [at({a: {b: 5}}, "a.b"), at({a: {}}, "a.b.c"), at({a: 1}, "")], [5, undefined, {a: 1}]);
check("isForeign", isForeign(new Map()) && isForeign({isObject3D: true}) && !isForeign({update() {}}));

// ---- the profiler on a fake game ----
/** Pure function. Busy-waits `ms` so a timed call has a known length. */
const burn = ms => { const end = performance.now() + ms; while (performance.now() < end); };
class Mobs { update() { burn(6); } }
const makeGame = () => {
  const g = {
    frame(now) { burn(1); this.update(0.016); this.draw(0.016); },
    update() { burn(2); this.mobs.update(); this.nested.update(); },
    draw() { burn(1); this.renderer.render(); },
    mobs: new Mobs(),
    nested: {update() { burn(3); this.inner.update(); }, inner: {update() { burn(2); }}},
    plain: {value: 1},
    list: [],
    sound() { return 1; }, sendHud() {}, dynamicLights() { return []; },
    world: {update() {}, stats: {genJobs: 0, deepJobs: 0, meshJobs: 0, pending: 0}, columns: new Map(), pool: [], getBlock: () => 0},
    projectiles: {list: []}, particles: {n: 0}, drops: {list: []},
    player: {body: {x: 0, y: 0, z: 0}},
    renderer: {
      gl: {getContext: () => ({getExtension: () => null}), info: {render: {calls: 5, triangles: 10, points: 0, lines: 0}, memory: {geometries: 1, textures: 2}, programs: []}},
      render() { burn(2); }, uniforms: {uLights: {value: []}}, scene: {children: []}, chunkGroup: {children: []},
    },
  };
  g.mobs.list = [];
  return g;
};
const game = makeGame();
const protoUpdate = Mobs.prototype.update, gameFrame = game.frame;
const prof = new Profiler(game);
prof.start();
check("wrappers are on while the profiler runs", game.mobs.update !== protoUpdate && game.frame !== gameFrame);
let now = 1000;
for (let i = 0; i < 3; i++) { now += 16; game.frame(now); }
const self = name => prof.sum[prof.ids.get(name)] / prof.frames;
check("mobs self time is its own 6 ms", Math.abs(self("mobs") - 6) < 1.5, self("mobs").toFixed(2));
check("nesting: outer takes only its own 3 ms, inner 2 ms", Math.abs(self("nested") - 3) < 1.5 && Math.abs(self("nested.inner") - 2) < 1.5, `${self("nested").toFixed(2)} ${self("nested.inner").toFixed(2)}`);
check("update (game.js) keeps only its own 2 ms", Math.abs(self("update (game.js)") - 2) < 1.5, self("update (game.js)").toFixed(2));
check("systems made in the update phase are update, in draw are draw", prof.phaseOf[prof.ids.get("mobs")] === "update" && prof.phaseOf[prof.ids.get("renderer.render")] === "draw");
check("the plain object (no update) is not wrapped", !prof.ids.has("plain"));
check("a worst frame was kept with its parts", prof.worst.ms > 10 && prof.worst.parts.some(([n]) => n === "mobs"), String(prof.worst.ms));
prof.publish(performance.now());
const snap = prof.snapshot;
check("snapshot: update has mobs, draw has the render", snap.update.mobs && snap.draw["renderer.render"], Object.keys(snap.update).join(","));
check("snapshot: no GPU timers on this fake", snap.gpu === null);
check("panel text and report text are made from it", panelText(snap).includes("update") && reportText(snap, {header: ["h"], where: ["w"], settings: ["s"], browser: ["b"], memory: ""}).includes("== where =="));
prof.stop();
check("stop puts the prototype method back (no own copy left)", !Object.prototype.hasOwnProperty.call(game.mobs, "update") && game.mobs.update === protoUpdate);
check("stop puts the own functions back", game.frame === gameFrame && game.sound !== undefined);
same("no wrapper is left anywhere", [game.update, game.draw, game.nested.update, game.renderer.render].filter(f => f.perfWrapped), []);
prof.start(); prof.start(); prof.stop(); prof.stop();
check("start and stop twice are safe", game.mobs.update === protoUpdate);

console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
