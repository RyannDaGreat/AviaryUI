// The Backrooms level graph, in node: every level reachable from the Yellow Rooms and none a trap, every portal arrival standable, portal blocks
// where the level says they are, generators deterministic, and the cost of a column.
// Run: node tests/backrooms_graph.mjs     Exit code 1 on any failure.
import {createTerrain} from "../src/game/terrain.js";
import {blocks} from "../src/game/blocks.js";
import {CS, colIndex} from "../src/game/constants.js";
import {seedToInt} from "../src/game/noise.js";
import {LEVELS, entryOf} from "../src/game/liminal/levels/registry.js";
import {edgesOf, reachable, trapped} from "../src/game/liminal/levels/graph.js";

const HOME_SEED = "penguin", START = "yellowrooms";
/** Columns timed per level (a square of columns round the arrival) and the most milliseconds a column may take: the world loads several per frame, so a column over this stalls loading. */
const TIMED_COLUMNS = 16, COLUMN_BUDGET_MS = 20;
/** Blocks searched round a Yellow Rooms link piece's spot for its portal blocks. */
const LINK_SCAN = 12;
/** Blocks above and below a level's stated portal position that may hold its portal block (the stated y is a standing height, the block is one or two above). */
const PORTAL_SLOP = 3;

const seed = seedToInt(HOME_SEED);
let failed = 0;
const check = (ok, what) => { console.log(ok ? "ok  " : "FAIL", what); if (!ok) failed++; };

const worlds = new Map();
/** Query. The terrain of a level (cached), for the home seed. */
const terrainOf = id => { if (!worlds.has(id)) worlds.set(id, createTerrain(`age:${id}:${HOME_SEED}`)); return worlds.get(id); };
const columns = new Map();
/** Query. A column's block array (cached per level). */
const columnOf = (id, cx, cz) => { const k = `${id}:${cx},${cz}`; if (!columns.has(k)) columns.set(k, terrainOf(id).generateColumn(cx, cz).blocks); return columns.get(k); };
/** Query. The block id at a world cell of a level (0 outside the column's height). */
const blockAt = (id, x, y, z) => {
  const c = columnOf(id, Math.floor(x / CS), Math.floor(z / CS));
  return y < 0 || y >= c.length / (CS * CS) ? 0 : c[colIndex(((x % CS) + CS) % CS, y, ((z % CS) + CS) % CS)];
};
const solid = (id, x, y, z) => { const b = blocks[blockAt(id, x, y, z)]; return !!b && !!b.solid; };

const ids = LEVELS.map(l => l.id);
const edges = edgesOf(LEVELS, seed);
console.log(`levels: ${ids.join(", ")}; ${edges.length} portals`);

const seen = reachable(edges, START);
for (const id of ids) check(seen.includes(id), `${id} is reachable from ${START}`);
check(trapped(edges, START, ids).length === 0, `no level is a trap (a way back to ${START} from every level): ${trapped(edges, START, ids).join(", ") || "none"}`);

for (const e of edges) {
  const label = `${e.from}.${e.portal.id} -> ${e.to}`;
  let entry;
  try { entry = entryOf(e.to, e.from, seed, e.portal); } catch (err) { check(false, `${label} has an entry: ${err.message}`); continue; }
  const [x, y, z] = [Math.floor(entry.x), Math.floor(entry.y), Math.floor(entry.z)];
  check(!solid(e.to, x, y, z) && !solid(e.to, x, y + 1, z) && solid(e.to, x, y - 1, z), `${label}: arrival ${x},${y},${z} has feet and head free and ground below`);
  const gen = terrainOf(e.from).liminal, [px, py, pz] = e.portal.at.map(Math.floor);
  if (e.from === START && e.portal.id !== "fall") { // a link piece: its portal blocks lie somewhere round the piece's spot
    let found = null;
    for (let dx = -LINK_SCAN; dx <= LINK_SCAN && !found; dx++) for (let dz = -LINK_SCAN; dz <= LINK_SCAN && !found; dz++) for (let dy = -PORTAL_SLOP * 4; dy <= PORTAL_SLOP * 4; dy++) {
      if (blocks[blockAt(e.from, px + dx, py + dy, pz + dz)]?.liminal === "portal") { found = [px + dx, py + dy, pz + dz]; break; }
    }
    check(found && gen.portalAt(...found)?.to === e.to, `${label}: a portal block near ${px},${py},${pz} answers portalAt with "${e.to}" (${found})`);
  } else if (e.portal.id !== "fall") {
    let found = null;
    for (let dy = -PORTAL_SLOP; dy <= PORTAL_SLOP && !found; dy++) if (blocks[blockAt(e.from, px, py + dy, pz)]?.liminal === "portal") found = [px, py + dy, pz];
    check(found && gen.portalAt(...found)?.to === e.to, `${label}: a portal block at ${px},${py}+-${PORTAL_SLOP},${pz} answers portalAt with "${e.to}"`);
  }
}

for (const l of LEVELS) {
  const a = createTerrain(`age:${l.id}:${HOME_SEED}`), b = createTerrain(`age:${l.id}:${HOME_SEED}`);
  const same = [[0, 0], [3, -2], [-5, 4]].every(([cx, cz]) => { const x = a.generateColumn(cx, cz).blocks, y = b.generateColumn(cx, cz).blocks; return x.length === y.length && x.every((v, i) => v === y[i]); });
  check(same, `${l.id}: two fresh generators make the same columns`);
  const half = Math.sqrt(TIMED_COLUMNS) / 2, t0 = performance.now(); let n = 0;
  const t = createTerrain(`age:${l.id}:${HOME_SEED}`);
  for (let cx = -half; cx < half; cx++) for (let cz = -half; cz < half; cz++) { t.generateColumn(cx + 20, cz + 20); n++; }
  const ms = (performance.now() - t0) / n;
  check(ms < COLUMN_BUDGET_MS, `${l.id}: ${ms.toFixed(2)} ms per column (${n} cold columns, ${t.generateColumn(0, 0).blocks.length / (CS * CS)} blocks high)`);
}

console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
