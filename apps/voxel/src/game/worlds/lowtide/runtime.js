/**
 * The Low Tide runtime (an Age runtime, ages/manager.js): the tide clock and everything that hangs on it while you are in Low Tide.
 *
 * Each frame: the cycle clock advances, the tide level follows it (tide.js), the tide surface moves to it (surface.js), rooms near you fill
 * or drain (flood.js), the shaders' water line follows it (caustics, sea foam), and the day runs from the clock. Day 6 brings the Turn:
 * the wind reverses, gulls fly inland, the clock ticks, the horn sounds from past the horizon. The end of the Flood starts the next cycle:
 * the world is generated again with the next cycle number (wrecks shift, ore shows), digging out in the open below the Flood's peak is
 * filled in, loose things outside are carried off by the current.
 *
 * Also: thirst (survival only, Low Tide only) and the drip stills, the logbook pages and murals (a discovery log), the brass clock.
 * Everything per frame is O(things near the player); nothing scans the world.
 */
import {AgeRuntime} from "../../ages/mech/base.js";
import {ID, blocks} from "../../blocks.js";
import {DEFAULT_TIDE, dayPosition, tideAt, tideRate, phaseOf, timeOfDayAt, nextDawn, cycleIndex, cycleSeconds, clockAt, tideLine, daySeconds, EBB_DAYS, TURN_DAYS} from "./tide.js";
import {TideSurface} from "./surface.js";
import {RoomFlood} from "./flood.js";
import {TideHud, thirstBar} from "./hud.js";
import {Gulls} from "./gulls.js";
import {LINK} from "./creatures.js";
import {pageAt, muralAt, logLine} from "./pages.js";
import {CABIN, ventOf, CELLS, cellsNear} from "./features.js";
import {CYCLE_EXTRA} from "./gen.js";
import {TIDE_HIGH, LT_BIOME} from "./age.js";
import {seedToInt} from "../../noise.js";
import {parseAgeSeed} from "../../ages/catalog.js";

/** Day positions of the far horn on day 6 (three long notes: morning, midday, dusk). */
const HORN_AT = [5.18, 5.47, 5.8];
/** Game seconds between gull flocks on day 6. */
const GULL_EVERY = 45;
/** Trench fog: the height under which the low mist lies (render.js uMistLevel), so the fog sits in the trenches and the deep floor. */
const MIST_LEVEL = 22;
/** Thirst: game seconds from full to empty (one Low Tide day at the default length), damage when empty and how often. */
const THIRST_SECONDS = 1200, THIRST_DAMAGE = 1, THIRST_HURT_EVERY = 8;
/** Drip still: seconds to make one drink, drinks its basin holds (a full basin makes no more), thirst a drink takes away. */
const STILL_SECONDS = 150, STILL_HOLDS = 3, DRINK = 0.35;
/** Calm Seas (the premise's setting for players who want less time pressure): the Ebb days last this many times as long. */
const CALM_FACTOR = 2;
/** Fade (seconds) round the world change at the end of a Flood. */
const SHUFFLE_FADE = 0.8;
/** The current after a Flood carries loose items left outside this far (blocks), along the current's heading of that cycle. */
const CURRENT_CARRY = [30, 90];
/** Vents puff smoke within this distance of the player (blocks); the vent list is refreshed when the player moves VENT_REFRESH blocks. */
const VENT_REACH = 48, VENT_REFRESH = 16, SMOKE_PER_SECOND = 3;
/** Bleach chimes: the mean seconds between two chimes while you stand in the Bleach. */
const CHIME_EVERY = 4;
/** The hull groans while you are in a covered place below the tide: mean seconds between groans. */
const GROAN_EVERY = 12;
/** A flood surge sound when the tide is rising and its surface is within this many blocks of your feet; mean seconds between. */
const SURGE_NEAR = 3, SURGE_EVERY = 9;
/** Cells in one layer of a column (16 x 16): an edit's cell index is y * CELLS_PER_LAYER + z * 16 + x (constants.js colIndex). */
const CELLS_PER_LAYER = 256;
/** Smoke colour, and the colour of the bubbles a vent sends up under water. */
const SMOKE = [0.42, 0.4, 0.38], BUBBLE = [0.78, 0.9, 0.95];

/**
 * Pure function. The save edits after a Flood: digging (an edit to air) in an open cell below the Flood's peak is forgotten (the sea fills
 * it back in); everything placed, and anything under a roof, stays. `covered(x, y, z)` tells whether a cell had a roof.
 *
 * @param {Map<number, Map<number, number>>} edits - world edits: column key (world.js columnKey) -> cell index (constants.js colIndex) -> block id
 * @param {(key: number, i: number) => boolean} keep - whether an air edit survives (covered or above the peak)
 * @returns {Map<number, Map<number, number>>}
 * @example scourEdits(new Map([[0, new Map([[5, 0], [6, 3]])]]), () => false).get(0).size // 1
 */
export function scourEdits(edits, keep) {
  const out = new Map();
  for (const [key, cells] of edits) {
    const kept = new Map();
    for (const [i, id] of cells) if (id !== 0 || keep(key, i)) kept.set(i, id);
    if (kept.size) out.set(key, kept);
  }
  return out;
}

export class LowTideRuntime extends AgeRuntime {
  /**
   * @param {object} game
   * @param {object|null} state - toJSON of an earlier session, or a demo's start {day, config}
   */
  constructor(game, state) {
    super(game);
    const s = state ?? {};
    this.config = {...DEFAULT_TIDE, ...s.config};
    this.clock = s.clock ?? clockAt(s.day ?? 0.22, this.config); // a new world: the first morning, the sea just gone out
    this.n = s.n ?? cycleIndex(this.clock, this.config);
    this.found = new Set(s.found ?? []);
    this.thirst = s.thirst ?? 1;
    this.stills = new Map(Object.entries(s.stills ?? {}));
    this.fadeIn = !!s.fadeIn;
    this.carried = s.carried ?? [];
    this.seed = seedToInt(parseAgeSeed(game.seed)[1]);
    this.surface = new TideSurface(game.renderer, game.world);
    this.flood = new RoomFlood(game.world, s.flooded ?? []);
    this.hud = new TideHud(game);
    this.gulls = new Gulls(game.renderer.scene);
    this.u = game.renderer.uniforms;
    this.restore = {water: this.u.uWaterY.value, mist: this.u.uMistLevel.value};
    this.u.uMistLevel.value = MIST_LEVEL;
    this.level = tideAt(dayPosition(this.clock, this.config));
    game.world.overlayLiquid = (x, y, z) => this.tideCell(x, y, z) ? blocks[ID.water_8] : null; // physics.js: swimming in the tide
    this.onSleep = () => { this.clock = nextDawn(this.clock, this.config); this.say("You sleep until the next dawn"); };
    (game.listeners.sleep ??= []).push(this.onSleep);
    this.lastSecond = Math.floor(this.clock); this.gullClock = 0; this.hornsDone = new Set(); this.vents = []; this.ventAt = null; this.hurtClock = 0;
    LINK.game = game;
  }

  /** Query. Whether a cell is open tide water: below the level, with nothing that blocks light above it (an open cell). */
  tideCell(x, y, z) {
    if (y >= this.level) return false;
    const col = this.g.world.column(x >> 4, z >> 4);
    return !!col?.ready && y > col.opaqueTop[(z & 15) * 16 + (x & 15)];
  }

  /** Command. Moves the clock to a day position of the current cycle (tests, demos and the `/tide` idea). @param {number} day - 0..8 */
  jump(day) { this.clock = this.n * cycleSeconds(this.config) + clockAt(day, this.config); }

  /** Query. Day position now. */
  get day() { return dayPosition(this.clock, this.config); }

  /** Query. Game time of day from the cycle. */
  timeOfDay() { return timeOfDayAt(this.day); }

  /** Command. One game step. */
  update(dt) {
    super.update(dt);
    const g = this.g, p = g.player, b = p.body;
    if (this.fadeIn) { this.fadeIn = false; g.emit("fade", {on: false, seconds: SHUFFLE_FADE}); }
    if (this.carried.length) this.putBackDrops();
    if (this.shuffling) return;
    this.clock += dt;
    const day = this.day, phase = phaseOf(day), rate = tideRate(this.clock, this.config);
    this.level = tideAt(day);
    this.u.uWaterY.value = this.level;
    this.surface.update(dt, this.level, p.eye);
    this.flood.update(this.level, [b.x, b.y, b.z]);
    this.gulls.update(dt);
    g.windTurn = phase === "turn"; // weather/index.js: the wind blows the other way on the Turn
    this.turn(dt, day, phase);
    this.ambience(dt, rate);
    this.thirstStep(dt);
    this.hud.show(dt, day, this.lines(day, rate));
    if (cycleIndex(this.clock, this.config) > this.n) this.shuffle();
  }

  /** Command. The Turn (day 6): the clock ticks, the horn sounds three times, gulls fly inland. The clock keeps ticking through the Flood. */
  turn(dt, day, phase) {
    const g = this.g, second = Math.floor(this.clock);
    if (phase !== "ebb" && second !== this.lastSecond) g.sound(second % 2 ? "lt_tick" : "lt_tock", undefined, undefined, undefined, {volume: phase === "turn" ? 0.5 : 0.3});
    this.lastSecond = second;
    if (phase !== "turn") { this.hornsDone.clear(); return; }
    for (const at of HORN_AT) if (day >= at && day < at + 0.05 && !this.hornsDone.has(at)) { this.hornsDone.add(at); g.sound("lt_horn", undefined, undefined, undefined, {volume: 0.9}); g.say("A long low note, from past the edge of the world"); }
    this.gullClock -= dt;
    if (this.gullClock <= 0) {
      this.gullClock = GULL_EVERY;
      const p = g.player.body, isl = this.nearestIsland(p.x, p.z), yaw = isl ? Math.atan2(-(isl.x - p.x), -(isl.z - p.z)) : g.player.yaw;
      this.gulls.launch([p.x, p.y, p.z], yaw); g.sound("lt_gull", undefined, undefined, undefined, {volume: 0.6});
    }
  }

  /** Query. The nearest former island to a point (the gulls fly toward it), or null. */
  nearestIsland(x, z) {
    const near = this.g.world.terrain.lowtide.fields.islandsNear(x, z);
    return near.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0] ?? null;
  }

  /** Command. Sounds and smoke of the place: vents puff, the Bleach chimes, the sea surges in, the hull groans while you sit under water. */
  ambience(dt, rate) {
    const g = this.g, b = g.player.body, chance = mean => Math.random() < dt / mean;
    if (!this.ventAt || Math.hypot(b.x - this.ventAt[0], b.z - this.ventAt[1]) > VENT_REFRESH) {
      this.ventAt = [b.x, b.z];
      const land = g.world.terrain.lowtide.fields.land, size = CELLS.vent.size;
      this.vents = cellsNear(b.x - VENT_REACH, b.x + VENT_REACH, b.z - VENT_REACH, b.z + VENT_REACH, size, 0).map(([ix, iz]) => ventOf(this.seed, ix, iz, land)).filter(Boolean);
    }
    for (const [x, z, h, H] of this.vents) if (Math.random() < dt * SMOKE_PER_SECOND) { // smoke in the air, bubbles under the tide
      const top = h + H + 2, wet = top < this.level;
      g.particles.add([x + 0.5 + (Math.random() - 0.5) * 0.6, top, z + 0.5 + (Math.random() - 0.5) * 0.6], [(Math.random() - 0.5) * 0.3, wet ? 2.4 : 1.6, (Math.random() - 0.5) * 0.3], wet ? BUBBLE : SMOKE, wet ? 0.12 : 0.35, wet ? 2.5 : 4, wet ? -0.6 : -0.15);
    }
    const biome = g.world.terrain.biomeAt(Math.floor(b.x), Math.floor(b.z));
    if (biome === LT_BIOME.BLEACH && this.level < b.y && chance(CHIME_EVERY)) g.sound("lt_chime", b.x + (Math.random() - 0.5) * 16, b.y + 1, b.z + (Math.random() - 0.5) * 16);
    const x = Math.floor(b.x), y = Math.floor(b.y + 1), z = Math.floor(b.z), col = g.world.column(x >> 4, z >> 4);
    const covered = col?.ready && col.opaqueTop[(z & 15) * 16 + (x & 15)] > y;
    if (covered && this.level > y + 1 && chance(GROAN_EVERY)) g.sound("lt_groan", b.x, b.y + 2, b.z);
    if (rate > 0 && Math.abs(this.level - b.y) < SURGE_NEAR && chance(SURGE_EVERY)) g.sound("lt_surge", b.x, this.level, b.z);
  }

  /** Command. Thirst: everything here is salt. Survival only; empty thirst hurts now and then. */
  thirstStep(dt) {
    const g = this.g;
    if (g.player.mode !== "survival" || g.player.dead) return;
    this.thirst = Math.max(0, this.thirst - dt / THIRST_SECONDS);
    if (this.thirst > 0) return;
    this.hurtClock -= dt;
    if (this.hurtClock <= 0) { this.hurtClock = THIRST_HURT_EVERY; g.hurtPlayer(THIRST_DAMAGE, g.player.body.x, g.player.body.z, 0, "thirst"); g.say("You need fresh water: find a drip still"); }
  }

  /** Query. The tide clock's text lines. */
  lines(day, rate) {
    const g = this.g, b = g.player.body, feet = Math.floor(b.y), gap = Math.round(feet - this.level);
    const toFlood = day < EBB_DAYS + TURN_DAYS ? (clockAt(EBB_DAYS + TURN_DAYS, this.config) - this.clock) : 0;
    const hours = Math.round(toFlood / daySeconds(this.config) * 24);
    const out = [tideLine(day, rate), `Water at ${Math.round(this.level)}, you at ${feet} (${gap >= 0 ? `${gap} above` : `${-gap} under`})`,
      toFlood > 0 ? `The Flood comes in ${hours >= 24 ? `${Math.floor(hours / 24)} d ${hours % 24} h` : `${hours} h`}` : "The Flood is here"];
    if (g.player.mode === "survival") out.push(`Thirst ${thirstBar(this.thirst)}`);
    out.push(logLine([...this.found]));
    return out;
  }

  /* ---------------- the world changes after a Flood ---------------- */

  /** Command. The Flood is over: fade out, start the world again with the next cycle number, carry loose things off, fade in. */
  shuffle() {
    const g = this.g;
    this.shuffling = true;
    g.emit("fade", {on: true, seconds: SHUFFLE_FADE});
    g.say("The sea goes out. The floor has changed");
    this.after(SHUFFLE_FADE, () => {
      const raw = g.rawSnapshot(), next = this.n + 1, peak = TIDE_HIGH;
      const keep = (key, i) => {
        const y = Math.floor(i / CELLS_PER_LAYER), c = i - y * CELLS_PER_LAYER, top = g.world.columns.get(key)?.opaqueTop;
        return y >= peak || (top !== undefined && top[c] > y); // above the sea's reach, or under a roof
      };
      raw.edits = scourEdits(raw.edits, keep);
      raw.extras = [...(raw.extras ?? []).filter(e => e.kind !== CYCLE_EXTRA), {kind: CYCLE_EXTRA, n: next}];
      raw.ageState = {...this.toJSON(), n: next, flooded: [], fadeIn: true, carried: this.carryDrops(next)};
      g.ages.switching = true; // the same world again: keep the home world stashed (ages/manager.js)
      g.start(raw);
      g.ages.switching = false;
    });
  }

  /**
   * Query. Loose items to put back after the world change: those lying under a roof or above the Flood stay where they are; those in the
   * open below its peak are carried along this cycle's current.
   * @returns {Array<{stack: object, at: number[]}>}
   */
  carryDrops(cycle) {
    const g = this.g, heading = (cycle * 2.399) % (Math.PI * 2), out = [];
    for (const d of g.drops.list) {
      const {x, y, z} = d.body, open = this.tideCellAt(x, y, z);
      const far = CURRENT_CARRY[0] + Math.random() * (CURRENT_CARRY[1] - CURRENT_CARRY[0]);
      out.push({stack: d.stack, carried: open, at: open ? [x + Math.cos(heading) * far, y, z + Math.sin(heading) * far] : [x, y + 0.2, z]});
    }
    return out;
  }

  /** Command. Puts the loose items of the last cycle back into the new world: carried ones dropped on the ground where the current left them. */
  putBackDrops() {
    const g = this.g, ground = g.world.terrain;
    for (const {stack, at, carried} of this.carried) g.drops.spawn(stack, carried ? [at[0], ground.surfaceY(Math.floor(at[0]), Math.floor(at[2])) + 1.5, at[2]] : at, [0, 0, 0]);
    this.carried = [];
  }

  /** Query. Whether a point lies in an open cell below the Flood's peak (the current takes what lies there). */
  tideCellAt(x, y, z) {
    const fx = Math.floor(x), fz = Math.floor(z), col = this.g.world.column(fx >> 4, fz >> 4);
    return y < TIDE_HIGH && !!col?.ready && Math.floor(y) > col.opaqueTop[(fz & 15) * 16 + (fx & 15)];
  }

  /* ---------------- using blocks ---------------- */

  /**
   * Command. Right click on a Low Tide block: a page or mural, the drip still, the tide clock.
   * @param {string} use - the block's ageUse
   * @param {{x: number, y: number, z: number}} t - the aimed block
   * @returns {boolean} handled
   */
  use(use, t) {
    const g = this.g, at = [t.x, t.y, t.z];
    if (use === "lt_page") {
      const mural = g.world.getBlock(t.x, t.y, t.z) === ID.lt_mural, page = mural ? muralAt(this.seed, at) : pageAt(this.seed, at, CABIN.page);
      const fresh = !this.found.has(page.id);
      this.found.add(page.id);
      g.emit("book", {note: {title: page.title, text: page.text}});
      this.soundAt("page_turn", at);
      if (fresh) this.say(logLine([...this.found]));
      return true;
    }
    if (use === "lt_still") {
      const key = at.join(","), made = Math.min(STILL_HOLDS, Math.floor((this.clock - (this.stills.get(key) ?? this.clock - STILL_SECONDS * STILL_HOLDS)) / STILL_SECONDS));
      if (made < 1) { this.say("The still has not made a drink yet. Drops fall one at a time"); this.soundAt("lt_drip", at); return true; }
      this.stills.set(key, this.clock - (made - 1) * STILL_SECONDS);
      this.thirst = Math.min(1, this.thirst + DRINK);
      this.say(`You drink fresh water (${made - 1} more in the basin)`);
      this.soundAt("lt_drink", at);
      return true;
    }
    if (use === "lt_clock" && g.player.sneaking) { // sneak + right click: Calm Seas on or off (the Ebb lasts CALM_FACTOR times as long); the hour of the cycle stays
      const day = this.day;
      this.config = {...this.config, calm: this.config.calm > 1 ? 1 : CALM_FACTOR};
      this.jump(day);
      this.say(this.config.calm > 1 ? `Calm Seas: the Ebb lasts ${CALM_FACTOR} times as long` : "Calm Seas off: the sea keeps its usual pace");
      this.soundAt("lt_tock", at);
      return true;
    }
    if (use === "lt_clock") {
      const day = this.day;
      g.emit("book", {note: {title: "Brass Tide Clock", text: `${tideLine(day, tideRate(this.clock, this.config))}. The water stands at ${Math.round(this.level)}. Eight marks: five for the Ebb, one for the Turn, two for the Flood. When the hand reaches the sixth mark, go home. (Sneak and right click the clock for Calm Seas: ${this.config.calm > 1 ? "on" : "off"}.)`}});
      this.soundAt("lt_tick", at);
      return true;
    }
    return false;
  }

  /* ---------------- saving ---------------- */

  /** Query. State for the save. */
  toJSON() {
    return {clock: this.clock, n: this.n, config: this.config, flooded: this.flood.toJSON(), found: [...this.found], thirst: this.thirst, stills: Object.fromEntries(this.stills)};
  }

  /** Command. Frees the surface, the panel, the gulls, the listeners and puts the shared uniforms back. */
  dispose() {
    const g = this.g;
    this.surface.dispose(); this.hud.dispose(); this.gulls.dispose();
    this.u.uWaterY.value = this.restore.water; this.u.uMistLevel.value = this.restore.mist;
    if (g.world) g.world.overlayLiquid = null;
    g.windTurn = false;
    const list = g.listeners.sleep ?? [], i = list.indexOf(this.onSleep);
    if (i >= 0) list.splice(i, 1);
    if (LINK.game === g) LINK.game = null;
  }
}
