/**
 * The Wayfarer's Map in hand: held in both flippers, tipped toward you, showing the land around you as a top-down pixel map that fills in
 * as you explore (see mapdata.js), with charted regions outlined, lantern shrines, towns, wonders and vaults marked, and an arrow for you.
 * It has its own two-handed model in the hand scene (the ordinary hold poses are for one hand), raised when the map is selected and
 * lowered when it is not.
 */
import * as THREE from "three";

/** Map picture size in pixels, blocks per pixel, and seconds between redraws while nothing else changed. */
export const MAP_PIXELS = 128, MAP_SCALE = 4, REDRAW_PERIOD = 0.5;
/** Paper size in blocks (camera space), and where the middle of the paper sits (x right, y up, -z forward) while it is held open (use button down). */
const PAPER_SIZE = 0.78, PAPER_POS = [0, -0.3, -0.68];
/**
 * Carried closed (use button up): a small sheet low in the right corner, turned a little toward the middle, so it never covers the crosshair
 * (scale of the paper, middle of the paper, tilt in radians, turn in radians). Opening it (use button down) brings it to PAPER_POS at full size.
 */
const CARRY_SCALE = 0.42, CARRY_POS = [0.46, -0.42, -0.7], CARRY_TILT = -0.6, CARRY_TURN = -0.45;
/** How far the paper is tipped back when open (radians, negative leans the top away), and how fast it rises and lowers, and opens and closes (per second). */
const PAPER_TILT = -0.95, RAISE_RATE = 5.5, OPEN_RATE = 9;
/** How far below the final place the map starts when it is lowered, in blocks. */
const LOWERED_DROP = 0.7;
/** Colours: wooden rollers and frame, flipper dark, sleeve. */
const WOOD = "#7a5632", FRAME = "#5a3e22", FLIPPER = "#262a36", SLEEVE = "#33384a";
/** Glyph sizes: ink pixels of a marker on the map. */
const GLYPH = 5;

/** Marker bitmaps, 5 x 5: "#" is ink. Drawn centred on the place. */
const GLYPHS = {
  shrine: ["..#..", ".###.", "#####", ".###.", "..#.."],
  town: [".###.", "#####", "#.#.#", "#####", "#...#"],
  wonder: ["..#..", "#####", ".###.", ".#.#.", "#...#"],
  vault: ["..#..", ".#.#.", "#...#", ".#.#.", "..#.."],
  ruin: [".....", ".#.#.", ".....", ".#.#.", "....."],
  scrap: ["#...#", ".#.#.", "..#..", ".#.#.", "#...#"],
  camp: ["..#..", ".#.#.", "#####", "#...#", "....."],
  works: ["#.#.#", ".###.", "##.##", ".###.", "#.#.#"],
  treasure: ["##.##", "#####", ".###.", "#####", "##.##"],
};
/** Marker colours (CSS), with an ink outline drawn around each. */
const GLYPH_COLOURS = {shrine: "#ffd24a", town: "#d84a3a", wonder: "#ffffff", vault: "#7a3ad8", ruin: "#5a3e22", scrap: "#d82a2a", camp: "#2a8a4a", works: "#c8a050", treasure: "#f0b020"};

/**
 * Query. Marker glyph kind of a point of interest type.
 *
 * @example glyphOf("city") // "town"
 * @example glyphOf("wonder") // "wonder"
 */
export const glyphOf = type => ({city: "town", hamlet: "town", village: "town", crypt: "vault", flooded: "vault", skyruin: "vault", mine: "vault"})[type] ?? (GLYPHS[type] ? type : "ruin");

/** Command. Draws one marker glyph with a dark outline onto a 2d context, centred on pixel (x, y). `hollow` draws it faded (seen, not yet visited). */
export function drawGlyph(ctx, kind, x, y, hollow = false) {
  const rows = GLYPHS[kind] ?? GLYPHS.ruin, half = Math.floor(GLYPH / 2);
  ctx.fillStyle = "#1c1410";
  for (let r = 0; r < GLYPH; r++) for (let c = 0; c < GLYPH; c++) if (rows[r][c] === "#") for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) ctx.fillRect(x - half + c + dx, y - half + r + dy, 1, 1);
  ctx.fillStyle = GLYPH_COLOURS[kind] ?? "#ffffff";
  ctx.globalAlpha = hollow ? 0.55 : 1;
  for (let r = 0; r < GLYPH; r++) for (let c = 0; c < GLYPH; c++) if (rows[r][c] === "#") ctx.fillRect(x - half + c, y - half + r, 1, 1);
  ctx.globalAlpha = 1;
}

/** Pixels kept free round the paper's edge for an off-map mark and its arrow (glyph 5 + outline 1, arrow 6 further out and 4 long). */
const EDGE_INSET = 12;

/**
 * Pure function. Where a mark goes on the picture: at its place when that is on the paper, else pulled along the line to the middle to the edge of the paper (inset from it).
 *
 * @param {number} px @param {number} py - the place in pixels from the middle of the paper (+x right/east, +y down/south)
 * @param {number} half - half the picture size in pixels
 * @param {number} inset - pixels kept free at the edge
 * @returns {{x: number, y: number, off: boolean}} x, y: pixel on the picture; off: the real place is outside
 *
 * @example edgePlace(10, -20, 64, 12) // {x: 74, y: 44, off: false}
 * @example edgePlace(-150, 0, 64, 12) // {x: 12, y: 64, off: true}
 * @example edgePlace(100, 50, 64, 12) // {x: 116, y: 90, off: true}
 */
export function edgePlace(px, py, half, inset) {
  const k = Math.max(Math.abs(px), Math.abs(py)) / (half - inset);
  return k <= 1 ? {x: half + px, y: half + py, off: false} : {x: Math.round(half + px / k), y: Math.round(half + py / k), off: true};
}

/** Command. Draws a small arrow beside a mark at the paper's edge, pointing along (ux, uy) (a unit step on the picture) away from the middle. */
export function drawEdgeArrow(ctx, x, y, ux, uy, colour) {
  const tip = [x + ux * 10, y + uy * 10], back = [x + ux * 6, y + uy * 6], side = [-uy * 3, ux * 3];
  ctx.beginPath(); ctx.moveTo(...tip); ctx.lineTo(back[0] + side[0], back[1] + side[1]); ctx.lineTo(back[0] - side[0], back[1] - side[1]); ctx.closePath();
  ctx.fillStyle = colour; ctx.strokeStyle = "#1c1410"; ctx.lineWidth = 1.5;
  ctx.stroke(); ctx.fill();
}

/** Command. Draws the player's arrow (pointing along `yaw`, 0 = north = up) centred on (x, y), with a light outline. */
export function drawArrow(ctx, x, y, yaw) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(-yaw);
  ctx.beginPath(); ctx.moveTo(0, -4.5); ctx.lineTo(3.2, 3.5); ctx.lineTo(0, 1.6); ctx.lineTo(-3.2, 3.5); ctx.closePath();
  ctx.fillStyle = "#e03a2a"; ctx.strokeStyle = "#fff6e0"; ctx.lineWidth = 1.2;
  ctx.stroke(); ctx.fill();
  ctx.restore();
}

export class MapHold {
  /**
   * @param {THREE.Scene} scene - the renderer's hand scene
   */
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);
    this.group.visible = false;
    this.canvas = document.createElement("canvas");
    this.canvas.width = this.canvas.height = MAP_PIXELS;
    this.ctx = this.canvas.getContext("2d");
    this.ctx.imageSmoothingEnabled = false;
    this.image = this.ctx.createImageData(MAP_PIXELS, MAP_PIXELS);
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.magFilter = this.texture.minFilter = THREE.NearestFilter; this.texture.colorSpace = THREE.SRGBColorSpace;
    this.paperMat = new THREE.MeshBasicMaterial({map: this.texture, fog: false});
    this.flat = [];
    this.raise = 0; this.open = 0; this.bob = 0; this.lastDrawAt = -1; this.lastKey = "";
    this.buildModel();
  }

  /** Command. Builds the paper, the rollers and the two flippers. */
  buildModel() {
    const paper = new THREE.Group();
    this.paper = paper;
    this.group.add(paper);
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(PAPER_SIZE, PAPER_SIZE), this.paperMat);
    paper.add(sheet);
    const mat = hex => { const m = new THREE.MeshBasicMaterial({color: hex, fog: false}); this.flat.push(m); return m; };
    const box = (w, h, d, hex, x, y, z, parent = paper) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(hex)); m.position.set(x, y, z); parent.add(m); return m; };
    const half = PAPER_SIZE / 2, edge = 0.025;
    box(PAPER_SIZE + edge * 2, edge, 0.012, FRAME, 0, half + edge / 2, -0.004); box(PAPER_SIZE + edge * 2, edge, 0.012, FRAME, 0, -half - edge / 2, -0.004);
    box(edge, PAPER_SIZE, 0.012, FRAME, -half - edge / 2, 0, -0.004); box(edge, PAPER_SIZE, 0.012, FRAME, half + edge / 2, 0, -0.004);
    for (const y of [half + 0.06, -half - 0.06]) box(PAPER_SIZE + 0.1, 0.05, 0.05, WOOD, 0, y, 0.01);
    for (const side of [-1, 1]) {
      box(0.13, 0.1, 0.2, FLIPPER, side * (half - 0.04), -half - 0.1, 0.07);
      box(0.11, 0.07, 0.07, FLIPPER, side * (half - 0.06), -half - 0.05, 0.16);
      box(0.15, 0.2, 0.34, SLEEVE, side * (half + 0.01), -half - 0.28, 0.22);
    }
  }

  /**
   * Command. Draws the map picture into the canvas.
   *
   * @param {import("./mapdata.js").MapData} data
   * @param {{x: number, z: number, yaw: number}} at - the player
   * @param {Array<{x: number, z: number, glyph: string, hollow?: boolean}>} marks - markers to draw
   * @param {(cx: number, cz: number) => number} keyOf - column key
   * @param {Set<number>} chartedBytes
   */
  redraw(data, at, marks, keyOf, chartedBytes) {
    data.draw(this.image.data, MAP_PIXELS, at.x, at.z, MAP_SCALE, keyOf, chartedBytes);
    this.ctx.putImageData(this.image, 0, 0);
    const half = MAP_PIXELS / 2;
    for (const m of marks) {
      const dx = (m.x - at.x) / MAP_SCALE, dz = (m.z - at.z) / MAP_SCALE;
      if (m.edge) { // a mark that stays on the paper: at its place, or at the edge with an arrow when it is farther than the paper shows
        const at2 = edgePlace(dx, dz, half, EDGE_INSET), len = Math.hypot(dx, dz) || 1;
        drawGlyph(this.ctx, m.glyph, Math.round(at2.x), Math.round(at2.y), m.hollow);
        if (at2.off) drawEdgeArrow(this.ctx, at2.x, at2.y, dx / len, dz / len, GLYPH_COLOURS[m.glyph]);
        continue;
      }
      const px = Math.round(half + dx), py = Math.round(half + dz);
      if (px > 2 && py > 2 && px < MAP_PIXELS - 3 && py < MAP_PIXELS - 3) drawGlyph(this.ctx, m.glyph, px, py, m.hollow);
    }
    drawArrow(this.ctx, half, half, at.yaw);
    this.ctx.fillStyle = "#1c1410"; this.ctx.fillRect(MAP_PIXELS - 11, 3, 8, 9);
    this.ctx.fillStyle = "#fff6e0"; for (const [x, y, w, h] of [[MAP_PIXELS - 10, 4, 1, 7], [MAP_PIXELS - 9, 5, 1, 2], [MAP_PIXELS - 8, 7, 1, 2], [MAP_PIXELS - 7, 9, 1, 2], [MAP_PIXELS - 6, 4, 1, 7]]) this.ctx.fillRect(x, y, w, h);
    this.texture.needsUpdate = true;
  }

  /**
   * Command. Places the map in front of the camera and animates it (raise, lower, walking sway).
   *
   * @param {THREE.Camera} camera
   * @param {number} dt
   * @param {{held: boolean, light: number, speed: number, using?: boolean}} s - whether the map is the selected item, brightness 0..1, walking speed, whether the use button is down (the map is open)
   */
  update(camera, dt, s) {
    this.raise += ((s.held ? 1 : 0) - this.raise) * Math.min(1, dt * RAISE_RATE);
    this.open += ((s.using ? 1 : 0) - this.open) * Math.min(1, dt * OPEN_RATE);
    if (this.raise < 0.01 && !s.held) { this.group.visible = false; return; }
    this.group.visible = true;
    this.bob += s.speed * dt * 3;
    const lift = 1 - this.raise, sway = Math.min(1, s.speed / 4);
    const mix = (closed, open) => closed + (open - closed) * this.open;
    const local = new THREE.Vector3(mix(CARRY_POS[0], PAPER_POS[0]) + Math.cos(this.bob) * 0.008 * sway, mix(CARRY_POS[1], PAPER_POS[1]) - lift * LOWERED_DROP + Math.abs(Math.sin(this.bob)) * 0.012 * sway, mix(CARRY_POS[2], PAPER_POS[2]));
    camera.updateMatrixWorld();
    this.group.position.copy(local.applyMatrix4(camera.matrixWorld));
    this.group.quaternion.copy(camera.quaternion);
    this.paper.scale.setScalar(mix(CARRY_SCALE, 1));
    this.paper.rotation.set(mix(CARRY_TILT, PAPER_TILT) - lift * 0.6, mix(CARRY_TURN, 0), 0);
    this.paperMat.color.setScalar(Math.max(0.55, s.light));
    for (const m of this.flat) m.color.setScalar(Math.max(0.5, s.light));
  }

  /** Command. Frees the model. */
  dispose() {
    this.group.parent?.remove(this.group);
    this.group.traverse(o => o.geometry?.dispose());
    this.paperMat.dispose(); this.texture.dispose();
    for (const m of this.flat) m.dispose();
  }
}
