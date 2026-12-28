// Flags and wind unit test (node, no browser), plan A11: the flag designs (sizes, colours, the US flag's 13 stripes and 50 stars), the cloth
// atlas and grid, the blocks, items, recipes and icons of every flag, the world generation helper, and the pure helpers of the wind field.
// Usage: node apps/voxel/tests/flags.mjs   (from the dump root)
import {FLAG_DESIGNS, FLAG_INDEX, flagPixels, clothSize, stripesH, rgbOf} from "../src/game/flags/designs.js";
import {flagKey, pickFlag, flagRow, drawFlagpole, HOIST_TOP} from "../src/game/flags/blocks.js";
import {iconCloth} from "../src/game/flags/icon.js";
import {atlasLayout, atlasPixels, clothGrid, CLOTH_SEGMENTS} from "../src/game/flags/cloth.js";
import {gustSpeed, cloudSpeed, flapRate, wrapPeriod, follow, GUST_PERIOD, GUST_CELL, GUST_LATTICE} from "../src/game/wind/index.js";
import {blocks, ID} from "../src/game/blocks.js";
import {items, ITEM, recipes} from "../src/game/items.js";
import {iconPixels} from "../src/game/icons.js";

let failures = 0;
const ok = (name, cond, detail = "") => { console.log(cond ? "ok  " : "FAIL", name, detail); if (!cond) { failures++; process.exitCode = 1; } };
const HEX = /^#[0-9a-f]{6}$/;

// designs
const keys = FLAG_DESIGNS.map(d => d.key);
ok("design keys are unique", new Set(keys).size === keys.length, keys.join(" "));
for (const want of ["us", "trans", "rainbow"]) ok(`the owner's flags exist: ${want}`, keys.includes(want));
for (const d of FLAG_DESIGNS) {
  let bad = null;
  for (let y = 0; y < d.h && !bad; y++) for (let x = 0; x < d.w && !bad; x++) { const c = d.paint(x, y, d.w, d.h); if (!HEX.test(c)) bad = `${x},${y} -> ${c}`; }
  ok(`${d.key}: every pixel is a colour`, !bad, bad ?? `${d.w} x ${d.h}`);
  ok(`${d.key}: proportions between 1:1 and 2:1`, d.w / d.h >= 1 && d.w / d.h <= 2, (d.w / d.h).toFixed(2));
  ok(`${d.key}: pixel bytes`, flagPixels(d).length === d.w * d.h * 4);
  const [len, hoist] = clothSize(d);
  ok(`${d.key}: cloth size follows the proportions`, Math.abs(len / hoist - d.w / d.h) < 1e-9, `${len.toFixed(2)} x ${hoist}`);
}
const us = FLAG_DESIGNS[FLAG_INDEX.us];
{
  let stars = 0;
  for (let y = 0; y < 21; y++) for (let x = 0; x < 30; x++) if (us.paint(x, y) === "#ffffff") stars++;
  ok("US flag: 50 stars in the canton", stars === 50, `${stars}`);
  const fly = Array.from({length: us.h}, (_, y) => us.paint(us.w - 1, y));
  const runs = fly.filter((c, i) => i === 0 || c !== fly[i - 1]).length;
  ok("US flag: 13 stripes, red at top and bottom", runs === 13 && fly[0] === "#b22234" && fly[us.h - 1] === "#b22234", `${runs} runs`);
}
{
  const t = FLAG_DESIGNS[FLAG_INDEX.trans], col = y => t.paint(0, y, t.w, t.h);
  ok("trans flag: blue, pink, white, pink, blue", [2, 6, 10, 14, 18].map(col).join(" ") === "#5bcefa #f5a9b8 #ffffff #f5a9b8 #5bcefa");
  const r = FLAG_DESIGNS[FLAG_INDEX.rainbow], bands = [1, 4, 7, 10, 13, 16].map(y => r.paint(0, y, r.w, r.h));
  ok("rainbow flag: six bands red to violet", bands.join(" ") === "#e40303 #ff8c00 #ffed00 #008026 #24408e #732982");
}
ok("stripesH weights", stripesH(["#000000", "#ffffff"], [3, 1])(0, 2, 4, 4) === "#000000" && stripesH(["#000000", "#ffffff"], [3, 1])(0, 3, 4, 4) === "#ffffff");

// atlas and grid
{
  const lay = atlasLayout(FLAG_DESIGNS), px = atlasPixels(FLAG_DESIGNS), cellH = lay.height / FLAG_DESIGNS.length;
  let wrong = 0;
  FLAG_DESIGNS.forEach((d, i) => {
    const own = flagPixels(d);
    for (const [x, y] of [[0, 0], [d.w - 1, 0], [0, d.h - 1], [d.w - 1, d.h - 1], [d.w >> 1, d.h >> 1]]) {
      const a = ((i * cellH + d.h - 1 - y) * lay.width + x) * 4, b = (y * d.w + x) * 4;
      if ([0, 1, 2, 3].some(k => px[a + k] !== own[b + k])) wrong++;
    }
    const c = lay.cells[i], topRow = Math.floor(c.vTop * lay.height), botRow = Math.floor((c.vTop - c.vSpan) * lay.height);
    if (topRow !== i * cellH + d.h - 1 || botRow !== i * cellH || Math.floor(c.uSpan * lay.width) !== d.w - 1) wrong++;
  });
  ok("atlas: each design's band, corners and lookups", wrong === 0, `${wrong} wrong, ${lay.width} x ${lay.height}`);
  const g = clothGrid(...CLOTH_SEGMENTS), [S, T] = CLOTH_SEGMENTS;
  ok("cloth grid: vertices and triangles", g.uv.length === (S + 1) * (T + 1) * 2 && g.index.length === S * T * 6);
  // every triangle winds the same way in (s, t)
  let flips = 0;
  for (let k = 0; k < g.index.length; k += 3) {
    const [a, b, c] = [0, 1, 2].map(j => [g.uv[g.index[k + j] * 2], g.uv[g.index[k + j] * 2 + 1]]);
    if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) >= 0) flips++;
  }
  ok("cloth grid: one winding", flips === 0, `${flips} flipped`);
}

// blocks, items, recipes, icons
ok("flagpole block and item", ID.flagpole !== undefined && ITEM.flagpole !== undefined);
ok("cloth hangs from the cap", HOIST_TOP > 0.8 && HOIST_TOP < 1);
for (const d of FLAG_DESIGNS) {
  const key = flagKey(d.key), b = blocks[ID[key]], it = items[ITEM[key]], r = recipes.find(x => x.out === key);
  ok(`${key}: block, item, loom recipe`, b?.flag === d.key && it?.block === ID[key] && r?.station === "loom" && d.dyes.every(c => r.in.some(([k]) => k === `dye_${c}`)), b?.desc);
  const px = iconPixels(it, 16);
  const [cw, ch] = iconCloth(d), i = cw >> 1, j = ch >> 1, mid = ((2 + j) * 16 + 3 + i) * 4;
  const want = rgbOf(d.paint(Math.floor((i + 0.5) / cw * d.w), Math.floor((j + 0.5) / ch * d.h), d.w, d.h));
  ok(`${key}: icon shows the design`, px[mid + 3] === 255 && [0, 1, 2].every(k => Math.abs(px[mid + k] - want[k]) <= 1), `${[...px.slice(mid, mid + 3)]} vs ${want}`);
}
ok("flag items are one run of ids: the flagpole, then the designs in order", FLAG_DESIGNS.every((d, i) => ITEM[flagKey(d.key)] === ITEM.flagpole + 1 + i));

// world generation helper
{
  const set = new Map();
  drawFlagpole((x, y, z, id) => set.set(`${x},${y},${z}`, id), ID, 5, 60, -3, 4, "trans");
  ok("drawFlagpole: three pole cells and the flag top", set.get("5,60,-3") === ID.flagpole && set.get("5,62,-3") === ID.flagpole && set.get("5,63,-3") === ID.flag_trans && set.size === 4);
  let threw = false;
  try { drawFlagpole(() => {}, ID, 0, 0, 0, 3, "nowhere"); } catch (e) { threw = /no flag design/.test(e.message); }
  ok("drawFlagpole: an unknown design throws", threw);
  ok("pickFlag: by hash", pickFlag(7, ["a", "b", "c"]) === "b" && keys.includes(pickFlag(123456789)));
  const row = flagRow(987654321, 8, ["us", "rainbow", "trans"]);
  ok("flagRow: the leaders first, then eight different designs", row.slice(0, 3).join(" ") === "us rainbow trans" && new Set(row).size === 8, row.join(" "));
}

// wind field helpers
ok("gust speed rises with strength", gustSpeed(0) < gustSpeed(0.5) && gustSpeed(0.5) < gustSpeed(1), `${gustSpeed(0)} .. ${gustSpeed(1)}`);
ok("cloud speed: the cloud layer drifts slowly in a breeze and fast in a gale (blocks per second)", cloudSpeed(0.12) > 1 && cloudSpeed(0.12) < 2.5 && cloudSpeed(1) > 6, cloudSpeed(0.12).toFixed(2));
ok("flap rate rises with strength", flapRate(1) > flapRate(0));
ok("gust period is whole lattice cells", GUST_PERIOD === GUST_CELL * GUST_LATTICE && (GUST_LATTICE & (GUST_LATTICE - 1)) === 0);
ok("wrapPeriod", wrapPeriod(GUST_PERIOD + 2, GUST_PERIOD) === 2 && wrapPeriod(-1, GUST_PERIOD) === GUST_PERIOD - 1);
ok("follow: frame-rate independent", Math.abs(follow(follow(0, 1, 0.5, 1), 1, 0.5, 1) - follow(0, 1, 0.5, 2)) < 1e-12);

console.log(failures ? `${failures} FAILED` : "all flag and wind checks passed");
