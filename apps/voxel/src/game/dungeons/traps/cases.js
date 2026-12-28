/**
 * Relic cases (agents/plans/dungeons.md section 5): use a relic on a Relic Case and it goes on show, turning slowly inside the glass; use the
 * case with an empty hand to take it back. What each case holds is a saved flag (vignettes flags `dgcase:x,y,z:relicKey`), so a museum
 * survives saving without a new save field. Placing one says how many of the 24 relics are on display in the world.
 * Cases register from the column scans like blade pivots; a relic's picture exists only while the player is within SHOW_RANGE.
 */
import * as THREE from "three";
import {blocks} from "../../blocks.js";
import {items, ITEM} from "../../items.js";
import {iconPixels} from "../../icons.js";
import {RELICS} from "../kinds.js";
import {Placed} from "./placed.js";

/** A relic is drawn while the player is this close (blocks); its picture's size (blocks), height over the case's floor, and turn speed (rad/s). */
const SHOW_RANGE = 40, SIZE = 0.6, LIFT = 0.55, SPIN = 0.8;
/** Pixels of the relic picture (the icon painter's sprite size times two, so it stays crisp). */
const PICTURE_PX = 32;
const PREFIX = "dgcase:";

export class Cases extends Placed {
  /** @param {object} game */
  constructor(game) {
    super(game, b => !!b.relicCase);
    this.textures = new Map(); // relic key -> texture
    this.time = 0;
  }

  /** Query. The saved flags of the world (vignettes/runtime.js). */
  get flags() { return this.g.vignettes.flags; }

  /** Query. The relic a case holds, or null. */
  relicIn(x, y, z) {
    const head = `${PREFIX}${x},${y},${z}:`;
    for (const f of this.flags) if (f.startsWith(head)) return f.slice(head.length);
    return null;
  }

  /** Query. How many different relics are on show in the world. */
  shown() { return new Set([...this.flags].filter(f => f.startsWith(PREFIX)).map(f => f.split(":").pop())).size; }

  /** Pure function. A case's record: where it is, and its relic picture while one is shown. */
  make(x, y, z) { return {x, y, z, mesh: null}; }

  /** Command. A case went away (broken, or its column unloaded): its picture goes; a broken case gives its relic back as a drop. */
  release(c, broken) {
    this.hide(c);
    const relic = broken ? this.relicIn(c.x, c.y, c.z) : null;
    if (relic) { this.flags.delete(`${PREFIX}${c.x},${c.y},${c.z}:${relic}`); this.g.drop(relic, 1, c.x + 0.5, c.y + 0.5, c.z + 0.5); }
  }

  /** Command. Removes every picture and the relic textures. */
  clear() { super.clear(); for (const t of this.textures.values()) t.dispose(); this.textures.clear(); }

  /** Command. Right click on a case: put the held relic in, or take the shown one out. True when handled. */
  use(t, held) {
    if (!blocks[t.id].relicCase) return false;
    const g = this.g, inside = this.relicIn(t.x, t.y, t.z);
    if (inside) {
      this.flags.delete(`${PREFIX}${t.x},${t.y},${t.z}:${inside}`);
      g.inventory.add(ITEM[inside], 1);
      g.sound("dg_relic", t.x + 0.5, t.y + 0.5, t.z + 0.5);
      this.hide(this.items.get(`${t.x},${t.y},${t.z}`));
      return true;
    }
    if (!held?.relic) { g.say("An empty relic case. Use a relic on it to put it on show."); return true; }
    g.inventory.remove(held.key, 1);
    this.flags.add(`${PREFIX}${t.x},${t.y},${t.z}:${held.key}`);
    this.add(t.x, t.y, t.z);
    g.sound("dg_relic", t.x + 0.5, t.y + 0.5, t.z + 0.5);
    g.say(`${held.name} on display. Relic ${this.shown()} of ${RELICS.length} on display.`);
    return true;
  }

  /** Query (memoized). The picture of a relic as a texture. */
  texture(key) {
    if (!this.textures.has(key)) {
      const t = new THREE.DataTexture(iconPixels(items[ITEM[key]], PICTURE_PX), PICTURE_PX, PICTURE_PX, THREE.RGBAFormat);
      t.flipY = true; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
      this.textures.set(key, t);
    }
    return this.textures.get(key);
  }

  /** Command. Removes a case's picture. */
  hide(c) {
    if (!c?.mesh) return;
    this.g.renderer.scene.remove(c.mesh);
    c.mesh.geometry.dispose(); c.mesh.material.dispose();
    c.mesh = null;
  }

  /** Command. One frame: pictures appear in cases near the player, turn, and go when the player leaves. */
  update(dt) {
    this.time += dt;
    const b = this.g.player.body;
    for (const c of this.items.values()) {
      const near = Math.hypot(c.x + 0.5 - b.x, c.y - b.y, c.z + 0.5 - b.z) < SHOW_RANGE, relic = near ? this.relicIn(c.x, c.y, c.z) : null;
      if (!relic) { this.hide(c); continue; }
      if (!c.mesh || c.mesh.userData.relic !== relic) {
        this.hide(c);
        c.mesh = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE), new THREE.MeshBasicMaterial({map: this.texture(relic), alphaTest: 0.5, side: THREE.DoubleSide}));
        c.mesh.userData.relic = relic;
        c.mesh.position.set(c.x + 0.5, c.y + LIFT, c.z + 0.5);
        this.g.renderer.scene.add(c.mesh);
      }
      c.mesh.rotation.y = this.time * SPIN;
    }
  }

  /** Query. Whether any picture is shown. */
  get busy() { for (const c of this.items.values()) if (c.mesh) return true; return false; }
}

