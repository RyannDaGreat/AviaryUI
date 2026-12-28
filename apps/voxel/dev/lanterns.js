/**
 * Dev page for lanterns and wooden posts: a grass stage with lamp posts, brackets, hanging lanterns and other post-like blocks, seen close up
 * from any side. Driver: agents/.scratchpad/lanterns3/shoot.cjs.
 *
 * `window.__lan`: `scenes()` lists the scene names; `build(name)` builds a scene; `shot({target, yaw, elev, dist, fov})` renders and returns a
 * PNG data URL (yaw 0 looks toward -z from +z; elev in radians). `errors` collects scenes that threw. Sets `window.__lanReady`.
 */
import {blocks, ID} from "../src/game/blocks.js";
import {computeLight, RW, RSY} from "../src/game/light.js";
import {meshColumn, regionIndex} from "../src/game/mesher.js";
import {CS, LEGACY_H} from "../src/game/constants.js";
import {Renderer} from "../src/game/render.js";

/** Render size in px. */
const WIDTH = 960, HEIGHT = 600;
/** Daylight time of day (a little before noon: side faces get a lit and a shaded side). */
const DAYLIGHT = 0.19;
/** Ground: the top grass layer is at y = GROUND_Y, things stand at y = GROUND_Y + 1. */
const GROUND_Y = 39, BASE = GROUND_Y + 1;
/** Stage cell the scenes are laid out around. */
const STAGE_X = 8, STAGE_Z = 8;
/** Default field of view (degrees). */
const FOV = 40;

const canvas = document.getElementById("c");
const renderer = new Renderer(canvas, {pixelRatio: 1});
renderer.resize(WIDTH, HEIGHT);
const region = new Uint16Array(RSY * LEGACY_H);
const stageColumn = {cx: 0, cz: 0, meshes: null};
const errors = [];

/** Query. The id of a block key; throws on an unknown key. */
function idOf(key) {
  if (!(key in ID)) throw new Error(`no block ${key}`);
  return ID[key];
}

/** Command. Sets one cell of the region by block key. */
const put = (x, y, z, key) => { region[regionIndex(x, y, z)] = idOf(key); };

/** Command. Fills a box of cells (inclusive) with one block key. */
function fill(x0, y0, z0, x1, y1, z1, key) {
  for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) put(x, y, z, key);
}

/** Command. A post of `h` fence blocks of a key with a block on top. */
function post(x, z, h, fence, top) { fill(x, BASE, z, x, BASE + h - 1, z, fence); if (top) put(x, BASE + h, z, top); }

/**
 * Command. A bracket: a post of h fences, then an arm of `len` fences along +x at the top, with a block hanging under the arm's end.
 */
function bracket(x, z, h, len, fence, hung) {
  fill(x, BASE, z, x, BASE + h, z, fence);
  fill(x + 1, BASE + h, z, x + len, BASE + h, z, fence);
  if (hung) put(x + len, BASE + h - 1, z, hung);
}

/** The gallery: every lantern model by block key, and the x of the first. */
const GALLERY = ["lantern", "lantern_brass", "lantern_chained", "lantern_brass_chained", "lantern_hanging", "hang_lantern", "lantern_paper_warm", "lantern_paper_red", "fairy_warm"];
const GALLERY_X0 = 2;

/** Full-block lamps and lanterns (they are cubes, not box models). */
const CUBE_LAMPS = ["lumen", "emberlamp", "moonlamp", "salt_lamp", "steam_lamp_on", "pillar_lantern", "shrine_lit", "shrine_dark", "gloam_lamp_on", "tallow_lamp_on", "um_lamp_lit", "dg_crypt_lamp", "dg_vine_lamp", "sig_lamp_on"];

/** The scenes: each fills the region (above the grass) and returns its camera targets. */
const SCENES = {
  posts() { // lamp posts of every fence wood, plus other post-like blocks
    const woods = ["fence", "fence_pine", "fence_cloud", "fence_bog"].filter(k => k in ID);
    woods.forEach((k, i) => post(2 + i * 2, 5, 3, k, "lantern"));
    post(2, 8, 3, "fence", "lantern_brass");
    post(4, 8, 3, "stone_wall", "lantern");
    post(6, 8, 3, "rope_rail", "lantern");
    for (const [i, k] of ["flagpole", "zip_post", "spikepost", "lim_stop_post", "sign_post_s", "banner_post_s"].entries()) if (k in ID) put(8 + i * 2, BASE, 8, k);
    return {target: [8, BASE + 1.5, 6.5], dist: 9};
  },
  hung() { // brackets with a lantern under the arm
    bracket(3, 6, 3, 2, "fence", "lantern_chained");
    bracket(8, 6, 3, 2, "fence", "lantern_brass_chained");
    bracket(13, 6, 3, 2, "fence", "lantern_hanging");
    bracket(3, 11, 3, 2, "fence", "hang_lantern");
    bracket(8, 11, 3, 2, "fence_pine", "lantern_paper_red");
    bracket(13, 11, 3, 3, "fence", "fairy_warm");
    return {target: [8.5, BASE + 2, 8.5], dist: 14};
  },
  ceiling() { // lanterns hanging from a plank ceiling
    fill(2, BASE + 4, 4, 14, BASE + 4, 12, "oak_planks");
    ["lantern_chained", "lantern_brass_chained", "lantern_hanging", "hang_lantern", "lantern_paper_warm", "lantern_paper_red", "lantern_paper_green", "lantern_paper_blue", "fairy_warm"]
      .forEach((k, i) => put(3 + i, BASE + 3, 8, k));
    return {target: [7.5, BASE + 3, 8.5], dist: 8};
  },
  floor() { // standing lanterns on a plank table-top and on the ground
    fill(2, BASE, 5, 12, BASE, 5, "oak_planks");
    put(3, BASE + 1, 5, "lantern"); put(5, BASE + 1, 5, "lantern_brass");
    put(8, BASE, 9, "lantern"); put(10, BASE, 9, "lantern_brass");
    return {target: [6.5, BASE + 1, 7], dist: 7};
  },
  gallery() { // every lantern model in a row, 2 cells apart: standing ones on the ground, hanging ones under a plank
    GALLERY.forEach((key, i) => {
      const x = GALLERY_X0 + 2 * i;
      if (blocks[idOf(key)].attached === "floor") put(x, BASE, 8, key);
      else { put(x, BASE + 3, 8, "oak_planks"); put(x, BASE + 2, 8, key); }
    });
    return {target: [GALLERY_X0 + GALLERY.length, BASE + 1, 8.5], dist: 16};
  },
  cubes() { // full-block lamps and lantern blocks in two rows, 2 cells apart
    CUBE_LAMPS.filter(k => k in ID).forEach((key, i) => put(2 + 2 * (i % 7), BASE, 4 + 3 * Math.floor(i / 7), key));
    return {target: [8, BASE + 0.5, 7], dist: 16};
  },
  sconce() { // wall pieces: a wall with torches and sconces
    fill(2, BASE, 4, 12, BASE + 3, 4, "stone_brick");
    for (const [i, k] of ["lamp_sconce", "torch_n", "torch_s", "torch_e", "torch_w"].entries()) if (k in ID) put(3 + i * 2, BASE + 1, 5, k);
    return {target: [7, BASE + 1.5, 5], dist: 8};
  },
};

/**
 * Command. Fills the region with the grass stage and the scene, lights, meshes and hands it to the renderer.
 *
 * @param {string} name - a key of SCENES
 * @returns {{target: number[], dist: number}} default camera
 */
function build(name) {
  region.fill(0);
  for (let y = 0; y <= GROUND_Y; y++) for (let z = -CS; z < RW - CS; z++) for (let x = -CS; x < RW - CS; x++) region[regionIndex(x, y, z)] = y === GROUND_Y ? ID.grass : ID.dirt;
  const cam = SCENES[name]();
  let top = GROUND_Y;
  for (let i = region.length - 1; i >= 0; i--) if (region[i] !== 0) { top = Math.floor(i / (RW * RW)); break; }
  const {sky, blk} = computeLight(region, LEGACY_H, null, top);
  const sections = meshColumn(region, sky, blk, {y0: 0, syLo: 0, syHi: Math.floor(Math.min(top + 1, LEGACY_H - 1) / CS), floorY: 0});
  renderer.setColumnMeshes(stageColumn, {sections});
  return cam;
}

/**
 * Command. Renders the built scene from a camera on a sphere round `target`; returns a PNG data URL.
 *
 * @param {{target: number[], yaw: number, elev: number, dist: number, fov?: number}} v
 */
function shot({target, yaw, elev, dist, fov = FOV, time = DAYLIGHT}) {
  const position = [target[0] + dist * Math.sin(yaw) * Math.cos(elev), target[1] + dist * Math.sin(elev), target[2] + dist * Math.cos(yaw) * Math.cos(elev)];
  renderer.render({position, yaw, pitch: -elev, fov, timeOfDay: time, underwater: false, underLava: false, dt: 0.016, lights: []});
  return canvas.toDataURL("image/png");
}

window.__lan = {scenes: () => Object.keys(SCENES), build: name => { try { return build(name); } catch (e) { errors.push(`${name}: ${e.stack}`); throw e; } }, shot, errors, blocks: () => blocks.length};
window.__lanReady = true;
