/**
 * The light engine as the game sees it. One `Light` per world owns the net (parts and beams), the light volume, the ribbons, the part
 * views, the districts and the Lumen Ledger, and is wired to the game through a few hooks:
 *   world "block" / "gen" / "ready" events   keep parts in step with blocks, write district blocks, retrace beams through new columns
 *   world.extraBoxes                         moving platforms and piston heads for the physics
 *   game.update -> light.update(dt)          ticks, ledger, ghost preview, districts
 *   game.draw   -> light.draw(dt)            volume, views, ribbons
 *   interact.use -> light.use(target, held, sneaking)   turn a part (or swallow the click when the Ledger is in hand)
 *   game.snapshot / start                    save and restore (`toJSON` / `fromJSON`)
 */
import {blocks} from "../blocks.js";
import {items, ITEM} from "../items.js";
import {newStack} from "../inventory.js";
import {CS} from "../constants.js";
import {LightNet} from "./net.js";
import {Ribbons} from "./ribbons.js";
import {LightVolume} from "./volume.js";
import {PartViews} from "./views.js";
import {TILE_ARRAYS} from "../shaders/layers.js";
import {pickTileUniforms} from "../textures/tilearrays.js";
import {Districts} from "./districts.js";
import {Ledger} from "./ledger.js";
import {BendLabels} from "./labels.js";
import {LEDGER_KEY} from "./blockdefs.js";
import {PARTS, liftPlatformBox, pistonHeadBox, placeFacing} from "./parts.js";
import {UP} from "./constants.js";
import {POWER_MIN} from "./constants.js";
import {runBuild} from "./workshop.js";
import {Contraptions} from "./contraptions.js";

/** Width (blocks) of the crossfade between the live beams and the far ribbons at the edge of the loaded world. */
const FADE_BAND_CHUNKS = 2;
/** Strength of beam light on surfaces (see the chunk shader). */
const BEAM_LIGHT_GAIN = 1.25;
/** Daylight never darkens parts below this fraction of full light (like creatures). */
const SKY_FLOOR = 0.15;
/** Upward speed (blocks/s) of an item a machine drops into the world: a small pop so it lands next to the machine. */
const DROP_POP = 1.5;
/** Colour of an item with no icon colour. */
const ITEM_FALLBACK_COLOR = "#c8b090";
/** A lit lamp lights the ground within this radius (blocks), and the nearest few reach the shader's dynamic lights. */
const LAMP_RADIUS = 7;
const LAMP_SEARCH = 40;

/**
 * Pure function. Compass step (0 north, clockwise, 8 steps) of a unit direction vector.
 *
 * @example compassStep([0, 0, -1]) // 0
 * @example compassStep([1, 0, 0]) // 2
 * @example compassStep([-0.7, 0, 0.7]) // 5
 */
export const compassStep = dir => (((Math.round(Math.atan2(dir[0], -dir[2]) / (Math.PI / 4)) % 8) + 8) % 8);

export class Light {
  /**
   * @param {object} game - the Game (world, renderer, player, interact, input, sound, say)
   * @param {object} [spec] - {districts: false} turns districts off; {build: name} runs a demo builder (workshop.js) once the world is playable
   */
  constructor(game, spec = {}) {
    this.g = game;
    const r = game.renderer, world = game.world;
    this.net = new LightNet(world);
    this.ribbons = new Ribbons(r.scene, r.uniforms);
    this.volume = new LightVolume(r.uniforms);
    this.views = new PartViews(r.scene, world, pickTileUniforms(r.uniforms, TILE_ARRAYS));
    this.labels = new BendLabels(r.scene);
    this.ledger = new Ledger(this.net);
    this.contraptions = new Contraptions(this);
    this.districts = new Districts({world, net: this.net, ribbons: this.ribbons, enabled: spec.districts !== false});
    this.pendingBuild = spec.build ?? null;
    this.ghostKey = "";
    this.ghostOn = false;
    this.opened = null;
    world.on("block", (x, y, z, oldId, newId) => this.net.onBlock(x, y, z, oldId, newId));
    world.on("gen", col => this.districts.materialize(col));
    world.on("ready", col => this.net.onColumnReady(col));
    world.extraBoxes = (lo, hi, out) => this.net.dynamicBoxes(lo, hi, out, (part, alpha) => this.boxOf(part, alpha));
    this.net.hooks = {
      hasItem: key => ITEM[key] !== undefined,
      colorOf: key => this.itemColor(key),
      drop: (key, n, x, y, z) => game.drops.spawn(newStack(ITEM[key], n), [x, y, z], [0, DROP_POP, 0]),
      sound: (name, x, y, z, opts) => game.sound(name, x, y, z, opts), // machine sounds (sfx/machines.js)
      wind: () => game.weather.wind, // what turns the windmill sails (weather/index.js windNow)
    };
    this.net.look = () => { const p = game.player; return {look8: compassStep(p.dir), pitch: p.pitch}; };
  }

  /** Command. A part record from world generation (finds/index.js takeProps): see LightNet.adopt. */
  adopt(s) { this.net.adopt(s.part, Math.floor(s.x), Math.floor(s.y), Math.floor(s.z), s.facing, s.extra); }

  /** Query. The moving solid of a machine part (lift platform, piston head) at a tick fraction, or null. */
  boxOf(part, alpha) {
    const a = part.pa + (part.a - part.pa) * alpha;
    if (part.kind === "lift") return liftPlatformBox(part, a);
    if (part.kind === "piston" && a > 0) return pistonHeadBox(part, a);
    return null;
  }

  /** Query. Item id of a key (tests and tools read item ids through the engine). @example light.itemId("grain") // a number */
  itemId(key) {
    if (ITEM[key] === undefined) throw new Error(`unknown item "${key}"`);
    return ITEM[key];
  }

  /** Query. Item key of an item id. @example light.itemKey(light.itemId("grain")) // "grain" */
  itemKey(id) { return items[id].key; }

  /** Query. Colour of an item key for the models (icon colour, block colour, else a neutral tan). */
  itemColor(key) {
    const d = items[ITEM[key]];
    return d?.icon?.c1 ?? (d?.block !== undefined ? blocks[d.block].color : undefined) ?? ITEM_FALLBACK_COLOR;
  }

  /** Command. Gives item stacks ({key, n}) to the player; what does not fit drops in front of the part. */
  giveStacks(stacks, part) {
    for (const {key, n} of stacks) {
      const left = this.g.inventory.add(ITEM[key], n);
      if (left > 0) this.net.hooks.drop(key, left, part.x + 0.5, part.y + 1, part.z + 0.5);
    }
  }

  /** Query. The item definition in hand, or null. */
  heldItem() { const s = this.g.inventory.held; return s ? items[s.id] : null; }

  /** Query. The part under the crosshair, or undefined. */
  aimedPart() {
    const t = this.g.interact.target;
    return t ? this.net.partAt(t.x, t.y, t.z) : undefined;
  }

  /** Query. Horizontal distance (blocks) to the edge of the loaded world. */
  loadedRadius() { return (this.g.world.viewDistance + 0.5) * CS; }

  /**
   * Command. Right click on a block. Returns true when the click was used (a part turned, or the Ledger swallowed it).
   *
   * @param {{x: number, y: number, z: number, id: number}} target
   * @param {object|null} held - item definition in hand
   * @param {boolean} sneaking
   * @returns {boolean}
   */
  use(target, held, sneaking) {
    const part = this.net.partAt(target.x, target.y, target.z);
    if (!part) return false;
    if (held?.key === LEDGER_KEY) return true; // inspecting is a hold, handled in update
    if (sneaking && held) return false; // sneak with something in hand places it
    const spec = PARTS.get(part.kind), at = [target.x + 0.5, target.y + 0.5, target.z + 0.5];
    if ((spec.accept || spec.take) && !sneaking) { // machines, belts and chutes: use puts the held item in, an empty hand takes what is inside
      if (held) {
        const stack = this.g.inventory.held, taken = spec.accept?.(part, held.key, stack.n, UP, this.net) ?? 0;
        if (taken > 0) {
          if (this.g.player.mode === "survival") { stack.n -= taken; if (stack.n <= 0) this.g.inventory.slots[this.g.inventory.selected] = null; }
          this.g.sound("equip", ...at, {volume: 0.35});
        } else this.g.say(`${spec.name} does not take that`);
      } else if (spec.take) { const stacks = spec.take(part); if (stacks.length) { this.giveStacks(stacks, part); this.g.sound("pickup", ...at); } }
      return true;
    }
    if (this.net.rotate(part, sneaking)) this.g.sound("equip", ...at, {volume: 0.35, pitch: 1.3});
    return true;
  }

  /** Command. Placement ghost: the beams that would result from the part in hand, with the lumens at each bend. */
  updateGhost() {
    const g = this.g, held = this.heldItem(), t = g.interact.target;
    const kind = held?.kind === "block" ? blocks[held.block].part : undefined;
    if (!kind || !t) { if (this.ghostOn) { this.ribbons.setGhost(null); this.labels.show([]); this.ghostOn = false; this.ghostKey = ""; } return; }
    const into = blocks[t.id].replaceable && !blocks[t.id].liquid;
    const x = into ? t.x : t.x + t.nx, y = into ? t.y : t.y + t.ny, z = into ? t.z : t.z + t.nz;
    const facing = placeFacing(PARTS.get(kind), compassStep(g.player.dir), g.player.pitch);
    const key = `${kind}:${x},${y},${z}:${facing}:${this.net.liveVersion}:${this.net.frozenVersion}`;
    if (key === this.ghostKey) return;
    this.ghostKey = key;
    const {polylines, bends} = this.net.preview(kind, x, y, z, facing);
    this.ribbons.setGhost(polylines);
    this.labels.show(bends);
    this.ghostOn = true;
  }

  /**
   * Command. One game step: ticks, districts, the ledger and the ghost.
   * @param {number} dt - seconds
   */
  update(dt) {
    const g = this.g, p = g.player;
    if (this.pendingBuild) { const name = this.pendingBuild; this.pendingBuild = null; runBuild(this, name); }
    this.net.update(dt);
    this.contraptions.update(dt);
    this.districts.update(dt, p.eye, this.loadedRadius() + FADE_BAND_CHUNKS * CS);
    const held = this.heldItem(), using = g.input.isDown("use");
    const opened = this.ledger.update(dt, this.aimedPart(), held?.key === LEDGER_KEY && using);
    if (opened !== null) { const part = this.net.parts.get(opened); g.sound("ui_open", part.x + 0.5, part.y + 0.5, part.z + 0.5, {volume: 0.5}); g.say(`${PARTS.get(part.kind).name} opened`); }
    this.updateGhost();
  }

  /**
   * Command. Draws the frame's light: part models, the volume and the ribbons.
   * @param {number} dt - seconds
   */
  draw(dt) {
    const g = this.g, r = g.renderer, cam = r.camera, eye = g.player.eye;
    this.views.setSkyScale(SKY_FLOOR + (1 - SKY_FLOOR) * r.uniforms.uDay.value);
    this.views.update(this.net, eye, dt);
    this.volume.update(this.net, eye, BEAM_LIGHT_GAIN);
    this.ribbons.sync(this.net);
    const size = r.gl.getDrawingBufferSize(r.sizeScratch);
    this.ribbons.setFrame({
      width: size.x, height: size.y, fov: cam.fov, far: cam.far, near: cam.near, loadedRadius: this.loadedRadius(), fadeBand: FADE_BAND_CHUNKS * CS,
      night: 1 - r.uniforms.uDay.value, hidden: false, farHidden: g.deepShare >= 1,
    });
  }

  /** Query. Lit lamps near a point as shader lights [x, y, z, radius] (nearest first; the caller trims to its limit). */
  lights(eye) {
    const out = [];
    for (const part of this.net.parts.values()) {
      if (part.kind !== "lamp" || this.net.power(part) < POWER_MIN) continue;
      const d = Math.hypot(part.x - eye[0], part.y - eye[1], part.z - eye[2]);
      if (d < LAMP_SEARCH) out.push({d, l: [part.x + 0.5, part.y + 0.7, part.z + 0.5, LAMP_RADIUS]});
    }
    return out.sort((a, b) => a.d - b.d).map(o => o.l);
  }

  /** Query. HUD data: the Ledger overlay when it is in hand, and a one-line hint for the part under the crosshair. */
  hud() {
    const held = this.heldItem(), aimed = this.aimedPart(), p = this.g.player;
    const ledger = held?.key === LEDGER_KEY ? this.ledger.view(aimed, [p.body.x, p.body.y, p.body.z]) : null;
    return {ledger, hint: aimed && !ledger ? `${PARTS.get(aimed.kind).name}: ${PARTS.get(aimed.kind).hint}` : "", counts: this.net.counts()};
  }

  /** Query. Plain data for the save file. */
  toJSON() { return {net: this.net.toJSON(), districts: this.districts.toJSON()}; }

  /** Command. Restores from `toJSON` output. */
  fromJSON(j) {
    if (!j) return;
    this.net.fromJSON(j.net);
    this.districts.fromJSON(j.districts);
  }

  dispose() {
    const world = this.g.world;
    if (world) world.extraBoxes = null;
    this.districts.dispose(); this.labels.dispose(); this.views.dispose(); this.volume.dispose(); this.ribbons.dispose();
  }
}
