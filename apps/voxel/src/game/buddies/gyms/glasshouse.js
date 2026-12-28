/**
 * The Glasshouse Gym: a palm house of green glass on brass ribs, sun falling through the roof in shafts. Inside, a hedge maze with
 * mirror-glass panes, a trail of yellow sunpoppies along the true path, two gardeners in clearings, and a moss arena where the leader's giant
 * Sporeling waits under hanging vines. Mood: warm green, the bouncy Mushroom Grove music, then the boss theme in the arena.
 */
import {ID, PLAN, groundwork, shell, gateWall, mazePlan, paintMaze, arena, crest, placePeople, starterTeam, spotHazard} from "./kit.js";

/** The maze's seed (the same maze in every world) and hedge height. */
const SEED = 1181, HEDGE = 3;
/** Shares of the path where the two gardeners' clearings are. */
const CLEARINGS = [0.3, 0.68];
/** Brass lanterns hang from the route roof every this many blocks. */
const LANTERN_STEP = 6;
/** The ring and hazard colour (r, g, b): spore green. */
const SPORE = [0.55, 0.95, 0.35];
/** The leader's hazard by phase: spore clouds under you, faster and wider in the last phase. */
const SPORES = [null,
  spotHazard({rgb: SPORE, every: 2.2, warn: 1.3, radius: 1.8, damage: 2, knock: 3, sound: "buddy_break"}),
  spotHazard({rgb: SPORE, every: 1.3, warn: 1.1, radius: 2.3, damage: 3, knock: 4, sound: "buddy_break", spread: 2.5})];
/** The team a first visitor is given (kind, level). */
export const GLASSHOUSE_TEAM = [["zombie", 7], ["fluffback", 7], ["boulderback", 6]];

/** The cards of the gardeners and the leader (battle.js). */
const CARDS = {
  ivy: {id: "glasshouse_ivy", name: "Gardener Ivy", party: [{kind: "puddlehop", level: 5}, {kind: "puffcap", level: 5}],
    lines: {hello: "Mind the hedges, and mind my Buddies!", next: "Another sprout coming up!", win: "You found the way. Take these.", lose: "Back to the potting shed with you."},
    reward: [["copper_ball", 2]], ring: SPORE},
  rowan: {id: "glasshouse_rowan", name: "Gardener Rowan", party: [{kind: "mycelid", level: 6}, {kind: "sporedrifter", level: 6}],
    lines: {hello: "Nobody gets to the leader past my beds!", next: "Grow, grow!", win: "The gate is yours. Good luck with Fern.", lose: "Rest your Buddies by the fountain and come again."},
    reward: [["copper_ball", 2], ["trail_loaf", 2]], ring: SPORE},
  fern: {id: "glasshouse_fern", name: "Leader Fern", party: [{kind: "puffcap", level: 7}, {kind: "sporeling", level: 8, boss: true}],
    lines: {hello: "Welcome to my glasshouse. Let's see what grows in your team!", next: "Now meet the oldest thing in this house.", win: "You earned it. The Glasshouse Badge is yours.", lose: "Everything here grows back. You can too."},
    reward: [["iron_ball", 3]], badge: "badge_glasshouse", ring: SPORE, hazard: (phase, b) => { b.ticker = phase ? SPORES[phase](b) : null; }},
};

/** Pure function. A hedge block: deep leaves, mirror-glass panes here and there, white blossom on some tops. @example [ID.oak_leaves_deep, ID.glass_tower, ID.blossom_white_leaves].includes(hedge(0, 0, 0)) // true */
function hedge(x, y, z) {
  const h = (x * 73856093 ^ z * 19349663) >>> 0;
  if (y === HEDGE - 1 && h % 4 === 0) return ID.blossom_white_leaves;
  return h % 7 === 0 && y > 0 ? ID.glass_tower : ID.oak_leaves_deep;
}

/** The crest behind Leader Fern (kit.js `crest`): a green leaf with gold veins, the badge's leaf. */
const CREST = ["       Y       ", "     GGYGG     ", "    GGgYgGG    ", "   GGgYYYgGG   ", "  GGgYgYgYgGG  ", "  GgYggYggYgG  ",
  "  GGgggYgggGG  ", "   GGggYggGG   ", "    GGGYGGG    ", "       Y       ", "      YYY      "];
const CREST_BLOCKS = {G: ID.concrete_green, g: ID.plaster_green, Y: ID.gold_plate};

/** The maze of the route (the same in every world). */
const MAZE = mazePlan(SEED, CLEARINGS);

/** Command. Paints the Glasshouse Gym's blocks (kit.js `buildGym` calls this once per world). @param {object} p - kit.js painter */
function blocks(p) {
  const {set, box} = p, W = PLAN.half;
  groundwork(p, {ground: ID.dirt, yard: ID.grass, music: ID.music_box_mushroom, arenaMusic: ID.music_box_boss});
  const rib = (x, z) => Math.abs(x) % 4 === 0 || z % 4 === 0;
  shell(p, {wall: ID.glass_green, trim: ID.brass_plate, floor: (x, y, z) => (x + z) % 2 ? ID.tile_white : ID.mossstone, arenaFloor: ID.lushmoss,
    roof: (x, z) => rib(x, z) ? ID.brass_plate : ID.glass, arenaRoof: (x, z) => rib(x, z) ? ID.brass_plate : (x + z) % 9 === 0 ? ID.glass_green : ID.glass});
  // the yard: flower beds either side of the path, brass lamps at the door
  box(-1, -1, PLAN.yard, 1, -1, 0, ID.tile_white);
  for (const s of [-1, 1]) {
    box(s * 3, -1, PLAN.yard + 1, s * 8, -1, -1, ID.lushmoss);
    for (let x = 3; x <= 8; x++) for (let z = PLAN.yard + 1; z <= -1; z++) if ((x + z) % 2 === 0) set(s * x, 0, z, [ID.flower_sunpoppy, ID.flower_tulip, ID.flower_lavender][(x * 3 + z) % 3]);
    set(s * 2, 0, 0, ID.lamp_floor_brass);
  }
  // the hall: a fountain, planters, brass lanterns
  box(-2, -1, 4, 2, 0, 8, ID.mossy_brick); box(-1, 0, 5, 1, 0, 7, ID.water_8); set(0, 1, 6, ID.mossy_brick); set(0, 2, 6, ID.lantern_paper_green);
  for (const s of [-1, 1]) for (let z = 3; z <= 8; z += 2) { set(s * (W - 2), 0, z, ID.planter_box); set(s * (W - 2), 1, z, ID.blossom_leaves); set(s * (W - 4), PLAN.height, z, ID.lantern_brass_chained); }
  // the route: a hedge maze with a trail of sunpoppies along the true path and moss underfoot
  box(-W + 1, -1, PLAN.routeStart, W - 1, -1, PLAN.routeEnd, ID.lushmoss);
  paintMaze(p, MAZE, {wall: hedge, height: HEDGE, mark: (x, z, i) => { if (i % 2 === 0) set(x, 0, z, ID.flower_sunpoppy); }});
  for (let x = -W + 4; x <= W - 4; x += LANTERN_STEP) for (let z = PLAN.routeStart + 3; z <= PLAN.routeEnd; z += LANTERN_STEP) set(x, PLAN.height, z, ID.lantern_brass_chained);
  // the gate and the arena: moss, a flower emblem, mossy seats, the leader's marble dais under vines
  gateWall(p, {wall: ID.glass_green, trim: ID.brass_plate, bars: ID.iron_grating});
  const centre = Math.round((PLAN.arenaStart + PLAN.arenaEnd) / 2);
  arena(p, {seatEast: ID.mossy_brick_stair_w, seatWest: ID.mossy_brick_stair_e, seatFill: ID.mossy_brick, dais: ID.marble, centreDz: centre,
    emblem: r => r === 0 ? ID.glowturf : r === 3 || r === 7 ? ID.tile_white : r === 5 ? ID.plaster_green : r === 9 ? ID.gold_plate : null});
  box(-2, 1, PLAN.arenaEnd - 2, 2, 1, PLAN.arenaEnd - 2, ID.gold_plate);
  crest(p, CREST, CREST_BLOCKS);
  for (const s of [-1, 1]) {
    for (let z = PLAN.arenaStart + 3; z <= PLAN.arenaEnd - 3; z += 4) { set(s * (W - 4), 0, z, ID.lantern_paper_green); for (let y = PLAN.arenaHeight; y > PLAN.arenaHeight - 4; y--) set(s * (W - 1), y, z + 1, ID.hangvine); }
    // two old trees at the far corners
    const tx = s * (W - 6), tz = PLAN.arenaEnd - 5;
    box(tx, 0, tz, tx, 6, tz, ID.oak_log);
    box(tx - 2, 5, tz - 2, tx + 2, 8, tz + 2, (x, y, z) => Math.abs(x - tx) + Math.abs(z - tz) + (y - 5) < 5 ? ID.blossom_leaves : null);
  }
}

/** Command. The gardeners in their clearings on the true path, the leader on the dais, a team for a first visitor. */
function people(p, g) {
  placePeople(g, p, {route: [["buddy_trainer_glass", MAZE.rooms[0], CARDS.ivy], ["buddy_trainer_glass", MAZE.rooms[1], CARDS.rowan]], leader: ["buddy_trainer_glass_leader", CARDS.fern], ring: SPORE});
  starterTeam(g, GLASSHOUSE_TEAM);
}

/** The gym for kit.js `buildGym` and sites.js: its blocks, its people, and the block that marks it built. */
export const GLASSHOUSE = {blocks, people, mark: ID.gold_plate};
