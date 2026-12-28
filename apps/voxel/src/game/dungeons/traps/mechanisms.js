/**
 * The things you use in a dungeon (agents/plans/dungeons.md section 4):
 *  - plinth: take the relic (or the sand bag) off it, or put a sand bag on an empty one. A plinth whose weight comes off with nothing put back
 *    rises and trips: its trigger goes off (traps in its line and its neighbours), and the treasure plinth of a dungeon also rolls the
 *    boulders of the escape run. Holding a sand bag when you take the relic swaps them: the bag stays, nothing trips.
 *  - hidden lever: pushes in (sets off its neighbours: sliding stones sink, dart walls fire, boulder gates roll) and pops back out when
 *    used again (setting them off again).
 *  - sliding stone: every sliding stone joined to a triggered one sinks away row by row, top row first, and stays open.
 *  - keyhole door: a temple key opens it (the key is used up); the whole slab of joined keyhole blocks slides away.
 * Plinth, lever, door and stone changes are edits (saved), so an opened vault stays open.
 */
import {ID, blocks} from "../../blocks.js";
import {ITEM, items} from "../../items.js";
import {trapOf} from "./table.js";
import {RELICS} from "../kinds.js";
import {hashInts} from "../geometry.js";
import {SLIDE_ROW_SECONDS} from "../constants.js";

const NEIGHBOURS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
/** Most blocks a joined group (sliding stones, a keyhole door) holds. Technical reason: the flood fill walks the live world on the main
 * thread; a runaway fill (a player who builds a huge wall of sliding stone) must not freeze the frame. */
const GROUP_LIMIT = 512;
/** Rows a sliding stone sinks into the floor (it goes this far down, so a doorway of DOOR_H opens fully). */
const SINK_ROWS = 4;

/**
 * Query. The cells joined to a start cell through faces, holding the same kind of block (by `same(id)`), up to GROUP_LIMIT.
 */
function joined(world, x, y, z, same) {
  const out = [], seen = new Set([`${x},${y},${z}`]), todo = [[x, y, z]];
  while (todo.length && out.length < GROUP_LIMIT) {
    const c = todo.pop();
    out.push(c);
    for (const [dx, dy, dz] of NEIGHBOURS) {
      const n = [c[0] + dx, c[1] + dy, c[2] + dz], k = n.join(",");
      if (seen.has(k) || !same(world.getBlock(...n))) continue;
      seen.add(k); todo.push(n);
    }
  }
  return out;
}

/**
 * Pure function. The relic a plinth holds: one of its kind's four, chosen by its position.
 *
 * @example RELICS.some(r => r[0] === relicAt("vine", 10, 20, 30)) // true
 */
export function relicAt(kindId, x, y, z) {
  const mine = RELICS.filter(r => r[3] === kindId);
  return mine[hashInts(x, y, z, 1291) % mine.length][0];
}

export class Mechanisms {
  /**
   * @param {object} game
   * @param {(x: number, y: number, z: number) => void} trigger - sets off what a trigger at a cell triggers
   * @param {(x: number, y: number, z: number) => void} plinthTripped - the dungeon's own links of a tripped plinth (escape run boulders)
   */
  constructor(game, trigger, plinthTripped) {
    this.g = game; this.trigger = trigger; this.plinthTripped = plinthTripped;
    this.moving = []; // sliding stones on the way: {cells: [[x, y, z, id]], dir: -1 | 1, row, t}
  }

  /** Query. Whether stones are moving. */
  get busy() { return this.moving.length > 0; }

  /**
   * Command. Right click on a block (interact.js through vast/runtime.js). True when it was a dungeon thing.
   *
   * @param {{x: number, y: number, z: number, id: number}} t - the target block
   * @param {object|null} held - the held item's definition
   */
  use(t, held) {
    const trap = trapOf(t.id);
    if (!trap) return false;
    if (trap.type === "plinth") return this.usePlinth(t, trap, held);
    if (trap.type === "lever") { this.useLever(t, trap); return true; }
    if (trap.type === "keydoor") return this.useDoor(t, held);
    return false;
  }

  /** Command. Takes the relic or the bag off a plinth, or puts a bag on an empty one. */
  usePlinth(t, trap, held) {
    const g = this.g, w = g.world, key = blocks[t.id].key.replace(/_(idol|bag)$/, ""), at = [t.x + 0.5, t.y + 1, t.z + 0.5];
    const survival = g.player.mode !== "creative", hasBag = held?.key === "dg_sand_bag";
    if (trap.state === "empty") {
      if (!hasBag) { g.say("An empty plinth. Its top is worn, as if something heavy stood on it."); return true; }
      if (survival) g.inventory.remove("dg_sand_bag", 1);
      w.setBlock(t.x, t.y, t.z, ID[`${key}_bag`]);
      g.sound("dg_plate", ...at);
      return true;
    }
    if (trap.state === "bag") {
      w.setBlock(t.x, t.y, t.z, ID[key]);
      g.inventory.add(ITEM.dg_sand_bag, 1);
      g.sound("dg_sand", ...at);
      this.trip(t.x, t.y, t.z);
      return true;
    }
    const relic = relicAt(trap.kind, t.x, t.y, t.z);
    g.inventory.add(ITEM[relic], 1);
    g.sound("dg_relic", ...at);
    g.say(`You take the ${items[ITEM[relic]].name}.`);
    if (hasBag) {
      if (survival) g.inventory.remove("dg_sand_bag", 1);
      w.setBlock(t.x, t.y, t.z, ID[`${key}_bag`]);
      return true;
    }
    w.setBlock(t.x, t.y, t.z, ID[key]);
    this.trip(t.x, t.y, t.z);
    return true;
  }

  /** Command. A plinth lost its weight: it rises with a clunk and trips its trigger and the dungeon's links. */
  trip(x, y, z) {
    this.g.sound("dg_tip", x + 0.5, y + 0.5, z + 0.5);
    this.trigger(x, y, z);
    this.plinthTripped(x, y, z);
  }

  /** Command. Pushes a hidden lever in (or lets it out) and sets off its neighbours. */
  useLever(t, trap) {
    const g = this.g, key = blocks[t.id].key.replace(/_in$/, "");
    g.world.setBlock(t.x, t.y, t.z, ID[trap.down ? key : `${key}_in`]);
    g.sound("dg_lever", t.x + 0.5, t.y + 0.5, t.z + 0.5);
    this.trigger(t.x, t.y, t.z);
  }

  /** Command. Opens a keyhole door with a temple key; without one it only rattles. */
  useDoor(t, held) {
    const g = this.g;
    if (held?.key !== "dg_key") { g.sound("dg_locked", t.x + 0.5, t.y + 0.5, t.z + 0.5); g.say("Locked. The keyhole is shaped like a temple key."); return true; }
    if (g.player.mode !== "creative") g.inventory.remove("dg_key", 1);
    for (const [x, y, z] of joined(g.world, t.x, t.y, t.z, id => trapOf(id)?.type === "keydoor")) g.world.setBlock(x, y, z, 0);
    g.sound("dg_unlock", t.x + 0.5, t.y + 0.5, t.z + 0.5);
    return true;
  }

  /** Command. A sliding stone was triggered: its whole joined group starts sinking (or rising, when it already sank). */
  slide(x, y, z) {
    const w = this.g.world, cells = joined(w, x, y, z, id => trapOf(id)?.type === "slide").map(c => [...c, w.getBlock(...c)]);
    if (this.moving.some(m => m.cells.some(c => c[0] === x && c[1] === y && c[2] === z))) return;
    this.moving.push({cells, dir: -1, row: 0, t: 0});
    this.g.sound("dg_slide", x + 0.5, y + 0.5, z + 0.5);
  }

  /** Command. One frame: moving stones sink a row every SLIDE_ROW_SECONDS until SINK_ROWS down. */
  update(dt) {
    const w = this.g.world;
    this.moving = this.moving.filter(m => {
      if ((m.t += dt) < SLIDE_ROW_SECONDS) return true;
      m.t = 0;
      const top = Math.max(...m.cells.map(c => c[1]));
      for (const c of m.cells) if (c[1] === top) w.setBlock(c[0], c[1], c[2], 0);
      m.cells = m.cells.filter(c => c[1] !== top);
      return ++m.row < SINK_ROWS && m.cells.length > 0;
    });
  }

  /** Command. Forgets moving stones. */
  clear() { this.moving = []; }
}
