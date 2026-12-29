/**
 * The scene reader: what the music needs to know about the player's surroundings, the way Terraria's `SceneMetrics` does. It counts blocks
 * of each biome group in a box around the player (sampled every SAMPLE_STEP blocks, sliced over several frames so no frame pays for a whole
 * scan), applies a threshold with a band (enter at one count, leave at a lower one, so a theme does not flap at a border), and reads the
 * rest (boss, fireworks, rain, Age, depth, time, danger) from the game.
 */
import {blocks} from "../blocks.js";
import {skyState} from "../render.js";
import {GROUPS, biomeFlags} from "./counts.js";
import {landY, isUnderground} from "../alive/height.js";
import {frontStance, frontLevel, atCarrier, airEnemyNear, mobSite, inWildPlaceFrom, WILD_LOOK_PERIOD, frontierFacts} from "./situations.js";
import {ageById} from "../ages/catalog.js";
import {calendar} from "../frontier/world/calendar.js";
import {DINO_NAMES} from "../dinosaurs/creatures.js";
import {nookTheme} from "./places.js";
import {UNIVERSE_SEED} from "../universe/seed.js";
import {HALF as FAIR_HALF, THEMES as FAIR_THEMES} from "../funfair/layout.js";

/** The box scanned around the player: half widths in blocks (x and z), and blocks below and above the eyes. */
export const SCAN = {half: 28, below: 12, above: 14};
/** Blocks between samples (so one sample stands for STEP^3 = 8 blocks) and samples read per frame. */
export const SAMPLE_STEP = 2, SAMPLES_PER_FRAME = 1500;
/** Seconds to wait after a finished scan before the next starts. */
export const SCAN_PAUSE = 0.8;

/** Below this height the underground is "deep". */
const DEEP_Y = 16;
/** A boss closer than this (blocks) counts as awake nearby; hostile creatures within DANGER_RADIUS bring tension. */
const BOSS_RANGE = 48, DANGER_RADIUS = 14;
/** Town folk: this many gnomes within this many blocks make a town whatever the blocks say (Terraria: three town NPCs near the player). */
const TOWN_FOLK = 3, TOWN_FOLK_RADIUS = 40;
/** Fireworks: a show counts when its town is within this many blocks of the player. */
const FIREWORKS_RANGE = 160;

/** Key patterns of the block groups. A block joins every group whose pattern matches its key. */
const PATTERNS = {
  snow: /^(snow|packedsnow|ice|snowdirt|snow_brick|snow_layer_|frostrock|icicle|grass_frost|snow_bush)/,
  sand: /^(sand|redsand|salt|mesa_|rustrock|cactus|agave|prickly_pear|dry_brush|turf_dry|grass_dry)/,
  mud: /^(mud|peat|bog_|willow_|cypress_|cattail|lily_pad|bogbulb|hanging_roots|fallen_bog)/,
  shroom: /^(cap_|spore|glowturf|glowcap|toadcap|lumstem|lumcap|lumgill|lumbell|mushroom_brown|puffball|dangler|moonturf)/,
  crystal: /^(crystal_|spike_|geode_shell)/,
  leaf: /(_leaves$|^leaves_|_leaf$|_log$)/,
  lava: /^(lava_|magmarock|slagrock)/,
  castle: /^(stone_brick|mossy_brick|basalt_brick|deep_brick|keep_|chain$|hang_lantern|pillar$|tome_shelf)/,
  glassCity: /^(glass_tower|window_lit|plaster_|moon_glass|star_marble|escup_|escdown_)/,
  town: /^(oak_planks|pine_planks|cloud_planks|shingle_|thatch|door_|bed_|table_|chair_|sofa_|lantern$|bookshelf$|barrel$|hay_bale|crop_|tilled|workbench|fence$|red_brick|crate$|desk_|wardrobe_|stool_)/,
  grass: /^(grass$|tallgrass|flower_|clover|turf_lush)/,
  coast: /^(seaweed|kelp|coral|starfish|sea_glass|beach_shells|anemone|driftwood|seabird_nest)/,
  rock: /^(stone$|rubble$|deepstone|basalt$|chalk$|slate$|gravel)/,
};

/** The creature kinds of Dinosaur Valley (dinosaurs/creatures.js; the eggs are not creatures of this list). */
const DINO_KINDS = new Set(DINO_NAMES);

/** Block id -> bit mask of its groups (built once). */
const FLAGS = (() => {
  const flags = new Uint16Array(blocks.length);
  blocks.forEach((b, id) => {
    GROUPS.forEach((name, bit) => {
      if (name === "water" ? b.liquid === "water" : PATTERNS[name]?.test(b.key)) flags[id] |= 1 << bit;
    });
  });
  return flags;
})();

export class SceneReader {
  /** @param {import("../game.js").Game} game */
  constructor(game) {
    this.g = game;
    this.counts = Object.fromEntries(GROUPS.map(n => [n, 0]));
    this.is = biomeFlags(this.counts, {});
    this.partial = null; this.pause = 0;
    /** Whether the player stands in a wild place (situations.js inWildPlaceFrom) and the seconds since the last look. */
    this.wild = false; this.wildIn = WILD_LOOK_PERIOD;
  }

  /** Command. Starts a new scan box around the player's eyes. */
  beginScan() {
    const b = this.g.player.body, x0 = Math.floor(b.x) - SCAN.half, z0 = Math.floor(b.z) - SCAN.half, y0 = Math.floor(b.y + 1) - SCAN.below;
    const nx = Math.floor(2 * SCAN.half / SAMPLE_STEP) + 1, ny = Math.floor((SCAN.below + SCAN.above) / SAMPLE_STEP) + 1;
    this.partial = {x0, z0, y0, nx, ny, nz: nx, i: 0, total: nx * ny * nx, counts: new Array(GROUPS.length).fill(0)};
  }

  /** Command. Reads up to SAMPLES_PER_FRAME samples of the running scan; when it is complete, publishes the counts and flags. */
  readSlice() {
    const p = this.partial, world = this.g.world, end = Math.min(p.total, p.i + SAMPLES_PER_FRAME);
    for (; p.i < end; p.i++) {
      const ix = p.i % p.nx, iz = Math.floor(p.i / p.nx) % p.nz, iy = Math.floor(p.i / (p.nx * p.nz));
      const id = world.getBlock(p.x0 + ix * SAMPLE_STEP, p.y0 + iy * SAMPLE_STEP, p.z0 + iz * SAMPLE_STEP);
      if (id <= 0) continue;
      const mask = FLAGS[id];
      if (!mask) continue;
      for (let bit = 0; bit < GROUPS.length; bit++) if (mask & (1 << bit)) p.counts[bit]++;
    }
    if (p.i < p.total) return;
    GROUPS.forEach((name, bit) => { this.counts[name] = p.counts[bit]; });
    this.is = biomeFlags(this.counts, this.is);
    this.partial = null; this.pause = SCAN_PAUSE;
  }

  /** Command. Per frame: runs the slices of the scan. */
  update(dt) {
    this.wildIn += dt;
    if (this.partial) this.readSlice();
    else if ((this.pause -= dt) <= 0) this.beginScan();
  }

  /** Command. Forget the scan (teleport, new world): the next update starts a new one at once. */
  reset() { this.partial = null; this.pause = 0; }

  /** Query. A fireworks show that is on near the player. */
  fireworksOn() {
    const g = this.g, fw = g.finds?.fireworks, clock = g.finds?.clock;
    if (!fw || clock === undefined) return false;
    const b = g.player.body;
    for (const show of fw.shows.values()) {
      if (!show.plan || clock < show.startClock || clock > show.startClock + show.plan.length) continue;
      if (Math.hypot(show.town.x - b.x, show.town.z - b.z) < FIREWORKS_RANGE) return true;
    }
    return false;
  }

  /** Query. How many gnomes (the town folk) live within TOWN_FOLK_RADIUS blocks. */
  townFolk() {
    const b = this.g.player.body;
    return this.g.mobs.list.filter(m => m.kind === "gnome" && Math.hypot(m.body.x - b.x, m.body.z - b.z) < TOWN_FOLK_RADIUS).length;
  }

  /** Query. How worried the music should be, 0..1: hostile creatures near that are hunting. */
  danger() {
    const g = this.g, b = g.player.body;
    let level = 0;
    for (const m of g.mobs.list) {
      if (!m.def.hostile) continue;
      const d = Math.hypot(m.body.x - b.x, m.body.y - b.y, m.body.z - b.z);
      if (d >= DANGER_RADIUS) continue;
      const hunting = m.state === "charge" || m.state === "dive" || m.kind === "mite" || m.kind === "sporeling";
      level = Math.max(level, (hunting ? 1 : 0.35) * (1 - d / DANGER_RADIUS * 0.5));
    }
    return Math.min(1, level);
  }

  /** Command. Looks at the wild place plans under the player when WILD_LOOK_PERIOD seconds have passed since the last look: surface of the home world only. */
  lookAtWild(underground, b) {
    if (this.wildIn < WILD_LOOK_PERIOD) return;
    this.wildIn = 0;
    if (underground || this.g.ages?.id) { this.wild = false; return; }
    const wild = inWildPlaceFrom(this.g.world.scout, b.x, b.z);
    if (wild !== null) this.wild = wild; // null: the planner worker is still planning the place; the next look gets it
  }

  /** Query. The theme of the music of the funfair the player stands in (inside its fence), or null: each park theme plays an existing theme of its own (funfair/layout.js `music`). */
  fairMusic(b) {
    for (const {plan} of this.g.park?.fairs?.fairs?.values() ?? []) if (Math.abs(b.x - plan.centre[0]) <= FAIR_HALF && Math.abs(b.z - plan.centre[1]) <= FAIR_HALF) return FAIR_THEMES[plan.park.theme].music;
    return null;
  }

  /** Query. Whether the player is in a coaster's cart (a track with the `coaster` flag: park coasters and the great coasters). */
  onCoaster() { return !!this.g.rails?.ride?.cart.track.flags?.coaster; }

  /** Query. Whether enemy aircraft are hunting: raiders in range, or an air mission with ships to sink. */
  airFight() {
    const fleet = this.g.fleet;
    if (!fleet) return false;
    return airEnemyNear(fleet.planes(), this.g.player.body) || fleet.missions.active === "harbour";
  }

  /**
   * Query. The scene object the rules read (see rules.js).
   *
   * @param {string|null} musicBox - theme of a switched-on music box nearby
   */
  read(musicBox = null) {
    const g = this.g, p = g.player, b = p.body, is = {...this.is, town: this.is.town || this.townFolk() >= TOWN_FOLK};
    const light = g.world.getLight(Math.floor(b.x), Math.floor(b.y + 1), Math.floor(b.z));
    const biome = g.biome();
    // swimming in the sea is dim but not a cave; a lake in a cave (the sea flag is set by any big pool of water) is still a cave
    const swimmingInSea = is.sea && (p.inWater || p.underwater);
    const land = landY(g.world, b.x, b.z), underground = !swimmingInSea && isUnderground(light.sky, b.y + 1, land); // heights from the place, not the world (alive/height.js)
    const sky = skyState(g.timeOfDay);
    const boss = g.mobs.boss && g.mobs.list.some(m => m.def.boss && m.state !== "dormant" && Math.hypot(m.body.x - b.x, m.body.z - b.z) < BOSS_RANGE);
    const region = biome?.music ?? "meadow", home = g.seed === UNIVERSE_SEED && !g.ages?.id;
    this.lookAtWild(underground, b);
    return {
      frontLevel: region === "front" ? frontLevel(frontStance(g.mobs.list, b.x, b.z)) : 0, airFight: this.airFight(), piloting: !!g.fleet?.piloted,
      atCarrier: home && !underground && atCarrier(b.x, b.y, b.z), meteorStorm: !!g.meteors?.skyActive(), coaster: this.onCoaster(), fair: this.fairMusic(b),
      nook: nookTheme(g.deepBiome?.hit?.biome?.id), site: mobSite(g.mobs.list, DINO_KINDS, b.x, b.z) ?? (this.wild ? "wild" : null),
      musicBox, boss: !!boss, fireworks: this.fireworksOn(), rain: g.soundscape.rain ?? 0, outdoors: g.soundscape.env?.description?.sky ?? (underground ? 0 : 1),
      age: g.ages?.id ?? null, agePlaces: !!(g.ages?.id && ageById(g.ages.id)?.placeMusic), frontier: frontierFacts(g.ages?.run ?? null, calendar), y: b.y, land, above: b.y - land, underground, deep: b.y < DEEP_Y, night: sky.night > 0.5, is, counts: this.counts,
      region, danger: this.danger(),
    };
  }
}
