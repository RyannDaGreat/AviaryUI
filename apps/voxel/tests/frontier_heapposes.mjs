// ShopCrew.slotPlace (shopcrew.js draw): the pose of a heap piece is worked out once per piece number and kept; every pose equals shopplaces.js slotOf's, for input and output heaps of every trade, and a second ask
// gives the kept pose itself (draw() asked slotOf again for every piece every frame: 19 percent of the page's CPU). Fails on the old code (no slotPlace).
// Run: node tests/frontier_heapposes.mjs
import {ShopCrew} from "../src/game/frontier/world/shopcrew.js";
import {GOOD_MODELS} from "../src/game/frontier/world/goodsmodels.js";
import "../src/game/frontier/world/shopstyles.js"; // registers the piece_* models
import {slotOf, heapOf, INPUT_SIDE, OUTPUT_SIDE} from "../src/game/frontier/world/shopplaces.js";

const PIECES = 200; // more than a full row and several rows of a heap
const LOT = {x0: 0, z0: 0, x1: 10, z1: 6, face: "s"}, GROUND = 41;
let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

let compared = 0, wrong = 0, notKept = 0, trades = 0;
const GOODS = Object.keys(GOOD_MODELS), PAIRS = GOODS.map((g, i) => ({inGood: g, outGood: GOODS[(i + 1) % GOODS.length]})); // every good as an input heap and as an output heap
for (const trade of PAIRS) {
  const crew = Object.create(ShopCrew.prototype); // slotPlace reads only the two piece kinds
  crew.pieceIn = {model: "piece_" + trade.inGood, height: 0.25}; crew.pieceOut = {model: "piece_" + trade.outGood, height: 0.25};
  const pl = {inHeap: heapOf(LOT, INPUT_SIDE, GROUND), outHeap: heapOf(LOT, OUTPUT_SIDE, GROUND)};
  trades++;
  for (const [side, heap, piece] of [["in", pl.inHeap, crew.pieceIn], ["out", pl.outHeap, crew.pieceOut]]) for (let n = 0; n < PIECES; n++) {
    const first = crew.slotPlace(pl, side, n);
    compared++;
    if (!same(first, slotOf(heap, n, piece).place)) wrong++;
    if (crew.slotPlace(pl, side, n) !== first) notKept++;
  }
}
check(compared > 0 && wrong === 0, `${compared} heap poses of ${trades} trades equal slotOf's (${wrong} differ)`);
check(notKept === 0, `...and a second ask gives the kept pose (${notKept} made again)`);
console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
