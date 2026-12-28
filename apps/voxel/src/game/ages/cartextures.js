/**
 * Skins of the Ages' riding cars (vehicles.js RailCar): planks with nails and knots, riveted painted metal, brass trim with rivets. Each is a small pixel texture painted once on
 * a canvas (so it needs a browser), cached by name and colour, sharp when magnified like the block tiles, and repeating: a face asks for as many repeats as it is metres wide.
 * References: a mine man-cage (plank walls, iron bands, rivets), a funicular car (painted steel panels with seams, a brass handrail).
 */
import * as THREE from "three";

/** Pixels on a side of a skin, and how many metres one repeat covers (a plank is a quarter of a metre wide, so 16 px make a metre of boards). */
const SKIN_PX = 16, METRES_PER_REPEAT = 1;

/** Pure function. A seeded generator in [0, 1), so the same skin is painted every time. @example const r = rng(3); r() === rng(3)() // true */
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Pure function. A hex colour scaled in brightness, as "rgb(r, g, b)". @example shadeHex("#808080", 0.5) // "rgb(64, 64, 64)" */
export function shadeHex(hex, k) {
  const n = parseInt(hex.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.max(0, Math.min(255, Math.round(v * k))));
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}

/** Command. Paints vertical planks: four planks across, each its own tone, dark seams, a few knots, nail heads near the top and bottom, a worn streak. */
function paintPlanks(ctx, hex) {
  const r = rng(11), plank = 4;
  for (let p = 0; p < SKIN_PX / plank; p++) {
    const k = 0.82 + r() * 0.3;
    for (let x = 0; x < plank; x++) for (let y = 0; y < SKIN_PX; y++) {
      const grain = 0.94 + 0.06 * Math.sin(y * 0.9 + p * 2 + x * 0.5) + (r() - 0.5) * 0.05, edge = x === 0 ? 0.7 : x === plank - 1 ? 0.88 : 1;
      ctx.fillStyle = shadeHex(hex, k * grain * edge); ctx.fillRect(p * plank + x, y, 1, 1);
    }
    ctx.fillStyle = shadeHex(hex, 0.45); ctx.fillRect(p * plank + 1 + Math.floor(r() * 2), 3 + Math.floor(r() * 9), 1, 1); // a knot
    ctx.fillStyle = shadeHex("#a0a0a0", 0.7); ctx.fillRect(p * plank + 1, 1, 1, 1); ctx.fillRect(p * plank + 2, SKIN_PX - 2, 1, 1); // nails
  }
}

/** Command. Paints riveted painted steel: a seam grid, a rivet in every corner of each panel, scuffs and a rust fleck. */
function paintMetal(ctx, hex) {
  const r = rng(23), panel = 8;
  for (let y = 0; y < SKIN_PX; y++) for (let x = 0; x < SKIN_PX; x++) {
    const seam = x % panel === 0 || y % panel === 0, light = x % panel === 1 || y % panel === 1;
    ctx.fillStyle = shadeHex(hex, seam ? 0.55 : light ? 1.12 : 0.96 + (r() - 0.5) * 0.08); ctx.fillRect(x, y, 1, 1);
  }
  ctx.fillStyle = shadeHex(hex, 1.45);
  for (const [x, y] of [[2, 2], [5, 2], [2, 5], [5, 5], [10, 2], [13, 2], [10, 5], [13, 5], [2, 10], [5, 10], [2, 13], [5, 13], [10, 10], [13, 10], [10, 13], [13, 13]]) ctx.fillRect(x, y, 1, 1);
  ctx.fillStyle = "rgb(120, 74, 46)"; ctx.fillRect(Math.floor(r() * SKIN_PX), Math.floor(r() * SKIN_PX), 2, 1);
}

/** Command. Paints brass trim: a bright edge, a dark edge, rivets along it, a long soft highlight. */
function paintBrass(ctx, hex) {
  const r = rng(37);
  for (let y = 0; y < SKIN_PX; y++) for (let x = 0; x < SKIN_PX; x++) {
    ctx.fillStyle = shadeHex(hex, (y < 3 ? 1.25 : y > 12 ? 0.62 : 1) * (0.95 + 0.1 * Math.sin(x * 0.4)) + (r() - 0.5) * 0.04); ctx.fillRect(x, y, 1, 1);
  }
  ctx.fillStyle = shadeHex(hex, 1.5); for (let x = 2; x < SKIN_PX; x += 4) ctx.fillRect(x, 7, 1, 1);
  ctx.fillStyle = shadeHex(hex, 0.5); for (let x = 2; x < SKIN_PX; x += 4) ctx.fillRect(x + 1, 8, 1, 1);
}

/** Rows of the cream stripe of a coach-painted panel (its two edge lines and the band between them), and the columns of a rivet row. */
const STRIPE_EDGE = [5, 10], STRIPE_BAND = [6, 9], RIVET_ROWS = [2, 13], RIVET_STEP = 4, STRIPE_CREAM = "rgb(240, 228, 190)";

/** Command. Paints a coach-painted steel panel: the colour with a cream stripe between two dark lines across the middle, a row of rivets above and below it, a seam at the left edge. */
function paintStriped(ctx, hex) {
  const r = rng(41);
  for (let y = 0; y < SKIN_PX; y++) for (let x = 0; x < SKIN_PX; x++) {
    const band = y >= STRIPE_BAND[0] && y <= STRIPE_BAND[1], edge = STRIPE_EDGE.includes(y);
    ctx.fillStyle = band ? STRIPE_CREAM : shadeHex(hex, edge ? 0.5 : x === 0 ? 0.6 : (y < 4 ? 1.08 : y > 11 ? 0.9 : 1) + (r() - 0.5) * 0.06);
    ctx.fillRect(x, y, 1, 1);
  }
  ctx.fillStyle = shadeHex(hex, 1.5);
  for (const y of RIVET_ROWS) for (let x = 2; x < SKIN_PX; x += RIVET_STEP) ctx.fillRect(x, y, 1, 1);
}

/** Command. Paints a quilted seat cushion: diamonds stitched in a darker thread, a button in the middle of each. */
function paintCushion(ctx, hex) {
  const r = rng(53), cell = 8;
  for (let y = 0; y < SKIN_PX; y++) for (let x = 0; x < SKIN_PX; x++) {
    const a = (x + y) % cell, b = (x - y + SKIN_PX) % cell, stitch = a === 0 || b === 0, d = Math.min(a, cell - a, b, cell - b);
    ctx.fillStyle = shadeHex(hex, stitch ? 0.5 : 0.92 + d * 0.05 + (r() - 0.5) * 0.04); ctx.fillRect(x, y, 1, 1);
  }
  ctx.fillStyle = shadeHex(hex, 0.35); // a button where the two stitch lines cross
  for (const [x, y] of [[0, 0], [8, 0], [4, 4], [12, 4], [0, 8], [8, 8], [4, 12], [12, 12]]) ctx.fillRect(x, y, 1, 1);
}

const PAINTERS = {planks: paintPlanks, metal: paintMetal, brass: paintBrass, striped: paintStriped, cushion: paintCushion};
const cache = new Map();

/**
 * Command (DOM; creates a texture the first time a name and colour are asked for). A repeating skin.
 *
 * @param {"planks"|"metal"|"brass"|"striped"|"cushion"} kind
 * @param {string} hex - base colour "#rrggbb"
 * @returns {THREE.Texture}
 */
export function skin(kind, hex) {
  const key = `${kind}:${hex}`;
  if (!cache.has(key)) {
    const canvas = document.createElement("canvas"); canvas.width = canvas.height = SKIN_PX;
    PAINTERS[kind](canvas.getContext("2d"), hex);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    cache.set(key, tex);
  }
  return cache.get(key);
}

/**
 * Pure function (changes the geometry it is given). Scales the texture coordinates of a box so a skin repeats once per metre: each face shows the skin as many times as it is metres wide
 * and tall, instead of stretching one repeat over a long board.
 *
 * @param {THREE.BoxGeometry} geometry
 * @param {number} sx @param {number} sy @param {number} sz - the box's size in metres
 * @returns {THREE.BoxGeometry} the same geometry
 */
export function repeatPerMetre(geometry, sx, sy, sz) {
  const uv = geometry.attributes.uv, faces = [[sz, sy], [sz, sy], [sx, sz], [sx, sz], [sx, sy], [sx, sy]]; // BoxGeometry face order: +x -x +y -y +z -z, four vertices each
  for (let i = 0; i < uv.count; i++) { const [w, h] = faces[Math.floor(i / 4)]; uv.setXY(i, uv.getX(i) * w / METRES_PER_REPEAT, uv.getY(i) * h / METRES_PER_REPEAT); }
  uv.needsUpdate = true;
  return geometry;
}
