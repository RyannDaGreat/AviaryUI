// The tile array the game paints on a worker (textures/painter.worker.js) and hands to the renderer, and the icons that reuse its base tiles:
//  - the first TILES.length layers of paintTileArray() are exactly paintTiles() (icons.js useBaseTiles relies on it),
//  - painting twice gives the same bytes (a worker paints what the page would have painted),
//  - the answer survives a structured clone with the buffers transferred (what the worker's postMessage does),
//  - icons made from handed-over base tiles equal icons that paint their own.
// Usage: node apps/voxel/tests/tile_paint.mjs   (exit code 1 when a check fails)
import {paintTiles, paintTileArray} from "../src/game/textures.js";
import {TILE_BYTES} from "../src/game/textures/core.js";
import {TILES} from "../src/game/blocks.js";
import {items} from "../src/game/items.js";
import {iconPixels, useBaseTiles} from "../src/game/icons.js";

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

const own = paintTileArray(), base = paintTiles();
check("the base layers of the tile array are paintTiles()", same(own.data.subarray(0, TILES.length * TILE_BYTES), base), `${TILES.length} layers`);
const again = paintTileArray();
check("painting twice gives the same bytes", same(own.data, again.data) && same(own.materials, again.materials) && JSON.stringify(own.layout) === JSON.stringify(again.layout), `${own.layout.total} layers`);
const moved = structuredClone({data: again.data, layout: again.layout, materials: again.materials}, {transfer: [again.data.buffer, again.materials.buffer]});
check("a transferred answer equals the original", same(own.data, moved.data) && same(own.materials, moved.materials) && JSON.stringify(own.layout) === JSON.stringify(moved.layout));

const blockItems = items.filter(it => it?.kind === "block").slice(0, 40);
const painted = blockItems.map(it => iconPixels(it, 32)); // paints its own tiles
useBaseTiles(own.data.slice(0, TILES.length * TILE_BYTES));
const handed = blockItems.map(it => iconPixels(it, 32));
check("icons made from the handed-over base tiles equal icons that paint their own", painted.every((p, i) => same(p, handed[i])), `${blockItems.length} block icons`);

if (failed) { console.log(`${failed} check(s) FAILED`); process.exit(1); }
console.log("all checks passed");
