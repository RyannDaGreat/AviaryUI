/**
 * The Forge Gym: black iron and basalt brick, red lamps, hot pipes along the walls, and a lake of lava where the route should be. Iron plates
 * cross the lava in rows that stand, glow red with sparks and a creak, sink half way, are swallowed by the lava with a hiss and steam, and rise again
 * in turn (a gym machine, runtime.js `addMachine`; plate looks are blocks, plateblocks.js): watch the rhythm, then cross. Two smiths wait on
 * iron landings; the leader's arena is a grating over glowing channels. Mood: orange glow and sparks, the Underworld music.
 */
import {ID, PLAN, groundwork, shell, gateWall, arena, crest, placePeople, starterTeam, spotHazard} from "./kit.js";
import {block} from "../../inspect/registry.js";

/** The lava lake: dz of its near and far edges; plate rows every PLATE_STEP blocks, each PLATE_DEEP blocks deep, alternating groups A and B. */
const LAKE = {near: 12, far: 41}, PLATE_STEP = 3, PLATE_DEEP = 2;
/** The landings across the lake where the smiths stand: [near dz, far dz]. */
const LANDINGS = [[20, 22], [31, 33]];
/**
 * The plates' rhythm, in order: each state and the seconds it lasts. A plate stands (up), glows red and creaks (warn), sinks half way (sinking), the lava
 * surges over it (swallowed), is plain lava (down), and comes back up through the half-sunk look (rising). The second group runs half a cycle behind.
 */
const PHASES = [["up", 2], ["warn", 0.9], ["sinking", 0.3], ["swallowed", 0.3], ["down", 0.5], ["rising", 0.35]];
const CYCLE_SECONDS = PHASES.reduce((sum, [, seconds]) => sum + seconds, 0);
/** States a plate can be stood on without falling in (the rest are lava or a plate on its way). */
const STANDABLE = new Set(["up", "warn", "sinking"]);
/** The block of each state at the plate level (y -1), above the lava (y -2, which never changes). The swell is a low wave of lava (no light of its own, so a change costs no relighting) over the sunk plate. */
const STATE_BLOCK = {up: ID.forge_plate, warn: ID.forge_plate_hot, sinking: ID.forge_plate_low, swallowed: ID.forge_plate_swell, down: 0, rising: ID.forge_plate_low};
/** What each state change sounds like and throws up: [sound at the plate, ember count (0 for none), steam puff]. Entering `up` from `rising` is a clank. */
const STATE_FX = {
  warn: ["dig_metal", 10, false], sinking: ["break_metal", 18, false], swallowed: ["lava_bubble", 26, false], down: ["steam_hiss", 0, true], rising: ["lava_bubble", 8, false], up: ["place_metal", 6, false],
};
/** Ember colour and look of the sparks a plate throws (r, g, b), their speed, size, lifetime and gravity (negative lifts them). */
const SPARK = {rgb: [1, 0.55, 0.2], speed: 2.2, size: 0.1, life: 0.8, gravity: -1.2};
/** Blocks from the player within which a plate row shows its sparks and steam, and within which it also makes its sound (seven rows at once would be a din). */
const SHOW_RANGE = 40, SOUND_RANGE = 22;
/** While a plate glows, a few sparks lift off it this often (seconds). */
const WARN_SPARK_EVERY = 0.3, WARN_SPARKS = 4;
/** The plates span this many blocks either side of the middle (the lake is wider, so the edges glow). */
const PLATE_HALF = 5;
/** Ember colour of the ring and the hazard (r, g, b). */
const EMBER = [1, 0.5, 0.15];
/** The leader's hazard by phase: the floor cracks open under you. */
const CRACKS = [null,
  spotHazard({rgb: EMBER, every: 2, warn: 1.3, radius: 1.8, damage: 3, knock: 3, sound: "buddy_break"}),
  spotHazard({rgb: EMBER, every: 1.2, warn: 1.1, radius: 2.2, damage: 3, knock: 5, sound: "buddy_break", spread: 2.5})];
/** The team a first visitor is given (kind, level). */
export const FORGE_TEAM = [["boulderback", 9], ["zombie", 9], ["fluffback", 9]];

const CARDS = {
  garr: {id: "forge_garr", name: "Smith Garr", party: [{kind: "mite", level: 8}, {kind: "magmaleaper", level: 8}],
    lines: {hello: "Feel that heat? My Buddies love it!", next: "Hammer down!", win: "Well struck. Take these.", lose: "Cool off and come back."},
    reward: [["iron_ball", 1]], ring: EMBER},
  ondra: {id: "forge_ondra", name: "Smith Ondra", party: [{kind: "magmaleaper", level: 9}, {kind: "mite", level: 9}],
    lines: {hello: "Last landing before the anvil. Show me your steel!", next: "Into the fire!", win: "The gate is open. Brann is waiting.", lose: "Back to the bellows with you."},
    reward: [["iron_ball", 1], ["trail_loaf", 2]], ring: EMBER},
  brann: {id: "forge_brann", name: "Leader Brann", party: [{kind: "geodebrute", level: 10}, {kind: "boulderback", level: 12, boss: true}],
    lines: {hello: "Every Buddy is metal in the forge. Let's test yours!", next: "Now the big one. Stand back from the cracks!", win: "Forged true. The Forge Badge is yours.", lose: "Metal that bends can be hammered again."},
    reward: [["crystal_ball", 2]], badge: "badge_forge", ring: EMBER, hazard: (phase, b) => { b.ticker = phase ? CRACKS[phase](b) : null; }},
};

/**
 * Pure function. The state of a plate group at a time (PHASES): group 0 starts standing at t 0; group 1 runs half a cycle behind.
 * @param {number} group - 0 or 1
 * @param {number} t - seconds
 * @returns {string} "up" | "warn" | "sinking" | "swallowed" | "down" | "rising"
 * @example plateState(0, 0) // "up"
 * @example plateState(0, 2.5) // "warn" (red hot from 2 s to 2.9 s, so there is time to step off)
 * @example plateState(0, 3.3) // "swallowed"
 * @example plateState(1, 0) // "warn" (half a cycle, 2.2 s, behind)
 * @example plateState(0, CYCLE_SECONDS + 0.1) // "up" (the rhythm repeats)
 */
export function plateState(group, t) {
  let at = ((t + group * CYCLE_SECONDS / 2) % CYCLE_SECONDS + CYCLE_SECONDS) % CYCLE_SECONDS;
  for (const [state, seconds] of PHASES) { if (at < seconds) return state; at -= seconds; }
  return PHASES[0][0]; // only reached by rounding at the very end of a cycle
}

/**
 * Pure function. Whether you can stand on a plate group at a time: it is up, glowing, or half sunk (not swallowed, gone or still rising).
 * @example plateUp(0, 0) // true
 * @example plateUp(0, 3.3) // false (the lava is over it)
 * @example plateUp(1, 0) // true (it is glowing, so it still holds)
 */
export function plateUp(group, t) { return STANDABLE.has(plateState(group, t)); }

/**
 * Pure function. The plate rows across the lava: dz of each row's near edge and its group (0 or 1), skipping the landings.
 * @example plateRows()[0] // {z: 13, group: 0}
 */
export function plateRows() {
  const rows = [];
  for (let z = LAKE.near + 1, k = 0; z + PLATE_DEEP - 1 <= LAKE.far; z += PLATE_STEP, k++) {
    if (LANDINGS.some(([z0, z1]) => z + PLATE_DEEP - 1 >= z0 - 1 && z <= z1 + 1)) continue;
    rows.push({z, group: k % 2});
  }
  return rows;
}

/** The crest behind the leader (kit.js `crest`): a black iron cog with a glowing heart of magma and ember lamps, Leader Brann's cog. */
const CREST = ["    K K K    ", "   KKKKKKK   ", " KKKOOOOOKKK ", "  KOORRROOK  ", " KKORRERROKK ", "  KORE EROK  ", " KKORRERROKK ", "  KOORRROOK  ", " KKKOOOOOKKK ", "   KKKKKKK   ", "    K K K    "];
const CREST_BLOCKS = {K: ID.concrete_black, O: ID.magmarock, R: ID.concrete_orange, E: ID.emberlamp}; // glowing blocks: the arena is dark

/** Command. Paints the Forge Gym's blocks (kit.js `buildGym` calls this once per world). @param {object} p - kit.js painter */
function blocks(p) {
  const {set, box} = p, W = PLAN.half;
  groundwork(p, {ground: ID.basalt, yard: ID.gravel, music: ID.music_box_underworld, arenaMusic: ID.music_box_boss});
  const rib = (x, z) => Math.abs(x) % 4 === 0 || z % 4 === 0;
  shell(p, {wall: ID.basalt_brick, trim: ID.iron_plate, floor: (x, y, z) => (x + z) % 2 ? ID.iron_plate : ID.basalt_brick, arenaFloor: ID.basalt_brick,
    roof: (x, z) => rib(x, z) ? ID.iron_plate : ID.basalt_brick, arenaRoof: (x, z) => rib(x, z) ? ID.iron_plate : (x * z) % 7 === 0 ? ID.magmarock : ID.basalt_brick});
  // hot pipes along the walls, red lamps between them
  for (const s of [-1, 1]) for (let z = PLAN.front + 2; z < PLAN.arenaEnd; z += 4) {
    box(s * (W - 1), 0, z, s * (W - 1), z > PLAN.arenaStart ? 12 : 7, z, ID.brass_pipe_hot);
    set(s * (W - 1), 3, z + 2, ID.emberlamp);
  }
  // the yard: gravel, an anvil of iron, braziers at the door
  box(-1, -1, PLAN.yard, 1, -1, 0, ID.basalt_brick);
  for (const s of [-1, 1]) { set(s * 2, 0, -1, ID.basalt_brick); set(s * 2, 1, -1, ID.campfire); }
  // the hall: a quench pool of lava behind grating, a furnace wall
  box(-3, -1, 4, 3, -1, 8, ID.basalt_brick); box(-2, -2, 5, 2, -2, 7, ID.lava_8); box(-2, -1, 5, 2, -1, 7, ID.iron_grating);
  for (let x = -W + 2; x <= W - 2; x += 3) set(x, PLAN.height, 5, ID.lantern_chained);
  // the lava lake with its plates, two iron landings, the far shore
  box(-W + 1, -3, LAKE.near, W - 1, -2, LAKE.far, ID.basalt);
  box(-W + 1, -2, LAKE.near, W - 1, -2, LAKE.far, ID.lava_8);
  box(-W + 1, -1, LAKE.near, W - 1, -1, LAKE.far, 0);
  for (const [z0, z1] of LANDINGS) box(-W + 1, -1, z0, W - 1, -1, z1, ID.iron_plate);
  for (let x = -W + 4; x <= W - 4; x += 5) for (let z = PLAN.routeStart + 2; z <= PLAN.routeEnd; z += 5) set(x, PLAN.height, z, ID.lantern_chained);
  // the gate and the arena: a grating over glowing channels, iron seats, the leader's dais of black marble and gold
  gateWall(p, {wall: ID.basalt_brick, trim: ID.iron_plate, bars: ID.iron_grating});
  const centre = Math.round((PLAN.arenaStart + PLAN.arenaEnd) / 2);
  arena(p, {seatEast: ID.basalt_brick_stair_w, seatWest: ID.basalt_brick_stair_e, seatFill: ID.basalt_brick, dais: ID.marble_dark, centreDz: centre,
    emblem: r => r === 0 ? ID.magmarock : r === 3 || r === 7 ? ID.iron_grating : r === 5 ? ID.gold_plate : r === 9 ? ID.iron_plate : null});
  for (const r of [3, 7]) for (let x = -9; x <= 9; x++) for (let z = centre - 9; z <= centre + 9; z++) // glowing channels under the grating rings
    if (Math.round(Math.hypot(x, z - centre)) === r) set(x, -2, z, ID.magmarock);
  box(-2, 1, PLAN.arenaEnd - 2, 2, 1, PLAN.arenaEnd - 2, ID.gold_plate);
  for (const s of [-1, 1]) for (let z = PLAN.arenaStart + 4; z <= PLAN.arenaEnd - 4; z += 6) { box(s * (W - 4), 0, z, s * (W - 4), 2, z, ID.pillar_magmarock); set(s * (W - 4), 3, z, ID.campfire); }
  crest(p, CREST, CREST_BLOCKS);
}

/**
 * Command. Sets up the plates (paints every row in its state at time 0) and returns the machine that moves them: `step(t)` repaints the rows that
 * changed state and plays their sound, embers and steam for a player nearby.
 *
 * @param {object} p - kit.js painter
 * @param {object} g - the game: `player.body`, `particles.burst`, `sound`, `quench`
 * @returns {{rows: object[], step: function(number): void}}
 */
export function plateMachine(p, g) {
  const rows = plateRows().map(r => ({...r, state: null, sparkAt: 0}));
  const paint = r => p.box(-PLATE_HALF, -1, r.z, PLATE_HALF, -1, r.z + PLATE_DEEP - 1, STATE_BLOCK[r.state]);
  /** Command. Sparks lifted off a random spot of a plate row. */
  const sparks = (r, count) => { const [x, y, z] = p.at(Math.random() * (2 * PLATE_HALF + 1) - PLATE_HALF, 0, r.z); g.particles.burst([x, y + 0.1, z], SPARK.rgb, count, SPARK.speed, SPARK.size, SPARK.life, SPARK.gravity); };
  /** Query. Blocks from the player to the middle of a plate row (flat). */
  const awayFrom = r => { const [x, , z] = p.at(0.5, 0, r.z); return Math.hypot(g.player.body.x - x, g.player.body.z - z); };
  /** Command. The sound, embers and steam of a plate row entering a state (see STATE_FX), for a player within range. */
  const effects = (r, state) => {
    const [sound, embers, steam] = STATE_FX[state], [x, y, z] = p.at(0.5, 0, r.z), away = awayFrom(r);
    if (away > SHOW_RANGE) return;
    if (away < SOUND_RANGE) g.sound(sound, x, y, z);
    if (embers) sparks(r, embers);
    if (steam) g.quench(Math.floor(x), y - 1, Math.floor(z)); // quench takes the block cell: its puff rises from the top of that cell
  };
  /** Command. Moves every row to its state at time t: repaints the rows that changed, and plays their effects unless `quiet` (the first paint). */
  const step = (t, quiet = false) => {
    for (const r of rows) {
      const state = plateState(r.group, t);
      if (state !== r.state) { r.state = state; paint(r); if (!quiet) effects(r, state); }
      else if (state === "warn" && t >= r.sparkAt) { r.sparkAt = t + WARN_SPARK_EVERY; if (awayFrom(r) <= SHOW_RANGE) sparks(r, WARN_SPARKS); }
    }
  };
  step(0, true);
  return {rows, step};
}

/** Command. The plates start standing, glowing and sinking in turn (a machine of the runtime), the smiths stand on their landings, the leader on the dais. */
function people(p, g) {
  const {step} = plateMachine(p, g);
  let t = 0;
  const [cx, , cz] = p.at(0, 0, (LAKE.near + LAKE.far) / 2);
  g.buddies.addMachine({x: cx, z: cz, r: PLAN.arenaEnd, tick: dt => step(t += dt)});
  const W = PLAN.half;
  placePeople(g, p, {route: [["buddy_trainer_forge", [W - 6, LANDINGS[0][0] + 1], CARDS.garr], ["buddy_trainer_forge", [-(W - 6), LANDINGS[1][0] + 1], CARDS.ondra]], leader: ["buddy_trainer_forge_leader", CARDS.brann], ring: EMBER});
  starterTeam(g, FORGE_TEAM);
}

/* What a look at a plate says: how the rhythm works, in the voice of the game (inspect/). */
block("forge_plate", ["An iron plate on the lava. It holds for a few seconds, then it glows, then it sinks. Be on the next one before it does."]);
block("forge_plate_hot", ["Red hot and creaking. It sinks in a moment, so step off now."]);
block("forge_plate_swell", ["The lava has come up over the plate. It is not a place to stand."]);
block("forge_plate_low", ["A plate half under the lava, going down or coming back up. The lava will have it either way."]);

/** The gym for kit.js `buildGym` and sites.js. */
export const FORGE = {blocks, people, mark: ID.gold_plate};
