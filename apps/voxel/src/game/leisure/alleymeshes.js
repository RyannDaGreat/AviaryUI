/**
 * The shapes and pictures of the full-size alley (leisure/alleysite.js): voxel pins, the shaded ball, the pinsetter hood, and the painted boards of the lane and of the
 * masking unit behind the pins. The scene has no lights, so every mesh is `MeshBasicMaterial` and the shading is baked into the vertex colours here.
 */
import * as THREE from "three";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {BALL_R, PIN_H, SPOTS, LANE_HALF, PIT_U, HEAD_U} from "./alley.js";

/** The direction the baked light comes from (not normalised), and how dark the unlit side is (a share of the colour). */
const LIGHT_DIR = [0.35, 0.85, 0.4], AMBIENT = 0.5;
/** The pin: [width, height, bottom, colour] of its stacked boxes, in blocks. The pin is PIN_H tall and 0.34 wide at the belly (alley.js PIN_R * 2). */
const PIN_PARTS = [[0.2, 0.18, 0, 0], [0.3, 0.2, 0.18, 0], [0.34, 0.22, 0.38, 0], [0.28, 0.07, 0.6, 1], [0.24, 0.05, 0.67, 0], [0.26, 0.05, 0.72, 1], [0.18, 0.12, 0.77, 0], [0.24, 0.2, 0.89, 0]];
const PIN_COLOURS = [[0.96, 0.94, 0.9], [0.8, 0.15, 0.12]];

/** Pure function. The light on a surface with this unit normal, from AMBIENT (turned away) to 1 (facing the light). @example shadeOf(0, 1, 0) // 1 */
export function shadeOf(nx, ny, nz) {
  const len = Math.hypot(...LIGHT_DIR), lit = Math.max(0, (nx * LIGHT_DIR[0] + ny * LIGHT_DIR[1] + nz * LIGHT_DIR[2]) / len);
  return AMBIENT + (1 - AMBIENT) * lit;
}

/** Command. Sets the vertex colours of a geometry to `rgb` (0 to 1 each) times the baked light of each vertex's normal. Mutates and returns `geometry`. */
export function bake(geometry, rgb) {
  const n = geometry.attributes.normal, colours = new Float32Array(n.count * 3);
  for (let i = 0; i < n.count; i++) { const s = shadeOf(n.getX(i), n.getY(i), n.getZ(i)); for (let c = 0; c < 3; c++) colours[i * 3 + c] = rgb[c] * s; }
  geometry.setAttribute("color", new THREE.BufferAttribute(colours, 3));
  return geometry;
}

/** Command (allocates). Merges geometries and frees the parts. */
const merged = parts => { const g = mergeGeometries(parts); parts.forEach(p => p.dispose()); return g; };

/** Command (allocates once per lane). One merged mesh of a pin, its middle at the origin: white boxes stacked into a pin shape, two red stripes on the neck. */
export function pinGeometry() {
  return merged(PIN_PARTS.map(([w, h, bottom, colour]) => bake(new THREE.BoxGeometry(w, h, w).translate(0, bottom + h / 2 - PIN_H / 2, 0), PIN_COLOURS[colour])));
}

/** Command (allocates once). A ball with the light baked in (white: the material's colour is the ball's colour). It does not turn; the holes do. */
export const ballGeometry = () => bake(new THREE.SphereGeometry(BALL_R, 20, 14), [1, 1, 1]);

/** Command (allocates once). Three dark finger holes on the top of the ball, where the roll of the ball turns them into view. */
export function holesGeometry() {
  const spots = [[-0.06, 0.1], [0.06, 0.1], [0, 0.0]], size = 0.045; // each hole's centre is on the sphere's surface above its spot
  return merged(spots.map(([x, z]) => bake(new THREE.BoxGeometry(size, size, size).translate(x, Math.sqrt(BALL_R ** 2 - x ** 2 - (z + 0.1) ** 2), z + 0.1), [0.08, 0.08, 0.1])));
}

/**
 * Command (allocates). Boxes as one mesh with baked colours.
 *
 * @param {Array<[number, number, number, number, number, number, number[]]>} boxes - [x0, y0, z0, x1, y1, z1, rgb] in world blocks
 */
export function boxesGeometry(boxes) {
  return merged(boxes.map(([x0, y0, z0, x1, y1, z1, rgb]) => bake(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), rgb)));
}

/** Command (allocates). A canvas texture from a painter `paint(ctx, width, height)`, sharp or smooth. */
export function paintedTexture(width, height, paint, sharp) {
  const canvas = document.createElement("canvas"); canvas.width = width; canvas.height = height;
  paint(canvas.getContext("2d"), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = sharp ? THREE.NearestFilter : THREE.LinearFilter;
  return texture;
}

/** Pixels per block of the lane's painted boards. */
export const LANE_PX = 32;
/** The boards across the lane (a real lane has 39), the rows of marks (blocks from the foul line): the dots, and the arrows' tips and tails. */
const BOARDS = 39, DOTS_AT = 2, ARROWS_AT = [4, 5.6];
/** Maple of the boards, the seams, the dark of the pin deck's wood, the dots and arrows, the foul line, the pin spots: the classic lane's colours (lanestyle.js has the others). */
export const MAPLE_PALETTE = {boards: ["#e6c98f", "#dcbd80"], seam: "#b89258", deck: "#cfae72", mark: "#6a4a2a", foul: "#2a1f18", spot: "#6a4a2a"};

/**
 * Command. Paints the lane in a palette (v across, u down the canvas from the pit at the top to the foul line at the bottom): boards, the foul line, the dots and the seven
 * arrows, and the pin spots. Every style of lane (lanestyle.js) starts from this and paints its own decoration on top.
 *
 * @param {CanvasRenderingContext2D} ctx @param {number} width @param {number} height @param {typeof MAPLE_PALETTE} pal
 */
export function paintBoards(ctx, width, height, pal) {
  const board = width / BOARDS, px = LANE_PX, y = u => height - u * px;
  for (let i = 0; i < BOARDS; i++) { ctx.fillStyle = pal.boards[i % 2]; ctx.fillRect(i * board, 0, board + 1, height); }
  ctx.fillStyle = pal.deck; ctx.fillRect(0, 0, width, (PIT_U - HEAD_U + 0.5) * px);
  ctx.fillStyle = pal.seam;
  for (let i = 1; i < BOARDS; i++) ctx.fillRect(Math.round(i * board), 0, 1, height);
  ctx.fillStyle = pal.foul; ctx.fillRect(0, y(0) - px * 0.12, width, px * 0.12);
  ctx.fillStyle = pal.mark;
  const across = k => width / 2 + (k - 3) * (width / 8); // seven marks, the middle one on the middle board
  for (let k = 0; k < 7; k++) { ctx.beginPath(); ctx.arc(across(k), y(DOTS_AT), px * 0.1, 0, Math.PI * 2); ctx.fill(); }
  for (let k = 0; k < 7; k++) {
    const reach = 3 - Math.abs(k - 3), tip = y(ARROWS_AT[1] - reach * 0.3), tail = y(ARROWS_AT[0] + reach * 0.3), x = across(k);
    ctx.beginPath(); ctx.moveTo(x, tip); ctx.lineTo(x - px * 0.12, tail); ctx.lineTo(x + px * 0.12, tail); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = pal.spot;
  for (const [u, v] of SPOTS) { ctx.beginPath(); ctx.arc(width / 2 + (v / (2 * LANE_HALF)) * width, y(u), px * 0.06, 0, Math.PI * 2); ctx.fill(); }
}

/** Command. Paints the classic maple lane. */
export const paintLane = (ctx, width, height) => paintBoards(ctx, width, height, MAPLE_PALETTE);

/** Colours of the masking unit's sky, stripes and stars. */
const SKY = ["#1b1f4a", "#43265f"], STRIPES = ["#ff5a4a", "#ffc83a", "#3ad0ff"], STAR = "#fff1a8";
/** Command. Paints the masking unit behind the pins: a night sky with a rainbow of stripes, a few stars and three big pins. */
export function paintMask(ctx, width, height) {
  const g = ctx.createLinearGradient(0, 0, 0, height); g.addColorStop(0, SKY[0]); g.addColorStop(1, SKY[1]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, width, height);
  STRIPES.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(0, height * (0.62 + i * 0.1), width, height * 0.07); });
  ctx.fillStyle = STAR;
  for (let i = 0; i < 28; i++) { const x = ((i * 97) % 101) / 101 * width, y = ((i * 53) % 61) / 61 * height * 0.55, r = 2 + (i % 3); ctx.fillRect(x, y, r, r); }
  for (const cx of [0.22, 0.5, 0.78]) {
    const x = cx * width, h = height * 0.5, top = height * 0.1;
    ctx.fillStyle = "#f4f0e6"; ctx.beginPath(); ctx.ellipse(x, top + h * 0.72, h * 0.2, h * 0.28, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(x - h * 0.07, top + h * 0.1, h * 0.14, h * 0.5); ctx.beginPath(); ctx.arc(x, top + h * 0.1, h * 0.1, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#d8352a"; ctx.fillRect(x - h * 0.08, top + h * 0.3, h * 0.16, h * 0.05);
  }
}
