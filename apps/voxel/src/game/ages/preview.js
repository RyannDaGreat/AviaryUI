/**
 * Live view of an Age for the linking panel of a book. The destination is a real second world (own seed, one worker, short view
 * distance) whose meshes live in a group of the main scene. Each frame while a book is open the group is shown instead of the main
 * world, drawn from a slowly circling camera into a corner of the canvas with the Age's own sky, copied into the panel's 2D canvas,
 * and the main frame then paints over the corner. So the panel shows the same pixels the game would, moving, with no second renderer.
 */
import * as THREE from "three";
import {World} from "../world.js";
import {eraOf} from "../world/era.js";
import {ageById, ageSeed} from "./catalog.js";
import {ageSky} from "./sky.js";
import {skyState} from "../render.js";

/** Size of the panel in device pixels (the page scales it up with square pixels). */
export const PANEL_W = 320, PANEL_H = 200;
/** Columns of view distance of the preview world (it only needs the neighbourhood of the camera). */
const PREVIEW_VIEW = 3;
/** Field of view of the panel's camera, and how fast it circles (radians per second). */
const PANEL_FOV = 62, ORBIT_RATE = 0.35;
/** Seconds between panel updates (the panel is drawn at about this rate, not every frame). */
const PANEL_PERIOD = 1 / 15;
/** A shadow matrix this far away puts every lookup outside the shadow map, so the preview is lit without the home world's shadows. */
const FAR_AWAY = 1e7;
/** Colours and font of the panel while the destination is still generating. */
const WAITING_FILL = "#14110e", WAITING_TEXT = "#8a7d66", WAITING_FONT = "14px monospace";

export class Preview {
  /**
   * @param {object} game - the Game
   * @param {string} id - Age id, or "home"
   * @param {HTMLCanvasElement} canvas - the panel's 2D canvas (PANEL_W x PANEL_H)
   */
  constructor(game, id, canvas) {
    this.g = game; this.id = id; this.ctx = canvas.getContext("2d");
    this.age = ageById(id);
    const renderer = game.renderer;
    const home = id === "home";
    const spec = home ? game.ages.homeSpec : null;
    this.view = home ? homeView(spec) : this.age.view;
    this.look = home ? null : this.age.look;
    this.t = 0; this.since = PANEL_PERIOD;
    this.group = new THREE.Group(); this.group.visible = false;
    renderer.scene.add(this.group);
    this.proxy = Object.create(renderer);
    this.proxy.chunkGroup = this.group; this.proxy.blendMeshes = new Set(); this.proxy.shadows = {markDirty() {}};
    const seed = home ? spec.seed : ageSeed(id, game.ages.homeSeed);
    this.world = new World({seed, era: home ? eraOf(spec) : undefined, extras: home ? spec.extras : [], edits: home ? spec.edits : new Map(), workers: 1});
    this.world.viewDistance = PREVIEW_VIEW;
    this.world.on("mesh", (col, r) => this.proxy.setColumnMeshes(col, r));
    this.world.on("unload", col => this.proxy.removeColumn(col));
    this.camera = new THREE.PerspectiveCamera(PANEL_FOV, PANEL_W / PANEL_H, 0.1, 400);
    this.timeOfDay = home ? spec.time ?? 0.3 : this.age.look.time ?? 0.3;
    this.loaded = 0;
  }

  /** Command. Called each frame before the main render: advances the preview world and (at the panel rate) draws and copies it. */
  frame(dt) {
    this.t += dt; this.since += dt;
    const [vx, vy, vz] = this.view.pos, [ax, ay, az] = this.view.at, s = this.view.sway;
    const px = vx + Math.cos(this.t * ORBIT_RATE) * s, pz = vz + Math.sin(this.t * ORBIT_RATE) * s * 0.5;
    this.world.update(px, vy, pz);
    this.camera.position.set(px, vy + Math.sin(this.t * ORBIT_RATE * 0.7) * s * 0.15, pz);
    this.camera.lookAt(ax, ay, az);
    if (this.since < PANEL_PERIOD) return;
    this.since = 0;
    this.draw();
  }

  /** Command. Draws the preview into the canvas corner and copies it into the panel. */
  draw() {
    const r = this.g.renderer, gl = r.gl, u = r.uniforms;
    if (!this.group.children.length) { this.drawWaiting(); return; }
    const sky = this.look ? ageSky(this.look, this.timeOfDay) : skyState(this.timeOfDay); // the home view has no Age look: the plain sky of its time of day (updateUniforms reads it, it cannot be missing)
    const keep = {mat0: u.uShadowMat0.value.clone(), mat1: u.uShadowMat1.value.clone()};
    u.uShadowMat0.value.makeTranslation(FAR_AWAY, 0, 0); u.uShadowMat1.value.makeTranslation(FAR_AWAY, 0, 0);
    r.updateUniforms({timeOfDay: this.timeOfDay, brightness: 1, underwater: false, underLava: false, mist: this.look?.mist, fogScale: this.look?.fog ?? 1, sky: this.look ? sky : undefined}, sky);
    r.sky.position.copy(this.camera.position);
    this.camera.updateMatrixWorld();
    const ratio = gl.getPixelRatio(), view = gl.getViewport(new THREE.Vector4()), target = gl.getRenderTarget();
    r.chunkGroup.visible = false; this.group.visible = true;
    gl.setRenderTarget(null);
    gl.setViewport(0, 0, PANEL_W / ratio, PANEL_H / ratio); gl.setScissor(0, 0, PANEL_W / ratio, PANEL_H / ratio); gl.setScissorTest(true);
    gl.clear();
    gl.render(r.scene, this.camera);
    this.ctx.imageSmoothingEnabled = false;
    this.ctx.drawImage(gl.domElement, 0, gl.domElement.height - PANEL_H, PANEL_W, PANEL_H, 0, 0, PANEL_W, PANEL_H);
    gl.setScissorTest(false); gl.setViewport(view); gl.setRenderTarget(target);
    this.group.visible = false; r.chunkGroup.visible = true;
    u.uShadowMat0.value.copy(keep.mat0); u.uShadowMat1.value.copy(keep.mat1);
  }

  /** Command. Paints the panel while the destination has no meshes yet: dark fill and a line saying the view is still being drawn. */
  drawWaiting() {
    this.ctx.fillStyle = WAITING_FILL; this.ctx.fillRect(0, 0, PANEL_W, PANEL_H);
    this.ctx.fillStyle = WAITING_TEXT; this.ctx.font = WAITING_FONT; this.ctx.textAlign = "center";
    this.ctx.fillText("The page is still forming...", PANEL_W / 2, PANEL_H / 2);
  }

  /** Command. Frees the preview world, its meshes and its workers. */
  dispose() {
    for (const col of this.world.columns.values()) this.proxy.removeColumn(col);
    this.world.dispose();
    this.g.renderer.scene.remove(this.group);
  }
}

/**
 * Pure function. The camera of a home book's panel: a view over the spot the player left, from behind and above.
 *
 * @param {{player: {x: number, y: number, z: number}}} spec - the stashed home world
 * @returns {{pos: number[], at: number[], sway: number}}
 *
 * @example homeView({player: {x: 10, y: 40, z: 20}}).at // [10, 42, 20]
 */
export function homeView(spec) {
  const {x, y, z} = spec.player;
  return {pos: [x + 8, y + 6, z + 14], at: [x, y + 2, z], sway: 3};
}
