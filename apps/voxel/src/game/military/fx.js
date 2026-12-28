/**
 * Visual effects of the guns: tracers (a short bright streak that flies from the muzzle to the hit), bullet-hole decals, the muzzle flash in the
 * hand and flare lights. Everything is square: tracers are thin square bars, decals and flashes are squares, the flash is a plus of squares.
 */
import * as THREE from "three";
import {Impacts} from "./impacts.js";

/** Tracer: length of the streak (blocks), its square cross-section, and its speed (blocks per second). */
const TRACER_LENGTH = 2.2, TRACER_THICK = 0.035, TRACER_SPEED = 320;
/** Decals live in one instanced mesh, so it has a fixed number of slots (a GPU buffer size); the oldest decal is replaced when all are used. */
const DECAL_SLOTS = 256;
/** A bullet hole lasts this long, the last part of it shrinking away (seconds). */
const DECAL_LIFE = 120, DECAL_FADE = 8;
/** Decal square size (blocks), the random share it varies by, and how far it sits off the surface (so it does not z-fight). */
const DECAL_SIZE = 0.22, DECAL_VARY = 0.3, DECAL_LIFT = 0.012;
/** The hole's pixel picture: its side (pixels), the rings (distance from the centre in pixels) of the dark hole, the scorched crater and the chip specks, and the opacity (0..255) of each. */
const HOLE_SIDE = 8, HOLE_RINGS = [1.3, 2.3, 3.4], HOLE_ALPHA = [255, 190, 110], HOLE_GREY = [22, 70, 120];
/** Share of the chip ring's pixels that are specks (a hash picks which), so every hole has the same ragged edge but no two edges are one grid. */
const SPECK_SHARE = 0.55;
/** Muzzle flash: seconds it shows, and the flash colour (warm white core, orange arms). */
const FLASH_TIME = 0.06, FLASH_CORE = 0xfff2c0, FLASH_ARMS = 0xffa030;

/**
 * Pure function. The matrix of a square decal lying on a surface: centred on `at`, pushed off along the normal, scaled by `scale`.
 *
 * @param {number[]} at - hit point [x, y, z]
 * @param {number[]} normal - unit surface normal [x, y, z]
 * @param {number} scale - 0..1 shrink factor
 * @param {THREE.Matrix4} out - receives the matrix
 * @param {number} [roll] - turn about the normal (radians)
 * @returns {THREE.Matrix4} out
 *
 * @example decalMatrix([1, 2, 3], [0, 1, 0], 1, new THREE.Matrix4()).elements[13] // 2.012
 */
export function decalMatrix(at, normal, scale, out, roll = 0) {
  const n = new THREE.Vector3(...normal), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), roll));
  return out.compose(new THREE.Vector3(at[0] + normal[0] * DECAL_LIFT, at[1] + normal[1] * DECAL_LIFT, at[2] + normal[2] * DECAL_LIFT), q, new THREE.Vector3(scale, scale, scale));
}

/**
 * Query (reads no state, builds a texture). The picture of a bullet hole: a dark centre, a paler scorched ring and a ragged edge of specks, on a transparent ground; nearest filtering so it
 * stays a few square pixels like the blocks.
 * @returns {THREE.DataTexture}
 */
function holeTexture() {
  const px = new Uint8Array(HOLE_SIDE * HOLE_SIDE * 4), mid = (HOLE_SIDE - 1) / 2;
  for (let y = 0; y < HOLE_SIDE; y++) for (let x = 0; x < HOLE_SIDE; x++) {
    const d = Math.hypot(x - mid, y - mid), ring = HOLE_RINGS.findIndex(r => d < r), speck = ((x * 7 + y * 13) % 10) / 10 < SPECK_SHARE;
    const i = (y * HOLE_SIDE + x) * 4, show = ring >= 0 && (ring < HOLE_RINGS.length - 1 || speck);
    px[i] = px[i + 1] = px[i + 2] = show ? HOLE_GREY[ring] : 0; px[i + 3] = show ? HOLE_ALPHA[ring] : 0;
  }
  const tex = new THREE.DataTexture(px, HOLE_SIDE, HOLE_SIDE, THREE.RGBAFormat);
  tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.needsUpdate = true;
  return tex;
}

export class GunFx {
  /** @param {object} game - needs `renderer.scene` */
  constructor(game) {
    this.game = game;
    this.group = new THREE.Group();
    game.renderer.scene.add(this.group);
    this.tracers = []; this.free = [];
    this.tracerGeo = new THREE.BoxGeometry(TRACER_THICK, TRACER_THICK, TRACER_LENGTH);
    this.decalAt = []; this.decalNext = 0;
    this.decals = new THREE.InstancedMesh(new THREE.PlaneGeometry(DECAL_SIZE, DECAL_SIZE), new THREE.MeshBasicMaterial({map: holeTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2}), DECAL_SLOTS);
    this.decals.frustumCulled = false; this.decals.count = 0;
    this.decals.setColorAt(0, new THREE.Color(1, 1, 1)); // makes the per-hole tint buffer now, so the first hole does not
    this.group.add(this.decals);
    this.decalTint = new THREE.Color();
    this.impacts = new Impacts(game, this);
    this.flash = null; this.flashLeft = 0;
  }


  /**
   * Command. One tracer streak from `from` to `to`, `rgb` 0..1.
   * @param {number[]} from @param {number[]} to @param {number[]} rgb
   */
  tracer(from, to, rgb) {
    const mesh = this.free.pop() ?? new THREE.Mesh(this.tracerGeo, new THREE.MeshBasicMaterial({color: 0xffffff, transparent: true, opacity: 0.9}));
    mesh.material.color.setRGB(rgb[0], rgb[1], rgb[2]);
    const len = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
    mesh.position.set(...from); mesh.lookAt(...to); mesh.visible = true;
    this.group.add(mesh);
    this.tracers.push({mesh, from, to, len, t: 0, dur: Math.max(0.02, len / TRACER_SPEED)});
  }

  /**
   * Command. A bullet hole on a surface, tinted by the surface (a pale hole on metal, a brown one in dirt), turned and sized a little at random.
   * @param {number[]} at @param {number[]} normal @param {number[]} [tint] - rgb 0..1
   */
  decal(at, normal, tint = [1, 1, 1]) {
    const slot = this.decalNext, roll = Math.random() * Math.PI * 2, size = 1 + (Math.random() * 2 - 1) * DECAL_VARY;
    this.decalNext = (slot + 1) % DECAL_SLOTS;
    this.decalAt[slot] = {at: [...at], normal: [...normal], age: 0, roll, size};
    this.decals.count = Math.max(this.decals.count, slot + 1);
    this.decals.setMatrixAt(slot, decalMatrix(at, normal, size, this.scratch ??= new THREE.Matrix4(), roll));
    this.decals.setColorAt(slot, this.decalTint.setRGB(...tint));
    this.decals.instanceMatrix.needsUpdate = true; this.decals.instanceColor.needsUpdate = true;
  }

  /**
   * Command. Shows the muzzle flash: a plus of squares at the muzzle, facing the view. `size` is the gun's `flash` (blocks).
   * @param {THREE.Object3D} handGroup - hand.group (camera space, so the squares face the view), or a world group with `facing`
   * @param {number[]} muzzle - muzzle position in that space
   * @param {number} size
   * @param {THREE.Quaternion} [facing] - the camera's turn, for a flash in the world (a gun seen in third person)
   */
  muzzleFlash(handGroup, muzzle, size, facing = null) {
    if (!this.flash) {
      this.flash = new THREE.Group();
      const core = new THREE.MeshBasicMaterial({color: FLASH_CORE, depthTest: false, transparent: true}), arms = new THREE.MeshBasicMaterial({color: FLASH_ARMS, depthTest: false, transparent: true});
      const bar = (w, h, m) => { const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); mesh.renderOrder = 10; this.flash.add(mesh); };
      bar(1, 0.3, arms); bar(0.3, 1, arms); bar(0.45, 0.45, core);
    }
    if (this.flash.parent !== handGroup) handGroup.add(this.flash);
    this.flash.position.set(...muzzle); this.flash.scale.setScalar(size * 2);
    if (facing) this.flash.quaternion.copy(facing); else this.flash.rotation.set(0, 0, 0);
    this.flash.rotateZ(Math.floor(Math.random() * 2) * Math.PI / 4);
    this.flash.visible = true; this.flashLeft = FLASH_TIME;
  }

  /** Command. Moves tracers, ages decals and the flash. */
  update(dt) {
    for (const t of [...this.tracers]) {
      t.t += dt;
      const u = Math.min(1, t.t / t.dur), head = u * t.len, tail = Math.max(0, head - TRACER_LENGTH), mid = (head + tail) / 2, k = t.len ? 1 / t.len : 0;
      t.mesh.position.set(t.from[0] + (t.to[0] - t.from[0]) * mid * k, t.from[1] + (t.to[1] - t.from[1]) * mid * k, t.from[2] + (t.to[2] - t.from[2]) * mid * k);
      t.mesh.scale.z = Math.max(0.01, (head - tail) / TRACER_LENGTH);
      if (u >= 1) { this.group.remove(t.mesh); this.free.push(t.mesh); this.tracers.splice(this.tracers.indexOf(t), 1); }
    }
    const m = this.scratch ??= new THREE.Matrix4();
    let fading = false;
    for (let i = 0; i < this.decals.count; i++) {
      const d = this.decalAt[i];
      if (!d) continue;
      d.age += dt;
      if (d.age < DECAL_LIFE - DECAL_FADE) continue; // nothing to redo until the hole starts to shrink
      this.decals.setMatrixAt(i, decalMatrix(d.at, d.normal, d.size * (d.age > DECAL_LIFE ? 0 : (DECAL_LIFE - d.age) / DECAL_FADE), m, d.roll));
      fading = true;
    }
    if (fading) this.decals.instanceMatrix.needsUpdate = true;
    this.impacts.update();
    if (this.flash && this.flashLeft > 0) { this.flashLeft -= dt; if (this.flashLeft <= 0) this.flash.visible = false; }
  }

  /** Command. Clears everything (leaving a world). */
  clear() {
    for (const t of this.tracers) { this.group.remove(t.mesh); this.free.push(t.mesh); }
    this.tracers = []; this.decalAt = []; this.decals.count = 0; this.decalNext = 0;
    if (this.flash) this.flash.visible = false;
  }
}
