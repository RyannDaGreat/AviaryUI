/**
 * Flags in the world: keeps the list of flag blocks in the loaded columns (a scan when a column is ready, block changes after that) and,
 * a few times a second, puts the cloth of the flags near the player into one instanced mesh (cloth.js), lit by the light at each flag.
 * The cloth moves in the vertex shader; nothing here runs per frame but the cheap refresh timer.
 */
import {splitPoint} from "../origin.js";
import * as THREE from "three";
import {blocks} from "../blocks.js";
import {hash3, seedToInt} from "../noise.js";
import {FLAG_DESIGNS, FLAG_INDEX, clothSize} from "./designs.js";
import {HOIST_TOP} from "./blocks.js";
import {atlasLayout, clothAtlas, clothGeometry, clothMaterial} from "./cloth.js";

/** Cloth is drawn for flags this many blocks from the player (about the far fog end of the normal view). */
const VIEW_RADIUS = 200;
/** Seconds between two refreshes of the instance list and its light. */
const REFRESH_PERIOD = 0.4;
/** Darkest a cloth is drawn (share of full light) and the sky light left at night, like the decor pictures (signals/). */
const MIN_LIGHT = 0.14, SKY_FLOOR = 0.15, MAX_LIGHT = 15;
/** Instances the mesh starts with (it doubles when full). */
const START_CAPACITY = 16;
/** Salt of the per-flag ripple phase. */
const PHASE_SALT = 9131;
/** Ripple phase range of a flag (radians): a full turn, so neighbouring flags flap out of step. */
const TURN = 2 * Math.PI;

/** Query (memoised once every block is defined). Design index + 1 per block id (0: not a flag). */
let flagTable = null;
const flagIds = () => flagTable ??= Uint8Array.from(blocks, d => (d?.flag ? FLAG_INDEX[d.flag] + 1 : 0));

/** Pure function. Map key of a column. @example colKey(-1, 2) // "-1,2" */
const colKey = (cx, cz) => `${cx},${cz}`;

export class Flags {
  /**
   * Command. Starts listening to the world and adds the (empty) cloth mesh to the scene.
   *
   * @param {object} g - the game (world, renderer, player)
   */
  constructor(g) {
    this.g = g;
    /** @type {Map<string, Map<string, {x: number, y: number, z: number, design: number}>>} column key -> "x,y,z" -> flag */
    this.cols = new Map();
    this.layout = atlasLayout(FLAG_DESIGNS);
    this.atlas = clothAtlas();
    this.geometry = clothGeometry();
    this.material = clothMaterial(this.atlas, g.renderer.uniforms);
    this.mesh = null;
    this.makeMesh(START_CAPACITY);
    this.timer = 0;
    g.world.on("ready", col => this.scan(col));
    g.world.on("unload", col => this.cols.delete(colKey(col.cx, col.cz)));
    g.world.on("block", (x, y, z, oldId, newId) => this.onBlock(x, y, z, oldId, newId));
  }

  /** Command. A new instanced mesh of `capacity` instances (the old one is removed). */
  makeMesh(capacity) {
    if (this.mesh) { this.g.renderer.scene.remove(this.mesh); this.mesh.dispose(); }
    const geo = this.geometry;
    geo.setAttribute("aFlag", new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4));
    geo.setAttribute("aSize", new THREE.InstancedBufferAttribute(new Float32Array(capacity * 2), 2));
    this.mesh = new THREE.InstancedMesh(geo, this.material, capacity);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false; // the shape is made in the shader; the list is already cut to the view radius
    this.g.renderer.scene.add(this.mesh);
  }

  /** Command. Records every flag block of a column that just became ready. */
  scan(col) {
    const x0 = col.cx * 16, z0 = col.cz * 16, table = flagIds(), found = new Map();
    col.forEachWhere(table, (id, lx, y, lz) => found.set(`${x0 + lx},${y},${z0 + lz}`, {x: x0 + lx, y, z: z0 + lz, design: table[id] - 1}));
    if (found.size) this.cols.set(colKey(col.cx, col.cz), found); else this.cols.delete(colKey(col.cx, col.cz));
  }

  /** Command. A block changed: a flag that appears is recorded, one that is gone is dropped. */
  onBlock(x, y, z, oldId, newId) {
    const table = flagIds();
    if (!table[oldId] && !table[newId]) return;
    const key = colKey(x >> 4, z >> 4), at = `${x},${y},${z}`;
    if (table[newId]) {
      if (!this.cols.has(key)) this.cols.set(key, new Map());
      this.cols.get(key).set(at, {x, y, z, design: table[newId] - 1});
    } else this.cols.get(key)?.delete(at);
    this.timer = 0; // show the change at once
  }

  /** Query. How many flags are known in the loaded columns. */
  get count() { let n = 0; for (const m of this.cols.values()) n += m.size; return n; }

  /**
   * Command. One game step: every REFRESH_PERIOD seconds rebuilds the instance list (flags near the player) and their light.
   * @param {number} dt - seconds
   */
  update(dt) {
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = REFRESH_PERIOD;
    this.refresh();
  }

  /** Command. Puts the flags within VIEW_RADIUS into the instances. */
  refresh() {
    const g = this.g, p = g.player.body, near = [];
    for (const m of this.cols.values()) for (const fl of m.values()) if (Math.hypot(fl.x + 0.5 - p.x, fl.z + 0.5 - p.z) <= VIEW_RADIUS) near.push(fl);
    if (near.length > this.mesh.instanceMatrix.count) {
      let cap = this.mesh.instanceMatrix.count;
      while (cap < near.length) cap *= 2;
      this.makeMesh(cap);
    }
    const anchor = splitPoint([p.x, 0, p.z]).hi; // the mesh sits here, the instances are offsets from it: float32 instance positions are coarse far out
    this.mesh.position.set(...anchor);
    const mesh = this.mesh, aFlag = this.geometry.getAttribute("aFlag"), aSize = this.geometry.getAttribute("aSize"), m = new THREE.Matrix4();
    const day = g.renderer.uniforms.uDay.value, sky = SKY_FLOOR + (1 - SKY_FLOOR) * day, seed = seedToInt(g.world.seed);
    near.forEach((fl, i) => {
      const cell = this.layout.cells[fl.design], [len, hoist] = clothSize(FLAG_DESIGNS[fl.design]);
      mesh.setMatrixAt(i, m.makeTranslation(fl.x + 0.5 - anchor[0], fl.y + HOIST_TOP, fl.z + 0.5 - anchor[2]));
      aFlag.setXYZW(i, cell.vTop, cell.uSpan, cell.vSpan, (hash3(seed ^ PHASE_SALT, fl.x, fl.y, fl.z) % 1024) / 1024 * TURN);
      aSize.setXY(i, len, hoist);
      const l = g.world.getLight(fl.x, fl.y, fl.z), v = Math.min(1, Math.max(MIN_LIGHT, Math.max(l.sky * sky, l.block) / MAX_LIGHT));
      mesh.instanceColor.setXYZ(i, v, v, v);
    });
    mesh.count = near.length;
    mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true; aFlag.needsUpdate = true; aSize.needsUpdate = true;
  }

  /** Command. Removes the mesh and frees the GPU objects. */
  dispose() {
    this.g.renderer.scene.remove(this.mesh);
    this.mesh.dispose(); this.geometry.dispose(); this.material.dispose(); this.atlas.dispose();
  }
}
