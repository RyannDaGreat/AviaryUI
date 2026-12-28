// Generated liquids must lie still: scans generated columns for water and lava that the fluid sim (sim.js) would move as soon as it woke
// up (air or a plant under it or beside it), and for water touching lava (they react: sim.js). Floating water in caves and in the sky
// comes from cells like these.
// Run: node tests/fluid_gen.mjs [seed] [--grid 10] [--at x,z] [--deep]     Exit code 1 when a check fails.
//   --grid: columns per side of the scanned square (the outer ring is read for neighbours only); --at: the square's centre in blocks
//   (default: a few fixed spots on the sample seed: the Deep Cavern demo, the skyraft island, a coast, open land); --deep: also scan the
//   first deep slab (y -64 .. -1), which meets the surface band at y = 0.
import {createTerrain} from "../src/game/terrain.js";
import {blocks} from "../src/game/blocks.js";
import {GenWorld} from "../src/game/genworld.js";
import {CS, flatHeight} from "../src/game/constants.js";
import {startOf} from "../src/game/demoviews.js";

/** Most leaks listed per spot (the count is always exact). */
const LIST_LEAKS = 12;
/** Deep slab rows scanned with --deep (the first slab, the one that meets the surface band). */
const DEEP_FROM = -64;

const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf(`--${name}`); return i < 0 ? fallback : args[i + 1]; };
const seed = args[0] && !args[0].startsWith("--") ? args[0] : "penguin";
const grid = Number(opt("grid", 10));
const deep = args.includes("--deep");
const at = opt("at", null);
const spots = at ? [{name: "given", xz: at.split(",").map(Number)}] : [
  {name: "cavern demo", xz: [startOf("cavern").x, startOf("cavern").z]},
  {name: "skyraft demo", xz: [startOf("skyraft").x, startOf("skyraft").z]},
  {name: "origin", xz: [0, 0]},
  {name: "far land", xz: [2400, -1800]},
];

/**
 * Query. Why a liquid cell would move (or react) if the sim woke it, or null when it lies still. A cell moves when air or a replaceable
 * non-liquid block (a plant) lies under it, or beside it while it rests on something (falling water flows down first). Water beside or
 * on lava reacts.
 *
 * @param {GenWorld} w
 * @param {number} x @param {number} y @param {number} z
 * @returns {string|null} "air below", "air beside", "touches lava" or null
 * @example leakOf(world, 108, 20, 12) // "air beside" for a lake cell at the edge of a cave ledge, null inside a pool
 */
function leakOf(w, x, y, z) {
  const d = blocks[w.getBlock(x, y, z)];
  const open = id => id === 0 || (blocks[id].replaceable && blocks[id].liquid === null);
  const other = d.liquid === "water" ? "lava" : "water";
  const near = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0], [0, 1, 0]].map(([dx, dy, dz]) => w.getBlock(x + dx, y + dy, z + dz));
  if (near.some(id => blocks[id].liquid === other)) return d.liquid === "water" ? "touches lava" : null; // counted once, on the water side
  if (open(near[4])) return "air below";
  if (near.slice(0, 4).some(open)) return "air beside";
  return null;
}

/**
 * Command (prints). Scans the inner columns of a grid x grid square around a spot.
 * @returns {{cells: number, leaks: Map<string, number>}}
 */
function scanSpot(gen, spot) {
  const w = new GenWorld(gen);
  const [cx0, cz0] = spot.xz.map(v => Math.floor(v / CS) - Math.floor(grid / 2));
  const leaks = new Map(), listed = [];
  let cells = 0;
  const t0 = performance.now();
  for (let cx = cx0 + 1; cx < cx0 + grid - 1; cx++) for (let cz = cz0 + 1; cz < cz0 + grid - 1; cz++) {
    const top = flatHeight(w.surface(cx, cz)) - 1;
    for (let y = deep ? DEEP_FROM : 0; y <= top; y++) for (let lz = 0; lz < CS; lz++) for (let lx = 0; lx < CS; lx++) {
      const x = cx * CS + lx, z = cz * CS + lz, id = w.getBlock(x, y, z);
      if (id === 0 || !blocks[id].liquid) continue;
      cells++;
      const why = leakOf(w, x, y, z);
      if (!why) continue;
      const key = `${blocks[id].liquid} ${why}`;
      leaks.set(key, (leaks.get(key) ?? 0) + 1);
      if (listed.length < LIST_LEAKS) listed.push(`${key} at ${x},${y},${z} (${blocks[id].key})`);
    }
  }
  console.log(`${spot.name} (${spot.xz}): ${cells} liquid cells in ${(grid - 2) ** 2} columns, ${(performance.now() - t0).toFixed(0)} ms; leaks: ${[...leaks].map(([k, n]) => `${k} ${n}`).join(", ") || "none"}`);
  for (const line of listed) console.log("   ", line);
  return {cells, leaks};
}

const gen = createTerrain(seed);
let failed = 0;
for (const spot of spots) {
  const {leaks} = scanSpot(gen, spot);
  const total = [...leaks.values()].reduce((a, b) => a + b, 0);
  console.log(total ? "FAIL" : "ok  ", `${spot.name}: generated liquids lie still`, total ? `(${total} cells would move or react)` : "");
  if (total) failed++;
}
process.exit(failed ? 1 : 0);
