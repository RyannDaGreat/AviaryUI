/**
 * Nature at run time: snow that slowly builds up while it snows, and footprints of the player and the creatures in snow, sand and mud.
 * The weather itself (when it snows, the flakes that fall) belongs to weather/: `strength` here is the snowfall at the player from there. Created once by the game (`game.nature`); `reset()` is called whenever a world starts or stops.
 * Snow built here is not written to the save (`setBlock(..., false)`): a column that unloads and comes back is generated afresh.
 */
import {blocks, ID} from "../blocks.js";
import {MAX_Y} from "../constants.js";
import {Footprints, PRINT} from "./footprints.js";
import {SNOW_LEVELS} from "./blockdefs.js";
import {CommandError} from "../commands.js";
import {coldNow, thaws} from "../seasons.js";

/** How fast the local snow share (how cold the place is) moves towards its target, per second. */
const HERE_RATE = 0.5;
/** Fade clock speed of footprints in a snowstorm at full strength (1 means real time). */
const SNOW_FADE_RATE = 5;
/** Snow height builds at this many random column picks per second at full strength, within this radius around the player. */
const PICKS_PER_SECOND = 60, PICK_RADIUS = 40;
/** How high above the player the column scan starts, and how far below. Snow only falls where the sky is open to these. */
const SCAN_UP = 28, SCAN_DOWN = 60;
/** The thaw (spring and summer of the season clock) takes snow off at this share of the build-up's pick rate: a day of sun clears what a storm laid. */
const MELT_SHARE = 0.5;
/** Blocks a walker's feet may sit inside the surface and still count as standing on it (floating point slack in the physics). */
const FEET_SINK = 0.02;
/** Height of one snow layer level in blocks (2/16). */
const LAYER_STEP = 0.125;
/** How deep a fresh print is by surface, in pixels (1/16 block): a foot sinks deepest into snow. The hole shows the surface block's own tile. */
const PRINT_DEPTH = {snow: 3, sand: 2, mud: 2};
/** Highest light level (light values are 0..15). */
const MAX_LIGHT = 15;
/** Surface blocks that take prints, by block id: snowy ground, sand, mud. */
const SURFACE_OF = new Map([[ID.snow, "snow"], [ID.packedsnow, "snow"], [ID.snowdirt, "snow"], [ID.sand, "sand"], [ID.redsand, "sand"], [ID.mud, "mud"], [ID.peat, "mud"]]);
/** Print shape and size by creature kind (default paw). Flyers leave none. */
const PRINT_OF = {
  waddler: [PRINT.FOOT, 0.4], finch: [PRINT.BIRD, 0.22], gnome: [PRINT.BOOT, 0.34], deer: [PRINT.HOOF, 0.3], goat: [PRINT.HOOF, 0.26], horse: [PRINT.HOOF, 0.4],
  sheep: [PRINT.HOOF, 0.26], fluffback: [PRINT.HOOF, 0.28], boulderback: [PRINT.HOOF, 0.5], dog: [PRINT.PAW, 0.26], cat: [PRINT.PAW, 0.2], puddlehop: [PRINT.PAW, 0.2],
  sporeling: [PRINT.FOOT, 0.3], mite: [PRINT.BIRD, 0.2],
};
/** The player's print: a penguin foot this big, one print every PLAYER_STRIDE blocks of walking, alternating sides. */
const PLAYER_PRINT = 0.5, PLAYER_STRIDE = 0.85;
/** A creature leaves a print every STRIDE_PER_WIDTH of its body widths walked, but never closer than MIN_STRIDE blocks. */
const STRIDE_PER_WIDTH = 1.4, MIN_STRIDE = 0.45;
/** Prints sit this far to the side of the walking line (share of print size), left and right alternately. */
const SIDE_OFFSET = 0.3;
/** Only creatures within this many blocks of the player leave prints (the rest are far from any camera). */
const MOB_PRINT_RADIUS = 48;

/** The nature runtime of one game. */
export class Nature {
  /** @param {import("../game.js").Game} game */
  constructor(game) {
    this.g = game;
    this.prints = new Footprints(game.renderer.scene, game.renderer.uniforms);
    this.reset();
  }

  /** Command. Forgets prints and trails: a world started or stopped. */
  reset() {
    this.here = 0; this.steppers = new Map();
    this.prints.clear();
    this.listening = null;
  }

  /** Query. Snowfall 0..1 now at the player (from the weather map; 0 while weather is off). */
  get strength() { return this.g.weather.active ? this.g.weather.local.snow : 0; }

  /** Command. Advances snow build-up and footprints. Call every frame with the frame time. */
  update(dt) {
    const g = this.g, w = g.world, p = g.player;
    if (!w) return;
    if (this.listening !== w) { w.on("block", (x, y, z) => this.prints.clearCell(x, z)); this.listening = w; }
    const b = p.body;
    const here = w.terrain.profile(Math.floor(b.x), Math.floor(b.z));
    const hereTarget = g.weather.coldAt(here, b.y);
    this.here += (hereTarget - this.here) * Math.min(1, dt * HERE_RATE);
    const s = this.strength;
    this.prints.update(dt, 1 + (SNOW_FADE_RATE - 1) * s, [b.x, b.y, b.z]);
    if (!g.net.running) { if (s > 0.02) this.buildUp(dt, s); else this.melt(dt); }
    this.stepAll(dt);
  }

  /** Command. Picks random columns near the player and adds a layer of snow where it is cold, up to a full 7 layers. */
  buildUp(dt, strength) {
    const picks = Math.floor(dt * PICKS_PER_SECOND * strength + Math.random());
    for (let n = 0; n < picks; n++) {
      const top = this.randomTop();
      if (!top) continue;
      const p = this.g.world.terrain.profile(top.x, top.z);
      if (this.g.weather.coldAt(p, top.y) <= 0) continue;
      this.addSnowAt(top.x, top.y, top.z, top.id);
    }
  }

  /** Command. The thaw: picks random columns near the player and takes a layer off snow where it is not cold, in the spring and summer of the season clock (seasons.js thaws). Not saved, like the build-up. */
  melt(dt) {
    const w = this.g.world, phase = this.g.seasons.phase;
    if (phase === undefined) return;
    const picks = Math.floor(dt * PICKS_PER_SECOND * MELT_SHARE + Math.random());
    for (let n = 0; n < picks; n++) {
      const top = this.randomTop(), level = top && blocks[top.id].snowLevel;
      if (!level) continue;
      const p = w.terrain.profile(top.x, top.z);
      if (!thaws(p.season, phase) || coldNow(p.biome, top.y, p.season, phase) > 0) continue;
      w.setBlock(top.x, top.y, top.z, level > 1 ? ID[`snow_layer_${level - 1}`] : 0, false);
    }
  }

  /** Query. The topmost block of a random column within PICK_RADIUS of the player, as {x, y, z, id}, or null (open air all the way down, or a column with no ground in reach). */
  randomTop() {
    const w = this.g.world, b = this.g.player.body;
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * PICK_RADIUS;
    const x = Math.floor(b.x + Math.cos(a) * r), z = Math.floor(b.z + Math.sin(a) * r);
    let y = Math.min(MAX_Y - 2, Math.floor(b.y) + SCAN_UP);
    const floor = Math.max(1, y - SCAN_UP - SCAN_DOWN);
    let id = 0;
    for (; y >= floor; y--) { id = w.getBlock(x, y, z); if (id !== 0) break; }
    return id <= 0 || y < floor ? null : {x, y, z, id};
  }

  /** Command. One flake of build-up on the topmost block (x, y, z) of a column: raises a snow layer or starts one above it. */
  addSnowAt(x, y, z, id) {
    const w = this.g.world, def = blocks[id];
    if (def.snowLevel) {
      // deeper snow compacts, so it builds more slowly: level k grows with chance 1 / (1 + k / 2)
      if (def.snowLevel < SNOW_LEVELS && Math.random() < 1 / (1 + def.snowLevel / 2)) w.setBlock(x, y, z, ID[`snow_layer_${def.snowLevel + 1}`], false);
      return;
    }
    if (def.liquid !== null || (!def.opaque && !def.leaf)) return;
    const above = w.getBlock(x, y + 1, z);
    if (above === 0 || (above > 0 && blocks[above].replaceable && blocks[above].liquid === null)) w.setBlock(x, y + 1, z, ID.snow_layer_1, false);
  }

  /**
   * Query. The surface a walker at (x, y, z) stands on if it takes prints: {top, depth, block} (top = y of the surface, depth of a fresh print in pixels,
   * block = id of the block pressed into), else null.
   *
   * @param {number} x @param {number} y @param {number} z - world position of the feet
   */
  surfaceAt(x, y, z) {
    const w = this.g.world, fx = Math.floor(x), fz = Math.floor(z);
    const feet = w.getBlock(fx, Math.floor(y + FEET_SINK), fz);
    if (feet > 0 && blocks[feet].snowLevel) return {top: Math.floor(y + FEET_SINK) + blocks[feet].snowLevel * LAYER_STEP, depth: PRINT_DEPTH.snow, block: feet};
    const below = w.getBlock(fx, Math.floor(y - FEET_SINK), fz);
    const kind = SURFACE_OF.get(below);
    return kind ? {top: Math.floor(y - FEET_SINK) + 1, depth: PRINT_DEPTH[kind], block: below} : null;
  }

  /** Command. Prints for the player and for creatures near them. */
  stepAll(dt) {
    const g = this.g, p = g.player;
    if (!p.flying && !p.dead) this.step("player", p.body, PRINT.FOOT, PLAYER_PRINT, PLAYER_STRIDE);
    const seen = new Set(["player"]);
    for (const m of g.mobs.list) {
      if (m.def.fly || Math.hypot(m.body.x - p.body.x, m.body.z - p.body.z) > MOB_PRINT_RADIUS) continue;
      const [kind, size] = PRINT_OF[m.kind] ?? [PRINT.PAW, 0.24];
      this.step(m, m.body, kind, size, Math.max(MIN_STRIDE, m.body.w * STRIDE_PER_WIDTH));
      seen.add(m);
    }
    for (const key of this.steppers.keys()) if (!seen.has(key)) this.steppers.delete(key);
  }

  /** Command. Leaves a print when a walker has moved one stride since its last one. */
  step(key, body, kind, size, stride) {
    let s = this.steppers.get(key);
    if (!s) { s = {x: body.x, z: body.z, side: 1}; this.steppers.set(key, s); }
    if (!body.onGround) return;
    const dx = body.x - s.x, dz = body.z - s.z, d = Math.hypot(dx, dz);
    if (d < stride) return;
    const surface = this.surfaceAt(body.x, body.y, body.z);
    s.x = body.x; s.z = body.z;
    if (!surface) return;
    const yaw = Math.atan2(dx, -dz), side = s.side; s.side = -side;
    const off = size * SIDE_OFFSET * side;
    const l = this.g.world.getLight(Math.floor(body.x), Math.floor(surface.top), Math.floor(body.z));
    this.prints.add(body.x + Math.cos(yaw) * off, surface.top, body.z + Math.sin(yaw) * off, yaw, kind, side, size, surface.block, [l.sky / MAX_LIGHT, l.r / MAX_LIGHT, l.g / MAX_LIGHT, l.b / MAX_LIGHT], surface.depth);
  }

  /** Query. The footprints for the save file (see Footprints.toJSON). */
  toJSON() { return this.prints.toJSON(); }

  /** Command. Restores the footprints of a saved world. */
  fromJSON(list) { this.prints.fromJSON(list ?? []); }

  /** Command. Removes the effects from the scene. */
  dispose() { this.prints.dispose(); }
}

/**
 * Command. Registers the /snow chat command.
 *
 * @param {import("../commands.js").CommandRegistry} registry
 */
export function registerNatureCommands(registry) {
  registry.register({name: "snow", usage: "/snow [on|off|auto|clear]", help: "Show the snowfall here, or set the weather: on makes it snow, off clears the sky, auto lets the weather map run (the same as /weather). clear wipes footprints.",
    run: (game, args) => {
      if (!args.length) return `Snow strength here ${game.nature.strength.toFixed(2)}${game.weather.active ? "" : " (weather is off in Settings)"}.`;
      if (args[0] === "clear") { game.nature.prints.clear(); return "Footprints cleared."; }
      if (!["on", "off", "auto"].includes(args[0])) throw new CommandError(`Use /snow on, off, auto or clear (not "${args[0]}").`);
      if (!game.weather.active) throw new CommandError("Weather is off (Settings), so nothing snows.");
      game.weather.set({on: "snow", off: "clear", auto: "auto"}[args[0]]);
      return `Snow set to ${args[0]}.`;
    },
    complete: (game, index) => index === 0 ? ["on", "off", "auto", "clear"] : []});
}
