/**
 * The signals as the game sees them. One `Signals` per world connects the signal parts (parts.js, ticked by the light engine's net) to the rest of the
 * game: it is `net.sig`, the object the parts call to look at creatures, the sky, containers and rails, and to move blocks, open doors, play notes and
 * pass items. It also
 *   - sees every block change (observers; a decor block that is gone; concrete powder that meets water),
 *   - runs the touch of a part (`use`) and of decor blocks (decor.js),
 *   - places scaffolding fast (`quickPlace`),
 *   - saves its data (`toJSON`, `fromJSON`): decor data. The parts themselves save with the light net.
 *
 * Wiring in game.js: `new Signals(game, spec.signals)` after the light engine exists, `update(dt)` before `light.update(dt)`, `dispose()` in stopWorld.
 */
import {blocks, ID} from "../blocks.js";
import {items, ITEM} from "../items.js";
import {MAX_Y} from "../constants.js";
import {skyState} from "../render.js";
import {PARTS} from "../light/parts.js";
import {opposite} from "../light/kinetics.js";
import {DIR_DX, DIR_DY, DIR_DZ} from "../light/constants.js";
import {multiblockInfo} from "../multiblock/define.js";
import {Decor} from "./decor.js";
import {PULSE_TICKS} from "./constants.js";
import {bodyInCell, fillLevel, insertSlots, notePitch, noteName, noteStepOf, planPush} from "./logic.js";
import {cellBeside, eyeCell} from "./parts.js";
import {attachPieces} from "./pieces.js";
import {registerSignalBuild} from "./workshop.js";

registerSignalBuild();
attachPieces(); // the part models (pieces.js pulls in three, so only the main thread loads it through here)

/** Daylight never darkens decor pictures and parts below this fraction (the same floor as light/index.js). */
const SKY_FLOOR = 0.15;
/** Speed (blocks/s) of an item a dropper throws, and the small pop upward. */
const THROW_SPEED = 2.2, THROW_POP = 1.2;
/** Letter of each light-engine facing in the names of the piston arm blocks. */
const HEAD_NAME = {0: "n", 2: "e", 4: "s", 6: "w", 8: "u", 9: "d"};
/** The sound of a note block by the sound of the block under it. */
const NOTE_VOICE = {stone: "note_bass", sand: "note_bass", gravel: "note_bass", wood: "note_pluck", glass: "note_chime", metal: "note_bell", cloth: "note_pluck", grass: "note_pluck"};
const NOTE_DEFAULT_VOICE = "note_pluck";
/** Sound names that the game already has for things the signals do. */
const PISTON_SOUND = "piston_thud", HARDEN_SOUND = "place_stone";

export class Signals {
  /**
   * @param {object} game - the Game (world, light, player, mobs, drops, containers, sim, mb, rails, sound, say, drop, emit)
   * @param {object} [saved] - `toJSON` output
   */
  constructor(game, saved) {
    this.g = game;
    this.net = game.light.net;
    this.net.sig = this;
    this.skyFloor = SKY_FLOOR;
    /** @type {Array<{x: number, y: number, z: number, w: number, h: number, living: boolean, n: number}>} bodies for plates and sensors, refreshed every frame */
    this.entities = [];
    this.decor = new Decor(this, saved?.decor);
    this.watchVersion = -1;
    /** @type {Map<string, object[]>} observed cell -> observer parts */
    this.watching = new Map();
    game.world.on("block", (x, y, z, oldId, newId) => this.onBlock(x, y, z, oldId, newId));
    game.world.on("ready", col => this.decor.fillGenerated(col));
  }

  /** Command. One game step, before the light engine ticks: refreshes the bodies the parts look at, and the decor pictures. */
  update(dt) {
    this.refreshEntities();
    this.decor.update(dt);
  }

  /** Command. Collects the player, creatures and item drops as boxes. */
  refreshEntities() {
    const g = this.g, list = [];
    const add = (b, living, n) => list.push({x: b.x, y: b.y, z: b.z, w: b.w, h: b.h, living, n});
    if (!g.player.dead) add(g.player.body, true, 1);
    for (const m of g.mobs.list) add(m.body, true, 1);
    for (const d of g.drops.list) add(d.body, false, d.stack.n);
    this.entities = list;
  }

  /* ------------------------------------------------------------------ what the parts ask for (net.sig) */

  /** Query. Sky brightness 0..15 at a cell: the sky light there times how high the sun is. */
  skyLevel(x, y, z) { return Math.round(this.g.world.getLight(x, y, z).sky * skyState(this.g.timeOfDay).day); }

  /** Query. Whether the player's cart is in a cell. */
  cartIn(cell) {
    const p = this.g.rails?.ride?.cart?.frame?.p;
    return !!p && Math.floor(p[0]) === cell[0] && Math.floor(p[2]) === cell[2] && Math.abs(p[1] - cell[1]) < 1.2;
  }

  /** Query. Whether a sensor line stops at this cell: a solid block, or an unloaded cell. */
  blocksLine(x, y, z) {
    const id = this.g.world.getBlock(x, y, z);
    return id < 0 || (id > 0 && blocks[id].solid && blocks[id].shape !== "liquid");
  }

  /** Query. How full the container at a cell is, 0..15, or -1 when there is no container. */
  fillOf(cell) {
    const id = this.g.world.getBlock(...cell);
    if (id <= 0 || !blocks[id].container) return -1;
    return fillLevel(this.g.crateSlots(...cell), itemId => items[itemId].stack);
  }

  /** Query. Stack limit of an item key. */
  stackOf(key) { return items[ITEM[key]].stack; }

  /** Query. Display name of an item key. */
  nameOf(key) { return items[ITEM[key]].name; }

  /** Command. A sound at a part. */
  sound(name, part, opts) { this.g.sound(name, part.x + 0.5, part.y + 0.5, part.z + 0.5, opts); }

  /** Command. Swaps the signal lamp between its dark and lit block. */
  setLamp(part, on) {
    const id = ID[on ? "sig_lamp_on" : "sig_lamp"];
    if (this.g.world.getBlock(part.x, part.y, part.z) !== id) this.g.world.setBlock(part.x, part.y, part.z, id);
  }

  /**
   * Command. Opens or closes the door, trapdoor or gate in a cell (multi-cell doors of multiblock/ and the old single-cell plank door).
   *
   * @returns {"ok"|"busy"|"none"} ok when it is in the wanted state, busy when it is moving or something blocks it, none when there is no door
   */
  setDoor(cell, on) {
    const g = this.g, c = g.mb.constructAt(...cell);
    if (c?.kind.moves) return !!c.open === on ? "ok" : g.mb.toggle(c, on ? 1 : 0) ? "ok" : "busy";
    const id = g.world.getBlock(...cell), def = blocks[id];
    if (def?.shape === "door") {
      if (def.open === on) return "ok";
      g.interact.toggleDoor({x: cell[0], y: cell[1], z: cell[2], id});
      return "ok";
    }
    return "none";
  }

  /** Command. Plays a note block's note: the block under it picks the instrument. */
  playNote(part) {
    const below = blocks[this.g.world.getBlock(part.x, part.y - 1, part.z)], voice = NOTE_VOICE[below?.sound] ?? NOTE_DEFAULT_VOICE;
    this.sound(voice, part, {pitch: notePitch(noteStepOf(part.b ?? 0)), volume: 0.9});
  }

  /* ------------------------------------------------------------------ pistons */

  /** Query. What a piston does with the block with this id at height y: free (it is pushed out of the way), movable, or fixed (cannot move, or the edge of the world). */
  pushKind(id, y) {
    if (id < 0 || y < this.g.world.minY || y >= MAX_Y) return "fixed";
    if (id === 0) return "free";
    const d = blocks[id];
    if (d.liquid || d.replaceable) return "free";
    if (d.hardness < 0 || d.part || d.decor || d.pistonHead !== undefined || d.shape === "door" || multiblockInfo(id) || d.shrine || d.station === "cot") return "fixed";
    return "movable";
  }

  /** Query. The piston's front cell and its push step. */
  pistonLine(part) {
    const step = [DIR_DX[part.facing], DIR_DY[part.facing], DIR_DZ[part.facing]];
    return {step, first: [part.x + step[0], part.y + step[1], part.z + step[2]]};
  }

  /** Query. Whether the arm block of a piston is in its front cell (an unloaded cell counts as yes, so a far piston is not reset). */
  armStands(part) {
    const id = this.g.world.getBlock(...this.pistonLine(part).first);
    return id < 0 || blocks[id].pistonHead === part.facing;
  }

  /** Command. Moves a block's data (the contents of a container) with it. */
  relocate(from, to) {
    const c = this.g.containers, a = from.join(","), b = to.join(",");
    if (c.has(a)) { c.set(b, c.get(a)); c.delete(a); }
  }

  /**
   * Command. Extends a piston: pushes the whole line of blocks in front of it one cell and puts the arm in the first cell. Nothing happens when the
   * line ends at an immovable block or when a creature stands where the last block would go.
   *
   * @returns {boolean} whether it extended
   */
  pistonExtend(part, sticky) {
    const g = this.g, {step, first} = this.pistonLine(part);
    const plan = planPush((x, y, z) => this.pushKind(g.world.getBlock(x, y, z), y), first, step);
    if (!plan.ok) return false;
    const last = plan.cells.length ? plan.cells.at(-1) : null, landing = last ? [last[0] + step[0], last[1] + step[1], last[2] + step[2]] : first;
    if (this.entities.some(e => e.living && bodyInCell(e, landing, 1))) return false;
    for (const cell of [...plan.cells].reverse()) {
      const to = [cell[0] + step[0], cell[1] + step[1], cell[2] + step[2]];
      g.sim.set(...to, g.world.getBlock(...cell));
      this.relocate(cell, to);
    }
    g.sim.set(...first, ID[`sig_piston_head_${HEAD_NAME[part.facing]}`]);
    this.sound(PISTON_SOUND, part, {volume: 0.8, pitch: sticky ? 1.1 : 1});
    return true;
  }

  /** Command. Pulls a piston's arm back; a sticky piston takes the block behind the arm with it. */
  pistonRetract(part, sticky) {
    const g = this.g, {step, first} = this.pistonLine(part);
    if (blocks[g.world.getBlock(...first)]?.pistonHead !== part.facing) return;
    const behind = [first[0] + step[0], first[1] + step[1], first[2] + step[2]];
    if (sticky && this.pushKind(g.world.getBlock(...behind), behind[1]) === "movable") {
      g.sim.set(...first, g.world.getBlock(...behind));
      this.relocate(behind, first);
      g.sim.set(...behind, 0);
    } else g.sim.set(...first, 0);
    this.sound(PISTON_SOUND, part, {volume: 0.6, pitch: 0.8});
  }

  /* ------------------------------------------------------------------ items between parts and containers */

  /** Query. Item drop entities in a cell. */
  dropsIn(cell) {
    return this.g.drops.list.filter(d => Math.floor(d.body.x) === cell[0] && Math.floor(d.body.y) === cell[1] && Math.floor(d.body.z) === cell[2]);
  }

  /**
   * Command. Passes one item from a part into the cell beside it: into a container or a part that takes items, else (when allowed) placed as a block or thrown into the air.
   *
   * @param {object} part - the giving part
   * @param {number} face - light-engine facing of the cell beside it
   * @param {string} key - item key
   * @param {boolean} allowAir - may throw the item into a free cell
   * @param {boolean} place - may place a block item in a free cell
   * @returns {boolean} whether the item went somewhere
   */
  offerTo(part, face, key, allowAir, place) {
    const g = this.g, cell = cellBeside(part, face), id = g.world.getBlock(...cell);
    if (id < 0) return false;
    const def = blocks[id];
    if (def.container) return insertSlots(g.crateSlots(...cell), ITEM[key], 1, this.stackOf(key)) === 0;
    const target = this.net.partAt(...cell), spec = target && PARTS.get(target.kind);
    if (spec?.accept) return spec.accept(target, key, 1, opposite(face), this.net) > 0;
    if (!(id === 0 || def.replaceable || !def.solid)) return false;
    const item = items[ITEM[key]];
    if (place && item.kind === "block" && (id === 0 || def.replaceable) && !this.entities.some(e => bodyInCell(e, cell, 1))) {
      g.sim.set(...cell, item.block);
      return true;
    }
    if (!allowAir) return false;
    const speed = [DIR_DX[face] * THROW_SPEED, DIR_DY[face] * THROW_SPEED + THROW_POP, DIR_DZ[face] * THROW_SPEED];
    g.drops.spawn({id: ITEM[key], n: 1}, [cell[0] + 0.5, cell[1] + 0.4, cell[2] + 0.5], speed);
    return true;
  }

  /** Query. The item key a hopper could take from a cell: a container, the output of a part, or an item lying there; null when none. */
  peekFrom(cell) {
    const g = this.g, id = g.world.getBlock(...cell);
    if (id > 0 && blocks[id].container) { const slot = g.crateSlots(...cell).find(s => s && s.n > 0); return slot ? items[slot.id].key : null; }
    const part = this.net.partAt(...cell), out = part?.inv?.out;
    if (out?.length) return out[0].key;
    const lying = this.dropsIn(cell)[0];
    return lying ? items[lying.stack.id].key : null;
  }

  /** Command. Takes one item of a key from a cell (see peekFrom). */
  takeFrom(cell, key) {
    const g = this.g, id = g.world.getBlock(...cell);
    if (id > 0 && blocks[id].container) {
      const slots = g.crateSlots(...cell), i = slots.findIndex(s => s && s.id === ITEM[key]);
      if (i >= 0 && --slots[i].n <= 0) slots[i] = null;
      return;
    }
    const part = this.net.partAt(...cell), out = part?.inv?.out;
    if (out?.length) { const e = out.find(s => s.key === key); if (e && --e.n <= 0) out.splice(out.indexOf(e), 1); return; }
    const lying = this.dropsIn(cell).find(d => items[d.stack.id].key === key);
    if (lying && --lying.stack.n <= 0) g.drops.remove(lying);
  }

  /* ------------------------------------------------------------------ block changes */

  /** Command. A block changed: observers, decor data, concrete powder. */
  onBlock(x, y, z, oldId, newId) {
    this.decor.onBlock(x, y, z, oldId, newId);
    this.seenBy(x, y, z);
    const d = blocks[newId];
    if (d.powder) this.hardenAt(x, y, z);
    else if (d.liquid === "water") for (const [dx, dy, dz] of NEIGHBOURS) this.hardenAt(x + dx, y + dy, z + dz);
  }

  /** Command. Sends a short beam from every observer that watches this cell. */
  seenBy(x, y, z) {
    if (this.watchVersion !== this.net.partsVersion) {
      this.watchVersion = this.net.partsVersion;
      this.watching = new Map();
      for (const part of this.net.parts.values()) if (part.kind === "observer") { const k = eyeCell(part).join(","); (this.watching.get(k) ?? this.watching.set(k, []).get(k)).push(part); }
    }
    for (const part of this.watching.get(`${x},${y},${z}`) ?? []) part.a = PULSE_TICKS;
  }

  /** Command. Turns concrete powder at a cell into concrete when water touches it. */
  hardenAt(x, y, z) {
    const id = this.g.world.getBlock(x, y, z), d = blocks[id];
    if (!d?.powder || !NEIGHBOURS.some(([dx, dy, dz]) => blocks[this.g.world.getBlock(x + dx, y + dy, z + dz)]?.liquid === "water")) return;
    this.g.sim.set(x, y, z, ID[`concrete_${d.powder}`]);
    this.g.sound(HARDEN_SOUND, x + 0.5, y + 0.5, z + 0.5, {volume: 0.5, pitch: 0.8});
  }

  /** Command. A detector rail was passed: sends a short beam from the rail eyes that look at it. */
  onRailDetect(cell) {
    for (const part of this.net.parts.values()) if (part.kind === "rail_eye" && eyeCell(part).every((v, i) => v === cell[i])) part.a = PULSE_TICKS;
  }

  /* ------------------------------------------------------------------ the player's hand */

  /** Command. Takes n items from the held stack (survival). */
  consume(n) {
    const g = this.g;
    if (g.player.mode !== "survival") return;
    const stack = g.inventory.held;
    stack.n -= n;
    if (stack.n <= 0) g.inventory.slots[g.inventory.selected] = null;
  }

  /** Command. Gives item stacks ({key, n}) to the player; what does not fit drops at a point. */
  give(stacks, at) {
    for (const {key, n} of stacks) {
      const left = this.g.inventory.add(ITEM[key], n);
      if (left > 0) this.g.drop(key, left, at[0], at[1] + 0.5, at[2]);
    }
  }

  /**
   * Command. Right click on a block: decor blocks (sign, banner, frame, pot) and the signal parts' own touch. Returns true when the click was used.
   *
   * @param {{x: number, y: number, z: number, id: number}} t
   * @param {object|null} held - item definition in hand
   * @param {boolean} sneaking
   * @returns {boolean}
   */
  use(t, held, sneaking) {
    if (this.decor.use(t, held, sneaking)) return true;
    const part = this.net.partAt(t.x, t.y, t.z), spec = part && PARTS.get(part.kind);
    if (!spec?.own || !spec.touch || (sneaking && held)) return false;
    const g = this.g, hand = {
      held, stack: g.inventory.held, sneak: sneaking, sig: this,
      sound: (name, p, opts) => this.sound(name, p, opts), say: text => g.say(text), consume: n => this.consume(n),
      give: stacks => g.light.giveStacks(stacks, part),
      note: p => { this.playNote(p); g.say(noteName(noteStepOf(p.b ?? 0))); },
    };
    return spec.touch(part, hand);
  }

  /**
   * Command. Scaffolding goes where you point at an existing scaffold column: on the top of the column, whatever face you aimed at, so a tower
   * grows by clicking the same spot. Returns true when it handled the click.
   *
   * @param {object} held - item definition in hand
   * @param {{x: number, y: number, z: number, id: number}} t
   * @returns {boolean}
   */
  quickPlace(held, t) {
    const g = this.g;
    if (!blocks[held.block]?.scaffold || !blocks[t.id].scaffold) return false;
    let y = t.y;
    while (blocks[g.world.getBlock(t.x, y, t.z)]?.scaffold) y++;
    if (!g.interact.canPlace(held.block, t.x, y, t.z)) { g.say("No room there"); return true; }
    g.sim.set(t.x, y, t.z, held.block);
    g.sound("place_wood", t.x + 0.5, y + 0.5, t.z + 0.5);
    g.hand.swingNow();
    this.consume(1);
    return true;
  }

  /** Command. Writes the text of a sign (from the sign dialog). */
  setSignText(x, y, z, lines) { this.decor.setText(x, y, z, lines); }

  /** Query. Plain data for the save file. */
  toJSON() { return {decor: this.decor.toJSON()}; }

  dispose() {
    this.decor.dispose();
    if (this.net.sig === this) this.net.sig = null;
  }
}

/** The six neighbours of a cell as [dx, dy, dz]. */
const NEIGHBOURS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
