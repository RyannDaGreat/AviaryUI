// A world worker must show a sign of life while it generates the FIRST column of a planning cell (structures, natural coasters): that column plans the whole cell, 15 to 45 s of
// one thread on a loaded 64-core machine, and the page's watchdog (health.js stallMs, 30 s of silence) restarts a worker that is silent: the restart plans again from nothing, so the
// jump to a coaster never loaded, and the restarted workers' memory filled the renderer until it died of V8 OOM (agents/.scratchpad/coaster10). Terrain.generateColumn's
// onProgress is what worker.js turns into a "beat" message. No browser. Run: node tests/gen_heartbeat.mjs
import assert from "node:assert/strict";
import {createTerrain} from "../src/game/terrain.js";
import {health} from "../src/game/health.js";

const SEED = "1", ERA = 27;
const WILD_STATION_COLUMN = [-306, -199]; // the column of the wild coaster station of seed "1" (a natural coaster cell, far from the spawn)
const SILENCE_FRACTION = 5; // the longest silence may be a fifth of the watchdog's: a loaded machine and a slower core than this one still stay far from a restart

const terrain = createTerrain(SEED, ERA);
let last = performance.now(), longest = 0, calls = 0;
const onProgress = () => { const now = performance.now(); longest = Math.max(longest, now - last); last = now; calls++; };
const start = performance.now();
terrain.generateColumn(...WILD_STATION_COLUMN, undefined, onProgress);
longest = Math.max(longest, performance.now() - last);
const total = performance.now() - start;
console.log(`first column of a planning cell: ${Math.round(total)} ms, ${calls} signs of life, longest silence ${Math.round(longest)} ms (watchdog ${health.stallMs} ms)`);
assert.ok(longest < health.stallMs / SILENCE_FRACTION, `silent for ${Math.round(longest)} ms inside generateColumn: the watchdog would restart the worker`);
console.log("gen_heartbeat ok");
