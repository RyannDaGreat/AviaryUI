// A workshop heap is a compact block (shopplaces.js slotOf): the walk from the door to the place where the newest piece is taken grows as the square root of the stock, not in proportion to it
// (old code: rows out into the lane without end, 8 pieces a block, so a heap of 7000 pieces was 875 blocks of lane long and the worker walked to its end). Every piece has its own place, and a heap
// skips ground cells its `free` test refuses. Fails on the old code (distance 875 blocks, no `free`).
// Run: node tests/frontier_heapwalk.mjs
import "../src/game/frontier/world/shopstyles.js"; // registers the piece_* models
import {slotOf,heapOf, INPUT_SIDE, OUTPUT_SIDE} from "../src/game/frontier/world/shopplaces.js";

const STOCK = 7000, PIECE = {model: "piece_bread", height: 0.25};
const PIECES_PER_BLOCK_OF_LANE = 8, FAR_FACTOR = 3; // the old heap's density, and how many times the square-root walk the new one may take
const LOT = {x0: 0, z0: 0, x1: 10, z1: 6, face: "s"}, GROUND = 41;
let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

for (const side of [INPUT_SIDE, OUTPUT_SIDE]) {
  const heap = heapOf(LOT, side, GROUND), s = slotOf(heap, STOCK - 1, PIECE);
  const walk = Math.hypot(s.stand[0] - heap.at[0], s.stand[1] - heap.at[1]), limit = FAR_FACTOR * Math.sqrt(STOCK / PIECES_PER_BLOCK_OF_LANE);
  check(walk < limit, `side ${side}: the stand for piece ${STOCK - 1} is ${walk.toFixed(1)} blocks from the heap's cell (under ${limit.toFixed(1)}; the old rows were ${STOCK / PIECES_PER_BLOCK_OF_LANE} long)`);
  const places = new Set();
  for (let n = 0; n < STOCK; n++) { const p = slotOf(heap, n, PIECE).place.pos; places.add(p.map(v => v.toFixed(3)).join()); }
  check(places.size === STOCK, `side ${side}: ${STOCK} pieces lie in ${places.size} different places`);
}

// the two heaps of a door grow away from each other: no input piece lies on the output side of the doorstep
{
  const inHeap = heapOf(LOT, INPUT_SIDE, GROUND), outHeap = heapOf(LOT, OUTPUT_SIDE, GROUND), door = (inHeap.at[0] + outHeap.at[0]) / 2;
  let crossed = 0;
  for (let n = 0; n < 2000; n++) { if (slotOf(inHeap, n, PIECE).place.pos[0] > door || slotOf(outHeap, n, PIECE).place.pos[0] < door) crossed++; }
  check(crossed === 0, `neither heap crosses the doorstep (${crossed} pieces do)`);
}

// a heap skips ground its free test refuses
{
  const free = (x, z) => Math.floor(z) !== 8; // a whole lane row is rock
  const heap = heapOf(LOT, OUTPUT_SIDE, GROUND, free);
  let bad = 0;
  for (let n = 0; n < 500; n++) { const p = slotOf(heap, n, PIECE).place.pos; if (Math.floor(p[2]) === 8) bad++; }
  check(bad === 0, `no piece lies on refused ground (${bad} do)`);
}
console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
