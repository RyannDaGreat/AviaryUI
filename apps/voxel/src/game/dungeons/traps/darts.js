/**
 * Dart walls (agents/plans/dungeons.md section 4): when triggered, a wall clicks (the tell), waits DART_TELL seconds, then shoots a dart out
 * of its face along its facing. A dart flies straight at DART_SPEED, hurts the player it meets and sticks where it hits a wall, staying
 * DART_STICK seconds. A wall re-arms DART_REARM seconds after it fires. Darts are one instanced mesh (a dark shaft with a pale tail).
 */
import * as THREE from "three";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {FACINGS} from "../geometry.js";
import {solidAt} from "./table.js";
import {DART_TELL, DART_SPEED, DART_DAMAGE, DART_REARM, DART_STICK} from "../constants.js";
import {isTargetable} from "../../targeting.js";

/** Most darts drawn at once. Technical reason: the instanced mesh is allocated once with this many slots; more darts than this are not drawn
 * (they still fly and hurt). */
const MAX_DRAWN = 256;
/** Dart size (blocks): length and thickness (two texels of a block, so a dart in flight or stuck in a wall reads across a room), and how far
 * a fired dart flies before it drops out of the air (past any room). */
const DART_LEN = 0.5, DART_THICK = 0.12, DART_RANGE = 40;
/** The pale tail: its share of the length and its width over the shaft's. */
const TAIL_SHARE = 0.3, TAIL_WIDE = 1.6;
/** Dart colours (dark shaft, bone-pale tail) and the dust puff where one sticks. */
const SHAFT_COLOR = [0.23, 0.16, 0.11], TAIL_COLOR = [0.93, 0.88, 0.76], HIT_DUST = [[0.6, 0.55, 0.45], 4, 0.8, 0.05, 0.4, 0.2];

/**
 * Pure function. A dart's geometry along +z (the tip end): a dark shaft and a wider pale tail at the back, coloured per vertex.
 *
 * @returns {THREE.BufferGeometry}
 * @example dartGeometry().boundingBox // after computeBoundingBox: z from -DART_LEN/2 to DART_LEN/2
 */
function dartGeometry() {
  const tailLen = DART_LEN * TAIL_SHARE, shaftLen = DART_LEN - tailLen, tail = DART_THICK * TAIL_WIDE;
  const part = (w, len, z, rgb) => {
    const g = new THREE.BoxGeometry(w, w, len).translate(0, 0, z), n = g.attributes.position.count;
    g.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({length: n}, () => rgb).flat(), 3));
    return g;
  };
  return mergeGeometries([part(DART_THICK, shaftLen, DART_LEN / 2 - shaftLen / 2, SHAFT_COLOR), part(tail, tailLen, -DART_LEN / 2 + tailLen / 2, TAIL_COLOR)]);
}

export class Darts {
  /** @param {object} game */
  constructor(game) {
    this.g = game;
    this.pending = []; // {x, y, z, facing, t}
    this.flying = []; // {p: [x, y, z], d: [dx, dz], travelled, stuck: seconds left or null}
    this.armed = new Map(); // wall key -> seconds until it may fire again
    this.mesh = new THREE.InstancedMesh(dartGeometry(), new THREE.MeshBasicMaterial({vertexColors: true}), MAX_DRAWN);
    this.mesh.count = 0; this.mesh.frustumCulled = false;
    game.renderer.scene.add(this.mesh);
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.v = new THREE.Vector3(); this.s = new THREE.Vector3(1, 1, 1); this.up = new THREE.Vector3(0, 1, 0);
  }

  /** Query. Whether anything is in the air or waiting. */
  get busy() { return this.pending.length + this.flying.length + this.armed.size > 0; }

  /** Command. A dart wall at a cell is triggered: it clicks and fires after the tell, unless it fired a moment ago. */
  fire(x, y, z, facing) {
    const k = `${x},${y},${z}`;
    if (this.armed.has(k)) return;
    this.armed.set(k, DART_REARM);
    this.pending.push({x, y, z, facing, t: DART_TELL});
    this.g.sound("dg_dart_click", x + 0.5, y + 0.5, z + 0.5);
  }

  /** Command. One frame: tells run out into darts, darts fly, hit, stick and fade, walls re-arm; the mesh follows. */
  update(dt) {
    const g = this.g;
    for (const [k, t] of this.armed) { if (t - dt <= 0) this.armed.delete(k); else this.armed.set(k, t - dt); }
    this.pending = this.pending.filter(p => {
      if ((p.t -= dt) > 0) return true;
      const [dx, dz] = FACINGS[p.facing];
      this.flying.push({p: [p.x + 0.5 + dx * 0.55, p.y + 0.5, p.z + 0.5 + dz * 0.55], d: [dx, dz], travelled: 0, stuck: null});
      g.sound("dg_dart_fly", p.x + 0.5, p.y + 0.5, p.z + 0.5);
      return false;
    });
    const b = g.player.body;
    this.flying = this.flying.filter(f => {
      if (f.stuck !== null) return (f.stuck -= dt) > 0;
      const step = DART_SPEED * dt, n = Math.max(1, Math.ceil(step / 0.25));
      for (let i = 0; i < n; i++) {
        f.p[0] += f.d[0] * step / n; f.p[2] += f.d[1] * step / n; f.travelled += step / n;
        if (isTargetable(g.player) && Math.abs(f.p[0] - b.x) < b.w / 2 + DART_THICK && Math.abs(f.p[2] - b.z) < b.w / 2 + DART_THICK && f.p[1] > b.y && f.p[1] < b.y + b.h) {
          g.hurtPlayer(DART_DAMAGE, f.p[0] - f.d[0], f.p[2] - f.d[1], 1, "dg_dart");
          g.sound("dg_dart_hit", ...f.p);
          return false;
        }
        if (solidAt(g.world, Math.floor(f.p[0] + f.d[0] * DART_LEN / 2), Math.floor(f.p[1]), Math.floor(f.p[2] + f.d[1] * DART_LEN / 2))) {
          f.stuck = DART_STICK;
          g.particles.burst([...f.p], ...HIT_DUST);
          g.sound("dg_dart_hit", ...f.p, {volume: 0.5});
          return true;
        }
      }
      return f.travelled < DART_RANGE;
    });
    this.draw();
  }

  /** Command. Writes the darts into the instanced mesh. */
  draw() {
    const n = Math.min(MAX_DRAWN, this.flying.length);
    for (let i = 0; i < n; i++) {
      const f = this.flying[i];
      this.q.setFromAxisAngle(this.up, Math.atan2(f.d[0], f.d[1]));
      this.m.compose(this.v.set(...f.p), this.q, this.s);
      this.mesh.setMatrixAt(i, this.m);
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  /** Command. Removes every dart and the mesh. */
  dispose() {
    this.g.renderer.scene.remove(this.mesh);
    this.mesh.geometry.dispose(); this.mesh.material.dispose();
  }
}
