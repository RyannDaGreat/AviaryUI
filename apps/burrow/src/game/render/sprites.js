/**
 * Sprite atlas and batcher. Sprites are PixelArt drawn in code, registered by key with a painter function and packed into one
 * atlas texture the first time they are used. The batch draws quads with a pivot, rotation, flip, tint, white flash and an "emit" flag
 * (ignores light). Two batches per frame: normal (alpha) and additive (glows, sparks).
 */
import {PixelArt} from "../art/pixel.js";
import {ATLAS_SIZE} from "./atlas.js";
import {createTexture} from "./gl.js";

const PAD = 1;  // transparent border between packed sprites so scaling never bleeds a neighbour
const FLOATS_PER_VERTEX = 10;  // x y u v r g b a flash emit
const MAX_QUADS = 1 << 14;  // 16384 quads per batch: one index buffer, uint32 indices (a 65536-vertex limit is not needed)

export class SpriteAtlas {
  /** @param {WebGL2RenderingContext} gl */
  constructor(gl) {
    this.gl = gl;
    this.texture = createTexture(gl, {width: ATLAS_SIZE, height: ATLAS_SIZE});
    this.entries = new Map();  // key -> {x, y, w, h}
    this.painters = new Map();
    this.shelfX = PAD; this.shelfY = PAD; this.shelfH = 0;
    this.addArt("px", new PixelArt(2, 2).fill("#ffffff"));
    this.addArt("glow", glowArt(24));
  }

  /** Command. Register a painter (a function returning a PixelArt) for a key. Nothing is drawn until the key is used. */
  register(key, painter) { this.painters.set(key, painter); }

  /** Command. Register many painters from an object {key: painter}. */
  registerAll(map) { for (const [key, painter] of Object.entries(map)) this.painters.set(key, painter); }

  /** Command. Pack a PixelArt under a key and upload it. */
  addArt(key, art) {
    if (this.shelfX + art.w + PAD > ATLAS_SIZE) { this.shelfX = PAD; this.shelfY += this.shelfH + PAD; this.shelfH = 0; }
    if (this.shelfY + art.h + PAD > ATLAS_SIZE) throw new Error(`sprite atlas is full while adding "${key}"`);
    const entry = {x: this.shelfX, y: this.shelfY, w: art.w, h: art.h};
    this.shelfX += art.w + PAD;
    this.shelfH = Math.max(this.shelfH, art.h);
    const {gl} = this;
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, entry.x, entry.y, art.w, art.h, gl.RGBA, gl.UNSIGNED_BYTE, art.data);
    this.entries.set(key, entry);
    return entry;
  }

  /** Command. The atlas entry for a key; paints and packs it on first use. Throws for an unknown key. */
  get(key) {
    const e = this.entries.get(key);
    if (e) return e;
    const painter = this.painters.get(key);
    if (!painter) throw new Error(`no sprite painter for "${key}"`);
    return this.addArt(key, painter());
  }

  /** Query. Does the atlas know this key (painted or registered)? */
  has(key) { return this.entries.has(key) || this.painters.has(key); }
}

/** Query (draws a new image). A soft radial glow, white, alpha falling off from the centre. */
function glowArt(size) {
  const a = new PixelArt(size, size), c = size / 2;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const d = Math.hypot(x + 0.5 - c, y + 0.5 - c) / c;
    const alpha = Math.max(0, 1 - d);
    a.px(x, y, [255, 255, 255, Math.round(255 * alpha * alpha)]);
  }
  return a;
}

class Batch {
  constructor(gl) {
    this.data = new Float32Array(MAX_QUADS * 4 * FLOATS_PER_VERTEX);
    this.quads = 0;
  }
}

export class SpriteBatch {
  /** @param {WebGL2RenderingContext} gl @param {SpriteAtlas} atlas */
  constructor(gl, atlas) {
    this.gl = gl;
    this.atlas = atlas;
    this.normal = new Batch(gl);
    this.additive = new Batch(gl);
    this.vbo = gl.createBuffer();
    this.ibo = gl.createBuffer();
    const indices = new Uint32Array(MAX_QUADS * 6);
    for (let q = 0; q < MAX_QUADS; q++) indices.set([q * 4, q * 4 + 1, q * 4 + 2, q * 4, q * 4 + 2, q * 4 + 3], q * 6);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    this.stats = {sprites: 0};
  }

  /** Command. Start a new frame. */
  begin() { this.normal.quads = 0; this.additive.quads = 0; this.stats.sprites = 0; }

  /**
   * Command. Queue one sprite.
   *
   * @param {string} key atlas key
   * @param {number} x world px of the pivot
   * @param {number} y world px of the pivot
   * @param {{w?: number, h?: number, ox?: number, oy?: number, rot?: number, flip?: boolean, sx?: number, sy?: number, color?: number[], flash?: number, emit?: boolean, add?: boolean, region?: number[]}} [o]
   *   ox, oy: pivot inside the sprite in sprite px (default the centre); rot: radians clockwise; flip mirrors horizontally about the pivot;
   *   sx, sy: scale; color [r, g, b, a] 0..1 multiplies; flash 0..1 mixes to white; emit ignores light; add draws additively; region [x, y, w, h] draws a part of the sprite
   */
  draw(key, x, y, o = {}) {
    const e = this.atlas.get(key);
    const [rx, ry, rw, rh] = o.region ?? [0, 0, e.w, e.h];
    const w = o.w ?? rw, h = o.h ?? rh;
    const ox = o.ox ?? w / 2, oy = o.oy ?? h / 2;
    const sx = o.sx ?? 1, sy = o.sy ?? 1;
    const batch = o.add ? this.additive : this.normal;
    if (batch.quads >= MAX_QUADS) return;  // a full batch drops further sprites; 16384 per frame is far beyond any scene here
    const c = o.color, r = c ? c[0] : 1, g = c ? c[1] : 1, b = c ? c[2] : 1, a = c ? (c[3] ?? 1) : 1;
    const flash = o.flash ?? 0, emit = o.emit ? 1 : 0;
    const cos = Math.cos(o.rot ?? 0), sin = Math.sin(o.rot ?? 0);
    const u0 = e.x + rx, v0 = e.y + ry, u1 = u0 + rw, v1 = v0 + rh;
    const d = batch.data;
    let i = batch.quads * 4 * FLOATS_PER_VERTEX;
    const corners = [[-ox, -oy, u0, v0], [w - ox, -oy, u1, v0], [w - ox, h - oy, u1, v1], [-ox, h - oy, u0, v1]];
    for (const [lx, ly, u, v] of corners) {
      const px = (o.flip ? -lx : lx) * sx, py = ly * sy;
      d[i++] = x + px * cos - py * sin; d[i++] = y + px * sin + py * cos;
      d[i++] = u; d[i++] = v;
      d[i++] = r; d[i++] = g; d[i++] = b; d[i++] = a; d[i++] = flash; d[i++] = emit;
    }
    batch.quads++;
    this.stats.sprites++;
  }

  /** Command. Queue a solid rectangle (world px, top-left origin) in a colour [r, g, b, a] 0..1. */
  rect(x, y, w, h, color, o = {}) {
    this.draw("px", x, y, {...o, w, h, ox: 0, oy: 0, region: [0, 0, 2, 2], color});
  }

  /** Command. Queue a soft glow of radius `radius` world px centred (x, y), additive by default. */
  glow(x, y, radius, color, o = {}) {
    this.draw("glow", x, y, {w: radius * 2, h: radius * 2, color, add: true, emit: true, ...o});
  }

  /** Command. Upload and draw both batches with the program already bound (the renderer sets its uniforms). */
  flush(program, locations, additiveUniform) {
    const {gl} = this;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo);
    const stride = FLOATS_PER_VERTEX * 4;
    gl.enableVertexAttribArray(locations.aPos); gl.vertexAttribPointer(locations.aPos, 2, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(locations.aUV); gl.vertexAttribPointer(locations.aUV, 2, gl.FLOAT, false, stride, 8);
    gl.enableVertexAttribArray(locations.aColor); gl.vertexAttribPointer(locations.aColor, 4, gl.FLOAT, false, stride, 16);
    gl.enableVertexAttribArray(locations.aFx); gl.vertexAttribPointer(locations.aFx, 2, gl.FLOAT, false, stride, 32);
    for (const [batch, additive] of [[this.normal, 0], [this.additive, 1]]) {
      if (batch.quads === 0) continue;
      gl.uniform1f(additiveUniform, additive);
      gl.blendFunc(gl.ONE, additive ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);
      gl.bufferData(gl.ARRAY_BUFFER, batch.data.subarray(0, batch.quads * 4 * FLOATS_PER_VERTEX), gl.STREAM_DRAW);
      gl.drawElements(gl.TRIANGLES, batch.quads * 6, gl.UNSIGNED_INT, 0);
    }
  }
}
