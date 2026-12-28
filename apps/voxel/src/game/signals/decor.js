/**
 * Decor blocks with data: signs (text), banners (base colour and pattern layers), item frames (one item) and flower pots (one plant). The block says
 * which family it is (`decor` in blockdefs.js); what is written, painted or held lives here, keyed by "x,y,z", saved with the world (`toJSON`), and drawn as
 * flat pictures on the block: one textured plane per face (text, cloth, item icon), two crossed planes for a plant. Pictures are pixel-crisp
 * (nearest filtering) and dimmed by the light at the block, like parts. A banner's cloth billows out in the wind (wind/banner.js).
 *
 * Breaking a decor block throws its contents out in survival: the item in a frame, the plant in a pot. Pistons do not move decor blocks.
 */
import * as THREE from "three";
import {blocks} from "../blocks.js";
import {ITEM, items} from "../items.js";
import {iconPixels} from "../icons.js";
import {CLOTH_H, CLOTH_W, DYE_COLOR, bannerPixels, patternFor} from "./banner.js";
import {SIGN_INK, cleanLines, textBitmap} from "./font.js";
import {VIEW_RADIUS} from "./constants.js";
import {defaultDecor} from "./defaults.js";
import {hash3, seedToInt} from "../noise.js";
import {billowInWind, BANNER_ROWS} from "../wind/banner.js";
import {makeSign} from "../signs/text.js";

/** Query (memoised on first use, once every block is defined). Block ids that carry decor data (signs, banners, frames, pots): 1 per id. */
let decorTable = null;
const decorBlocks = () => decorTable ??= Uint8Array.from(blocks, d => d?.decor ? 1 : 0);

/** Pixels of an item icon on a frame or in a pot. */
const ICON_CELL = 16;
/** Sign ink as red, green, blue, alpha bytes: the font's ink colour, opaque. */
const INK_RGBA = [...SIGN_INK, 0xff];
/** Seconds between two passes that add and remove the pictures near the player, and between two light samples. */
const REFRESH_PERIOD = 0.5, LIGHT_PERIOD = 0.4;
/** A picture floats this far (blocks) in front of its face so it does not flicker against the block. */
const FLOAT = 0.003;
/** Darkest a picture is drawn (0..1 of full light), like parts and creatures. */
const MIN_LIGHT = 0.14;
/** Size of a plant picture in a pot (blocks) and the height of its middle above the cell floor (the pot is 6 sixteenths tall). */
const PLANT_SIZE = 0.56, PLANT_MIDDLE = 0.375 + PLANT_SIZE / 2 - 0.04;
/** Rotation (radians about y) that turns a plane facing +z toward each facing 0 n, 1 e, 2 s, 3 w. */
const FACE_YAW = [Math.PI, Math.PI / 2, 0, -Math.PI / 2];
/** Step of each facing as [dx, dz]. */
const FACE_STEP = [[0, -1], [1, 0], [0, 1], [-1, 0]];

/** Query (allocates a texture). A pixel-crisp texture from a draw function. */
function canvasTexture(width, height, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = width; canvas.height = height;
  draw(canvas.getContext("2d"));
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Query (allocates). Texture of a sign's text, in the shape of the board: any amount of text, wrapped and shrunk to fit (font.js). One texel
 * per font pixel and nearest filtering, so the glyphs stay crisp however small they get. (A bitmap over the GPU's largest texture size, about 2
 * million characters on a 16384 texel GPU, is scaled down by three.js; nothing breaks.)
 *
 * @param {string[]} lines
 * @param {number} aspect - width over height of the board
 */
function signTexture(lines, aspect) {
  const bits = textBitmap(lines, aspect);
  return canvasTexture(bits.width, bits.height, ctx => {
    const image = ctx.createImageData(bits.width, bits.height);
    bits.on.forEach((lit, i) => { if (lit) image.data.set(INK_RGBA, i * 4); });
    ctx.putImageData(image, 0, 0);
  });
}

/** Query (allocates). Texture of a banner's cloth. */
function bannerTexture(banner) {
  const pixels = bannerPixels(banner.base, banner.layers);
  return canvasTexture(CLOTH_W, CLOTH_H, ctx => pixels.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(i % CLOTH_W, Math.floor(i / CLOTH_W), 1, 1); }));
}

/** Query (allocates). Texture of an item's icon. */
function iconTexture(key) {
  const pixels = iconPixels(items[ITEM[key]], ICON_CELL);
  return canvasTexture(ICON_CELL, ICON_CELL, ctx => ctx.putImageData(new ImageData(pixels, ICON_CELL, ICON_CELL), 0, 0));
}

/** Pure function. Whether an item can stand in a flower pot: a plant block or a seed. @example isPlant({kind: "block", block: 3}) // depends on the block's category */
export const isPlant = def => !!def && ((def.kind === "block" && blocks[def.block]?.cat === "plants") || !!def.plants);

export class Decor {
  /**
   * @param {import("./runtime.js").Signals} sig - the runtime (game, world, scene)
   * @param {object} [saved] - `toJSON` output
   */
  constructor(sig, saved) {
    this.sig = sig;
    /** @type {Map<string, object>} "x,y,z" -> {type, ...data} */
    this.data = new Map((saved ?? []).map(([key, entry]) => [key, entry]));
    /** @type {Map<string, {group: THREE.Group, mats: THREE.Material[], rev: number}>} */
    this.shown = new Map();
    this.revs = new Map();
    this.group = new THREE.Group();
    sig.g.renderer.scene.add(this.group);
    this.refreshT = 0; this.lightT = 0;
  }

  /** Query. Data of a block, creating the empty entry its family needs when it has none yet. */
  entry(x, y, z, def) {
    const key = `${x},${y},${z}`;
    if (!this.data.has(key)) this.data.set(key, {type: def.decor.type, ...{sign: {lines: []}, banner: {base: null, layers: []}, frame: {item: null}, pot: {plant: null}}[def.decor.type]});
    return this.data.get(key);
  }

  /**
   * Command. A column arrived: decor blocks that world generation placed get their default text, colours and plants (defaults.js), unless the data is already
   * there (a saved game). Walks the column once, like the light net does for parts.
   *
   * @param {import("../column.js").Column} col
   */
  fillGenerated(col) {
    const x0 = col.cx * 16, z0 = col.cz * 16, seed = seedToInt(this.sig.g.world.seed);
    col.forEachWhere(decorBlocks(), (id, lx, y, lz) => {
      const def = blocks[id], x = x0 + lx, z = z0 + lz, key = `${x},${y},${z}`;
      if (!this.data.has(key)) this.data.set(key, {type: def.decor.type, ...defaultDecor(def.decor.type, hash3(seed, x, y, z))});
    });
  }

  /**
   * Command. World generation wrote the text of a sign (a spawn record "sign_text"). Replaces the random default text, but never text a player wrote:
   * nothing happens when the entry holds anything else.
   *
   * @param {number} x
   * @param {number} y
   * @param {number} z
   * @param {string[]} lines
   */
  setGenerated(x, y, z, lines) {
    const key = `${x},${y},${z}`, cur = this.data.get(key), seed = seedToInt(this.sig.g.world.seed);
    const random = defaultDecor("sign", hash3(seed, x, y, z)).lines;
    if (cur && cur.lines.join("\n") !== random.join("\n")) return;
    this.data.set(key, {type: "sign", lines});
    this.touch(x, y, z);
  }

  /** Command. Marks a block's picture stale so the next refresh redraws it. */
  touch(x, y, z) { const key = `${x},${y},${z}`; this.revs.set(key, (this.revs.get(key) ?? 0) + 1); }

  /**
   * Command. Right click on a decor block. Returns true when the click was used.
   *
   * @param {{x: number, y: number, z: number, id: number}} t - the block aimed at
   * @param {object|null} held - item definition in hand
   * @param {boolean} sneaking
   * @returns {boolean}
   */
  use(t, held, sneaking) {
    const def = blocks[t.id], g = this.sig.g;
    if (!def.decor) return false;
    const e = this.entry(t.x, t.y, t.z, def), at = [t.x + 0.5, t.y + 0.5, t.z + 0.5];
    if (sneaking && held) return false; // sneak with something in hand places it
    switch (def.decor.type) {
      case "sign":
        g.emit("edit-sign", {x: t.x, y: t.y, z: t.z, lines: cleanLines(e.lines)});
        return true;
      case "banner":
        if (held?.key.startsWith("dye_")) {
          const dye = held.key.slice("dye_".length);
          if (!DYE_COLOR[dye]) return false;
          if (!e.base && !e.layers.length) { e.base = dye; g.say(`Dyed the cloth ${dye}`); } else { e.layers.push({p: patternFor(e.layers.length), c: dye}); g.say(`Added ${e.layers.at(-1).p.replace("_", " ")} in ${dye}`); }
          this.sig.consume(1); g.sound("place_cloth", ...at, {volume: 0.6}); this.touch(t.x, t.y, t.z);
          return true;
        }
        if (!held && sneaking) { if (e.layers.length) e.layers.pop(); else e.base = null; g.sound("place_cloth", ...at, {volume: 0.5}); this.touch(t.x, t.y, t.z); return true; }
        g.say(held ? "Use dye on the banner. Sneak with an empty hand to undo" : "Use dye to paint it. Sneak with an empty hand to undo");
        return true;
      case "frame": return this.holdOne(t, held, e, "item", at, () => true, "Item frame");
      case "pot": return this.holdOne(t, held, e, "plant", at, isPlant, "Flower pot");
    }
    return false;
  }

  /** Command. Frame and pot: an item in hand goes in (one of it), an empty hand takes the content out. Returns true. */
  holdOne(t, held, e, field, at, accepts, label) {
    const g = this.sig.g;
    if (held) {
      if (!accepts(held)) { g.say(`${label} does not take that`); return true; }
      if (e[field]) { g.say(`${label} is full. Use it with an empty hand to take it out`); return true; }
      e[field] = held.key; this.sig.consume(1); g.sound("equip", ...at, {volume: 0.4});
    } else if (e[field]) {
      this.sig.give([{key: e[field], n: 1}], at); e[field] = null; g.sound("pickup", ...at);
    } else g.say(`${label} is empty`);
    this.touch(t.x, t.y, t.z);
    return true;
  }

  /** Command. A block changed: a decor block that appears gets an empty entry; one that is gone loses its data (and throws out its content in survival). */
  onBlock(x, y, z, oldId, newId) {
    const was = blocks[oldId]?.decor, is = blocks[newId]?.decor;
    if (is && !this.data.has(`${x},${y},${z}`)) this.entry(x, y, z, blocks[newId]); // a placed block starts empty, so a reload does not give it a generated default
    if (!was || (is && is.type === was.type)) return;
    const key = `${x},${y},${z}`, e = this.data.get(key);
    this.data.delete(key);
    if (!e) return;
    const content = e.item ?? e.plant;
    if (content && this.sig.g.player.mode === "survival") this.sig.g.drop(content, 1, x + 0.5, y + 0.5, z + 0.5);
  }

  /**
   * Query. The words on the sign block at a cell as a sign record (signs/text.js), or null when the cell holds no sign. `edit` marks it as one the player may rewrite.
   *
   * @param {number} x
   * @param {number} y
   * @param {number} z
   */
  getSignText(x, y, z) {
    const def = blocks[this.sig.g.world.getBlock(x, y, z)];
    if (def?.decor?.type !== "sign") return null;
    return makeSign({style: "sign", lines: cleanLines(this.entry(x, y, z, def).lines), edit: {x, y, z}});
  }

  /** Command. Text of a sign was written. */
  setText(x, y, z, lines) {
    const def = blocks[this.sig.g.world.getBlock(x, y, z)];
    if (def?.decor?.type !== "sign") throw new Error(`no sign at ${x},${y},${z}`);
    this.entry(x, y, z, def).lines = cleanLines(lines);
    this.touch(x, y, z);
  }

  /**
   * Command. One frame step: every half second adds the pictures of decor blocks near the player and removes the far ones; every 0.4 s dims them by the light.
   * @param {number} dt - seconds
   */
  update(dt) {
    this.refreshT -= dt; this.lightT -= dt;
    const relight = this.lightT <= 0;
    if (this.refreshT <= 0) { this.refreshT = REFRESH_PERIOD; this.refresh(); }
    if (relight) { this.lightT = LIGHT_PERIOD; this.relight(); }
  }

  /** Command. Builds, rebuilds and removes pictures. */
  refresh() {
    const g = this.sig.g, p = g.player.body, world = g.world, live = new Set();
    for (const [key, e] of this.data) {
      const [x, y, z] = key.split(",").map(Number), def = blocks[world.getBlock(x, y, z)];
      if (!def?.decor || Math.hypot(x - p.x, z - p.z) > VIEW_RADIUS) continue;
      live.add(key);
      const rev = this.revs.get(key) ?? 0, shown = this.shown.get(key);
      if (shown && shown.rev === rev) continue;
      if (shown) this.drop(key);
      this.show(key, x, y, z, def, e, rev);
    }
    for (const key of [...this.shown.keys()]) if (!live.has(key)) this.drop(key);
  }

  /** Command (allocates). Makes the picture planes of one block. */
  show(key, x, y, z, def, e, rev) {
    const group = new THREE.Group(), mats = [], d = def.decor;
    const cloth = d.type === "banner";
    const plane = (map, w, h, pos, yaw, side) => {
      const mat = new THREE.MeshBasicMaterial({map, transparent: true, alphaTest: 0.3, side});
      if (cloth) billowInWind(mat, this.sig.g.renderer.uniforms);
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h, 1, cloth ? BANNER_ROWS : 1), mat);
      mesh.position.set(...pos); mesh.rotation.y = yaw;
      mats.push(mat); group.add(mesh);
    };
    const centre = [x + 0.5, y + 0.5, z + 0.5];
    if (d.type === "pot") {
      if (e.plant) { const map = iconTexture(e.plant); for (const yaw of [0, Math.PI / 2]) plane(map, PLANT_SIZE, PLANT_SIZE, [centre[0], y + PLANT_MIDDLE, centre[2]], yaw, THREE.DoubleSide); }
    } else {
      const map = d.type === "sign" ? signTexture(e.lines, d.planes[0].w / d.planes[0].h) : d.type === "banner" ? bannerTexture(e) : e.item ? iconTexture(e.item) : null;
      if (map) for (const pl of d.planes) {
        const [dx, dz] = FACE_STEP[d.facing];
        for (const [out, yaw] of [[pl.out + FLOAT, FACE_YAW[d.facing]], ...(pl.back === undefined ? [] : [[pl.back - FLOAT, FACE_YAW[d.facing] + Math.PI]])]) {
          plane(map, pl.w, pl.h, [centre[0] + dx * out, centre[1] + pl.up, centre[2] + dz * out], yaw, THREE.FrontSide);
        }
      }
    }
    this.group.add(group);
    this.shown.set(key, {group, mats, rev});
  }

  /** Command. Removes the picture of one block and frees its textures. */
  drop(key) {
    const shown = this.shown.get(key);
    this.group.remove(shown.group);
    for (const mat of shown.mats) { mat.map?.dispose(); mat.dispose(); }
    for (const mesh of shown.group.children) mesh.geometry.dispose();
    this.shown.delete(key);
  }

  /** Command. Dims every picture by the light at its block (the same rule as the part models). */
  relight() {
    const world = this.sig.g.world, day = this.sig.g.renderer.uniforms.uDay.value, sky = this.sig.skyFloor + (1 - this.sig.skyFloor) * day;
    for (const [key, shown] of this.shown) {
      const [x, y, z] = key.split(",").map(Number), l = world.getLight(x, y, z), v = Math.min(1, Math.max(MIN_LIGHT, Math.max(l.sky * sky, l.block) / 15));
      for (const mat of shown.mats) mat.color.setScalar(v);
    }
  }

  /** Query. Plain data for the save file. */
  toJSON() { return [...this.data]; }

  dispose() {
    for (const key of [...this.shown.keys()]) this.drop(key);
    this.group.parent?.remove(this.group);
  }
}
