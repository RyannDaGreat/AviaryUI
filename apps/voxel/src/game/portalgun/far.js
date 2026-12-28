/**
 * The far side of a portal that opens on another world (owner msg 161: shoot the Moon, walk through to it; and from there, home again).
 * That world's land round the far portal is streamed into a second World (one worker, short view distance) whose meshes live in a hidden
 * group of the main scene, as the live panel of a linking book does (ages/preview.js). PortalViews (shaders/portal.js) draws it through
 * the near portal: for that one pass everything else in the scene is hidden and that world's sky, fog and light are set, then put back.
 *
 * A far link is plain data, saved with the portal pair: {world, P, hit}. `world` is an Age id or "home", `P` the portal frame in that
 * world's coordinates, `hit` the body point the shot met ({body, face, u, v, name}, space/index.js raycastBodies), or null for a link
 * back to where the player came from (that world's stashed snapshot already has the chart P was measured in).
 */
import * as THREE from "three";
import {World} from "../world.js";
import {ageById} from "../ages/catalog.js";
import {ageSky} from "../ages/sky.js";
import {skyState} from "../render.js";
import {eraOf} from "../world/era.js";

/**
 * Columns of view distance of the far world. A portal shows the land near its far side; each column more is one more column the far
 * world's single worker generates and one more mesh drawn in the portal pass.
 */
const FAR_VIEW = 3;
/** A shadow matrix this far away puts every lookup outside the shadow map: the far side is lit without this world's shadows. */
const FAR_AWAY = 1e7;
/** Hour of a far world that has no saved hour of its own. */
const DEFAULT_HOUR = 0.3;

/**
 * Pure function. A copy of a uniform value that `restoreUniforms` can put back: numbers and booleans as they are, vectors, colours and
 * matrices cloned, arrays element by element; null for anything else (textures: the far pass does not change them).
 * @example uniformCopy(3) // 3
 * @example uniformCopy(new THREE.Vector3(1, 2, 3)).toArray() // [1, 2, 3] (a new vector)
 */
export function uniformCopy(v) {
  if (typeof v === "number" || typeof v === "boolean") return v;
  if (v?.isVector2 || v?.isVector3 || v?.isVector4 || v?.isColor || v?.isMatrix3 || v?.isMatrix4) return v.clone();
  if (Array.isArray(v)) return v.map(uniformCopy);
  return null;
}

/** Command. Puts saved uniform values back (see uniformCopy). Mutates the uniforms' values in place. */
function restoreUniforms(saved) {
  for (const [u, v] of saved) {
    if (v === null) continue;
    if (Array.isArray(v)) v.forEach((x, i) => { if (typeof x === "object" && x !== null) u.value[i].copy(x); else if (x !== null) u.value[i] = x; });
    else if (typeof v === "object") u.value.copy(v);
    else u.value = v;
  }
}

export class FarSide {
  /**
   * @param {object} game - the Game
   * @param {{world: string, P: object, hit: object|null}} link - the far link (file header)
   * @param {{seed: string, extras?: object[], edits?: Map, time?: number}} spec - the far world: seed, its extras (a cube world's chart) and edits
   */
  constructor(game, link, spec) {
    const r = game.renderer;
    this.g = game; this.link = link; this.P = link.P;
    this.group = new THREE.Group(); this.group.visible = false;
    r.scene.add(this.group);
    this.proxy = Object.create(r);
    this.proxy.chunkGroup = this.group; this.proxy.blendMeshes = new Set(); this.proxy.shadows = {markDirty() {}};
    this.world = new World({seed: spec.seed, era: eraOf(spec), extras: spec.extras ?? [], edits: spec.edits ?? new Map(), workers: 1});
    this.world.viewDistance = FAR_VIEW;
    this.world.on("mesh", (col, res) => this.proxy.setColumnMeshes(col, res));
    this.world.on("unload", col => this.proxy.removeColumn(col));
    const home = link.world === "home";
    this.look = home ? null : ageById(link.world)?.look ?? null;
    this.timeOfDay = home ? spec.time ?? DEFAULT_HOUR : this.look?.time ?? DEFAULT_HOUR;
  }

  /** Query. Whether the far land has meshes to show yet (until then the near portal shows its rings). */
  get ready() { return this.group.children.length > 0; }

  /** Command. Streams the far land round the far portal (call each frame). */
  update() { this.world.update(this.P.c[0], this.P.c[1], this.P.c[2]); }

  /**
   * Command. Draws the far world from camera `v` into the current render target: only the far land and the sky are shown, with the far
   * world's sky, fog and light; every uniform, the sky's place and the scene's visibility are put back afterwards.
   * @param {THREE.Camera} v - the virtual camera, placed in the far world's coordinates
   */
  draw(v) {
    const r = this.g.renderer, u = r.uniforms, gl = r.gl;
    const saved = [r.uniforms, r.skyMaterial.uniforms].flatMap(us => Object.values(us).map(x => [x, uniformCopy(x.value)]));
    const fog = r.scene.fog, fogKeep = [fog.color.clone(), fog.near, fog.far], skyAt = r.sky.position.clone();
    u.uShadowMat0.value.makeTranslation(FAR_AWAY, 0, 0); u.uShadowMat1.value.makeTranslation(FAR_AWAY, 0, 0);
    const sky = this.look ? ageSky(this.look, this.timeOfDay) : skyState(this.timeOfDay);
    r.updateUniforms({timeOfDay: this.timeOfDay, brightness: this.g.settings.brightness, minLight: this.g.settings.minLight, underwater: false, underLava: false, mist: this.look?.mist, fogScale: this.look?.fog ?? 1}, sky);
    r.sky.position.setFromMatrixPosition(v.matrixWorld);
    const shown = r.scene.children.map(c => c.visible);
    for (const c of r.scene.children) c.visible = c === r.sky || c === this.group;
    gl.render(r.scene, v);
    r.scene.children.forEach((c, i) => { c.visible = shown[i]; });
    this.group.visible = false;
    r.sky.position.copy(skyAt);
    fog.color.copy(fogKeep[0]); fog.near = fogKeep[1]; fog.far = fogKeep[2];
    restoreUniforms(saved);
  }

  /** Command. Frees the far world, its meshes and its worker. */
  dispose() {
    for (const col of this.world.columns.values()) this.proxy.removeColumn(col);
    this.world.dispose();
    this.g.renderer.scene.remove(this.group);
  }
}
