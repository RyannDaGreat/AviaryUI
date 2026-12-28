/**
 * The hot-air balloon: a wicker basket under a striped envelope, built as an assembly (the airship's way: you walk in, take the helm, it carries you). It has no engine.
 * Fire in the burner (Space) heats the air in the envelope and lifts it; the vent (Shift) lets heat out; heat leaks away on its own, so a balloon that is left alone settles.
 * It drifts with the wind, and the wind is not the same at every height: it turns and changes speed from layer to layer (`windAloft`), so you steer by choosing your height.
 * A and D turn the basket slowly (to look around); they do not steer.
 *
 * Local frame as the airship: the bow points to -z (yaw 0 faces north), the pivot cell (0, 0, 0) is the middle of the basket floor (the floor is the layer y = 0), you stand at y = 1.
 * The Ship Helm is the control stand at `HELM_CELL`. A balloon is made by placing the Hot-Air Balloon item on the ground (`placeBalloon`) and packed up again with sneak and right click on the helm.
 */
import {Assembly} from "./assembly.js";
import {VoxelGrid} from "./grid.js";
import {quatFromYaw} from "./math.js";
import {overlapCount} from "./sweep.js";
import {approach} from "./airship.js";
import {blocks, ID, SOLID} from "../blocks.js";
import {surfaceY} from "../waterline.js";
import {lifeless} from "../space/air.js";
import {addSeats} from "../vehicles/seats.js";

/** Kind of the assembly (saving and loading pick the code by it) and the item that places it. */
export const BALLOON_KIND = "balloon", BALLOON_ITEM = "hot_air_balloon";
/** Cell of the helm, in the front of the basket. */
export const HELM_CELL = [0, 1, -1];
/** Where the pilot stands (feet point): in the middle of the basket floor, behind the helm. */
export const HELM_SEAT = [0.5, 1, 0.5];
/** The burner's lantern: the cell it hangs in, and the cell of its flame (blocks above the top of the lantern). */
const BURNER_CELL = [0, 4, 0];
/** The envelope: centre and radii (x, y, z) of the outer ellipsoid in blocks, and the thickness of the cloth. */
const ENVELOPE = {c: [0, 13, 0], r: [5, 6.5, 5], thick: 1};
/** Stripes: the envelope is cut into this many wedges around the vertical axis, coloured in turn. */
const STRIPES = 8;
/** Heat: 0 is cold air, 1 is the burner roaring. The balloon hovers at HOVER_HEAT; above it climbs, below it sinks. Per second: how fast the burner heats, the vent cools, the envelope leaks heat. */
const HOVER_HEAT = 0.5, BURN_RATE = 0.3, VENT_RATE = 0.4, LEAK_RATE = 0.03;
/** Top vertical speed (blocks per second) at full heat (it is the same, negative, at no heat), and how fast the real speed follows the target (per second: a balloon is slow to answer). */
const CLIMB_MAX = 4, CLIMB_EASE = 0.8;
/** How fast the balloon takes up the speed of the wind (per second), how fast the ground takes its speed away (per second), and the share of a second it counts as grounded after it touched the ground (nothing blows it along the ground). */
const DRIFT_EASE = 0.25, GROUND_FRICTION = 4, GROUND_HOLD = 0.3;
/** Turn rate of the basket on A and D (radians per second) and how fast it eases. */
const TURN_RATE = 0.35, TURN_EASE = 1.5;
/** Wind: a layer of this height (blocks) has its own wind; the turn of a layer's wind against the weather's wind is at most MAX_TURN radians either way; the speed of a layer is between these shares of the base. */
const LAYER = 40, MAX_TURN = Math.PI * 0.9, SPEED_SHARE = [0.5, 1.5];
/** The base wind speed of the weather (blocks per second): a calm day still has this much aloft, and a full gale adds the second value. */
const CALM_SPEED = 1.5, GALE_SPEED = 6;
/** Flame particles while burning: seconds between puffs, colour, size, life, gravity (negative rises). Whoosh volume and the seconds between whooshes. */
const FLAME_PERIOD = 0.05, FLAME_RGB = [1, 0.65, 0.2], FLAME_SIZE = 0.25, FLAME_LIFE = 0.5, FLAME_GRAVITY = -3, WHOOSH_VOLUME = 0.4, WHOOSH_PERIOD = 1.2;
/** Water under the basket holds it up: how fast it is pushed to the surface (per second of the depth). */
const WATER_PUSH = 3;
const HINT = "Balloon: Space burns and rises, Shift vents and sinks, A and D turn the basket, right click lets go. The wind decides the way: each height has its own. Sneak and right click the helm to pack it up";

/**
 * Pure function. A deterministic number 0..1 for a whole number (the same for every world and player).
 * @example hash01(3) === hash01(3) // true
 */
const hash01 = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

/** Pure function. Smooth 0..1 ramp. @example smoothstep(0.5) // 0.5 */
const smoothstep = f => f * f * (3 - 2 * f);

/**
 * Pure function. The wind at a height: the weather's wind direction turned by an amount that is different in every layer of LAYER blocks and blended smoothly between layers, with a
 * speed that also differs by layer. Layer 0 (the ground and the lowlands) follows the weather: a balloon that stays low goes where the leaves blow.
 *
 * @param {{x: number, z: number, strength: number}} base - the weather's wind: unit direction (x, z) and strength 0..1
 * @param {number} y - height in blocks
 * @returns {number[]} [vx, vz], blocks per second
 *
 * @example windAloft({x: 1, z: 0, strength: 0}, 0).map(Math.round) // [2, 0]: a calm day, layer 0 goes with the weather's wind
 * @example windAloft({x: 1, z: 0, strength: 0}, 2 * 40 + 20).join() !== windAloft({x: 1, z: 0, strength: 0}, 20).join() // true: another layer, another wind
 */
export function windAloft(base, y) {
  const k = Math.floor(y / LAYER), f = smoothstep(y / LAYER - k);
  const layer = i => i <= 0 ? {turn: 0, share: 1} : {turn: (hash01(i) * 2 - 1) * MAX_TURN, share: SPEED_SHARE[0] + hash01(i + 0.5) * (SPEED_SHARE[1] - SPEED_SHARE[0])};
  const a = layer(k), b = layer(k + 1);
  const turn = a.turn + (b.turn - a.turn) * f, share = a.share + (b.share - a.share) * f;
  const speed = (CALM_SPEED + (GALE_SPEED - CALM_SPEED) * base.strength) * share, c = Math.cos(turn), s = Math.sin(turn);
  return [(base.x * c - base.z * s) * speed, (base.x * s + base.z * c) * speed];
}

/**
 * Pure function. The heat after dt seconds: the burner heats while `burn`, the vent cools while `vent`, and the envelope always leaks. Heat stays between 0 (cold) and 1 (full).
 *
 * @example stepHeat(0.5, true, false, 1) // 0.77: a second of fire
 * @example stepHeat(0.5, false, true, 1) // 0.07: a second of venting
 * @example stepHeat(0.5, false, false, 10) // 0.2: it settles on its own
 */
export const stepHeat = (heat, burn, vent, dt) => Math.min(1, Math.max(0, heat + ((burn ? BURN_RATE : 0) - (vent ? VENT_RATE : 0) - LEAK_RATE) * dt));

/**
 * Pure function. The vertical speed a heat asks for: nothing at HOVER_HEAT, CLIMB_MAX at full heat, -CLIMB_MAX at none.
 * @example climbTarget(0.5) // 0
 * @example climbTarget(1) // 4
 * @example climbTarget(0) // -4
 */
export const climbTarget = heat => (heat - HOVER_HEAT) / HOVER_HEAT * CLIMB_MAX;

/**
 * Pure function. The blocks of the balloon as [x, y, z, id] local cells: a plank floor with a rope-rail rim (a gap at the back to step in), corner posts, the helm in front,
 * a lantern for the burner under the opening of the envelope, ropes up to a striped shell of cloth.
 *
 * @returns {number[][]}
 *
 * @example balloonBlocks().some(b => b[3] === ID.ship_helm) // true
 */
export function balloonBlocks() {
  const cells = new Map(), put = (x, y, z, id) => cells.set(`${x},${y},${z}`, [x, y, z, id]);
  for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) put(x, 0, z, ID.oak_planks);
  for (let i = -1; i <= 1; i++) for (const [x, z] of [[i, -1], [i, 1], [-1, i], [1, i]]) if (!(x === 0 && z === 1)) put(x, 1, z, ID.rope_rail);
  for (const x of [-1, 1]) for (const z of [-1, 1]) { put(x, 1, z, ID.fence); put(x, 2, z, ID.fence); put(x, 3, z, ID.fence); for (let y = 4; y <= 6; y++) put(x, y, z, ID.rope_rail); }
  put(...HELM_CELL, ID.ship_helm);
  put(...BURNER_CELL, ID.lantern);
  for (let y = 5; y <= 6; y++) put(0, y, 0, ID.rope_rail);
  const {c, r, thick} = ENVELOPE, inner = r.map(v => v - thick);
  const d = (x, y, z, radii) => ((x - c[0]) / radii[0]) ** 2 + ((y + 0.5 - c[1]) / radii[1]) ** 2 + ((z - c[2]) / radii[2]) ** 2;
  for (let x = -r[0]; x <= r[0]; x++) for (let y = Math.floor(c[1] - r[1]); y <= Math.ceil(c[1] + r[1]); y++) for (let z = -r[2]; z <= r[2]; z++) {
    if (d(x, y, z, r) > 1 || d(x, y, z, inner) <= 1) continue;
    const stripe = Math.floor((Math.atan2(z, x) + Math.PI) / (2 * Math.PI) * STRIPES);
    put(x, y, z, stripe % 2 ? ID.fluff_white : ID.fluff_red);
  }
  return [...cells.values()];
}

/** Query. Grid of the balloon's blocks. */
function balloonGrid() {
  const list = balloonBlocks(), grid = new VoxelGrid(VoxelGrid.yOffsetFor(Math.min(...list.map(b => b[1]))));
  for (const [x, y, z, id] of list) grid.set(x, y, z, id);
  return grid;
}

/** The balloon's controller: reads the helm's keys, heats and vents, drifts with the wind of its height, burns with a flame. */
export class BalloonController {
  /** @param {{yaw?: number, heat?: number, vx?: number, vy?: number, vz?: number}} [state] */
  constructor(state = {}) {
    this.yaw = state.yaw ?? 0; this.heat = state.heat ?? HOVER_HEAT; this.vx = state.vx ?? 0; this.vy = state.vy ?? 0; this.vz = state.vz ?? 0;
    this.turn = 0; this.keys = {burn: false, vent: false, turn: 0};
    this.hint = HINT;
    this.grounded = 0; this.flameClock = 0; this.whooshClock = 0;
  }

  /** Command. The player's keys while at the helm. */
  drive(dt, input) {
    void dt;
    this.keys = {burn: input.isDown("jump"), vent: input.isDown("sneak"), turn: (input.isDown("left") ? 1 : 0) - (input.isDown("right") ? 1 : 0)};
  }

  /** Query. The pilot's seat in the basket's frame (feet point): in the middle of the floor, behind the helm. The pilot is pinned there (assembly/pilot.js). */
  get seat() { return HELM_SEAT; }

  /** Command. The player let go of the helm. */
  release() { this.keys = {burn: false, vent: false, turn: 0}; }

  /** Command. A step (called by the assembly before it moves): heat, climb, the wind of this height, the turn; sets the velocity and the heading. */
  update(dt, asm) {
    const world = asm.manager.world, g = asm.manager.g, k = this.keys;
    if (dt <= 0) return;
    if (world.getBlock(Math.floor(asm.pos[0]), Math.floor(asm.pos[1]) - 1, Math.floor(asm.pos[2])) < 0) { asm.vel = [0, 0, 0]; return; } // the ground under it is not loaded: it must not fall through it
    this.heat = stepHeat(this.heat, k.burn, k.vent, dt);
    this.vy = approach(this.vy, climbTarget(this.heat), CLIMB_EASE, dt);
    this.grounded = Math.max(0, this.grounded - dt);
    const idAt = (x, y, z) => Math.max(0, world.getBlock(x, y, z)), water = surfaceY(idAt, asm.pos[0], asm.pos[2], asm.pos[1], 1);
    if (water !== null && asm.pos[1] < water) { this.vy = Math.max(this.vy, (water - asm.pos[1]) * WATER_PUSH); this.grounded = GROUND_HOLD; } // the basket floats on a lake
    const wind = this.grounded > 0 ? [0, 0] : windAloft(g.weather.wind, asm.pos[1]);
    const rate = this.grounded > 0 ? GROUND_FRICTION : DRIFT_EASE;
    this.vx = approach(this.vx, wind[0], rate, dt); this.vz = approach(this.vz, wind[1], rate, dt);
    this.turn = approach(this.turn, k.turn * TURN_RATE, TURN_EASE, dt);
    this.yaw += this.turn * dt;
    asm.vel = [this.vx, this.vy, this.vz];
    asm.quat = quatFromYaw(this.yaw); // upright: a tilted floor would make the riders' footing inexact
    this.flame(dt, asm, g);
  }

  /** Command. A move was cut back: the ground stops a descent (and the balloon counts as grounded), a wall or a ceiling stops that axis. */
  settled(dt, asm, blocked) {
    void dt; void asm;
    if (!blocked) return;
    if (blocked.axes[1]) { if (this.vy < 0) this.grounded = GROUND_HOLD; this.vy = 0; }
    if (blocked.axes[0]) this.vx = 0;
    if (blocked.axes[2]) this.vz = 0;
    if (blocked.turn) this.turn = 0;
  }

  /** Command. The flame and its roar while the burner is lit. */
  flame(dt, asm, g) {
    if (!this.keys.burn) { this.flameClock = 0; this.whooshClock = 0; return; }
    const top = asm.toWorld([BURNER_CELL[0] + 0.5, BURNER_CELL[1] + 1, BURNER_CELL[2] + 0.5]);
    this.flameClock -= dt; this.whooshClock -= dt;
    if (this.flameClock <= 0) {
      this.flameClock = FLAME_PERIOD;
      g.particles.add(top, [this.vx + (Math.random() - 0.5) * 0.5, this.vy + 2, this.vz + (Math.random() - 0.5) * 0.5], FLAME_RGB, FLAME_SIZE, FLAME_LIFE, FLAME_GRAVITY);
    }
    if (this.whooshClock <= 0) { this.whooshClock = WHOOSH_PERIOD; g.sound("whoosh", top[0], top[1], top[2], {volume: WHOOSH_VOLUME}); }
  }

  /** Command. Sneak and right click on the helm: pack the balloon up into its item (only on the ground and standing still). */
  sneakUse(manager, asm) {
    const g = manager.g;
    if (this.grounded <= 0 || Math.hypot(this.vx, this.vz) > 0.1) { g.say("Land the balloon first"); return true; }
    if (manager.helm === asm) manager.helm = null;
    const [x, y, z] = asm.pos;
    manager.remove(asm);
    g.drop(BALLOON_ITEM, 1, x, y + 1, z);
    g.sound("equip", x, y, z, {volume: 0.5});
    return true;
  }

  /** Query. The state a save keeps. */
  toJSON() { return {yaw: this.yaw, heat: this.heat, vx: this.vx, vy: this.vy, vz: this.vz}; }
}

/**
 * Command. Builds the balloon assembly (not added to the manager yet).
 *
 * @param {object} o
 * @param {number[]} o.pos - world position of the pivot cell's corner (the middle of the basket floor)
 * @param {number} [o.yaw] @param {number} [o.id] - assembly id when restoring
 * @param {object} [o.state] - controller state when restoring
 * @returns {Assembly}
 */
export function buildBalloon({pos, yaw = 0, id, state}) {
  const controller = new BalloonController({yaw, ...state});
  const asm = new Assembly({grid: balloonGrid(), pos, quat: quatFromYaw(controller.yaw), kind: BALLOON_KIND, name: "Hot-Air Balloon", id});
  asm.controller = controller;
  asm.sweep = true; // trees, hills and walls stop it (sweep.js)
  asm.shadowPeriod = 0.5;
  asm.regen = {name: BALLOON_KIND};
  addSeats(asm, "balloon"); // a figure in the basket whenever a crew is aboard (seats.js; nobody flies a balloon but you, so none shows today)
  return asm;
}

/** Command. Restores a saved balloon (registered with the manager as kind "balloon"): the built design, then the edits made since. */
export function restoreBalloon(json, assemblies) {
  const asm = buildBalloon({pos: json.pos, yaw: json.controller?.yaw ?? 0, id: json.id, state: json.controller ?? undefined});
  asm.setPose(json.pos, json.quat);
  for (const [key, id] of json.edits ?? []) { const [lx, ly, lz] = key.split(",").map(Number); asm.setBlock(lx, ly, lz, id); }
  return assemblies.add(asm);
}

/**
 * Command. Right click with the Hot-Air Balloon item on a block: sets the balloon up on the face aimed at, if there is room for the whole of it. Says why when there is none.
 *
 * @param {import("./manager.js").Assemblies} manager
 * @param {{x: number, y: number, z: number, nx: number, ny: number, nz: number, id: number}} t - the aimed block and face
 * @returns {boolean} whether the click was used
 */
export function placeBalloon(manager, t) {
  const g = manager.g;
  if (lifeless(g.world)) { g.say("A balloon needs air to float in"); return true; }
  if (!SOLID[t.id] || t.ny !== 1 || blocks[t.id].liquid) { g.say("Put the balloon down on flat ground"); return true; }
  const asm = buildBalloon({pos: [t.x, t.y + 1, t.z], yaw: g.player.yaw});
  asm.manager = manager;
  if (overlapCount(asm, manager.world, manager.list, 1) > 0) { g.say("No room for a balloon here: it needs open space about 11 blocks wide and 20 tall"); return true; }
  manager.add(asm);
  if (g.player.mode === "survival") g.inventory.takeOne(g.inventory.selected);
  g.sound("place_cloth", t.x, t.y + 1, t.z);
  g.say("Balloon ready. Step in and right click the helm");
  return true;
}
