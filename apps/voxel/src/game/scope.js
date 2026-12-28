/**
 * The world scope: ONE teardown contract for everything a world puts in the renderer's scene.
 *
 * Why: a world start (Game.start) builds about 25 systems and many of them add a Group, a Mesh, Points or a sprite to the scene. Each had its own stop (or none), so a long
 * session of world hops left empty Groups, geometries and textures behind (61 scene children grew to 461 over 20 hops: agents/reports/leak295.md). The scope does not rely on
 * the systems: it records every object added to the scene while a world is open, and when the world stops it removes all of them and frees their geometries, materials
 * and textures. A system that frees its own objects earlier is fine (freeing twice is harmless in three.js); a system that forgets is covered.
 *
 * Contract for a system built for a world:
 *   - an object it adds to the scene lives until the world stops: it need not remove it (but it may);
 *   - anything else the world must undo (a listener on the window, a timer, a render target, an object URL) is registered with `own(fn)`, `listen(...)`, `interval(...)`;
 *   - a system that survives across worlds (built in the Game constructor) keeps its own scene objects out of the scope by adding them before the first world starts,
 *     or by calling `keepAcrossWorlds(object)` before it adds them to the scene when it adds them lazily while a world runs (the volumetric clouds, made on first use).
 * Freed GPU memory comes back on its own when an object is used again (three.js uploads a disposed geometry or texture again on the next draw), so sweeping a shared
 * object costs one upload, never a broken picture.
 */
import * as THREE from "three";

/**
 * Pure function. Every texture a material holds: its own slots (map, normalMap, ...) and the textures in its shader uniforms (also in uniform arrays).
 *
 * @param {THREE.Material} material
 * @returns {THREE.Texture[]}
 * @example texturesOfMaterial(new THREE.MeshBasicMaterial({map: tex})) // [tex]
 * @example texturesOfMaterial(new THREE.ShaderMaterial({uniforms: {a: {value: [t1, t2]}, b: {value: 3}}})) // [t1, t2]
 */
export function texturesOfMaterial(material) {
  const out = [];
  const visit = v => { if (v?.isTexture) out.push(v); else if (Array.isArray(v)) v.forEach(visit); };
  for (const v of Object.values(material)) visit(v);
  for (const u of Object.values(material.uniforms ?? {})) visit(u?.value);
  return out;
}

/**
 * Pure function. Every texture reachable from the materials of an object tree (the object and all its descendants).
 *
 * @param {THREE.Object3D} root
 * @param {Set<THREE.Texture>} [into]
 * @returns {Set<THREE.Texture>}
 */
export function texturesOfTree(root, into = new Set()) {
  root.traverse(o => { for (const m of [o.material].flat()) if (m) for (const t of texturesOfMaterial(m)) into.add(t); });
  return into;
}

/**
 * Command. Frees the GPU side of an object tree: geometries, materials, instance buffers and every texture that is not in `keep`. Does not detach the tree. Counts what it freed.
 *
 * @param {THREE.Object3D} root
 * @param {Set<THREE.Texture>} keep - textures that other objects still use (freed only when they are not)
 * @param {{geometries: number, materials: number, textures: number}} count - incremented
 */
export function disposeTree(root, keep, count) {
  const freed = new Set();
  root.traverse(o => {
    if (o.geometry && !freed.has(o.geometry)) { freed.add(o.geometry); o.geometry.dispose(); count.geometries++; }
    if (o.isInstancedMesh || o.isBatchedMesh) o.dispose(); // the instance buffers (frees nothing the geometry owns)
    for (const m of [o.material].flat()) {
      if (!m || freed.has(m)) continue;
      freed.add(m);
      for (const t of texturesOfMaterial(m)) if (!keep.has(t) && !freed.has(t)) { freed.add(t); t.dispose(); count.textures++; }
      m.dispose(); count.materials++;
    }
  });
}

/**
 * Command. Marks an object as outliving the world that is running when it is added (a system built once, with its scene object made lazily). Call it before `scene.add`.
 * @param {THREE.Object3D} object
 * @returns {THREE.Object3D} the same object
 */
export function keepAcrossWorlds(object) { object.userData.keepAcrossWorlds = true; return object; }

export class WorldScope {
  /**
   * @param {THREE.Scene} scene - the scene whose children are tracked
   * @param {object} hooks
   * @param {() => Iterable<THREE.Texture>} hooks.keep - textures that outlive every world (the tile arrays, the hand's, the sky's): never freed by a sweep
   * @param {(object: THREE.Object3D) => void} hooks.forget - drops the renderer's own references to a swept object (its sorting lists)
   */
  constructor(scene, {keep, forget}) {
    this.scene = scene; this.keep = keep; this.forget = forget;
    this.open = false;
    this.added = new Set();   // every object added to the scene while open (kept after a system removed it: its GPU memory is still to free)
    this.disposers = [];
    this.lastSweep = {objects: 0, geometries: 0, materials: 0, textures: 0, disposers: 0};
    this.onAdded = e => { if (this.open && !e.child.userData.keepAcrossWorlds) this.added.add(e.child); };
    scene.addEventListener("childadded", this.onAdded);
  }

  /** Command. Opens the scope for a new world: from now on every object added to the scene belongs to it. Ends a scope left open first. */
  begin() { if (this.open) this.end(); this.open = true; }

  /** Command. Registers something to undo when the world stops (runs last in, first out). @param {() => void} dispose */
  own(dispose) { this.disposers.push(dispose); }

  /** Command. addEventListener that the world takes back when it stops. */
  listen(target, type, fn, options) { target.addEventListener(type, fn, options); this.own(() => target.removeEventListener(type, fn, options)); }

  /** Command. setInterval that the world clears when it stops. @returns {number} the timer id */
  interval(fn, ms) { const id = setInterval(fn, ms); this.own(() => clearInterval(id)); return id; }

  /** Command. setTimeout that the world cancels when it stops. @returns {number} the timer id */
  timeout(fn, ms) { const id = setTimeout(fn, ms); this.own(() => clearTimeout(id)); return id; }

  /** Command. Stops the world's part of the scene: runs the registered disposers, then removes every tracked object and frees its GPU memory. Fills `lastSweep`. */
  end() {
    if (!this.open) return;
    this.open = false;
    const count = {objects: 0, geometries: 0, materials: 0, textures: 0, disposers: this.disposers.length};
    try { while (this.disposers.length) this.disposers.pop()(); }
    finally { this.sweep(count); }
  }

  /** Command. Removes and frees the tracked objects (all of them, also those a system already took out of the scene). */
  sweep(count) {
    const gone = [...this.added];
    this.added.clear();
    const goneSet = new Set(gone);
    const keep = new Set(this.keep());
    for (const o of this.scene.children) if (!goneSet.has(o)) texturesOfTree(o, keep); // what the surviving objects use stays
    for (const o of gone) {
      if (o.parent === this.scene) this.scene.remove(o);
      disposeTree(o, keep, count);
      o.traverse(this.forget);
      count.objects++;
    }
    this.lastSweep = count;
  }
}
