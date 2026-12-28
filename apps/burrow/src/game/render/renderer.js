/**
 * WebGL2 renderer. One frame: sky pass, world pass (walls, liquids, tiles, light from the LightField), then sprites (entities, particles) in two batches.
 * The renderer holds no game state: `render(view, drawScene)` gets everything it needs.
 */
import {WorldTextures} from "./worldTex.js";
import {buildAtlas, ATLAS_SIZE} from "./atlas.js";
import {createProgram, uniformsOf, createTexture, FULLSCREEN_VERTEX, checkGl} from "./gl.js";
import {WORLD_FRAGMENT, SPRITE_VERTEX, SPRITE_FRAGMENT, SKY_FRAGMENT} from "./shaders.js";
import {SpriteAtlas, SpriteBatch} from "./sprites.js";
import {skyGradient} from "./background.js";
import {LightField, skyLight, LIGHT_MARGIN} from "../world/lighting.js";
import {TILE} from "../consts.js";
import {LIQUIDS, WALLS} from "../data/tiles.js";

const LIQUID_UNIFORM = LIQUIDS.map(l => (l ? [...l.color, l.alpha] : [0, 0, 0, 0])).flat();

/**
 * Pure function. Mix an [r, g, b] colour (0..1 each) toward an event tint [r, g, b, amount]; a null tint changes nothing.
 *
 * @example tintColor([1, 1, 1], [0.5, 0, 1, 0.5]) // [0.75, 0.5, 1]
 * @example tintColor([0.2, 0.3, 0.4], null) // [0.2, 0.3, 0.4]
 */
export function tintColor(rgb, tint) {
  if (!tint) return rgb;
  const [r, g, b, amount] = tint;
  return [rgb[0] + (r - rgb[0]) * amount, rgb[1] + (g - rgb[1]) * amount, rgb[2] + (b - rgb[2]) * amount];
}

export class Renderer {
  /** @param {HTMLCanvasElement} canvas */
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext("webgl2", {alpha: false, antialias: false, powerPreference: "high-performance", preserveDrawingBuffer: false});
    if (!gl) throw new Error("This browser has no WebGL2, which Penguin Burrow needs.");
    this.gl = gl;
    this.worldProgram = createProgram(gl, FULLSCREEN_VERTEX, WORLD_FRAGMENT, "world");
    this.skyProgram = createProgram(gl, FULLSCREEN_VERTEX, SKY_FRAGMENT, "sky");
    this.spriteProgram = createProgram(gl, SPRITE_VERTEX, SPRITE_FRAGMENT, "sprite");
    this.worldU = uniformsOf(gl, this.worldProgram);
    this.skyU = uniformsOf(gl, this.skyProgram);
    this.spriteU = uniformsOf(gl, this.spriteProgram);
    this.spriteAttribs = {aPos: gl.getAttribLocation(this.spriteProgram, "aPos"), aUV: gl.getAttribLocation(this.spriteProgram, "aUV"), aColor: gl.getAttribLocation(this.spriteProgram, "aColor"), aFx: gl.getAttribLocation(this.spriteProgram, "aFx")};
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);

    const atlas = buildAtlas();
    this.tileAtlas = createTexture(gl, {width: ATLAS_SIZE, height: ATLAS_SIZE, data: atlas.pixels});
    this.infoTexture = createTexture(gl, {width: 256, height: 3, internal: gl.RGBA8UI, format: gl.RGBA_INTEGER, data: atlas.info});
    this.wallInfoTexture = createTexture(gl, {width: 256, height: 1, internal: gl.RGBA8UI, format: gl.RGBA_INTEGER, data: atlas.wallInfo});
    this.lightTexture = createTexture(gl, {width: 1, height: 1, linear: true});
    this.sprites = new SpriteAtlas(gl);
    this.batch = new SpriteBatch(gl, this.sprites);
    this.light = new LightField();
    this.worldTex = null;
    this.stats = {drawMs: 0, lightMs: 0, sprites: 0};
    this.width = 1;
    this.height = 1;
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    checkGl(gl, "renderer init");
  }

  /** Command. Attach a world: builds its data textures (about a second for a Standard world). */
  setWorld(world) {
    this.world = world;
    this.worldTex = new WorldTextures(this.gl, world);
  }

  /** Command. Match the canvas pixel size to its CSS size times devicePixelRatio. Returns the pixel ratio used. */
  resize() {
    const dpr = window.devicePixelRatio || 1;
    const w = Math.max(1, Math.round(this.canvas.clientWidth * dpr)), h = Math.max(1, Math.round(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    this.width = w; this.height = h;
    return dpr;
  }

  /**
   * Command. Draw one frame.
   *
   * @param {object} view
   * @param {number} view.camX world px at the screen centre
   * @param {number} view.camY
   * @param {number} view.zoom screen (CSS) px per world px, e.g. 2
   * @param {number} view.hour game hour 0..24
   * @param {number} view.time seconds, for animation
   * @param {number} view.horizon world px y of the surface line near the camera (sky fades to underground below it)
   * @param {{hillA: number[], hillB: number[], under: number[], rough: number}} view.bg
   * @param {number} [view.storm] 0..1 darkening
   * @param {number[]|null} [view.skyTint] event tint [r, g, b, amount]: the sky and the sky light are mixed toward it
   * @param {{x: number, y: number, r: number, g: number, b: number}[]} [view.lights] dynamic lights in tile coordinates
   * @param {number} [view.ambient] flat light added everywhere (night vision, creative mode "bright")
   * @param {(batch: SpriteBatch) => void} drawScene queue sprites (entities, particles); world pixel coordinates
   * @returns {{camX: number, camY: number, scale: number}} the snapped camera used (top-left world px and screen px per world px)
   */
  render(view, drawScene) {
    const {gl, world} = this;
    const dpr = this.resize();
    const scale = view.zoom * dpr;
    const camX = Math.round((view.camX - this.width / (2 * scale)) * scale) / scale;
    const camY = Math.round((view.camY - this.height / (2 * scale)) * scale) / scale;
    const t0 = performance.now();
    gl.viewport(0, 0, this.width, this.height);
    gl.bindVertexArray(this.vao);

    this.worldTex.sync();

    // light field over the visible tiles plus a margin
    const tx0 = Math.floor(camX / TILE) - LIGHT_MARGIN, ty0 = Math.floor(camY / TILE) - LIGHT_MARGIN;
    const tx1 = Math.ceil((camX + this.width / scale) / TILE) + LIGHT_MARGIN, ty1 = Math.ceil((camY + this.height / scale) / TILE) + LIGHT_MARGIN;
    const tl = performance.now();
    this.light.update(world, {x0: tx0, y0: ty0, x1: tx1, y1: ty1}, {sky: tintColor(skyLight(view.hour), view.skyTint), lights: view.lights, boost: view.ambient ?? 0});
    this.stats.lightMs = performance.now() - tl;
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D, this.lightTexture);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, this.light.width, this.light.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, this.light.rgba.subarray(0, this.light.width * this.light.height * 4));
    const lightRect = [this.light.x0, this.light.y0, this.light.width, this.light.height];

    // sky
    const {top: dayTop, bottom: dayBottom, night} = skyGradient(view.hour);
    const top = tintColor(dayTop, view.skyTint), bottom = tintColor(dayBottom, view.skyTint);
    gl.disable(gl.BLEND);
    gl.useProgram(this.skyProgram);
    const s = this.skyU;
    gl.uniform2f(s.uCam, camX, camY); gl.uniform1f(s.uScale, scale); gl.uniform2f(s.uRes, this.width, this.height);
    gl.uniform1f(s.uHour, view.hour); gl.uniform1f(s.uTime, view.time); gl.uniform1f(s.uHorizon, view.horizon);
    gl.uniform3fv(s.uTop, top); gl.uniform3fv(s.uBottom, bottom);
    gl.uniform3fv(s.uHillA, view.bg.hillA); gl.uniform3fv(s.uHillB, view.bg.hillB); gl.uniform1f(s.uRough, view.bg.rough);
    gl.uniform1f(s.uNight, night); gl.uniform1f(s.uStorm, view.storm ?? 0); gl.uniform3fv(s.uUnder, view.bg.under);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // world pass
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(this.worldProgram);
    const u = this.worldU;
    this.bindTexture(0, this.worldTex.tex1, u.uT1);
    this.bindTexture(1, this.worldTex.tex2, u.uT2);
    this.bindTexture(2, this.infoTexture, u.uInfo);
    this.bindTexture(3, this.wallInfoTexture, u.uWallInfo);
    this.bindTexture(4, this.tileAtlas, u.uAtlas);
    this.bindTexture(5, this.lightTexture, u.uLight);
    gl.uniform2f(u.uCam, camX, camY); gl.uniform1f(u.uScale, scale); gl.uniform2f(u.uRes, this.width, this.height);
    gl.uniform2i(u.uWorld, world.width, world.height);
    gl.uniform4fv(u.uLightRect, lightRect); gl.uniform1f(u.uAmbient, 0); gl.uniform1f(u.uTime, view.time);
    gl.uniform4fv(u.uLiquid, LIQUID_UNIFORM);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // sprites
    this.batch.begin();
    drawScene(this.batch);
    gl.useProgram(this.spriteProgram);
    const p = this.spriteU;
    this.bindTexture(4, this.sprites.texture, p.uSprites);
    this.bindTexture(5, this.lightTexture, p.uLight);
    gl.uniform2f(p.uCam, camX, camY); gl.uniform1f(p.uScale, scale); gl.uniform2f(p.uRes, this.width, this.height);
    gl.uniform4fv(p.uLightRect, lightRect); gl.uniform1f(p.uAmbient, 0);
    this.batch.flush(this.spriteProgram, this.spriteAttribs, p.uAdditive);
    this.stats.sprites = this.batch.stats.sprites;
    this.stats.drawMs = performance.now() - t0;
    return {camX, camY, scale};
  }

  /** Command. Bind a texture to a unit and point a sampler uniform at it. */
  bindTexture(unit, texture, location) {
    const {gl} = this;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1i(location, unit);
  }

  /** Command. Block until the GPU is done (for timing in tests): reads one pixel. */
  finish() {
    const px = new Uint8Array(4);
    this.gl.readPixels(0, 0, 1, 1, this.gl.RGBA, this.gl.UNSIGNED_BYTE, px);
  }
}

export {WALLS};
