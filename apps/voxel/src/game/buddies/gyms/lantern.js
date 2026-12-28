/**
 * The Lantern Gym: a black hall hung with violet cloth, lit only by gold paper lanterns. The route is a dark maze: gold lanterns hang over
 * the true path only, glowmoths drift along it, and the dead ends are black. Two lamplighters wait in its clearings. The leader's arena is ringed
 * by lantern pillars; when the leader's giant Nightkite fights with everything it has, the lanterns go out. Mood: deep violet and gold, the
 * Crystal Caves music.
 */
import {ID, PLAN, groundwork, shell, gateWall, mazePlan, paintMaze, arena, crest, placePeople, starterTeam, spotHazard} from "./kit.js";

/** The maze's seed and wall height; a gold lantern hangs over every LANTERN_EVERY-th cell of the true path, a glowmoth floats over every MOTH_EVERY-th. */
const SEED = 1184, WALL = 4, LANTERN_EVERY = 2, MOTH_EVERY = 5;
/** Shares of the path where the two lamplighters' clearings are. */
const CLEARINGS = [0.35, 0.72];
/** Gold of the ring and the hazard (r, g, b). */
const GOLD = [1, 0.82, 0.35];
/** Violet of the shadow dives (r, g, b). */
const SHADOW = [0.55, 0.3, 0.95];
/** The team a first visitor is given (kind, level). */
export const LANTERN_TEAM = [["boulderback", 10], ["zombie", 10], ["fluffback", 10]];

const CARDS = {
  mott: {id: "lantern_mott", name: "Lamplighter Mott", party: [{kind: "glowmoth", level: 9}, {kind: "nightkite", level: 9}],
    lines: {hello: "You found me in the dark! Now find your courage.", next: "Another light!", win: "Your light is brighter. Take these.", lose: "The dark is patient. So am I."},
    reward: [["iron_ball", 1]], ring: GOLD},
  wick: {id: "lantern_wick", name: "Lamplighter Wick", party: [{kind: "nightkite", level: 10}, {kind: "glowmoth", level: 10}],
    lines: {hello: "Follow the gold, they say. Follow it to me!", next: "Flutter up!", win: "The gate opens. Noctua sees you coming.", lose: "Rest in the light and return."},
    reward: [["iron_ball", 1], ["trail_loaf", 2]], ring: GOLD},
  noctua: {id: "lantern_noctua", name: "Leader Noctua", party: [{kind: "nightkite", level: 11}, {kind: "nightkite", level: 13, boss: true}],
    lines: {hello: "Every lantern here was lit for a challenger. Let's see if yours stays lit!", next: "Now, the dark itself.", win: "You kept your light. The Lantern Badge is yours.", lose: "The lanterns will be lit again for you."},
    reward: [["crystal_ball", 2]], badge: "badge_lantern", ring: GOLD},
};

/** The maze of the route (the same in every world). */
const MAZE = mazePlan(SEED, CLEARINGS);
/** The arena's lantern pillars, as [dx, dy, dz]. */
const PILLARS = [-1, 1].flatMap(s => Array.from({length: Math.floor((PLAN.arenaEnd - 4 - (PLAN.arenaStart + 4)) / 6) + 1}, (_, k) => [s * (PLAN.half - 4), 3, PLAN.arenaStart + 4 + 6 * k]));

/** The crest behind the leader (kit.js `crest`): a gold lantern with an amber flame, Leader Noctua's lantern. */
const CREST = ["      Y      ", "     YYY     ", "    Y   Y    ", "   YYYYYYY   ", "   YAAAAAY   ", "   YAAAAAY   ", "   YAAAAAY   ", "   YYYYYYY   ", "    YYYYY    "];
const CREST_BLOCKS = {Y: ID.gold_plate, A: ID.crystal_amber};

/** Command. Paints the Lantern Gym's blocks (kit.js `buildGym` calls this once per world). @param {object} p - kit.js painter */
function blocks(p) {
  const {set, box} = p, W = PLAN.half;
  groundwork(p, {ground: ID.basalt, yard: ID.slate_tile, music: ID.music_box_crystal, arenaMusic: ID.music_box_boss});
  shell(p, {wall: ID.plaster_black, trim: ID.plaster_purple, floor: ID.slate_tile, arenaFloor: (x, y, z) => (x + z) % 2 ? ID.slate_tile : ID.marble_dark,
    roof: ID.plaster_black, arenaRoof: (x, z) => (x * 7 + z * 3) % 23 === 0 ? ID.moon_glass : ID.plaster_black});
  // violet cloth on the walls between the purple columns
  for (const s of [-1, 1]) for (let z = PLAN.front + 2; z < PLAN.arenaEnd; z += 4) box(s * (W - 1), 1, z, s * (W - 1), z > PLAN.arenaStart ? 10 : 6, z + 1, ID.fluff_purple);
  // the yard: slate, two paper lanterns on posts
  box(-1, -1, PLAN.yard, 1, -1, 0, ID.slate_tile);
  for (const s of [-1, 1]) { box(s * 2, 0, -1, s * 2, 1, -1, ID.basalt_brick); set(s * 2, 2, -1, ID.lantern_paper_warm); }
  // the hall: purple carpet, a gold lantern over a black basin
  box(-1, -1, 2, 1, -1, PLAN.hallEnd, ID.carpet_purple);
  box(-2, 0, 5, 2, 0, 7, ID.basalt_brick); box(-1, 0, 6, 1, 0, 6, ID.water_8); set(0, PLAN.height, 6, ID.lantern_paper_warm);
  for (const s of [-1, 1]) set(s * (W - 3), PLAN.height, 4, ID.lantern_paper_warm);
  // the dark maze: black walls, gold lanterns and glowmoths over the true path only
  paintMaze(p, MAZE, {wall: (x, y) => y === WALL - 1 ? ID.plaster_purple : ID.plaster_black, height: WALL,
    mark: (x, z, i) => { if (i % LANTERN_EVERY === 0) set(x, WALL, z, ID.lantern_paper_warm); }});
  // the gate and the arena: lantern pillars round a gold emblem
  gateWall(p, {wall: ID.plaster_black, trim: ID.plaster_purple, bars: ID.iron_grating});
  const centre = Math.round((PLAN.arenaStart + PLAN.arenaEnd) / 2);
  arena(p, {seatEast: ID.basalt_brick_stair_w, seatWest: ID.basalt_brick_stair_e, seatFill: ID.basalt_brick, dais: ID.marble_dark, centreDz: centre,
    emblem: r => r === 0 ? ID.lantern_paper_warm : r === 2 || r === 6 ? ID.gold_plate : r === 4 || r === 8 ? ID.carpet_purple : null});
  set(0, -1, centre, ID.gold_plate); set(0, 0, centre, 0);
  box(-2, 1, PLAN.arenaEnd - 2, 2, 1, PLAN.arenaEnd - 2, ID.gold_plate);
  for (const [x, y, z] of PILLARS) { box(x, 0, z, x, y - 1, z, ID.basalt_brick); set(x, y, z, ID.pillar_lantern); }
  crest(p, CREST, CREST_BLOCKS);
}

/** Command. Glowmoths over the true path, the lamplighters in their clearings, the leader on the dais with the lights-out hazard. */
function people(p, g) {
  MAZE.maze.path.forEach((cell, i) => { if (i % MOTH_EVERY !== 2) return; const [x, z] = MAZE.mid(cell), [wx, wy, wz] = p.at(x, 1.5, z); g.mobs.spawn("glowmoth", wx + 0.5, wy, wz + 0.5); });
  // the leader's hazard: shadow dives under you, then in the last phase the lantern pillars go out (they come back when the battle ends)
  const lights = on => { for (const [x, y, z] of PILLARS) p.set(x, y, z, on ? ID.pillar_lantern : ID.pillar_basalt); };
  const dives = [null,
    spotHazard({rgb: SHADOW, every: 2, warn: 1.3, radius: 1.8, damage: 3, knock: 3, sound: "buddy_break"}),
    spotHazard({rgb: SHADOW, every: 1.3, warn: 1.2, radius: 2.2, damage: 3, knock: 4, sound: "buddy_break", spread: 2.5})];
  const hazard = (phase, battles) => { battles.ticker = phase ? dives[phase](battles) : null; lights(phase < 2); };
  placePeople(g, p, {route: [["buddy_trainer_lantern", MAZE.rooms[0], CARDS.mott], ["buddy_trainer_lantern", MAZE.rooms[1], CARDS.wick]], leader: ["buddy_trainer_lantern_leader", {...CARDS.noctua, hazard}], ring: GOLD});
  starterTeam(g, LANTERN_TEAM);
}

/** The gym for kit.js `buildGym` and sites.js. */
export const LANTERN = {blocks, people, mark: ID.gold_plate};
