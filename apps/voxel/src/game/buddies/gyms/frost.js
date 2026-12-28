/**
 * The Frost Rink Gym: a hall of packed snow under a roof of blue glass, cold light from ice pillars and moon lamps, icicles over the door.
 * The route is a rink: rows of snow walls across slick ice, each with one gap, and two snow islands where the skaters wait. The leader's arena
 * is a sheet of ice with a snowflake inlaid in blue, ringed by seats of snow brick. Mood: ice blue, white and navy, the Snow music.
 */
import {ID, PLAN, groundwork, shell, gateWall, arena, crest, placePeople, starterTeam, spotHazard, rng} from "./kit.js";

/** The rink's seed (gap positions), the snow walls' height, and the dz of each wall row. */
const SEED = 1182, WALL_HEIGHT = 2, ROWS = [14, 19, 24, 31, 36, 40];
/** The skaters' snow islands between the rows: dz of the first row, rows deep, half width beyond the middle. */
const ISLANDS = [{dz: 16, deep: 2, half: 4}, {dz: 26, deep: 3, half: 7}];
/** Width of the gap in each wall row (blocks). */
const GAP = 3;
/** Cold colour of the ring and the icicle hazard (r, g, b). */
const ICE = [0.7, 0.9, 1];
/** The leader's hazard by phase: icicles dropping where you stand. */
const ICICLES = [null,
  spotHazard({rgb: ICE, every: 2, warn: 1.2, radius: 1.6, damage: 2, knock: 3, sound: "buddy_snap"}),
  spotHazard({rgb: ICE, every: 1.1, warn: 1, radius: 2, damage: 3, knock: 4, sound: "buddy_snap", spread: 3})];
/** The team a first visitor is given (kind, level). */
export const FROST_TEAM = [["zombie", 8], ["boulderback", 7], ["fluffback", 8]];

const CARDS = {
  pip: {id: "frost_pip", name: "Skater Pip", party: [{kind: "waddler", level: 6}, {kind: "dripfang", level: 6}],
    lines: {hello: "Careful, the ice bites back!", next: "Glide in, buddy!", win: "Nice moves. Here.", lose: "Warm up and try again."},
    reward: [["copper_ball", 2]], ring: ICE},
  vale: {id: "frost_vale", name: "Skater Vale", party: [{kind: "dripfang", level: 7}, {kind: "waddler", level: 7}],
    lines: {hello: "Only the steady get past the last walls.", next: "Again!", win: "The gate thaws for you.", lose: "Too slippery? Come back."},
    reward: [["copper_ball", 2], ["trail_loaf", 2]], ring: ICE},
  skadi: {id: "frost_skadi", name: "Leader Skadi", party: [{kind: "dripfang", level: 9}, {kind: "waddler", level: 10, boss: true}],
    lines: {hello: "The rink is mine. Skate with me if you dare!", next: "Here comes the queen of the ice.", win: "You did not slip once. The Frost Rink Badge.", lose: "The ice always wins in the end. Rest and return."},
    reward: [["iron_ball", 3]], badge: "badge_frost", ring: ICE, hazard: (phase, b) => { b.ticker = phase ? ICICLES[phase](b) : null; }},
};

/** The crest behind the leader (kit.js `crest`): a white snowflake with a blue crystal heart on a navy square, Leader Skadi's flake. */
const CREST = ["BBBBBBBBBBBBB", "BBBBBBWBBBBBB", "BBBWBBWBBWBBB", "BBBBWBWBWBBBB", "BBBBBWWWBBBBB", "BWWWWWCWWWWWB", "BBBBBWWWBBBBB", "BBBBWBWBWBBBB", "BBBWBBWBBWBBB", "BBBBBBWBBBBBB", "BBBBBBBBBBBBB"];
const CREST_BLOCKS = {B: ID.concrete_blue, W: ID.plaster_white, C: ID.crystal_azure};

/** Command. Paints the Frost Rink Gym's blocks (kit.js `buildGym` calls this once per world). @param {object} p - kit.js painter */
function blocks(p) {
  const {set, box} = p, W = PLAN.half, rand = rng(SEED);
  groundwork(p, {ground: ID.packedsnow, yard: ID.snow, music: ID.music_box_snow, arenaMusic: ID.music_box_boss});
  const rib = (x, z) => Math.abs(x) % 4 === 0 || z % 4 === 0;
  shell(p, {wall: ID.packedsnow, trim: ID.snow_brick, floor: ID.snow_brick, arenaFloor: ID.ice,
    roof: (x, z) => rib(x, z) ? ID.snow_brick : ID.glass_blue, arenaRoof: (x, z) => rib(x, z) ? ID.plaster_blue : ID.glass_blue});
  // windows of blue glass in the long walls, ice pillars of cold light between them
  for (const s of [-1, 1]) for (let z = PLAN.front + 2; z < PLAN.arenaEnd; z += 4) {
    box(s * W, 2, z, s * W, 5, z + 1, ID.glass_blue);
    if (z > PLAN.arenaStart) box(s * W, 8, z, s * W, 12, z + 1, ID.glass_blue);
    set(s * (W - 1), 0, z + 2, ID.pillar_crystal_azure); set(s * (W - 1), 1, z + 2, ID.pillar_crystal_azure);
  }
  // the yard: a path of snow brick, frost torches, icicles along the eaves
  box(-1, -1, PLAN.yard, 1, -1, 0, ID.snow_brick);
  for (const s of [-1, 1]) { set(s * 2, 0, -1, ID.snow_brick); set(s * 2, 1, -1, ID.frost_torch); }
  for (let x = -W; x <= W; x++) if (x % 2 === 0) set(x, PLAN.height, PLAN.front - 1, ID.icicle);
  // the hall: a frozen fountain, banners of navy and white, moon lamps
  box(-2, -1, 4, 2, 0, 8, ID.snow_brick); box(-1, 0, 5, 1, 0, 7, ID.ice); set(0, 1, 6, ID.pillar_ice); set(0, 2, 6, ID.pillar_ice); set(0, 3, 6, ID.moonlamp);
  for (const s of [-1, 1]) for (let z = 3; z <= 8; z += 2) { set(s * (W - 1), 3, z, z % 4 === 3 ? ID.fluff_blue : ID.fluff_white); set(s * (W - 3), PLAN.height, z, ID.moonlamp); }
  // the rink: ice, rows of snow walls with one gap each (never two gaps in line), two snow islands for the skaters
  box(-W + 1, -1, PLAN.routeStart, W - 1, -1, PLAN.routeEnd, ID.ice);
  let last = 0;
  for (const dz of ROWS) {
    let gap;
    do gap = Math.round((rand() * 2 - 1) * (W - 4)); while (Math.abs(gap - last) < 6);
    last = gap;
    box(-W + 1, 0, dz, W - 1, WALL_HEIGHT - 1, dz, (x) => Math.abs(x - gap) <= GAP / 2 ? null : x % 3 === 0 ? ID.snow_brick : ID.packedsnow);
    box(-W + 1, WALL_HEIGHT, dz, W - 1, WALL_HEIGHT, dz, x => Math.abs(x - gap) <= GAP / 2 ? null : x % 6 === 0 ? ID.frost_torch : null);
  }
  for (const {dz, deep, half} of ISLANDS) box(-half, -1, dz, half, -1, dz + deep, ID.packedsnow);
  for (let x = -W + 4; x <= W - 4; x += 6) for (let z = PLAN.routeStart + 2; z <= PLAN.routeEnd; z += 6) set(x, PLAN.height, z, ID.moonlamp);
  // the gate and the arena: ice with a snowflake of blue, seats of snow brick, the leader's dais of white marble
  gateWall(p, {wall: ID.packedsnow, trim: ID.snow_brick, bars: ID.iron_grating});
  const centre = Math.round((PLAN.arenaStart + PLAN.arenaEnd) / 2);
  arena(p, {seatEast: ID.snow_brick_stair_w, seatWest: ID.snow_brick_stair_e, seatFill: ID.snow_brick, dais: ID.marble, centreDz: centre,
    emblem: r => r === 0 ? ID.moon_glass : r === 2 || r === 6 ? ID.plaster_blue : r === 4 ? ID.packedsnow : r === 8 ? ID.fluff_blue : null});
  for (let k = 0; k < 6; k++) { // the snowflake's six arms in white on the ice
    const a = k * Math.PI / 3;
    for (let r = 2; r <= 9; r++) set(Math.round(Math.sin(a) * r), -1, centre + Math.round(Math.cos(a) * r), r % 3 === 0 ? ID.plaster_white : ID.packedsnow);
  }
  for (let x = -W + 2; x <= W - 2; x += 2) set(x, PLAN.arenaHeight, PLAN.arenaStart, ID.icicle);
  for (const s of [-1, 1]) for (let z = PLAN.arenaStart + 4; z <= PLAN.arenaEnd - 4; z += 6) box(s * (W - 4), 0, z, s * (W - 4), 3, z, ID.pillar_ice);
  crest(p, CREST, CREST_BLOCKS);
}

/** Command. Pip on the near snow island, Vale on the far one, the leader on the dais, a team for a first visitor. */
function people(p, g) {
  placePeople(g, p, {route: [["buddy_trainer_frost", [0, ISLANDS[0].dz + 1], CARDS.pip], ["buddy_trainer_frost", [0, ISLANDS[1].dz + 1], CARDS.vale]], leader: ["buddy_trainer_frost_leader", CARDS.skadi], ring: ICE});
  starterTeam(g, FROST_TEAM);
}

/** The gym for kit.js `buildGym` and sites.js. */
export const FROST = {blocks, people, mark: ID.gold_plate};
