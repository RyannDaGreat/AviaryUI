/**
 * The set pieces of the Front: what stands on the ground of the corridor and who holds it. A piece is a small thing the generator draws (a sandbag nest, a pillbox, a trench,
 * a ruined house) together with the soldiers posted at it, so cover and enemies always agree. Pieces come from two places: a grid of cells along the road (one or two
 * slots per cell, kind picked by the mission's menu), and a fixed list of landmarks (the sea wall, the bridge towers...). Everything is a pure function of the seed and the
 * ground, so every column of the world draws its share of a piece the same way and the runtime can list every soldier of a stretch without building a block.
 *
 * Local frame of a piece: anchor (x, z) on the ground at height gy; the piece faces WEST (-x), because the player comes from the sea.
 */
import {hash3, rand01, lerp} from "../noise.js";
import {HALF, END_X, BRIDGE_Y, DECK_Y, RUNWAY} from "./age.js";
import {centreZ, roadDistance, missionIndexAt, MISSIONS} from "./route.js";
import {bendWeight, PASS_HALF} from "./bends.js";
import {pickLoadout, ENEMY_LOADOUTS, MACHINE_ROWS, kindOf, actFirst, ACT3_KEEP} from "./loadouts.js";
import {CONVOY, VIADUCT_Y, STEEL, SHORE_BAY, CARRIER, STRONGHOLDS, STRIDER_PAD, IRONHOLD, inShoreBay} from "./act3.js";
import {LIFELINE, AIRFIELD, CAPTURE, DUMPS, A4} from "./act4.js";
import {zonePieces} from "./zones.js";

/** Cell length along x (blocks) and slots per cell: a piece is at most 2 * REACH + 1 wide, so a column asks the cells within REACH of it. */
export const CELL = 26, SLOTS = 2, REACH = 14;
/** No piece closer than this to the start of a mission (the checkpoint is a safe line) or to the sea. */
const SAFE = 22, FIRST_X = 60;
/** The least distance (blocks) of a cell piece from the road's middle: the road itself stays clear. */
const MIN_OFF = 11;
/** In a bend's pass (bends.js) a cell piece keeps this far (blocks) inside the cliff line and PASS_ROAD_CLEAR from the road's line, and the kinds that are too wide for the pass (they run 7 to 10 blocks along z) are left out where the bend weight is over NARROW_WEIGHT. */
const PASS_MARGIN = 6, NARROW_WEIGHT = 0.3, PASS_ROAD_CLEAR = 12, TOO_WIDE_FOR_PASS = new Set(["trench", "wire", "hedgehog", "ruin"]);
/** Salts of the piece hashes. */
const SALT = {exists: 8101, kind: 8102, x: 8103, z: 8104, who: 8105};
/** A spawn point's radius (blocks): soldiers appear when you come this close, so a sniper's post is live before you are in its range (mobs.js default is 40). */
export const SPAWN_RADIUS = 80;

/**
 * Per-mission menus: [piece kind, weight] and the share of slots that hold a piece. Missions 3 (the tank run) and the bridge use fewer, bigger pieces.
 */
export const MENU = [
  {density: 0.6, kinds: [["nest", 5], ["hedgehog", 3], ["wire", 2], ["trench", 2], ["pillbox", 1.5], ["crates", 2], ["wreck", 1]]},
  {density: 0.55, kinds: [["ruin", 5], ["nest", 3], ["crates", 2], ["wreck", 1.5], ["hedgehog", 1], ["droneport", 1]]},
  {density: 0.4, kinds: [["nest", 3], ["crates", 2], ["wire", 2], ["wreck", 1], ["pillbox", 1], ["droneport", 1.5]]},
  {density: 0.45, kinds: [["nest", 3], ["hedgehog", 3], ["wreck", 3], ["pillbox", 2], ["trench", 1], ["tankpad", 3], ["droneport", 1]]},
  {density: 0.55, kinds: [["nest", 4], ["pillbox", 3], ["crates", 3], ["trench", 2], ["wire", 2], ["ruin", 1], ["tankpad", 1.5], ["droneport", 1.5]]},
  {density: 0.6, kinds: [["nest", 4], ["pillbox", 3], ["trench", 3], ["crates", 2], ["hedgehog", 2], ["ruin", 1], ["tankpad", 2], ["droneport", 2]]},
  {density: 0.85, kinds: [["hut", 4], ["stockade", 3], ["lookout", 2.5], ["nest", 2], ["crates", 2], ["wire", 1], ["wreck", 0.5], ["droneport", 1]]},
  {density: 0, kinds: [["crates", 1]]}, // the rig: all its pieces are landmarks at the deck's height (the ground is the sea floor)
  {density: 0.4, kinds: [["nest", 3], ["pillbox", 2], ["trench", 2], ["wire", 2], ["crates", 2], ["tankpad", 2], ["droneport", 1.5], ["wreck", 1]]},
  {density: 0.35, kinds: [["nest", 3], ["pillbox", 2], ["hedgehog", 2], ["crates", 3], ["wreck", 2], ["tankpad", 1.5], ["droneport", 2]]},
  {density: 0.5, kinds: [["brazier", 4], ["nest", 3], ["pillbox", 2], ["trench", 2], ["wire", 2], ["crates", 2], ["hedgehog", 1.5]]},
  {density: 0.4, kinds: [["nest", 3], ["hedgehog", 2], ["wreck", 3], ["crates", 2], ["wire", 1], ["pillbox", 1], ["droneport", 1]]}, // the Dustroad
  {density: 0.4, kinds: [["nest", 3], ["pillbox", 2], ["trench", 2], ["crates", 2], ["wire", 1], ["wreck", 1]]}, // the canyon's banks
  {density: 0.5, kinds: [["tankpad", 3], ["hedgehog", 5], ["trench", 4], ["nest", 2], ["wreck", 3], ["pillbox", 2]]}, // the Steelfields
  {density: 0.45, kinds: [["nest", 3], ["hedgehog", 3], ["wire", 2], ["pillbox", 2], ["crates", 1], ["trench", 1]]}, // the shore (none in the bay)
  {density: 0.4, kinds: [["nest", 3], ["trench", 2], ["crates", 2], ["wreck", 2], ["hedgehog", 1], ["droneport", 1], ["flaknest", 3]]}, // Skyhammer's plains
  {density: 0.5, kinds: [["nest", 2], ["pillbox", 3], ["trench", 2], ["tankpad", 2], ["droneport", 2], ["flaknest", 2], ["hedgehog", 2]]}, // Ironhold
  {density: 0.6, kinds: [["nest", 3], ["trench", 2], ["hut", 3], ["lookout", 2], ["stockade", 3], ["crates", 2], ["wire", 2], ["wreck", 1], ["droneport", 1], ["flaknest", 1], ["pillbox", 2]]}, // Lifeline's hills
  {density: 0.45, kinds: [["nest", 3], ["pillbox", 2], ["hedgehog", 2], ["crates", 3], ["wreck", 2], ["tankpad", 1.5], ["droneport", 2], ["flaknest", 3], ["wire", 1]]}, // Kestrel Field
  {density: 0.55, kinds: [["brazier", 5], ["nest", 3], ["pillbox", 2], ["trench", 2], ["wire", 2], ["crates", 2], ["hedgehog", 1.5], ["droneport", 1], ["flaknest", 1.5]]}, // the depot at night
];

/** The loadout id a kind of piece posts first (the rest of its soldiers are picked by the mission's tier). */
const PREFER = {pillbox: ["rifleman", "trooper"], ruin: ["trooper", "sniper"], trench: ["trooper", "trooper", "scout"], nest: ["trooper", "rifleman"], hut: ["stalker", "poacher"], lookout: ["ghillie"], stockade: ["poacher", "stalker"], platform: ["rigger", "rigger", "burner"], derrick: ["sniper"], gantry: ["sniper"], silo: ["launchguard", "launchguard"], bunker: ["launchguard", "launchguard"], hangar: ["airguard", "flightgunner"], controltower: ["marksman"], flaknest: ["flakcrew"], coastgun: ["coastguard"]};

/** Where the soldiers of each piece kind stand, relative to the anchor: [dx, dz, dy over the ground (1 = standing on it)]. */
const POSTS = {
  nest: [[0, -1, 1], [0, 1, 1]],
  pillbox: [[-1, 0, 1], [1, 0, 1]],
  trench: [[0, -6, -1], [0, 0, -1], [0, 6, -1]],
  ruin: [[0, 1, 1], [2, -2, 6], [-3, 3, 6]],
  droneport: [[0, 0, 6, "drone"], [3, 3, 7, "drone"]],
  tankpad: [[0, 0, 1, "tank"]],
  hut: [[0, 0, 4], [2, -2, 4]], lookout: [[0, 0, 11]], stockade: [[2, -3, 1], [2, 3, 1]],
  platform: [[-7, -3, 1], [6, 5, 1], [8, -6, 1]], derrick: [[0, 0, 25]], rigtank: [],
  gantry: [[0, 0, 29]], silo: [[0, -10, 15], [0, 10, 15], [-10, 0, 15], [0, -7, 1], [0, 7, 1]], bunker: [[3, 0, 1], [-3, 0, 5], [3, 0, 5]],
  hangar: [[-6, 2, 1], [6, 2, 1], [0, 0, 10]], controltower: [[2, 2, 22], [-2, -2, 22]], brazier: [],
  roadblock: [], viaduct: [], carrier: [], gangway: [], dais: [], flag: [], stronghold: [],
  coastgun: [[0, 0, 3, "coastgun"], [-4, 3, 1], [-4, -3, 1]], flaknest: [[0, 0, 1, "flak"], [-3, 3, 1], [-3, -3, 1]],
  cage: [], dump: [[-5, -4, 1], [-5, 4, 1], [5, 0, 1]],
  bridge: [], tower: [], wall: [], keep: [], church: [], armoury: [],
  crates: [], hedgehog: [], wire: [], wreck: [],
};

/** How far (blocks) the airbase's hangars stand north of the road: the runway (z 14 to 30, age.js RUNWAY) lies between. */
const HANGAR_DZ = 46;
/** How far (blocks) a rig platform's middle is from the road's middle: the platform's near rail then clears the causeway wherever the road bends under it. */
const PLATFORM_DZ = 19;
/**
 * The fixed landmarks: pieces with a hand-chosen place and their own posts. Each row is {kind, x, dz, posts} with `dz` the offset from the road's middle there; a post is
 * [dx, dz, dy, loadout id] from the anchor (null posts: the kind's default posts).
 */
export const LANDMARKS = [
  {kind: "landing", x: -4, dz: 0, posts: []},
  // the sea wall of mission 0: three breaches, a pillbox before each, riflemen on top, and a trench line and an officer behind it
  {kind: "seawall", x: 190, dz: 0, posts: [[1, -45, 6, "rifleman"], [1, -20, 6, "rifleman"], [1, 22, 6, "rifleman"], [1, 48, 6, "rifleman"]]},
  {kind: "pillbox", x: 172, dz: -31, posts: null}, {kind: "pillbox", x: 172, dz: 10, posts: null}, {kind: "pillbox", x: 172, dz: 39, posts: null},
  {kind: "trench", x: 204, dz: -22, posts: null}, {kind: "trench", x: 204, dz: 26, posts: null},
  {kind: "nest", x: 214, dz: 2, posts: [[0, -1, 1, "officer"], [0, 1, 1, "trooper"], [-2, 4, 1, "trooper"]]},
  // the town: two churches with a sniper in the bell tower
  {kind: "church", x: 470, dz: -28, posts: [[-6, 0, 17, "sniper"], [2, -2, 1, "trooper"], [5, 2, 1, "rifleman"]]},
  {kind: "church", x: 560, dz: 30, posts: [[-6, 0, 17, "sniper"], [3, 0, 1, "trooper"], [5, -2, 1, "rifleman"]]},
  // the bridge: four deck segments across the gorge, a tower at each end on both sides of the road, a heavy gun on the span
  ...[716, 740, 764, 788].map((x, i) => ({kind: "bridge", x, dz: 0, level: BRIDGE_Y, posts: [[[0, 0, 1, "rifleman"]], [[0, -2, 1, "heavy"]], [[0, 2, 1, "rifleman"], [-4, -2, 1, "trooper"]], [[0, 0, 1, "warden"]]][i]})),
  ...[702, 802].flatMap(x => [-9, 9].map(dz => ({kind: "tower", x, dz, level: true, posts: [[0, 0, 9, "sniper"], [1, 1, 9, "rifleman"], [-3, 0, 1, "trooper"]]}))),
  // the compound: a gate wall across the road, the armoury behind it, and the north gate
  ...gateWall(1340), {kind: "armoury", x: 1440, dz: -26, posts: [[-6, 0, 1, "quartermaster"], [-6, -5, 1, "trooper"], [-6, 5, 1, "trooper"]]}, ...gateWall(1590),
  // the Citadel: the outer wall, the inner wall, and the keep with the Pale Colonel in front of it
  ...gateWall(1660), ...gateWall(1760),
  // Act II, the jungle outpost: a gate wall at its mouth and Captain Marrow's hut near the end of the road, with a stalker and a poacher with him
  ...gateWall(1925), {kind: "hut", x: 2290, dz: -22, posts: [[0, 0, 4, "marrow"], [2, 2, 4, "stalker"], [-2, -2, 4, "poacher"]]},
  ...rigPieces(), ...siloPieces(), ...airbasePieces(), ...redoubtPieces(),
  ...convoyPieces(), ...viaductPieces(), ...steelPieces(), ...shorePieces(), ...strikePieces(), ...ironholdPieces(),
  ...lifelinePieces(), ...kestrelPieces(), ...blackoutPieces(), ...zonePieces(),
  {kind: "keep", x: 1850, dz: -30, posts: [[0, -3, 19, "sniper"], [0, 3, 19, "marksman"], [-8, 0, 1, "colonel"], [-8, -4, 1, "shocktrooper"], [-8, 4, 1, "shocktrooper"]]},
];

/**
 * Pure function. The landmark rows of the oil rig: platforms on alternate sides of the causeway every 50 blocks, each with a derrick or a tank group, a drone port on every third, and the
 * rig-master on the big platform. All at the deck's height.
 * @example rigPieces().some(p => p.posts?.some(q => q[3] === "rigmaster")) // true
 */
function rigPieces() {
  const out = [];
  [2420, 2470, 2520, 2570, 2620, 2670, 2720, 2765].forEach((x, i) => {
    const dz = i % 2 ? PLATFORM_DZ : -PLATFORM_DZ;
    out.push({kind: "platform", x, dz, level: DECK_Y, posts: x === 2670 ? [[-7, -3, 1, "rigmaster"], [6, 5, 1, "burner"], [8, -6, 1, "rigger"]] : null});
    out.push(i % 3 === 1 ? {kind: "derrick", x, dz, level: DECK_Y, posts: null} : {kind: "rigtank", x, dz, level: DECK_Y, posts: []});
    if (i % 3 === 2) out.push({kind: "droneport", x: x + 5, dz, level: DECK_Y, posts: null});
  });
  return out;
}

/**
 * Pure function. The landmark rows of the launch fields: a gate wall at the mouth, three gantries and three silos on alternating sides of the road, a guard bunker, and the Launch
 * Director's bunker at the far end with him on its roof. All at the road's ground height.
 * @example siloPieces().some(p => p.posts?.some(q => q[3] === "director")) // true
 */
function siloPieces() {
  const side = (x, dz, kind, posts = null) => ({kind, x, dz, posts});
  return [
    ...gateWall(2840),
    side(2920, -26, "gantry"), side(3010, 28, "gantry"), side(3100, -28, "gantry"),
    side(2900, 32, "silo"), side(3040, -34, "silo"), side(3135, 32, "silo"),
    side(2985, 22, "bunker"),
    side(3175, -22, "bunker", [[0, 0, 5, "director"], [-3, 0, 5, "launchguard"], [3, 0, 5, "launchguard"], [3, 0, 1, "silorunner"]]),
  ];
}

/**
 * Pure function. The landmark rows of the airbase: a gate wall at the mouth, three hangars north of the runway, a second control tower with marksmen, and the main tower at the far end
 * with the Commodore at its foot.
 * @example airbasePieces().some(p => p.posts?.some(q => q[3] === "commodore")) // true
 */
function airbasePieces() {
  const row = (kind, x, dz, posts = null) => ({kind, x, dz, posts});
  return [
    ...gateWall(3230),
    row("hangar", 3300, HANGAR_DZ), row("hangar", 3365, HANGAR_DZ), row("hangar", 3430, HANGAR_DZ),
    row("controltower", 3390, -28),
    row("controltower", 3550, -28, [[-8, 0, 1, "commodore"], [-8, -5, 1, "airguard"], [-8, 5, 1, "airguard"], [2, 2, 22, "marksman"], [-2, -2, 22, "marksman"]]),
  ];
}

/**
 * Pure function. The landmark rows of the redoubt: a gate wall at each of two lines, braziers lighting the road between them, and the keep at the far end with the Marshal at its door.
 * @example redoubtPieces().some(p => p.posts?.some(q => q[3] === "marshal")) // true
 */
function redoubtPieces() {
  return [
    ...gateWall(3650), ...gateWall(3715),
    ...[3625, 3680, 3745, 3775].flatMap(x => [-9, 9].map(dz => ({kind: "brazier", x, dz, posts: []}))),
    {kind: "keep", x: 3772, dz: -30, posts: [[0, -3, 19, "sniper"], [0, 3, 19, "marksman"], [-8, 0, 1, "marshal"], [-8, -4, 1, "redguard"], [-8, 4, 1, "redguard"]]},
  ];
}

/**
 * Pure function. The landmark rows of Dustroad Convoy: three roadblocks (a barricade across the road with a gap in the middle for the trucks, guards behind it, a rocket trooper and a raider on the
 * flanks, an armoured car on the road from the second on), and the depot's gate wall at the end.
 * @example convoyPieces().filter(p => p.kind === "roadblock").length // 3
 */
function convoyPieces() {
  const block = (x, car) => ({kind: "roadblock", x, dz: 0, posts: [[-2, -7, 1, "roadguard"], [-2, 7, 1, "roadguard"], [3, -13, 1, "rocketeer"], [3, 13, 1, "raider"], [-2, -6, 5, "roadguard"], ...(car ? [[7, 0, 1, "apc"]] : [])]});
  return [block(CONVOY.ambushes[0], false), block(CONVOY.ambushes[1], true), block(CONVOY.ambushes[2], true), ...gateWall(CONVOY.depot)];
}

/**
 * Pure function. The landmark rows of the Ironspan viaduct: a tower on each bank at both ends, seven deck segments across the canyon (guards on the deck), and a gate wall on the east bank.
 * @example viaductPieces().filter(p => p.kind === "viaduct").length // 7
 */
function viaductPieces() {
  const decks = [4408, 4432, 4456, 4480, 4504, 4528, 4552].map((x, i) => ({kind: "viaduct", x, dz: 0, level: VIADUCT_Y, posts: [[[0, -3, 1, "railguard"]], [[0, 3, 1, "railguard"]], [[0, -3, 1, "grenadier"]], [[0, 3, 1, "railguard"]], [[0, -3, 1, "railguard"]], [[0, 3, 1, "grenadier"]], [[0, 0, 1, "railguard"]]][i]}));
  const tower = (x, dz) => ({kind: "tower", x, dz, level: true, posts: [[0, 0, 9, "sniper"], [1, 1, 9, "railguard"], [-3, 0, 1, "railguard"]]});
  return [tower(4372, -9), tower(4372, 9), ...decks, tower(4584, -9), tower(4584, 9), ...gateWall(4640)];
}

/**
 * Pure function. The landmark rows of the Steelfields: three lines across the field, each of hedgehogs, trenches full of rocket teams and a tank pad with an enemy tank, and the Steel Hound
 * on a pad in the last line's middle.
 * @example steelPieces().some(p => p.posts?.some(q => q[3] === "tankace")) // true
 */
function steelPieces() {
  const line = (x, last) => [
    ...[-34, -12, 12, 34].map(dz => ({kind: "hedgehog", x: x - 8, dz, posts: []})),
    {kind: "trench", x, dz: -22, posts: [[0, -6, -1, "tankhunter"], [0, 0, -1, "tankcrew"], [0, 6, -1, "tankhunter"]]},
    {kind: "trench", x, dz: 22, posts: [[0, -6, -1, "tankcrew"], [0, 0, -1, "tankhunter"], [0, 6, -1, "tankcrew"]]},
    {kind: "tankpad", x: x + 10, dz: last ? 0 : -42, posts: [[0, 0, 1, last ? "tankace" : "tank"]]}, {kind: "tankpad", x: x + 10, dz: 42, posts: [[0, 0, 1, "tank"]]},
  ];
  return STEEL.lines.flatMap((x, i) => line(x, i === STEEL.lines.length - 1));
}

/**
 * Pure function. The landmark rows of Longshore: the carrier (four deck segments in the bay, its crew at the Armory keeper's side: gen.js adds those rows), a sea wall with breaches behind the beach,
 * pillboxes before it, machine gun nests and two coast guns at the water's edge, trenches with mortar crews behind it.
 * @example shorePieces().filter(p => p.kind === "carrier").length // 4
 */
function shorePieces() {
  const deck = [5210, 5234, 5258, 5282].map(x => ({kind: "carrier", x, dz: 0, level: CARRIER.deckY, posts: []})), gangway = {kind: "gangway", x: CARRIER.x0 - 8, dz: 0, level: CARRIER.deckY, posts: []};
  const beach = SHORE_BAY.x1 + 40;
  return [
    ...deck, gangway,
    {kind: "coastgun", x: beach - 10, dz: -46, posts: null}, {kind: "coastgun", x: beach - 10, dz: 46, posts: null},
    {kind: "nest", x: beach - 14, dz: -16, posts: [[0, -1, 1, "beachgunner"], [0, 1, 1, "coastguard"]]}, {kind: "nest", x: beach - 14, dz: 16, posts: [[0, -1, 1, "beachgunner"], [0, 1, 1, "coastguard"]]},
    {kind: "pillbox", x: beach - 6, dz: -31, posts: null}, {kind: "pillbox", x: beach - 6, dz: 10, posts: null}, {kind: "pillbox", x: beach - 6, dz: 27, posts: null},
    {kind: "seawall", x: beach + 6, dz: 0, posts: [[1, -45, 6, "coastguard"], [1, -20, 6, "coastguard"], [1, 22, 6, "coastguard"], [1, 48, 6, "coastguard"]]},
    {kind: "trench", x: beach + 24, dz: -22, posts: [[0, -6, -1, "mortarman"], [0, 0, -1, "coastguard"], [0, 6, -1, "mortarman"]]},
    {kind: "trench", x: beach + 24, dz: 26, posts: [[0, -6, -1, "coastguard"], [0, 0, -1, "mortarman"], [0, 6, -1, "coastguard"]]},
    {kind: "coastgun", x: beach + 60, dz: -36, posts: null},
  ];
}

/**
 * Pure function. The landmark rows of Skyhammer: three strongholds (a walled hill fort with a command bunker, two flak guns and a crew), alternating sides of the road, with a nest and a flak
 * nest beside each.
 * @example strikePieces().filter(p => p.kind === "stronghold").length // 3
 */
function strikePieces() {
  return [{kind: "tankpad", x: STRIDER_PAD.x, dz: STRIDER_PAD.dz, posts: [[0, 0, 1, "strider"]]}, ...STRONGHOLDS.sites.flatMap(({x, dz}) => [
    {kind: "stronghold", x, dz, posts: [[-5, -3, 1, "flakcrew"], [-5, 3, 1, "flakcrew"], [2, 0, 1, "commando"], [5, -6, 1, "flakcrew"], [5, 6, 1, "flakcrew"], [-9, 0, 1, "flak"], [9, 9, 1, "flak"], [0, 0, 5, "ironguard"]]},
    {kind: "nest", x: x - 20, dz: dz + (dz > 0 ? -10 : 10), posts: null}, {kind: "flaknest", x: x - 24, dz: dz + (dz > 0 ? 12 : -12), posts: null},
  ])];
}

/**
 * Pure function. The landmark rows of Ironhold: an outer wall and an inner wall across the road with their towers, tank pads and flak between them, two bunkers with Iron Gunners, the courtyard's
 * dais with the Iron Colossus on it and guard towers round it, the keep, and the flag at the end.
 * @example ironholdPieces().some(p => p.posts?.some(q => q[3] === "colossus")) // true
 */
function ironholdPieces() {
  const tower = (x, dz, id) => ({kind: "tower", x, dz, level: true, posts: [[0, 0, 9, id], [1, 1, 9, "ironguard"], [-3, 0, 1, "ironheavy"]]});
  return [
    ...gateWall(IRONHOLD.outer), ...gateWall(IRONHOLD.inner),
    {kind: "tankpad", x: 6060, dz: -30, posts: [[0, 0, 1, "tank"]]}, {kind: "tankpad", x: 6060, dz: 30, posts: [[0, 0, 1, "tank"]]},
    {kind: "flaknest", x: 6085, dz: -14, posts: null}, {kind: "flaknest", x: 6085, dz: 14, posts: null},
    {kind: "droneport", x: 6110, dz: -34, posts: null}, {kind: "droneport", x: 6110, dz: 34, posts: null},
    {kind: "bunker", x: 6180, dz: -30, posts: [[3, 0, 1, "ironheavy"], [-3, 0, 5, "ironguard"], [3, 0, 5, "ironguard"]]}, {kind: "bunker", x: 6180, dz: 30, posts: [[3, 0, 1, "ironheavy"], [-3, 0, 5, "ironguard"], [3, 0, 5, "ironguard"]]},
    {kind: "dais", x: IRONHOLD.courtyard, dz: 0, posts: [[0, 0, 1, "colossus"]]},
    tower(IRONHOLD.courtyard - 24, -36, "sniper"), tower(IRONHOLD.courtyard - 24, 36, "sniper"), tower(IRONHOLD.courtyard + 24, -36, "ironguard"), tower(IRONHOLD.courtyard + 24, 36, "ironguard"),
    {kind: "keep", x: IRONHOLD.keep, dz: -30, posts: [[0, -3, 19, "sniper"], [0, 3, 19, "ironguard"], [-8, 0, 1, "ironheavy"], [-8, -4, 1, "ironguard"], [-8, 4, 1, "ironguard"]]},
    {kind: "flag", x: IRONHOLD.flag, dz: 0, posts: []},
  ];
}

/**
 * Pure function. The landmark rows of Operation Lifeline: a gate wall at the camp's mouth, four cages (a jailer and a guard beside each, the prisoner is made by the rescue: hostage.js), lookouts
 * with trackers, huts, stockades, the Commandant's keep, and the extraction flag with a gate wall behind it.
 * @example lifelinePieces().filter(p => p.kind === "cage").length // 4
 * @example lifelinePieces().some(p => p.posts?.some(q => q[3] === "commandant")) // true
 */
function lifelinePieces() {
  const cage = ({x, dz}) => ({kind: "cage", x, dz, posts: [[-6, -1, 1, "jailer"], [-6, 3, 1, "campguard"], [6, 0, 1, "campguard"]]});
  const lookout = (x, dz) => ({kind: "lookout", x, dz, posts: [[0, 0, 11, "tracker"]]});
  return [
    ...gateWall(A4.lifeline + 40), ...LIFELINE.cages.map(cage),
    lookout(6560, 30), lookout(6690, -36), lookout(6810, 34),
    {kind: "hut", x: 6620, dz: 18, posts: null}, {kind: "hut", x: 6730, dz: -22, posts: null}, {kind: "stockade", x: 6570, dz: -28, posts: null}, {kind: "stockade", x: 6670, dz: 30, posts: null},
    {kind: "keep", x: 6790, dz: -34, posts: [[0, -3, 19, "tracker"], [0, 3, 19, "campguard"], [-8, 0, 1, "commandant"], [-8, -4, 1, "jailer"], [-8, 4, 1, "jailer"]]},
    {kind: "flag", x: LIFELINE.extract, dz: 0, posts: []}, ...gateWall(LIFELINE.extract + 20),
  ];
}

/**
 * Pure function. The landmark rows of Kestrel Field: a gate wall at the mouth, four hangars north of the runway, flak nests at the runway's ends, tank pads with an armoured car, a second control tower,
 * the main tower with the Wing Commander at its foot, and the flag of the capture (the capture's spot: act4.js CAPTURE).
 * @example kestrelPieces().filter(p => p.kind === "hangar").length // 4
 * @example kestrelPieces().some(p => p.posts?.some(q => q[3] === "wingcmdr")) // true
 */
function kestrelPieces() {
  const row = (kind, x, dz, posts = null) => ({kind, x, dz, posts});
  return [
    ...gateWall(A4.kestrel + 30),
    row("hangar", 7010, HANGAR_DZ), row("hangar", 7075, HANGAR_DZ), row("hangar", 7140, HANGAR_DZ), row("hangar", 7205, HANGAR_DZ),
    row("flaknest", AIRFIELD.x0 - 10, -12), row("flaknest", AIRFIELD.x1 + 10, 42),
    row("tankpad", 7060, -42, [[0, 0, 1, "tank"]]), row("tankpad", 7230, -42, [[0, 0, 1, "apc"]]),
    row("controltower", 7120, -28), row("controltower", 7275, -32, [[-8, 0, 1, "wingcmdr"], [-8, -5, 1, "fieldguard"], [-8, 5, 1, "fieldguard"], [2, 2, 22, "fieldguard"], [-2, -2, 22, "skyhook"]]),
    row("flag", CAPTURE.x, CAPTURE.dz, []),
  ];
}

/**
 * Pure function. The landmark rows of Operation Blackout: a gate wall at the depot fence, a brazier line down both sides of the road (the only light), three ammunition dumps with guards, flak and
 * towers, the General's keep, and the east gate.
 * @example blackoutPieces().filter(p => p.kind === "dump").length // 3
 * @example blackoutPieces().some(p => p.posts?.some(q => q[3] === "general")) // true
 */
function blackoutPieces() {
  const braziers = Array.from({length: 9}, (_, i) => A4.blackout + 60 + i * 45).flatMap(x => [-10, 10].map(dz => ({kind: "brazier", x, dz, posts: []})));
  const dump = ({x, dz}) => ({kind: "dump", x, dz, posts: [[-5, -4, 1, "blackguard"], [-5, 4, 1, "blackguard"], [5, 0, 1, "lampgunner"]]});
  const tower = (x, dz, id) => ({kind: "tower", x, dz, level: true, posts: [[0, 0, 9, id], [1, 1, 9, "blackguard"], [-3, 0, 1, "blackguard"]]});
  return [
    ...gateWall(A4.blackout + 30), ...braziers, ...DUMPS.map(dump),
    {kind: "flaknest", x: 7440, dz: -18, posts: null}, {kind: "flaknest", x: 7620, dz: 20, posts: null},
    tower(7530, -34, "nightowl"), tower(7530, 34, "nightowl"), tower(7650, -36, "nightowl"),
    {kind: "keep", x: 7725, dz: -32, posts: [[0, -3, 19, "nightowl"], [0, 3, 19, "blackguard"], [-8, 0, 1, "general"], [-8, -4, 1, "lampgunner"], [-8, 4, 1, "blackguard"]]},
    ...gateWall(END_X - 24),
  ];
}

/**
 * Pure function. The landmark rows of a wall across the road with a gate in the middle: four 24 block segments with riflemen on top, and a tower each side of the gate. Every part stands at the
 * road's ground height, so the wall is one height from end to end.
 * @example gateWall(1340).length // 6
 */
function gateWall(x) {
  const top = [[0, -6, 7, "rifleman"], [0, 6, 7, "trooper"]];
  return [...[-46, -22, 22, 46].map(dz => ({kind: "wall", x, dz, level: true, posts: top})), ...[-8, 8].map(dz => ({kind: "tower", x, dz, level: true, posts: [[0, 0, 9, "rifleman"], [1, 0, 9, "trooper"]]}))];
}

/**
 * Pure function. One soldier row {kind, x, y, z, radius} for a post: the loadout is `prefer` when its tier allows it, else picked by the mission's weights from a hash.
 * @example soldierRow(7, 0, 100, 5, 44, 1, "trooper").kind // "fr_trooper"
 * @example soldierRow(7, 0, 100, 5, 44, 1, "sniper").kind // a kind picked by weight, a sniper only appears from mission 1 on
 */
export function soldierRow(seed, mission, x, z, y, n, prefer) {
  const machine = prefer && MACHINE_ROWS.find(r => r.id === prefer && r.tier <= mission); // a drone or a tank is posted by name, and only from its tier on
  if (machine) return {kind: kindOf(machine), x, y, z, radius: SPAWN_RADIUS};
  const named = prefer && ENEMY_LOADOUTS.find(r => r.id === prefer && r.tier <= mission);
  const want = named && !(named.tier < actFirst(mission) && named.weight > 0 && !ACT3_KEEP.has(named.id)) ? named : null; // Acts III and IV post their own soldiers: a generic post asks for a trooper and gets one of the act (bosses and the rows of the act are posted by name)
  const row = want ?? pickLoadout(mission, rand01(hash3(seed + SALT.who, x, n, z)));
  return {kind: kindOf(row), x, y, z, radius: SPAWN_RADIUS};
}

/**
 * Pure function. Every piece whose anchor lies in [xa, xb]: the cell pieces and the landmarks, each {kind, x, z, gy, mission, posts: [[dx, dz, dy, loadoutId?]]}.
 * @param {number} seed @param {(x: number, z: number) => number} ground - ground height at a cell @param {number} xa @param {number} xb
 */
export function piecesBetween(seed, ground, xa, xb) {
  const out = [], mission = x => missionIndexAt(x);
  const add = (kind, x, z, posts, level) => out.push({kind, x, z, gy: typeof level === "number" ? level : level ? ground(x, Math.round(centreZ(x))) : ground(x, z), mission: mission(x), posts: posts ?? POSTS[kind].map(p => [...p, undefined])}); // `level`: a fixed height (the bridge deck) or the road's ground height (a wall is one height from end to end)
  for (let ix = Math.floor(xa / CELL); ix <= Math.floor(xb / CELL); ix++) for (let s = 0; s < SLOTS; s++) {
    const h = salt => rand01(hash3(seed + salt, ix, s, 0)), x = ix * CELL + 3 + Math.floor(h(SALT.x) * (CELL - 6));
    if (x < FIRST_X || x > END_X - 30 || x < xa || x > xb) continue;
    const m = mission(x), menu = MENU[m];
    if (inShoreBay(x)) continue; // the bay is water
    if (x - MISSIONS[m].x0 < SAFE || h(SALT.exists) > menu.density || LANDMARKS.some(l => Math.abs(l.x - x) < REACH && l.kind !== "landing")) continue;
    const bend = bendWeight(x), z = Math.round(centreZ(x) + (s ? 1 : -1) * (MIN_OFF + h(SALT.z) * (lerp(HALF - 12, PASS_HALF - PASS_MARGIN, bend) - MIN_OFF))); // slot 0 north of the road, slot 1 south: two pieces of a cell never overlap
    if ([RUNWAY, AIRFIELD].some(r => x >= r.x0 - REACH && x <= r.x1 + REACH && z >= r.z0 - REACH && z <= r.z1 + REACH)) continue; // the runways stay clear for the parked planes
    let r = h(SALT.kind) * menu.kinds.reduce((a, [, w]) => a + w, 0), kind = menu.kinds[0][0];
    for (const [k, w] of menu.kinds) { r -= w; if (r < 0) { kind = k; break; } }
    if (bend > NARROW_WEIGHT && TOO_WIDE_FOR_PASS.has(kind)) continue;
    if (bend > 0 && roadDistance(x, z) < PASS_ROAD_CLEAR) continue; // the road runs steeply across a pass: the piece must clear the road itself, not just its z
    add(kind, x, z, null);
  }
  for (const l of LANDMARKS) if (l.x >= xa && l.x <= xb) {
    const z = Math.round(centreZ(l.x) + l.dz);
    add(l.kind, l.x, z, l.posts, l.level);
  }
  return out;
}

/**
 * Pure function. The soldier rows of a list of pieces. `seawall` posts are given as offsets from the road's middle (their dz is absolute from the middle, not the anchor).
 * @param {number} seed @param {object[]} pieces - from piecesBetween
 * @returns {{kind: string, x: number, y: number, z: number, radius: number}[]}
 */
export function soldiersOf(seed, pieces) {
  const rows = [];
  for (const p of pieces) p.posts.forEach(([dx, dz, dy, id], n) => {
    const prefer = id ?? PREFER[p.kind]?.[n % PREFER[p.kind].length];
    rows.push(soldierRow(seed, p.mission, p.x + dx, p.z + dz, p.gy + dy, n, prefer));
  });
  return rows;
}
