/**
 * Far terrain: a clipmap of far land beyond the loaded chunk columns, drawn as blocky box columns like the long-distance mods of block
 * games (Distant Horizons), with the colours and heights of the real blocks (sample.js).
 *
 * INTERFACE (game.js calls these; keep their signatures):
 * - `new FarTerrain(game)` once, after the renderer exists.
 * - `start(world)` when a world starts (world.terrain is the main-thread generator; world.seed the seed).
 * - `setDistance(blocks)` from the settings (the far view distance in blocks, 0 = off).
 * - `update(eye)` once per drawn frame before the renderer draws; eye = [x, y, z] of the camera.
 * - `stop()` when the world goes away.
 * - `stats()` for the debug line and tests.
 * More for other systems (the view from space builds on these; see agents/.scratchpad/voxel2/changes2.md "lod 2.4"):
 * - `group`: the THREE.Group holding every level mesh (hide it, or give it a transform, to draw the far land another way).
 * - `setExtraReach(blocks)`: reach this much farther than the setting and the height over the ground give (0 = none).
 * - `reach`: the distance the far land and the fog reach this frame; `ready`: whether a build for the current layout has arrived.
 * - `onBuilt(fn)`: fn(stats) after every worker answer is in place.
 * - A second world (the Moon): `new FarTerrain(game, {ownsFog: false})`, `start({terrain, seed, columns: new Map(), viewDistance: 0})`
 *   with a seed for which terrain.js `createTerrain` makes that world's generator (it must have `lodSample`, `profile`, `surfaceY`, `N`,
 *   `hashAt`, `shoreClassAt`, like the Ages do), place `group` (position, quaternion, then `group.updateMatrix()`), and call
 *   `update(eye)` with the camera in that world's own frame. Normals and light follow the group's rotation (shader.js).
 * - sample.js `createSampler(terrain, palette)` with `palette` here: the same far colours and heights for any (x, z), on any thread.
 *
 * How it works:
 * - Levels (layout.js): square grids of cells 2, 4, 8, 16 ... blocks wide around the camera, as many as the distance needs. A level
 *   leaves a hole where the finer level is, and keeps its place until the eye is SNAP_KEEP cells off its centre.
 * - The worker (worker.js) has its own generator and sampler; a cell averages a lattice of points of the land seen from above (sample.js).
 *   Moving levels resample only their new rows. One build is in flight at a time; all the levels of one answer are swapped in together.
 * - Each vertex blends into its parent cell toward the level's outer edge (mesh.js, shader.js): what one level hands to the next looks
 *   the same on both sides, so moving levels never pop.
 * - Seam with the chunks: a mask texture with one texel per chunk column (mask.js) makes the shader drop far land over columns whose
 *   surface is fully meshed; a column that has just been meshed fades its far land out by dither. Columns still loading keep far land as
 *   a stand-in (no holes to the sky), except the eye's own ring (EYE_RING), where nothing is drawn rather than boxes over the player.
 * - Fog and the far plane follow the reach continuously (render.js `setFarView`); the level layout follows it in steps.
 * - Deep underground (more than UNDERGROUND_DEPTH under the sampled surface) far land is hidden: caves are closed.
 * - A cube world (the Moon, space/terrain.js) has `lodPoint` and `setExtras`: its land depends on the chart (which face lies where in x, z), which the worker
 *   gets in `init` (the world's extras). A new chart (the player walked over a face edge: `world.extras` was replaced) restarts the far land.
 * - A generator with neither `lodSample` (the overworld's rules in sample.js) nor `lodPoint` (its own, sample.js) draws nothing (most Ages; the Frontier has a `lodPoint`, frontier/world/paint.js farPoint).
 *
 * Toward cube worlds (later, space flight): the level stack, the worker protocol and the mesh builder work on a 2D grid of heights.
 * A face of a cube world would be one more stack whose cells are sampled in the face's own (u, v) and whose heights run along the face
 * normal; the level meshes would be placed with a face matrix (`group`), and the six stacks meet at the cube edges with the same wall rule
 * used between levels. The sampler is the one hook: `cell(x0, z0, size)` becomes a face's `cell(face, u0, v0, size)`.
 */
import * as THREE from "three";
import {LOD_VERT, LOD_FRAG} from "./shader.js";
import {levelLayout, sameLayout, edgeReach} from "./layout.js";
import {columnMask, levelCovered, surfaceMeshed, fadeByte, MASK_ON} from "./mask.js";
import {buildPalette} from "./palette.js";
import {VERTEX_BYTES} from "./mesh.js";
import {TILE_SIZE} from "../textures.js";
import {FACE_TILE, BLOCK_COUNT, ID} from "../blocks.js";
import {CS} from "../constants.js";
import {interiorAt} from "../tardis/site.js";
import {watchWorker} from "../health.js";

/** Far land hides when the eye is this many blocks below the sampled surface: caves are enclosed, and the world reaches y = -1024. */
const UNDERGROUND_DEPTH = 48;
/** Wall bottoms next to a column that shows its chunk drop this many blocks: the real surface can lie this much lower than the far cell (overhangs, caves at the surface). */
const SEAM_DEPTH = 32;
/** Draw order: after the chunks (order 0), so their depth hides far land under them before its fragment shader runs. */
const LOD_RENDER_ORDER = 0.5;
/** Each finer level draws before the next coarser one (it lies in front of it) in steps this small: below the blended layer (order 1) for 32 levels. */
const LEVEL_ORDER_STEP = 1 / 64;
/** Loaded columns reach the view distance plus this many columns (world.js generates one ring past the meshed ring). */
const COVER_EXTRA_COLUMNS = 2;
/** High above the land the far view reaches farther by the height over the ground; the level layout follows in steps of this many blocks (and keeps its reach while the wanted reach stays within 1.5 steps under it), so a climb does not rebuild the levels every block. Two cells of the 32-block level: a step adds a ring of cells to the last level, little more than the reach needs. */
const ALTITUDE_STEP = 64;
/** Far land is laid out this far past the end of the fog (fog.far x renderer.fogCut, where fog is total): one column, so the last cells' edges lie in full fog. */
const FOG_CUT_MARGIN = CS;
/** The columns within this many of the eye's column never show far land (no coarse boxes around the player while chunks load). */
const EYE_RING = 1;
/** A column that has just shown its chunk fades its far land out over this many milliseconds (dither, shader.js). */
const FADE_MS = 400;
/** Query. The chart entry of a world's extras as text, or "" when it has none (a change of it means the cube's flat layout moved under the far land). */
const chartKey = extras => JSON.stringify((extras ?? []).find(e => e.kind === "cube_chart") ?? "");
/** Bytes per index (Uint32: one level can have more than 65536 vertices). */
const INDEX_BYTES = 4;

/**
 * Pure function. How much farther the far view reaches at a height over the ground (nothing on or under the ground).
 * @example altitudeReach(8000) // 8000
 * @example altitudeReach(-30) // 0
 */
export const altitudeReach = height => Math.max(0, height);

/**
 * Pure function. The reach the level layout is built for: whole steps at or past the wanted reach, kept while the wanted reach stays
 * within 1.5 steps under it (hovering at a step boundary does not rebuild back and forth).
 * @example layoutReach(600, undefined, 256) // 768
 * @example layoutReach(500, 768, 256) // 768 (kept)
 * @example layoutReach(380, 768, 256) // 512 (fell more than 1.5 steps under)
 * @example layoutReach(800, 768, 256) // 1024
 */
export function layoutReach(want, old, step) {
  if (old !== undefined && want <= old && want > old - 1.5 * step) return old;
  return Math.ceil(want / step) * step;
}

export class FarTerrain {
  /**
   * @param {object} game - needs `renderer` (render.js) and `settings.viewDistance`
   * @param {{ownsFog?: boolean}} [options] - ownsFog: this far land sets the fog and far plane (the world the player is on); a second world
   *   seen from afar (the Moon) passes false and places `group` with its own position and rotation
   */
  constructor(game, {ownsFog = true} = {}) {
    this.game = game; this.renderer = game.renderer; this.ownsFog = ownsFog;
    this.world = null; this.distance = 0; this.extraReach = 0; this.worker = null; this.gen = 0; this.nextId = 0;
    this.palette = buildPalette(this.renderer.tileData, TILE_SIZE, FACE_TILE, BLOCK_COUNT, ID);
    this.maskTexture = null; this.maskWin = new THREE.Vector4(0, 0, 0, 0); this.maskHalf = 0; this.maskData = null;
    this.shared = {uLodMask: {value: null}, uLodMaskWin: {value: this.maskWin}, uSeamDepth: {value: SEAM_DEPTH}, uVanish: {value: 0}, uFarPlane: {value: 1e9}}; // uVanish: the share dithered away for a climbing ship (space/index.js draw)
    this.group = new THREE.Group();
    this.group.matrixAutoUpdate = false;
    this.group.visible = false; // matches shown = false (resetState)
    this.renderer.scene.add(this.group);
    this.builtListeners = [];
    this.resetState();
  }

  /** Command. Forgets everything about the current world's far land (meshes, layout, numbers). */
  resetState() {
    this.levels = []; // per level: {mesh, spec, morph, cells, quads, vertices, bytes}
    this.count = 0; this.requested = null; this.built = null; this.pending = false; this.shown = false; this.solid = -1;
    this.since = new WeakMap(); // column -> time its surface became fully meshed (fade start)
    this.reach = 0; this.stepReach = undefined;
    this.last = {updateMs: 0, build: null, fullBuild: null};
  }

  /** Command. Begins drawing far land for a world (nothing for a generator without `lodSample`). */
  start(world) {
    this.stop();
    this.world = world;
    if (typeof world.terrain.lodSample !== "function" && typeof world.terrain.lodPoint !== "function") return;
    this.gen++;
    this.worker = new Worker(new URL("./worker.js", import.meta.url), {type: "module"});
    this.worker.onmessage = e => this.onWorker(e.data);
    watchWorker(this.worker, "far terrain worker");
    this.extrasSeen = world.extras;
    this.worker.postMessage({type: "init", gen: this.gen, seed: world.seed, era: world.era, palette: this.palette, extras: world.extras ?? []}); // era: far land is the land of the world's own era (a world without one, the Moon, runs era 1)
  }

  /** Command. Sets the far view distance in blocks (0 = off). */
  setDistance(blocks) {
    if (!(blocks >= 0)) throw new Error(`far terrain: bad distance ${blocks}`);
    this.distance = blocks;
    if (blocks === 0) this.clearMeshes();
  }

  /** Command. Reaches this many blocks farther than the setting and the height give (the view from space; 0 = none). */
  setExtraReach(blocks) {
    if (!(blocks >= 0)) throw new Error(`far terrain: bad extra reach ${blocks}`);
    this.extraReach = blocks;
  }

  /** Command. Calls fn(stats) after every worker answer is in place. */
  onBuilt(fn) { this.builtListeners.push(fn); }

  /** Query. Whether far land is wanted at all now. */
  get enabled() { return !!this.worker && this.distance > 0; }

  /** Query. Whether the meshes in place were built for the layout wanted now. */
  get ready() { return !this.pending && !!this.built && sameLayout(this.built, this.requested); }

  /**
   * Command. One drawn frame: hides far land underground, updates the column mask, asks for new levels when the camera moved.
   * @param {number[]} eye - [x, y, z] of the camera in this world's own blocks (for a turned world: the camera brought into `group`'s frame)
   */
  update(eye) {
    const t0 = performance.now();
    if (!this.worker) { // a world without far land (an Age: start made no worker); its generator has neither lodSample nor lodPoint
      this.setShown(false);
      if (this.ownsFog) this.renderer.setFarView(0);
      this.last.updateMs = performance.now() - t0;
      return;
    }
    const [x, y, z] = eye;
    const t = this.world.terrain;
    if (typeof t.setExtras === "function" && this.world.extras !== this.extrasSeen) { // a cube world: its extras were replaced (a chart change moves the cube's flat layout)
      const moved = chartKey(this.world.extras) !== chartKey(this.extrasSeen), world = this.world;
      this.extrasSeen = world.extras;
      if (moved) { this.start(world); return; } // a fresh worker with the new chart; the next frame lays out the levels
    }
    const ground = t.lodSample ? t.lodSample(Math.floor(x), Math.floor(z)).h : t.lodPoint(Math.floor(x), Math.floor(z), this.palette).ground, viewColumns = this.world.viewDistance ?? this.game.settings.viewDistance;
    const reach = this.distance + this.extraReach + altitudeReach(y - ground);
    const shown = this.enabled && interiorAt(x, z) < 0 && y >= ground - UNDERGROUND_DEPTH && reach > viewColumns * CS; // a far view inside the loaded square has nothing to draw; none inside a Tardis (tardis/site.js: a roofed room, the land around it is not there)
    this.reach = reach;
    this.shared.uFarPlane.value = this.renderer.camera.far;
    this.setShown(shown);
    if (this.ownsFog) this.renderer.setFarView(shown ? this.drawnReach(x, z, reach) : 0);
    if (!shown) { this.last.updateMs = performance.now() - t0; return; }
    if (this.renderer.opaqueMaterial.defines !== this.defines) {
      this.defines = this.renderer.opaqueMaterial.defines;
      for (const lv of this.levels) if (lv) { lv.mesh.material.defines = this.defines; lv.mesh.material.needsUpdate = true; }
    }
    const ccx = Math.floor(x / CS), ccz = Math.floor(z / CS);
    this.updateMask(ccx, ccz);
    // in rain, snow or an Age's fog nothing past fog.far x fogCut shows (render.js; fog.far is this reach while far land is shown)
    const fogged = reach * (this.ownsFog ? this.renderer.fogCut ?? 1 : 1) + FOG_CUT_MARGIN; // a second world seen from afar is not in this fog
    this.stepReach = layoutReach(Math.min(reach, fogged), this.stepReach, ALTITUDE_STEP);
    const layout = levelLayout(x, z, this.stepReach, (viewColumns + COVER_EXTRA_COLUMNS) * CS, this.requested);
    if (!this.pending && !sameLayout(layout, this.requested)) {
      this.pending = true; this.requested = layout;
      this.worker.postMessage({type: "build", gen: this.gen, id: this.nextId++, layout});
      this.sentAt = performance.now();
    }
    for (const lv of this.levels) {
      if (!lv) continue;
      const u = lv.mesh.material.uniforms, ox = lv.spec.x0 * lv.spec.cell, oz = lv.spec.z0 * lv.spec.cell;
      u.uCamLevel.value.set(x - ox, y, z - oz);
      lv.mesh.visible = !levelCovered(lv.spec, ccx, ccz, this.solid);
    }
    this.last.updateMs = performance.now() - t0;
  }

  /**
   * Query. How far the fog may reach: the wanted reach, or less while the levels in place do not fill it yet (a new setting, a climb, the first build in
   * flight): the fog ends where the far land that is drawn ends, so it never hides land that is drawn and never shows the edge of a missing level.
   * The last level's square is cut to `fogged` (weather fog scales fog.far by renderer.fogCut), so its radius counts at its own scale.
   * @param {number} x @param {number} z - eye in blocks @param {number} wanted - the reach asked for
   * @returns {number} blocks (0 until the first levels arrive)
   */
  drawnReach(x, z, wanted) {
    const last = this.built?.at(-1);
    if (!last) return 0;
    return Math.min(wanted, edgeReach(last, x, z) / (this.ownsFog ? this.renderer.fogCut ?? 1 : 1));
  }

  /** Command. Shows or hides all far land. */
  setShown(shown) {
    if (shown === this.shown) return;
    this.shown = shown;
    this.group.visible = shown;
  }

  /**
   * Command. Rebuilds the column mask texture around the camera's column (uploads only when it changed). A column is masked once its
   * surface band is fully meshed (mask.js `surfaceMeshed`), fading in over FADE_MS when far land was already drawn, and stays masked
   * while it is loaded (an edit re-meshes it under the old mesh). The eye's own ring is always masked.
   */
  updateMask(ccx, ccz) {
    const now = performance.now(), drawn = this.levels.some(Boolean), values = [];
    let reachCols = 0;
    const within = (this.world.viewDistance ?? this.game.settings.viewDistance) + COVER_EXTRA_COLUMNS; // columns kept loaded far from the eye (world.js pins: a Tardis room across the world) are not part of the eye's square: the mask is one texel per column and cannot span them (the GPU's largest texture)
    for (const col of this.world.columns.values()) {
      if (Math.max(Math.abs(col.cx - ccx), Math.abs(col.cz - ccz)) > within) continue;
      let since = this.since.get(col);
      // a section counts when the world can mesh it now: the blocks one section around it are loaded (world.js meshJobs)
      if (since === undefined && surfaceMeshed(col, sy => this.world.loadedAround(col, sy * CS - CS, sy * CS + 2 * CS - 1))) { since = drawn ? now : -Infinity; this.since.set(col, since); }
      if (since === undefined) continue;
      values.push({cx: col.cx, cz: col.cz, v: fadeByte(since, now, FADE_MS)});
      reachCols = Math.max(reachCols, Math.abs(col.cx - ccx), Math.abs(col.cz - ccz));
    }
    for (let dz = -EYE_RING; dz <= EYE_RING; dz++) for (let dx = -EYE_RING; dx <= EYE_RING; dx++) values.push({cx: ccx + dx, cz: ccz + dz, v: MASK_ON});
    const half = Math.max(this.maskHalf, reachCols + 1, EYE_RING + 1);
    const m = columnMask(values, ccx, ccz, half);
    this.solid = m.solid;
    this.maskCount = {on: values.filter(v => v.v === MASK_ON).length, fading: values.filter(v => v.v < MASK_ON).length, loaded: this.world.columns.size};
    if (half !== this.maskHalf) {
      const most = this.renderer.gl.capabilities.maxTextureSize; // one texel per column: a mask wider than the GPU's largest texture cannot be made
      if (m.w > most) throw new Error(`Far view: the loaded square is ${m.w} columns wide, more than this GPU's largest texture (${most}); lower the view distance or turn far view off`);
      this.maskTexture?.dispose();
      this.maskHalf = half;
      this.maskTexture = new THREE.DataTexture(m.data, m.w, m.w, THREE.RedFormat, THREE.UnsignedByteType);
      this.maskTexture.magFilter = this.maskTexture.minFilter = THREE.NearestFilter;
      this.maskTexture.needsUpdate = true;
      this.shared.uLodMask.value = this.maskTexture;
    } else if (m.x0 !== this.maskWin.x || m.z0 !== this.maskWin.y || !m.data.every((v, i) => v === this.maskData[i])) {
      this.maskTexture.image.data.set(m.data);
      this.maskTexture.needsUpdate = true;
    }
    this.maskData = m.data;
    this.maskWin.set(m.x0, m.z0, m.w, 0);
  }

  /** Command. Takes a worker answer: swaps in the new level meshes together. */
  onWorker(m) {
    if (m.gen !== this.gen) return; // an answer for a world that is gone
    if (m.type === "error") throw new Error(`far terrain worker: ${m.message}`);
    if (m.type !== "built") throw new Error(`far terrain: unknown worker message ${m.type}`);
    this.pending = false;
    if (!this.enabled) return; // switched off while it was on its way (the worker was told to forget its layout)
    const waitMs = performance.now() - this.sentAt;
    for (const l of m.levels) this.setLevel(l);
    for (let l = m.count; l < this.levels.length; l++) this.dropLevel(l);
    this.levels.length = m.count; this.count = m.count;
    for (let l = 0; l < m.count; l++) { // the morph range of every level follows the layout (a level that is no longer the last starts to blend)
      const lv = this.levels[l], spec = this.requested[l];
      if (lv && spec) lv.mesh.material.uniforms.uMorph.value.set(spec.morph[0], spec.morph[1]);
    }
    this.built = this.requested;
    const sum = key => m.levels.reduce((n, l) => n + l[key], 0);
    const build = {id: m.id, levels: m.levels.length, samples: sum("samples"), sampleMs: sum("sampleMs"), meshMs: sum("meshMs"), waitMs, perLevel: m.levels.map(l => ({level: l.level, cell: l.cell, n: l.n, samples: l.samples, sampleMs: l.sampleMs, meshMs: l.meshMs}))};
    this.last.build = build;
    if (m.levels.length === m.count && build.samples === m.levels.reduce((n, l) => n + l.n * l.n, 0)) this.last.fullBuild = build; // every cell sampled afresh
    const s = this.stats();
    for (const fn of this.builtListeners) fn(s);
  }

  /** Command. A material for one level: the shared renderer uniforms by reference, the level's own origin, camera and morph range. */
  levelMaterial() {
    const material = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: LOD_VERT, fragmentShader: LOD_FRAG, side: THREE.FrontSide,
      uniforms: {...this.renderer.uniforms, ...this.shared, uOriginCol: {value: new THREE.Vector2()}, uOriginRem: {value: new THREE.Vector2()}, uCamLevel: {value: new THREE.Vector3()}, uMorph: {value: new THREE.Vector2()}, uCell: {value: 0}},
    });
    material.defines = this.renderer.opaqueMaterial.defines;
    return material;
  }

  /** Command. Replaces one level's mesh with a worker result. */
  setLevel(l) {
    const old = this.levels[l.level];
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(l.pos, 3));
    geo.setAttribute("aAlt", new THREE.BufferAttribute(l.alt, 1));
    geo.setAttribute("aColor", new THREE.BufferAttribute(l.col, 4, true));
    geo.setAttribute("aAltColor", new THREE.BufferAttribute(l.pcol, 4, true));
    geo.setAttribute("aSeam", new THREE.BufferAttribute(l.seam, 4, false));
    geo.setIndex(new THREE.BufferAttribute(l.idx, 1));
    const e = l.n * l.cell;
    geo.boundingBox = new THREE.Box3(new THREE.Vector3(0, l.minY - SEAM_DEPTH, 0), new THREE.Vector3(e, l.maxY, e));
    geo.boundingSphere = geo.boundingBox.getBoundingSphere(new THREE.Sphere());
    const mesh = old ? old.mesh : new THREE.Mesh(geo, this.levelMaterial());
    if (old) { old.mesh.geometry.dispose(); mesh.geometry = geo; }
    const ox = l.x0 * l.cell, oz = l.z0 * l.cell, u = mesh.material.uniforms;
    u.uOriginCol.value.set(Math.floor(ox / CS), Math.floor(oz / CS));
    u.uOriginRem.value.set(ox - Math.floor(ox / CS) * CS, oz - Math.floor(oz / CS) * CS);
    u.uMorph.value.set(l.morph[0], l.morph[1]);
    u.uCell.value = l.cell;
    mesh.position.set(ox, 0, oz);
    mesh.updateMatrix(); mesh.matrixAutoUpdate = false;
    mesh.renderOrder = LOD_RENDER_ORDER + l.level * LEVEL_ORDER_STEP; // front to back: hidden far land fails the depth test before shading
    if (!old) this.group.add(mesh);
    const vertices = l.pos.length / 3;
    this.levels[l.level] = {mesh, spec: {cell: l.cell, x0: l.x0, z0: l.z0, n: l.n}, cells: l.cells, quads: l.quads, vertices, bytes: vertices * VERTEX_BYTES + l.idx.length * INDEX_BYTES};
  }

  /** Command. Removes and frees one level's mesh. */
  dropLevel(level) {
    const lv = this.levels[level];
    if (!lv) return;
    this.group.remove(lv.mesh);
    lv.mesh.geometry.dispose(); lv.mesh.material.dispose();
    this.levels[level] = null;
  }

  /** Command. Frees every level mesh and forgets the layout (the next update asks for a full build). */
  clearMeshes() {
    for (let l = 0; l < this.levels.length; l++) this.dropLevel(l);
    this.levels = []; this.count = 0; this.requested = null; this.built = null;
    this.worker?.postMessage({type: "forget", gen: this.gen});
    this.setShown(false);
  }

  /** Command. Frees everything of the current world. */
  stop() {
    this.clearMeshes();
    this.worker?.terminate(); this.worker = null;
    this.gen++; // answers still on their way belong to the old world
    this.maskTexture?.dispose(); this.maskTexture = null; this.maskHalf = 0; this.maskData = null;
    this.shared.uLodMask.value = null;
    this.world = null;
    this.resetState();
  }

  /**
   * Query. Numbers for the debug line and tests: levels, cells, triangles, draw calls (visible levels), GPU bytes of the buffers and
   * the mask, CPU time of the last update, and the last and first full worker builds.
   */
  stats() {
    const live = this.levels.filter(Boolean), drawn = live.filter(lv => lv.mesh.visible);
    const maskBytes = this.maskTexture ? this.maskTexture.image.width * this.maskTexture.image.height : 0;
    return {
      enabled: this.enabled, shown: this.shown, distance: this.distance, reach: this.reach, layoutReach: this.stepReach ?? 0, levels: live.length, drawCalls: this.shown ? drawn.length : 0,
      cells: live.reduce((n, lv) => n + lv.cells, 0), triangles: live.reduce((n, lv) => n + lv.quads * 2, 0), drawnTriangles: drawn.reduce((n, lv) => n + lv.quads * 2, 0),
      vertices: live.reduce((n, lv) => n + lv.vertices, 0), bufferBytes: live.reduce((n, lv) => n + lv.bytes, 0), maskBytes, solidColumns: this.solid, mask: this.maskCount ?? null,
      pending: this.pending, ready: this.ready, updateMs: this.last.updateMs, build: this.last.build, fullBuild: this.last.fullBuild,
    };
  }
}
