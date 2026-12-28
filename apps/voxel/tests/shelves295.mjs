// No bookshelf draws empty (owner msg R217: "all the bookshelves in the linking book library are totally empty").
// Checks, for every block drawn with bookshelfBoxes (bookshelf, tome_shelf, story_shelf): its two book boxes show the block's own book tile on the front; and in that tile the two
// board windows (pixel rows 2..6 and 9..13, the rows the model shows) are mostly spines, in several colours, with the gold of a linking book on a plain bookshelf.
// Run: node tests/shelves295.mjs     Exit code 1 on any failure.
import assert from "node:assert/strict";
import {blocks, ID, TILES} from "../src/game/blocks.js";
import {paintTiles} from "../src/game/textures.js";
import {TILE_BYTES} from "../src/game/textures/core.js";

const N = 16, WINDOWS = [[2, 6], [9, 13]], MIN_SPINE_SHARE = 0.6, MIN_COLOURS = 6, DARK_SUM = 3 * 70, // a pixel this dark is the shelf's empty back, not a spine
  SHELF_KEYS = ["bookshelf", "tome_shelf", "story_shelf"];
const GOLD = [0xf0, 0xc8, 0x50];
let n = 0;
const ok = (name, fn) => { fn(); n++; console.log("ok  ", name); };
const data = paintTiles();
const pixel = (layer, x, y) => Array.from(data.subarray(layer * TILE_BYTES + (y * N + x) * 4, layer * TILE_BYTES + (y * N + x) * 4 + 3));

for (const key of SHELF_KEYS) {
  const d = blocks[ID[key]], layer = TILES.indexOf(key === "tome_shelf" ? "tome_shelf" : "bookshelf");
  ok(`${key}: the front boxes show the book tile`, () => {
    const front = d.faced.boxes.filter(b => b[6][5] !== b[6][4] && b[6][5] === layer);
    assert.equal(front.length, 2, `${key}: expected two book boxes with the book tile on -z, found ${front.length}`);
  });
  ok(`${key}: the board windows are full of spines`, () => {
    for (const [y0, y1] of WINDOWS) {
      const px = [];
      for (let y = y0; y <= y1; y++) for (let x = 0; x < N; x++) px.push(pixel(layer, x, y));
      const colours = new Set(px.map(p => p.join(",")));
      const dark = px.filter(p => p[0] + p[1] + p[2] < DARK_SUM).length;
      assert.ok(colours.size >= MIN_COLOURS, `${key} rows ${y0}..${y1}: only ${colours.size} colours`);
      assert.ok(1 - dark / px.length >= MIN_SPINE_SHARE, `${key} rows ${y0}..${y1}: ${dark} of ${px.length} pixels are empty back`);
    }
  });
}
ok("bookshelf: each board holds a gold banded linking book", () => {
  const layer = TILES.indexOf("bookshelf");
  for (const [y0, y1] of WINDOWS) {
    let gold = 0;
    for (let x = 0; x < N; x++) { const p = pixel(layer, x, y0); if (p.every((v, i) => v === GOLD[i])) gold++; }
    assert.ok(gold >= 1, `no gold band on the top row ${y0}`);
  }
});
console.log(n, "passed");
