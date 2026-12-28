/**
 * The lantern release of the festival nights, drawn (the schedule is lanternplan.js). Every lantern of every release near the player is one instance of two
 * instanced meshes (a paper box and a soft additive glow box round it), written each frame from the plan's formula: nothing is allocated per frame and nothing
 * is simulated. Lanterns floating on water also light it: they are handed to the world as coloured lamps (finds/bulblights.js, the same lights the fairy
 * light strings use), refreshed every LAMP_REFRESH seconds because a lamp that moves re-meshes the sections round it.
 */
import * as THREE from "three";
import {SEA} from "../../constants.js";
import {LIQUID_TOP} from "../../waterline.js";
import {festivalNight} from "./show.js";
import {waterSpot, lanternPlan, lanternsEnd, lanternAt} from "./lanternplan.js";
import {newBulbSet, setBulbLights} from "../bulblights.js";

/** Releases within this many blocks of the player are drawn (the lanterns are small: farther away they are specks). */
const DRAW_RANGE = 220;
/**
 * Instances in the two buffers. A GPU buffer has a fixed size: a release is 24 to 36 lanterns, so this holds about fifty releases at once, far more than
 * ever come in range together; a lantern beyond it is not drawn.
 */
export const CAPACITY = 2048;
/** Size of the paper box (blocks: width, height), the glow box round it (a multiple of the paper), and the glow's opacity at full glow. */
const PAPER_WIDTH = 0.46, PAPER_HEIGHT = 0.6, HALO_SCALE = 2.6, HALO_OPACITY = 0.2;
/** Paper brightness at full glow (linear light: above 1, so the tone mapper keeps the colour and the bloom takes it) and the dark of the caps (share). */
const PAPER_GAIN = 2.2, CAP_SHADE = 0.35;
/** Seconds between refreshes of the lamps of floating lanterns, how far from the player they are given (blocks), and the bulb colour (the paper's, at this share). */
const LAMP_REFRESH = 12, LAMP_RANGE = 80, LAMP_SHARE = 0.9;

/** Pure function. The vertex colours of a box: the top and bottom caps dark, the sides full. @example capShade(0.35).length // 72 (24 vertices of 3) */
export function capShade(shade) {
  const out = [];
  for (let face = 0; face < 6; face++) for (let v = 0; v < 4; v++) out.push(...Array(3).fill(face === 2 || face === 3 ? shade : 1)); // BoxGeometry faces: +x -x +y -y +z -z
  return out;
}

export class LanternFest {
  /** @param {object} game - the Game (renderer, world, particles) */
  constructor(game) {
    this.g = game;
    this.mesh = null; this.halo = null;
    /** @type {Map<string, {plan: object, centre: number[], base: number}>} the releases seen, by town and day */
    this.releases = new Map();
    /** @type {Map<string, number[]|null>} the water spot of each town (null: no water in reach) */
    this.spots = new Map();
    this.lampId = newBulbSet(); this.lampAt = -Infinity;
    this.scratch = {m: new THREE.Matrix4(), q: new THREE.Quaternion(), p: new THREE.Vector3(), s: new THREE.Vector3(), c: new THREE.Color(), out: [0, 0, 0, 0, 0]};
  }

  /** Command. Builds the two instanced meshes in the scene. */
  start() {
    this.stop();
    const paper = new THREE.BoxGeometry(PAPER_WIDTH, PAPER_HEIGHT, PAPER_WIDTH);
    paper.setAttribute("color", new THREE.Float32BufferAttribute(capShade(CAP_SHADE), 3));
    const halo = new THREE.BoxGeometry(PAPER_WIDTH, PAPER_HEIGHT, PAPER_WIDTH);
    this.mesh = this.instanced(paper, new THREE.MeshBasicMaterial({vertexColors: true}));
    this.halo = this.instanced(halo, new THREE.MeshBasicMaterial({transparent: true, opacity: HALO_OPACITY, depthWrite: false, blending: THREE.AdditiveBlending}));
    this.g.renderer.scene.add(this.mesh, this.halo);
  }

  /** Command. One instanced mesh with its own colour buffer, drawing no instance until the first frame. */
  instanced(geometry, material) {
    const mesh = new THREE.InstancedMesh(geometry, material, CAPACITY);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY * 3), 3);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0; mesh.frustumCulled = false; // the instances move: the bounding sphere of the box at the origin would cull them all
    return mesh;
  }

  /** Command. Removes the meshes and the lamps. */
  stop() {
    for (const m of [this.mesh, this.halo]) if (m) { this.g.renderer.scene.remove(m); m.geometry.dispose(); m.material.dispose(); m.dispose(); }
    this.mesh = this.halo = null;
    this.releases.clear(); this.spots.clear();
    setBulbLights(this.lampId, null);
  }

  /** Query. The release of a town on a day, made when first needed (the water search runs once per town). */
  releaseOf(poi, day, seed, daySeconds) {
    const key = `${poi.key}:${day}`;
    if (!this.releases.has(key)) {
      if (!this.spots.has(poi.key)) this.spots.set(poi.key, waterSpot((x, z) => this.g.world.terrain.profile(x, z).h, SEA, poi.x, poi.z));
      const spot = this.spots.get(poi.key), plan = festivalNight(day) ? lanternPlan(seed, poi.x, poi.z, day, !!spot, daySeconds) : null;
      this.releases.set(key, plan && {plan, end: day * daySeconds + lanternsEnd(plan), begin: day * daySeconds + plan.start, centre: spot ? [spot[0] + 0.5, spot[1] + 0.5] : [poi.x + 0.5, poi.z + 0.5], base: spot ? SEA + LIQUID_TOP : poi.y});
    }
    return this.releases.get(key);
  }

  /**
   * Command. Per frame: finds the releases that are on near the player and writes their lanterns into the instance buffers.
   *
   * @param {number} clock - world clock, seconds @param {number} day @param {number} daySeconds
   * @param {number[]} eye - camera [x, y, z]
   * @param {Iterable<{type: string, x: number, y: number, z: number, key: string}>} pois - towns, hamlets and cities hold releases
   */
  update(clock, day, daySeconds, eye, pois) {
    const g = this.g, seed = g.world.terrain.seed, visible = g.particles.points.visible;
    this.mesh.visible = this.halo.visible = visible;
    if (!visible) return;
    let n = 0, lamps = null;
    const wantLamps = clock - this.lampAt > LAMP_REFRESH || clock < this.lampAt;
    if (wantLamps) { lamps = []; this.lampAt = clock; }
    for (const poi of pois) {
      if (poi.type !== "town" && poi.type !== "hamlet" && poi.type !== "city") continue;
      if (Math.hypot(poi.x - eye[0], poi.z - eye[2]) > DRAW_RANGE || !festivalNight(day)) continue;
      const rel = this.releaseOf(poi, day, seed, daySeconds);
      if (!rel || clock < rel.begin || clock > rel.end) continue;
      n = this.drawRelease(rel, clock - rel.begin, n, wantLamps ? lamps : null, eye);
    }
    for (const m of [this.mesh, this.halo]) { m.count = n; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
    if (wantLamps) setBulbLights(this.lampId, lamps.length ? lamps : null);
  }

  /** Command. Writes the lanterns of one release that are there at `age` seconds into instances from n; returns the next free instance. Adds floating ones near the eye to `lamps`. */
  drawRelease(rel, age, n, lamps, eye) {
    const {m, q, p, s, c, out} = this.scratch, {plan, centre, base} = rel;
    for (let i = 0; i < plan.lanterns.length && n < CAPACITY; i++) {
      if (!lanternAt(plan, i, age, out)) continue;
      const colour = plan.lanterns[i].colour, glow = out[3];
      p.set(centre[0] + out[0], base + out[1] + PAPER_HEIGHT / 2, centre[1] + out[2]);
      this.mesh.setMatrixAt(n, m.compose(p, q, s.set(1, 1, 1)));
      this.halo.setMatrixAt(n, m.compose(p, q, s.setScalar(HALO_SCALE * glow)));
      this.mesh.setColorAt(n, c.setRGB(colour[0] * PAPER_GAIN * glow, colour[1] * PAPER_GAIN * glow, colour[2] * PAPER_GAIN * glow));
      this.halo.setColorAt(n, c.setRGB(colour[0] * glow, colour[1] * glow, colour[2] * glow));
      if (lamps && out[4] === 1 && Math.hypot(p.x - eye[0], p.z - eye[2]) < LAMP_RANGE) lamps.push([p.x, Math.floor(base) + 1, p.z, colour[0] * LAMP_SHARE, colour[1] * LAMP_SHARE, colour[2] * LAMP_SHARE]);
      n++;
    }
    return n;
  }
}
