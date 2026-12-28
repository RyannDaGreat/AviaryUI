// Loading bar math without a browser: weights, the fraction, the phase shown, the kept times, a whole followed load, the world phases
// against the game's own "loaded enough" rule, and the boot file sizes of a build.
// Run: node tests/loadbar.mjs     Exit code 1 when a check fails.
import {phaseWeights, loadFraction, currentPhase, blendSeconds, followLoad, DEFAULT_SECONDS, BOOT_PHASES, STORE_KEY} from "../src/ui/loadbar.js";
import {worldLoadPhases, LOAD_RADIUS, WORLD_PHASES} from "../src/game/loadphases.js";
import {bootSizes} from "../vite.config.js";

let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };
const near = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;

// a localStorage for node
const store = new Map();
globalThis.localStorage = {getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v))};

check("weights are the measured seconds", JSON.stringify(phaseWeights(["a", "b"], {a: 3, b: 1})) === JSON.stringify({a: 3, b: 1}));
check("a phase measured as instant keeps 4 % of the sum", near(phaseWeights(["a", "b"], {a: 10, b: 0}).b, 0.4));
check("fraction: a done phase and half of a phase twice as long", near(loadFraction([{id: "a", done: 1, total: 1}, {id: "b", done: 5, total: 10}], {a: 1, b: 2}), 2 / 3));
check("fraction is 1 only when every phase is done", loadFraction([{id: "a", done: 1, total: 1}, {id: "b", done: 24, total: 25}], {a: 1, b: 1}) < 1);
check("counts past the total do not overfill", loadFraction([{id: "a", done: 9, total: 3}], {a: 1}) === 1);
check("the phase shown is the first not done", currentPhase([{id: "a", label: "A", done: 2, total: 2}, {id: "b", label: "B", done: 0, total: 3}]).id === "b");
check("kept times move halfway to a new measurement", JSON.stringify(blendSeconds({a: 2, b: 1}, {a: 4})) === JSON.stringify({a: 3, b: 1}));
check("every boot and world phase has a default time", [...BOOT_PHASES, ...WORLD_PHASES.map(p => p.id)].every(id => DEFAULT_SECONDS[id] > 0));

// a followed load: never goes back, keeps the times
const f = followLoad(["generate", "mesh"], 0);
const r1 = f.update([{id: "generate", done: 1, total: 2}, {id: "mesh", done: 0, total: 4}], 1);
const r2 = f.update([{id: "generate", done: 0, total: 2}, {id: "mesh", done: 0, total: 4}], 2);  // a count that went down (a column unloaded)
check("the bar never goes back", r2.fraction === r1.fraction && r1.fraction > 0, `${r1.fraction} then ${r2.fraction}`);
f.update([{id: "generate", done: 2, total: 2}, {id: "mesh", done: 1, total: 4}], 3);
f.update([{id: "generate", done: 2, total: 2}, {id: "mesh", done: 4, total: 4}], 7);
f.finish();
const kept = JSON.parse(store.get(STORE_KEY));
check("finish keeps each phase's time (end of the one before to its end), blended with the defaults", near(kept.generate, (DEFAULT_SECONDS.generate + 3) / 2) && near(kept.mesh, (DEFAULT_SECONDS.mesh + 4) / 2), JSON.stringify(kept));
check("a phase with no known time is a mistake, said at once", (() => { try { phaseWeights(["nope"], DEFAULT_SECONDS); return false; } catch (e) { return /no time/.test(e.message); } })());

// world phases against the game's rule: full exactly when all (2R+1)² columns are meshed, the ground is found and the feet are loaded
const side = 2 * LOAD_RADIUS + 1, cols = new Map();
const world = {center: {cx: 0, cz: 0}, column: (cx, cz) => cols.get(`${cx},${cz}`), readyAt: () => feetReady, workersStarted: 0, pool: [{}, {}, {}]};
let feetReady = false;
const game = {world, player: {body: {x: 0.5, y: 70, z: 0.5}}, needsGround: true, space: {yardPending: false}};
const weights = phaseWeights(WORLD_PHASES.map(p => p.id), DEFAULT_SECONDS);
const fractionNow = () => loadFraction(worldLoadPhases(game), weights);
check("an empty world is at 0", fractionNow() === 0);
world.workersStarted = 2; const twoOfThree = fractionNow();
world.workersStarted = 3;
check("each world worker that has started moves the bar", twoOfThree > 0 && fractionNow() > twoOfThree);
let steps = [];
const made = side + 2;  // generation reaches one ring further (meshes need neighbours)
for (let dz = -LOAD_RADIUS - 1; dz <= LOAD_RADIUS + 1; dz++) for (let dx = -LOAD_RADIUS - 1; dx <= LOAD_RADIUS + 1; dx++) { cols.set(`${dx},${dz}`, {ready: true, meshed: false}); steps.push(fractionNow()); }
check(`generating ${made * made} columns moves the bar ${made * made} times`, steps.every((v, i) => i === 0 || v > steps[i - 1]), steps.map(v => v.toFixed(2)).join(" "));
for (const c of cols.values()) c.meshed = true;
game.needsGround = false;
check("all meshed and ground found, feet not loaded: not full", fractionNow() < 1, fractionNow().toFixed(3));
feetReady = true;
game.space.yardPending = true;
check("feet loaded but the launch yard not found yet (the player will face it): not full", fractionNow() < 1, fractionNow().toFixed(3));
game.space.yardPending = false;
check("feet loaded too: full (the moment the game starts)", fractionNow() === 1);
check("the world phases count the same square loadedEnough waits for, and the ring of neighbours its meshes need", worldLoadPhases(game).find(p => p.id === "mesh").total === side * side && worldLoadPhases(game).find(p => p.id === "generate").total === made * made);

// boot sizes of a build: the entry, its static imports and their CSS
const sizes = bootSizes({"assets/a.js": {type: "chunk", isEntry: true, code: "xx", imports: ["assets/b.js"], viteMetadata: {importedCss: new Set(["assets/c.css"])}}, "assets/b.js": {type: "chunk", code: "y", imports: []}, "assets/c.css": {type: "asset", source: "zzz"}, "assets/lazy.js": {type: "chunk", code: "nope", imports: []}});
check("boot sizes: entry, static imports and CSS, not the lazy chunks", JSON.stringify(sizes) === JSON.stringify({"a.js": 2, "c.css": 3, "b.js": 1}), JSON.stringify(sizes));

console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
