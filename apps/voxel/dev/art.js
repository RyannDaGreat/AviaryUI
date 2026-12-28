/**
 * Dev page for the procedural art: every tile, a 3 x 3 repeat of sample tiles (seam check), every item icon grouped by
 * kind, and the crack stages. Open /dev/art.html; ?zoom=2 doubles the icon size. Sets window.__artDone when rendered.
 */
import {TILES} from "../src/game/blocks.js";
import {blocks} from "../src/game/blocks.js";
import {items} from "../src/game/items.js";
import {paintTiles, paintCracks, TILE_SIZE} from "../src/game/textures.js";
import {buildIconSheet, drawItemIcon} from "../src/game/icons.js";

const params = new URLSearchParams(location.search);
const TILE_SCALE = Number(params.get("tile") ?? 4); // ?tile=10 magnifies the tile grid, ?filter=ore shows only matching tile names
const TILE_FILTER = new RegExp(params.get("filter") ?? "");
const PAGE_WIDTH = 960; // tile grid width the screenshots are cut for
const CELL_GAP = 8; // matches --gap in art.html
const SEAM_SCALE = 3;
const SEAM_REPEAT = 3;
const ICON_CELL = 32;
const CHUNK_SIZE = 40;
const CRACK_SCALE = 6;
const SEAM_SAMPLES = ["stone", "grass_top", "oak_planks", "red_brick", "stone_brick", "dirt", "sand", "water", "lava", "oak_leaves", "fluff_red", "plaster_blue",
  "snow", "coal_ore", "slate_tile", "oak_log_top", "oak_log_side", "ice", "crystal_teal", "glass", "thatch", "shingle_red", "rubble", "gravel",
  "mesa_orange", "pillar_side", "bookshelf", "lumen", "deepstone", "mud"];
const zoom = Number(params.get("zoom") ?? 1);
const BYTES = TILE_SIZE * TILE_SIZE * 4;

/**
 * Command. Makes a canvas element of the given pixel size.
 *
 * @param {number} w
 * @param {number} h
 * @returns {HTMLCanvasElement}
 */
function makeCanvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  return c;
}

/** Query. Canvas with one tile layer drawn `repeat` x `repeat` times at integer `scale`. */
function tileCanvas(data, layer, scale, repeat = 1) {
  const size = TILE_SIZE * repeat, small = makeCanvas(TILE_SIZE, TILE_SIZE), out = makeCanvas(size * scale, size * scale);
  small.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(data.buffer, data.byteOffset + layer * BYTES, BYTES).slice(), TILE_SIZE, TILE_SIZE), 0, 0);
  const ctx = out.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  for (let y = 0; y < repeat; y++) for (let x = 0; x < repeat; x++) ctx.drawImage(small, x * TILE_SIZE * scale, y * TILE_SIZE * scale, TILE_SIZE * scale, TILE_SIZE * scale);
  return out;
}

/** Command. Appends a labelled element to a parent. */
function cell(parent, canvas, label, className = "cell") {
  const d = document.createElement("div");
  d.className = className; d.title = label;
  d.style.width = `${canvas.width}px`;
  d.append(canvas, label);
  parent.append(d);
}

/** Pure function. The group an item icon is listed under. */
const groupOf = it => it.kind === "block" ? `block: ${blocks[it.block].shape}` : it.icon.kind;

const paintStart = performance.now();
const tiles = paintTiles();
const paintMs = performance.now() - paintStart;
document.getElementById("tile-count").textContent = `(${TILES.length})`;
document.documentElement.style.setProperty("--chunk-columns", String(Math.max(1, Math.floor(PAGE_WIDTH / (TILE_SIZE * TILE_SCALE + CELL_GAP)))));
const shown = TILES.map((name, i) => i).filter(i => TILE_FILTER.test(TILES[i]));
for (let start = 0; start < shown.length; start += CHUNK_SIZE) {
  const chunk = document.createElement("div");
  chunk.className = "chunk";
  for (const i of shown.slice(start, start + CHUNK_SIZE)) cell(chunk, tileCanvas(tiles, i, TILE_SCALE), TILES[i]);
  document.getElementById("tiles").append(chunk);
}

for (const name of SEAM_SAMPLES) cell(document.getElementById("seams"), tileCanvas(tiles, TILES.indexOf(name), SEAM_SCALE, SEAM_REPEAT), name);

const sheet = buildIconSheet(ICON_CELL);
const groups = new Map();
for (let id = 1; id < items.length; id++) {
  const g = groupOf(items[id]);
  if (!groups.has(g)) groups.set(g, []);
  groups.get(g).push(id);
}
document.getElementById("icon-count").textContent = `(${items.length - 1} items, ${groups.size} groups)`;
for (const [name, ids] of groups) {
  const box = document.createElement("div");
  box.className = "group";
  const head = document.createElement("h3");
  head.textContent = `${name} (${ids.length})`;
  const row = document.createElement("div");
  row.className = "row";
  for (const id of ids) {
    const c = makeCanvas(ICON_CELL * zoom, ICON_CELL * zoom);
    c.title = items[id].key;
    const ctx = c.getContext("2d");
    ctx.imageSmoothingEnabled = false;
    drawItemIcon(ctx, sheet, id, 0, 0, ICON_CELL * zoom);
    row.append(c);
  }
  box.append(head, row);
  document.getElementById("icons").append(box);
}

const cracks = paintCracks(), stone = TILES.indexOf("stone");
for (let s = 0; s < 10; s++) {
  const base = tileCanvas(tiles, stone, CRACK_SCALE), over = makeCanvas(TILE_SIZE, TILE_SIZE);
  over.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(cracks.buffer, s * BYTES, BYTES).slice(), TILE_SIZE, TILE_SIZE), 0, 0);
  const ctx = base.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(over, 0, 0, TILE_SIZE * CRACK_SCALE, TILE_SIZE * CRACK_SCALE);
  cell(document.getElementById("cracks"), base, `stage ${s}`);
}

window.__artCounts = {tiles: TILES.length, icons: items.length - 1, iconGroups: groups.size, cracks: 10, paintTilesMs: Math.round(paintMs * 10) / 10};
window.__artDone = true;
