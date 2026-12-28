// Lantern model and post grain checks that need no browser.
//  - every lantern block that is a box model joins cleanly: boxes inside the cell, a hanging one reaches the top of its cell (chain), a standing one starts on
//    the floor, and the four hanging iron lanterns (chained, shapes/ hanging, hang_lantern) share one model;
//  - a stack of fences of every wood meshes with its planks along the post (the grain rule of mesher.js), the post sides turned and the arms kept.
// Usage: node tests/lanterns.mjs   (from apps/voxel; exit code 1 when a check fails)
import {ID, blocks, TILES} from "../src/game/blocks.js";
import {lanternBoxes} from "../src/game/finds/lanterns.js";
import {computeLight, RW, RSY} from "../src/game/light.js";
import {meshColumn, regionIndex} from "../src/game/mesher.js";
import {CS, LEGACY_H} from "../src/game/constants.js";

const CELL = 16;
let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };
const boxesOf = key => blocks[ID[key]].boxes.map(b => b.slice(0, 6));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* ---------- lantern models ---------- */
const HANGING = ["lantern_chained", "lantern_hanging", "hang_lantern"];
const STANDING = ["lantern", "lantern_brass"];
const MODELS = [...HANGING, ...STANDING, "lantern_brass_chained", "lantern_paper_warm", "lantern_paper_red", "lantern_paper_green", "lantern_paper_blue", "fairy_warm", "fairy_red"];
for (const key of MODELS) {
  const boxes = boxesOf(key);
  check(`${key}: every box lies inside the cell and has volume`, boxes.every(b => b.every((v, i) => v >= 0 && v <= CELL && (i < 3 ? true : v > b[i - 3]))));
}
for (const key of [...HANGING, "lantern_brass_chained"]) check(`${key}: the chain reaches the top of the cell`, Math.max(...boxesOf(key).map(b => b[4])) === CELL);
for (const key of STANDING) check(`${key}: stands on the floor`, Math.min(...boxesOf(key).map(b => b[1])) === 0);
for (const key of HANGING) check(`${key}: same model as the chained iron lantern`, same(boxesOf(key), boxesOf("lantern_chained")));
check("hanging lanterns keep the glow of a lantern", HANGING.every(k => blocks[ID[k]].light === 14));
check("lanternBoxes: hanging iron has 9 boxes, standing 11", lanternBoxes(() => 1, "iron", true).length === 9 && lanternBoxes(() => 1, "iron", false).length === 11);

/* ---------- post grain in a real mesh ---------- */
const GROUND = 39, POST_HEIGHT = 3, POST_X0 = 2, POST_SPACING = 3, POST_Z = 5;
const WOODS = ["fence", "fence_pine", "fence_cloud", "fence_bog"];
const region = new Uint16Array(RSY * LEGACY_H);
for (let y = 0; y <= GROUND; y++) for (let z = -CS; z < RW - CS; z++) for (let x = -CS; x < RW - CS; x++) region[regionIndex(x, y, z)] = ID.stone;
WOODS.forEach((key, i) => { for (let y = GROUND + 1; y <= GROUND + POST_HEIGHT; y++) region[regionIndex(POST_X0 + i * POST_SPACING, y, POST_Z)] = ID[key]; region[regionIndex(POST_X0 + i * POST_SPACING, GROUND + POST_HEIGHT + 1, POST_Z)] = ID.lantern; });
const top = GROUND + POST_HEIGHT + 1, {sky, blk} = computeLight(region, LEGACY_H, null, top);
const sections = meshColumn(region, sky, blk, {y0: 0, syLo: 0, syHi: Math.floor(top / CS) + 1, floorY: 0});
const sides = {};
for (const sec of sections) for (const m of Object.values(sec ?? {})) {
  if (!m?.pos) continue;
  for (let q = 0; q < m.pos.length / 3; q += 4) {
    const name = TILES[m.uvw[q * 3 + 2]], span = (arr, stride, off) => { const v = [0, 1, 2, 3].map(k => arr[(q + k) * stride + off]); return Math.max(...v) - Math.min(...v); };
    if (!/planks/.test(name) || span(m.pos, 3, 1) < 0.9) continue; // a tall side face of a post
    (sides[name] ??= []).push({ds: span(m.uvw, 3, 0), dt: span(m.uvw, 3, 1)});
  }
}
for (const tile of ["oak_planks", "pine_planks", "cloud_planks", "bog_planks"]) {
  const faces = sides[tile] ?? [];
  check(`${tile} post sides: boards run along the post`, faces.length >= 4 && faces.every(f => f.ds > f.dt), `${faces.length} faces`);
}

console.log(failed ? `${failed} FAILED` : "all ok");
process.exitCode = failed ? 1 : 0;
