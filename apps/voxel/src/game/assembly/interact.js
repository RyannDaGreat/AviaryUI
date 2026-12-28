/**
 * Mining, placing and using blocks of assemblies. The interaction code (interact.js) finds the aimed target with `Assemblies.aim`; when that
 * is a block of an assembly (cells in the assembly's local space) or a part of a system (a tether chain link) it hands the clicks to these
 * functions instead of the static-world code. They reuse the interaction code's own helpers (break time, chip colour, tool wear).
 */
import {blocks, ID, placedId, facingOfYaw, FACING_NAMES, TILE_COLOR} from "../blocks.js";
import {soundOf} from "../combat.js";
import {lootFor} from "../loot.js";
import {hexRgb} from "../color.js";
import {CRACK_STAGES} from "../render.js";
import {EXHAUSTION} from "../saturation.js";
import {sitInAssembly} from "../furniture/sit.js";

/** Creative mode breaks at this repeat interval while the button is held (the same value interact.js uses). */
const CREATIVE_REPEAT = 0.2;
/** Seconds between mining sounds and swings. */
const MINING_TICK = 0.22;

/** Pure function. Identity of an aimed thing, so mining progress resets when the target changes. @example hitKey({kind: "block", asm: {id: 3}, x: 1, y: 2, z: 3}) // "3:1,2,3" */
export const hitKey = hit => hit.kind === "block" ? `${hit.asm.id}:${hit.x},${hit.y},${hit.z}` : `${hit.owner.id}:${hit.x}`;

/** Query. Chip colour of a block definition. */
function chipRgb(def) {
  const name = def.tileNames[2] ?? def.tileNames[0];
  return hexRgb(TILE_COLOR[name] ?? def.color);
}

/** Query. World position of the centre of an aimed target. */
function targetCentre(hit) { return hit.kind === "block" ? hit.asm.toWorld([hit.x + 0.5, hit.y + 0.5, hit.z + 0.5]) : hit.centre; }

/**
 * Command. Left button held on a block of an assembly (or a chain link): mining progress, crack, drops, tool wear.
 *
 * @param {object} manager - Assemblies
 * @param {object} interact - the Interact instance
 * @param {number} dt
 * @param {object|null} held - item definition in hand
 */
export function mine(manager, interact, dt, held) {
  const g = manager.g, t = interact.asmTarget, creative = g.player.mode === "creative";
  const def = blocks[t.id];
  if (def.hardness < 0) { interact.mining = null; return; }
  const key = hitKey(t);
  if (creative) {
    if (interact.repeat <= 0 || g.input.wasPressed("attack")) { breakHit(manager, interact, t, true); interact.repeat = CREATIVE_REPEAT; g.hand.swingNow(); }
    interact.repeat -= dt;
    return;
  }
  if (!interact.mining || interact.mining.key !== key) interact.mining = {key, progress: 0, tick: 0};
  const {time, harvest} = interact.breakTime(def, held), c = targetCentre(t);
  interact.mining.progress += dt / time;
  interact.mining.tick -= dt;
  if (interact.mining.tick <= 0) {
    interact.mining.tick = MINING_TICK; g.hand.swingNow();
    g.sound(`dig_${soundOf(t.id)}`, c[0], c[1], c[2], {volume: 0.7});
    g.particles.chips(c[0] - 0.5, c[1] - 0.5, c[2] - 0.5, chipRgb(def), 3, 2);
  }
  if (interact.mining.progress >= 1) {
    interact.mining = null;
    breakHit(manager, interact, t, harvest);
    if (held?.kind === "tool" && interact.wearHeld(1)) g.say("Your tool broke");
    g.player.exhaust(EXHAUSTION.mine);
  }
}

/** Command. Breaks the aimed block (sound, chips, drops, container contents), or snaps the aimed chain. */
export function breakHit(manager, interact, hit, harvest) {
  const g = manager.g;
  if (hit.kind !== "block") { hit.owner.breakHit(hit, harvest); return; }
  const asm = hit.asm, id = asm.blockAt(hit.x, hit.y, hit.z);
  if (id <= 0) return;
  const def = blocks[id], c = asm.toWorld([hit.x + 0.5, hit.y + 0.5, hit.z + 0.5]);
  g.sound(`break_${soundOf(id)}`, c[0], c[1], c[2]);
  g.particles.chips(c[0] - 0.5, c[1] - 0.5, c[2] - 0.5, chipRgb(def), 12, 3.2);
  if (def.container) spillContainer(g, asm, hit, c);
  if (g.player.mode === "survival") g.dropBlock(c[0] - 0.5, c[1] - 0.5, c[2] - 0.5, id, harvest);
  asm.setBlock(hit.x, hit.y, hit.z, 0);
}

/** Query. Key of a container's slots in `game.containers`; cells of assemblies never clash with world cells. */
const containerKey = (asm, x, y, z) => `a${asm.id}:${x},${y},${z}`;

/** Command. A broken container throws its contents out. */
export function spillContainer(g, asm, hit, c) {
  const key = containerKey(asm, hit.x, hit.y, hit.z), slots = g.containers.get(key);
  if (!slots) return;
  for (const s of slots) if (s) g.drops.spawn(s, c);
  g.containers.delete(key);
}

/**
 * Command. Right button aimed at an assembly: doors, work stations, containers, then placing the held block.
 *
 * @returns {boolean} whether the click was used (false lets the ordinary code handle other held items, such as food)
 */
export function use(manager, interact, held) {
  const g = manager.g, t = interact.asmTarget, p = g.player;
  if (t.kind !== "block") return false;
  const asm = t.asm, def = blocks[t.id], c = targetCentre(t);
  if (!(p.sneaking && held)) {
    const helmHere = def.helm || asm.controller?.helmAnywhere; // a helm block, or any part of a craft whose whole hull is the way in (the submarine)
    if (helmHere && p.sneaking && asm.controller?.sneakUse) return asm.controller.sneakUse(manager, asm); // sneak and right click a helm: set a boat's hull down as blocks, pack a balloon or a submarine up
    if (helmHere && asm.controller?.drive) { manager.takeHelm(asm); g.hand.swingNow(); return true; }
    if (def.seat && asm.canSit) { // a seat of a ship: the ship may first ask for something (a fare: space/crew/ride.js), and says no by returning false
      if (!asm.onSeat || asm.onSeat(t)) sitInAssembly(g, asm, t);
      g.hand.swingNow();
      return true;
    }
    if (def.station && def.station !== "cot") { g.emit("open-station", def.station); g.sound("ui_open", undefined, undefined, undefined, {volume: 0.5}); return true; }
    if (def.container) { openContainer(g, asm, t); g.sound("chest_open", c[0], c[1], c[2]); return true; }
    if (def.shape === "door") { toggleDoor(g, asm, t, def, c); return true; }
    if (def.elev && g.elevators.useInAsm(asm, t)) return true; // the console of a car on its way
  }
  if (held?.kind !== "block") return false;
  return place(manager, interact, held, t);
}

/** Command. Opens a crate-like block of an assembly (loot is made on the first opening, like world containers). */
function openContainer(g, asm, t) {
  const key = containerKey(asm, t.x, t.y, t.z);
  if (!g.containers.has(key)) g.containers.set(key, lootFor(g.seed, t.x + asm.id * 997, t.y, t.z, blocks[t.id].loot ?? "crate"));
  g.openCrate = {x: t.x, y: t.y, z: t.z, slots: g.containers.get(key)};
  g.emit("open-crate", g.openCrate);
}

/** Command. Opens or closes a door of an assembly. */
function toggleDoor(g, asm, t, def, c) {
  const name = FACING_NAMES[def.facing];
  asm.setBlock(t.x, t.y, t.z, ID[def.open ? `door_${name}` : `door_open_${name}`]);
  g.sound(def.open ? "door_close" : "door_open", c[0], c[1], c[2]);
}

/**
 * Query. Whether a block may go in a local cell of an assembly: the cell is free (air or replaceable) and no body of the player or a creature would be inside it.
 *
 * @param {object} manager @param {object} asm @param {number} id - the block to place
 * @param {number} lx @param {number} ly @param {number} lz
 */
export function canPlaceIn(manager, asm, id, lx, ly, lz) {
  const here = asm.blockAt(lx, ly, lz);
  if (here !== 0 && !blocks[here].replaceable) return false;
  if (blocks[id].solid) {
    const g = manager.g;
    if (asm.bodyInCell(g.player.body, lx, ly, lz)) return false;
    if (g.mobs.list.some(m => asm.bodyInCell(m.body, lx, ly, lz))) return false;
  }
  return true;
}

/** Command. Places the held block on the aimed face of an assembly. Returns true when something was placed. */
function place(manager, interact, held, t) {
  const g = manager.g, asm = t.asm, def = blocks[held.block];
  const into = blocks[t.id].replaceable && !blocks[t.id].liquid;
  const x = into ? t.x : t.x + t.nx, y = into ? t.y : t.y + t.ny, z = into ? t.z : t.z + t.nz;
  const facing = facingOfYaw(g.player.yaw - asm.yaw);
  const id = placedId(def, into ? {nx: 0, ny: 1, nz: 0, fy: 0} : t, facing);
  if (id === null || id === undefined || !canPlaceIn(manager, asm, id, x, y, z)) return true;
  if (asm.setBlock(x, y, z, id) === -1) return true;
  const c = asm.toWorld([x + 0.5, y + 0.5, z + 0.5]);
  g.sound(blocks[id].light ? "torch_place" : `place_${soundOf(id)}`, c[0], c[1], c[2]);
  g.hand.swingNow();
  if (blocks[id].container) g.containers.set(containerKey(asm, x, y, z), Array(27).fill(null));
  if (g.player.mode === "survival") g.inventory.takeOne(g.inventory.selected);
  return true;
}

/** Command. Draws the outline and crack around the aimed block of an assembly (or the box of a chain link). */
export function showTarget(manager, interact) {
  const r = manager.g.renderer, t = interact.asmTarget;
  const stage = interact.mining && interact.mining.key === hitKey(t) ? Math.min(CRACK_STAGES - 1, Math.floor(interact.mining.progress * CRACK_STAGES)) : -1;
  if (t.kind !== "block") { r.setTargetOriented(t.centre, t.size, [0, 0, 0, 1], stage); return; }
  const def = blocks[t.id], list = def.boxes ?? [[0, 0, 0, 16, 16, 16]];
  const lo = [16, 16, 16], hi = [0, 0, 0];
  for (const b of list) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], b[a]); hi[a] = Math.max(hi[a], b[a + 3]); }
  const centre = t.asm.toWorld([t.x + (lo[0] + hi[0]) / 32, t.y + (lo[1] + hi[1]) / 32, t.z + (lo[2] + hi[2]) / 32]);
  r.setTargetOriented(centre, [(hi[0] - lo[0]) / 16, (hi[1] - lo[1]) / 16, (hi[2] - lo[2]) / 16], t.asm.quat, stage);
}
