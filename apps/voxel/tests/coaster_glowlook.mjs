// One look for the glow blocks of the hoops and of the Sky to Hell lamps (coasters/glow.js HOOP_LOOK, BORE_LAMP_LOOK): the owner's "the lanterns are sometimes blocks and sometimes not".
// Every cell the hoop generators (hell HELL_HOOPS, other coasters HOOPS_RUN) and the bore lamp generator (hell lampAt) place must be the same kind of thing: with the look "cube" a plain
// solid full cube that no neighbour can change; with "lamp" a joined lamp model and no two touching. One block id for every cell of a ring.
// Run: node tests/coaster_glowlook.mjs     Exit code 1 on any failure.
import {blocks, ID} from "../src/game/blocks.js";
import {Track} from "../src/game/rails/track.js";
import {drawHoops, lightBore, inLook, apart, HOOP_LOOK, BORE_LAMP_LOOK} from "../src/game/coasters/glow.js";
import {HELL_HOOPS, LAMP_OF_LAYER, lampAt} from "../src/game/coasters/hell_draw.js";
import {HOOPS_RUN} from "../src/game/coasters/plan.js";
import {LAYERS} from "../src/game/deep/layers.js";

let failed = 0;
const check = (name, ok, detail = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, ok ? "" : detail); };
const isCube = id => blocks[id].shape === "cube" && !blocks[id].joined && blocks[id].solid !== false && blocks[id].opaque !== false;
const isLamp = id => blocks[id].joined?.style === "glow" && blocks[id].solid !== false;
/** The farthest the cart's space reaches from the line of the rails (blocks): 1.2 over the rail (coasters/glow.js CLEARANCE) plus half a cell's diagonal, rounded up; the ring cells must stay farther out. */
const CART_REACH = 2.1;
const FACES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const fake = () => { const cells = new Map(); return {cells, x0: -64, x1: 64, z0: -8, z1: 120, inside: (x, z) => x >= -64 && x <= 64 && z >= -8 && z <= 120, get: (x, y, z) => cells.get(`${x},${y},${z}`) ?? 0, set: (x, y, z, id) => cells.set(`${x},${y},${z}`, id)}; };
const line = new Track({pts: Array.from({length: 121}, (_, i) => [0.5, 40, i + 0.5]), ups: Array.from({length: 121}, () => [0, 1, 0]), zones: [], id: "line", flags: {}});
const wanted = (look, id) => look === "cube" ? isCube(id) : isLamp(id);

for (const [name, run] of [["hell hoops", HELL_HOOPS], ["coaster hoops", HOOPS_RUN]]) {
  const b = fake(); drawHoops(b, line, {...run, count: run.blocks.length * 2, from: 6, gap: 8});
  const ids = new Set(b.cells.values());
  check(`${name}: ${b.cells.size} cells, every one is the ${HOOP_LOOK} look`, b.cells.size > 0 && [...ids].every(id => wanted(HOOP_LOOK, id)), [...ids].map(id => blocks[id].key).join());
  const byRing = new Map(); for (const [k, id] of b.cells) { const z = Math.round(+k.split(",")[2] / 8); byRing.set(z, (byRing.get(z) ?? new Set()).add(id)); }
  check(`${name}: one block id for every cell of a ring`, [...byRing.values()].every(s => s.size === 1), [...byRing.values()].map(s => [...s].map(i => blocks[i].key)).join(" | "));
  const nearest = Math.min(...[...b.cells.keys()].map(k => { const [x, y, z] = k.split(",").map(Number); return Math.hypot(x, y + 0.5 - 40); })); // across the straight track along z at x 0.5, y 40: distance of a cell's centre from the track's line
  check(`${name}: the cart's space stays open (nearest ring cell centre ${nearest.toFixed(2)} blocks from the rails' line, more than the cart's ${CART_REACH})`, nearest > CART_REACH, `${nearest}`);
  if (HOOP_LOOK === "lamp") check(`${name}: no two lamps touch (they would draw as cubes)`, [...b.cells.keys()].every(k => { const [x, y, z] = k.split(",").map(Number); return FACES.every(([dx, dy, dz]) => !b.cells.has(`${x + dx},${y + dy},${z + dz}`)); }));
}

const layerIds = [...Object.values(LAMP_OF_LAYER), ...LAYERS.map(l => lampAt(l.bottom)), lampAt(0), lampAt(300)];
check("hell lamps: every layer's lamp, after the look, is the one look", layerIds.every(id => wanted(BORE_LAMP_LOOK, inLook(id, BORE_LAMP_LOOK))), layerIds.map(id => blocks[inLook(id, BORE_LAMP_LOOK)].key).join());
const roofed = fake(); for (let z = -8; z <= 120; z++) for (let x = -4; x <= 4; x++) roofed.set(x, 44, z, ID.stone_brick);
const before = roofed.cells.size;
lightBore(roofed, line, lampAt, 3);
const placed = [...roofed.cells.values()].filter(id => id !== ID.stone_brick);
check("hell bore lamps: some were placed and every one is the look", placed.length > 0 && placed.every(id => wanted(BORE_LAMP_LOOK, id)), `${before} ${placed.length}`);

check("inLook keeps a block that already has the look", inLook(ID.lumen, "cube") === ID.lumen && inLook(ID.emberlamp, "lamp") === ID.emberlamp);
check("inLook: an unknown look throws", (() => { try { inLook(ID.lumen, "x"); return false; } catch { return true; } })());
check("apart: no two kept cells touch", (() => { const k = apart([[0, 0, 0], [1, 0, 0], [2, 0, 0], [2, 1, 0]]); return k.length === 2 && k[1][0] === 2 && k[1][1] === 0; })());
check("both looks give a cube and a lamp for each of ember and moon", isCube(inLook(ID.emberlamp, "cube")) && isCube(inLook(ID.moonlamp, "cube")) && isLamp(inLook(ID.lumen, "lamp")) && isLamp(inLook(ID.cap_glow, "lamp")));

console.log(failed ? `${failed} check(s) failed` : "all checks pass");
process.exit(failed ? 1 : 0);
