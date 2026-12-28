/*
  Lantern Rock: a haunted lighthouse. A beam sweeps over the top lanes, ghost sailors guard the tower, and a spiral stair
  climbs to the lamp room. Clear the ghosts to open the lamp room, lock a ball there and shoot the stair to start the
  Light The Lamp multiball. Three missions (Rescue the Keeper, Ring the Bell, Storm Night) and the multiball light the five
  letters L-I-G-H-T. When the whole word is lit, the lamp blazes: the wizard mode.
  Medium to hard: a short ball save, and the stair and the left wire both need a hard flip.
*/
import {frame, bottom, pair, CX} from "./common.js";

const WIRE_WIDTH = 54;                 // wider than a ball (26) with room to enter: two balls and a bit
const STAIR_WIDTH = 54;                // a flat ramp: two balls wide
const LAMP_X = 392, LAMP_ROOF_Y = 150; // the lamp room sits under the painted lamp, left of the plunger lane (wall at x = 470)
const LAMP_NOOK_HALF = 36;             // half the width of the lamp room: a 48 wide saucer fits with room, and 42 stay free beside the lane wall
const LANE_XS = [176, 239, 302];       // the three top lanes, under the sweeping beam
const BEAM_STEP = 0.45;                // seconds the beam stays on one lane before it moves on
const BEAM_ORDER = [1, 2, 3, 2];       // the beam walks left, middle, right, middle
const LETTERS = ["L", "I", "G", "H", "T"];
const GHOST_X = [140, 190, 240];       // the three ghost sailors (drop targets), 50 apart with 36 wide plates: the row is a wall
const GHOST_Y = 484, GHOST_HALF_WIDTH = 18;
const MISSION_COUNT = 3;
const LOCK_SECONDS = 45;               // a locked ball is let go after this long: the game serves a fresh ball while one is locked, so a drained ball would cost nothing for ever
const WALKS_TO_OPEN = 3, BOLTS_NEEDED = 4, SPINS_NEEDED = 10, JACKPOTS_NEEDED = 5;
const COLOR = {beam: "#fff3a8", ghost: "#bfe3ff", brass: "#ffcf5a", storm: "#9b8cff", wire: "#9fe6ff", stair: "#ffb86b", rock: "#7fd6c8", fog: "#cfe0ee"};
const QUIET = "!multiball && !active(rescue) && !active(bell) && !active(storm) && !active(blaze)";   // no mission, multiball or wizard running
const ALL_LIT = LETTERS.map(letter => `k${letter}`).join(" + ") + ` == ${LETTERS.length}`;

/**
 * Pure function. The walls of the lamp room: an upside-down V-roofed U that a ball enters from below.
 * The roof is a gable, not flat: a ball that lands on a flat roof balances there and never rolls off.
 * @param {number} x  centre line
 * @param {number} top  y of the roof's peak
 * @returns {number[][]}
 * @example lampRoomPoints(392, 150)[0] // [356, 250]
 * @example lampRoomPoints(392, 150)[2] // [392, 150]
 */
export const lampRoomPoints = (x, top) => [[x - LAMP_NOOK_HALF, top + 100], [x - LAMP_NOOK_HALF, top + 22], [x, top], [x + LAMP_NOOK_HALF, top + 22], [x + LAMP_NOOK_HALF, top + 100]];

/**
 * Pure function. Rule actions that turn one bulb of the word LIGHT on.
 * @param {string} letter  one of L, I, G, H, T
 * @returns {string[]}
 * @example bulbOn("L") // ["set kL, 1", "light bulbL, on"]
 */
export const bulbOn = letter => [`set k${letter}, 1`, `light bulb${letter}, on`];

/**
 * Pure function. The rules that make the beam sweep: a chain of timers, one per step, each lighting one beam lamp and starting the next.
 * (A chain, not one counter: rules run in order, so a counter would race through every step in one go.)
 * @returns {object[]} rules
 * @example beamRules()[0] // {on: "timer:beam1", do: ["light beam*, off", "light beam1, on", "timer beam2, 0.45"]}
 */
export const beamRules = () => BEAM_ORDER.map((lane, i) => ({on: `timer:beam${i + 1}`, do: ["light beam*, off", `light beam${lane}, on`, `timer beam${(i + 1) % BEAM_ORDER.length + 1}, ${BEAM_STEP}`]}));

/**
 * Pure function. The rules of one top lane: it lights, and it pays extra when the beam is over it.
 * @param {number} lane  1, 2 or 3
 * @returns {object[]} rules
 * @example laneRules(2)[1].if // "lit(beam2)"
 */
export const laneRules = lane => [
  {on: `rollover:lane${lane}`, do: [`light laneLight${lane}, on`, "bonus 250"]},
  {on: `rollover:lane${lane}`, if: `lit(beam${lane})`, do: ["score 2000", "message \"IN THE BEAM\", \"2,000\"", "sound lightOn"]},
];

// ---- Parts -------------------------------------------------------------------------------------------------------------

const TOWER = [
  {id: "lampRoom", type: "wall", pts: lampRoomPoints(LAMP_X, LAMP_ROOF_Y), style: "metal", layer: 0},
  {id: "lamp", type: "saucer", x: LAMP_X, y: LAMP_ROOF_Y + 42, r: 24, angle: 90, power: 760, hold: 900, points: 1000},
  {id: "lockLight", type: "light", x: LAMP_X, y: 120, shape: "rect", size: 8, color: COLOR.beam, text: "LOCK"},
];

// the wire up the left wall: its mouth is above the left slingshot, it ends over the top lanes
const WALK = {id: "walk", type: "ramp", wire: true, width: WIRE_WIDTH, height: 30, smooth: true, color: COLOR.wire, points: 1500,
  pts: [[70, 668], [44, 560], [40, 430], [56, 310], [100, 214], [158, 150]]};
// the spiral stair round the tower: a flat ramp that ends under the lamp room
const STAIR = {id: "stair", type: "ramp", wire: false, width: STAIR_WIDTH, height: 40, smooth: true, color: COLOR.stair, points: 2000,
  pts: [[318, 660], [352, 596], [412, 530], [422, 456], [402, 390], [LAMP_X, 336], [LAMP_X, 282]]};

const LANES = [
  ...LANE_XS.flatMap((x, i) => [
    {id: `lane${i + 1}`, type: "rollover", x, y: 104, r: 11, points: 250},
    {id: `laneLight${i + 1}`, type: "light", x, y: 142, shape: "circle", size: 8, color: COLOR.wire},
    {id: `beam${i + 1}`, type: "light", x, y: 62, shape: "arrow", size: 8, rotate: 180, color: COLOR.beam},
  ]),
  {id: "laneGuideA", type: "wall", pts: [[207, 80], [207, 128]], style: "rubber", layer: 0},
  {id: "laneGuideB", type: "wall", pts: [[270, 80], [270, 128]], style: "rubber", layer: 0},
];

// a rubber ledge on the left wall: the plunged ball comes round the arch and would run straight down the wall into the drain
const LEDGE = {id: "ledge", type: "wall", pts: [[8, 258], [70, 300]], style: "rubber", restitution: 0.35, layer: 0};

const ROCKS = [
  {id: "rock1", type: "bumper", x: 224, y: 276, r: 26, color: COLOR.rock},
  {id: "rock2", type: "bumper", x: 172, y: 358, r: 26, color: COLOR.ghost},
  {id: "rock3", type: "bumper", x: 276, y: 358, r: 26, color: COLOR.brass},
  {id: "gust", type: "magnet", x: 224, y: 330, r: 100, strength: 2200},
  {id: "bell", type: "spinner", x: CX, y: 196, length: 54, angle: 0, points: 100},
  {id: "bellLight", type: "light", x: CX, y: 226, shape: "diamond", size: 7, color: COLOR.brass},
];

const BULBS = LETTERS.map((letter, i) => ({id: `bulb${letter}`, type: "light", x: 144 + i * 47, y: 420, shape: "circle", size: 11, color: COLOR.brass, text: letter}));

const GHOSTS = [
  ...GHOST_X.flatMap((x, i) => [
    {id: `ghost${i + 1}`, type: "drop", group: "G", a: [x - GHOST_HALF_WIDTH, GHOST_Y], b: [x + GHOST_HALF_WIDTH, GHOST_Y], color: COLOR.ghost, points: 800},
    {id: `ghostLight${i + 1}`, type: "light", x, y: GHOST_Y - 20, shape: "circle", size: 7, color: COLOR.ghost, start: "on"},
    {id: `ghostHead${i + 1}`, type: "decor", kind: "circle", x, y: GHOST_Y - 52, r: 14, color: COLOR.ghost, alpha: 0.3},
    {id: `ghostBody${i + 1}`, type: "decor", kind: "box", x, y: GHOST_Y - 34, w: 28, h: 20, color: COLOR.ghost, alpha: 0.3},
  ]),
];

const BELLS = [
  {id: "bell1", type: "target", a: [462, 300], b: [462, 350], color: COLOR.brass, points: 700},
  {id: "bell2", type: "target", a: [462, 540], b: [462, 590], color: COLOR.brass, points: 700},
  {id: "bell3", type: "target", a: [15, 430], b: [15, 480], color: COLOR.brass, points: 700},
  {id: "bell4", type: "target", a: [15, 520], b: [15, 570], color: COLOR.brass, points: 700},
  {id: "bellLight1", type: "light", x: 440, y: 325, shape: "arrow", size: 8, rotate: 90, color: COLOR.brass},
  {id: "bellLight2", type: "light", x: 440, y: 565, shape: "arrow", size: 8, rotate: 90, color: COLOR.brass},
  {id: "bellLight3", type: "light", x: 40, y: 455, shape: "arrow", size: 8, rotate: -90, color: COLOR.brass},
  {id: "bellLight4", type: "light", x: 40, y: 545, shape: "arrow", size: 8, rotate: -90, color: COLOR.brass},
];

const LOWER = [
  {id: "door", type: "saucer", x: CX, y: 600, r: 26, angle: -100, power: 1000, hold: 900, points: 1000},
  {id: "doorLight", type: "light", x: CX, y: 644, shape: "arrow", size: 9, color: COLOR.storm, start: "blink"},
  {id: "doorText", type: "decor", kind: "text", text: "CELLAR", x: CX, y: 562, size: 16, color: COLOR.storm, alpha: 0.4},
  {id: "stairLight", type: "light", x: 318, y: 706, shape: "arrow", size: 9, color: COLOR.stair},
  {id: "walkLight", type: "light", x: 70, y: 706, shape: "arrow", size: 9, color: COLOR.wire},
  ...[[96, 604], [380, 780], [150, 760], [330, 650]].map(([x, y], i) => ({id: `fogLight${i + 1}`, type: "light", x, y, shape: "circle", size: 6, color: COLOR.fog, start: "pulse"})),
  ...pair({id: "inL", type: "rollover", x: 71, y: 748, r: 12, points: 250}),
  {id: "title", type: "decor", kind: "text", text: "LANTERN ROCK", x: CX, y: 800, size: 30, color: "#ffffff", alpha: 0.28},
  {id: "slogan", type: "decor", kind: "text", text: "LIGHT THE LAMP", x: CX, y: 836, size: 16, color: COLOR.beam, alpha: 0.3},
  {id: "fog1", type: "decor", kind: "circle", x: 110, y: 700, r: 90, color: COLOR.fog, alpha: 0.05},
  {id: "fog2", type: "decor", kind: "circle", x: 360, y: 690, r: 100, color: COLOR.fog, alpha: 0.05},
];

const PARTS = [...frame(), ...bottom(), ...TOWER, WALK, STAIR, LEDGE, ...LANES, ...ROCKS, ...BULBS, ...GHOSTS, ...BELLS, ...LOWER];

// ---- Rules -------------------------------------------------------------------------------------------------------------

const MODES = [
  {id: "rescue", title: "RESCUE KEEPER", seconds: 50},
  {id: "bell", title: "RING THE BELL", seconds: 45},
  {id: "storm", title: "STORM NIGHT", seconds: 45},
  {id: "blaze", title: "LAMP BLAZE", seconds: 60},
];

/**
 * Pure function. Rule actions that finish a mission: points, its bulb, one more mission done and a message.
 * @example missionWin("L", 30000, "KEEPER SAVED")[0] // "score 30000"
 */
const missionWin = (letter, points, title) => [`score ${points}`, ...bulbOn(letter), "add mission, 1", `message "${title}", "${points.toLocaleString("en-US")}"`, "stinger modeWin"];

const WIZARD_WIN = [
  "score 250000", "stinger highScore", "message \"LANTERN SAVED\", \"250,000\"", "set mission, 0", "set ghosts, 0",
  ...LETTERS.map(letter => `set k${letter}, 0`), "light bulb*, off", "endMode blaze",
];

const RULES = [
  // ---- start of a ball: bring back what earlier balls lit, start the beam
  {on: "ball:start", do: ["timer beam1, 0.45"]},
  {on: "ball:start", if: `mission >= ${MISSION_COUNT}`, do: ["light doorLight, off"]},
  ...LETTERS.map(letter => ({on: "ball:start", if: `k${letter} == 1`, do: [`light bulb${letter}, on`]})),

  // ---- the beam and the top lanes
  ...beamRules(),
  ...LANE_XS.flatMap((_, i) => laneRules(i + 1)),
  {on: "rollover:lane*", if: "lit(laneLight1) && lit(laneLight2) && lit(laneLight3)", do: ["mult min(mult + 1, 5)", "light laneLight*, off", "message \"MULTIPLIER\", \"X\" + mult", "score 3000"]},
  {on: "rollover:lane*", if: "skill", do: ["score 5000", "message \"SKILL SHOT\", \"5,000\""]},

  // ---- small stuff
  {on: "bumper:*", do: ["bonus 50"]},
  {on: "bumper:*", mode: "storm", do: ["score 400"]},
  {on: "bumper:*", mode: "blaze", do: ["score 1000"]},
  {on: "spinner:bell", do: ["bonus 10"]},
  {on: "rollover:in*", do: ["bonus 500"]},
  {on: "tick", if: "rand(7) == 0 && !active(rescue) && !active(storm)", do: ["light ghostLight*, fast", "timer calm, 0.5"]},
  {on: "timer:calm", if: "!active(rescue)", do: ["light ghostLight*, on"]},

  // ---- the ghost sailors: points, then the lamp room opens; three banks pay an extra ball
  {on: "dropbank:G", do: ["resetDrops G", "add ghosts, 1", "score 5000", "bonus 3000"]},
  {on: "dropbank:G", if: "!multiball", do: ["set open, 1", ...bulbOn("H"), "light lockLight, blink", "message \"GHOSTS GONE\", \"LAMP ROOM OPEN\""]},
  {on: "dropbank:G", mode: "rescue", do: ["set keeper, 1", "light stairLight, fast", "message \"KEEPER FREE\", \"TO THE STAIR\""]},
  {on: "dropbank:G", if: "ghosts >= 3", do: ["extraBall", "set ghosts, 0"]},

  // ---- the left wire: three rides up the keeper's walk also open the lamp room
  {on: "ramp:walk", do: ["add walks, 1"]},
  {on: "ramp:walk", if: `walks == ${WALKS_TO_OPEN} && !multiball`, do: ["set open, 1", "light lockLight, blink", "message \"KEEPER'S WALK\", \"LAMP ROOM OPEN\""]},

  // ---- the cellar door starts the next mission
  {on: "saucer:door", if: `${QUIET} && mission == 0`, do: ["mode rescue"]},
  {on: "saucer:door", if: `${QUIET} && mission == 1`, do: ["mode bell"]},
  {on: "saucer:door", if: `${QUIET} && mission == 2`, do: ["mode storm"]},
  {on: "saucer:door", if: `${QUIET} && mission >= ${MISSION_COUNT}`, do: ["score 5000", "message \"THE DOOR\", \"5,000\""]},

  // ---- Rescue the Keeper: clear the ghosts, then take him up the stair
  {on: "mode:rescue:start", do: ["set keeper, 0", "light ghostLight*, fast", "light doorLight, off", "mood mode", "message \"FREE THE KEEPER\", \"CLEAR THE GHOSTS\""]},
  {on: "ramp:stair", mode: "rescue", if: "keeper == 1", do: [...missionWin("L", 30000, "KEEPER SAVED"), "endMode rescue"]},

  // ---- Ring the Bell: spin the bell, then hit one of the four bell targets on the side walls
  {on: "mode:bell:start", do: ["set bells, 0", "set bellReady, 0", "light doorLight, off", "mood mode", "message \"RING THE BELL\", \"SPIN IT 10 TIMES\""]},
  {on: "spinner:bell", mode: "bell", do: ["add bells, 1"]},
  {on: "spinner:bell", mode: "bell", if: `bells >= ${SPINS_NEEDED} && bellReady == 0`, do: ["set bellReady, 1", "light bellLight*, fast", "sound gate", "message \"HIT A BELL\", \"ON THE WALLS\""]},
  {on: "target:bell*", mode: "bell", if: "bellReady == 1", do: [...missionWin("I", 30000, "BELL RINGS"), "endMode bell"]},

  // ---- Storm Night: four lightning shots on the stair or the wire, with a gust of wind that throws the ball round the rocks
  {on: "mode:storm:start", do: ["set bolts, 0", "light doorLight, off", "light fogLight*, fast", "timer gust, 3", "timer stormMusic, 0.4", "message \"STORM NIGHT\", \"4 LIGHTNING SHOTS\""]},
  {on: "timer:stormMusic", if: "active(storm)", do: ["mood danger"]},
  {on: "ramp:*", mode: "storm", do: ["add bolts, 1", "score 4000", "message \"LIGHTNING\", bolts + \" OF 4\""]},
  {on: "ramp:*", mode: "storm", if: `bolts >= ${BOLTS_NEEDED}`, do: [...missionWin("G", 50000, "STORM OVER"), "endMode storm"]},
  {on: "timer:gust", if: "active(storm)", do: ["magnet gust, on", "timer gustOff, 1.5"]},
  {on: "timer:gustOff", do: ["magnet gust, off"]},
  {on: "timer:gustOff", if: "active(storm)", do: ["timer gust, 3.5"]},

  // ---- whenever a mode ends
  {on: "mode:*:end", do: ["light ghostLight*, on", "light bellLight*, off", "light stairLight, off", "light fogLight*, pulse", "magnet gust, off", "cancel gust"]},
  {on: "mode:*:end", if: `mission < ${MISSION_COUNT}`, do: ["light doorLight, blink"]},
  {on: "mode:*:end", if: "locked == 1", do: ["light stairLight, fast"]},

  // ---- stair and wire shots: combos, and jackpots while the lamp is lit. The jackpot rules come first, so the shot that starts the multiball is no jackpot.
  {on: "ramp:*", do: ["combo", "bonus 500"]},
  {on: "ramp:*", if: "combo >= 2", do: ["score 1500 * combo"]},
  {on: "ramp:stair", if: "multiball && !active(blaze)", do: ["jackpot 15000"]},
  {on: "ramp:walk", if: "multiball && !active(blaze)", do: ["jackpot 10000"]},
  {on: "ramp:stair", if: "locked == 1 && !multiball && !active(blaze)", do: ["releaseLocks", "cancel lockTimer", "set open, 0", "multiball 3"]},
  {on: "saucer:lamp", do: ["combo"]},

  // ---- the lamp room: a ball that goes in is locked (the room must be open), then the stair shot lights the lamp: multiball
  {on: "saucer:lamp", if: "multiball && !active(blaze)", do: ["jackpot 25000"]},
  {on: "saucer:lamp", if: "open == 1 && locked == 0 && !multiball && !active(blaze)", do: ["lock lamp", `timer lockTimer, ${LOCK_SECONDS}`, "light lockLight, on", "light stairLight, fast", "message \"LAMP LOCKED\", \"SHOOT THE STAIR\""]},
  {on: "saucer:lamp", if: "open == 0 && !multiball && !active(blaze)", do: ["message \"LAMP IS DARK\", \"CLEAR THE GHOSTS\""]},
  {on: "timer:lockTimer", if: "locked == 1 && !multiball", do: ["releaseLocks", "light lockLight, blink", "light stairLight, off", "message \"LAMP RELEASED\", \"TOO SLOW\""]},
  {on: "multiball:start", do: ["cancel lockTimer", "mood multiball", "ballSave 15", "light lockLight, off", "light stairLight, fast", "light walkLight, fast", ...bulbOn("T"), "message \"LIGHT THE LAMP\", \"JACKPOTS ARE ON\""]},
  {on: "multiball:end", do: ["light stairLight, off", "light walkLight, off", "mood normal"]},

  // ---- the wizard mode: the whole word is lit, the lamp blazes
  {on: "tick", if: `${ALL_LIT} && ${QUIET} && wizBlock == 0`, do: ["mode blaze"]},
  {on: "mode:blaze:start", do: ["set wjp, 0", "releaseLocks", "multiball 3", "ballSave 20", "light bulb*, fast", "light stairLight, fast", "light walkLight, fast", "mood multiball", "stinger multiball", "message \"THE LAMP BLAZES\", \"5 JACKPOTS\""]},
  {on: "ramp:stair", mode: "blaze", do: ["jackpot 50000", "add wjp, 1"]},
  {on: "ramp:walk", mode: "blaze", do: ["jackpot 25000", "add wjp, 1"]},
  {on: "saucer:lamp", mode: "blaze", do: ["jackpot 75000", "add wjp, 1"]},
  {on: "ramp:*", mode: "blaze", if: `wjp >= ${JACKPOTS_NEEDED}`, do: WIZARD_WIN},
  {on: "saucer:lamp", mode: "blaze", if: `wjp >= ${JACKPOTS_NEEDED}`, do: WIZARD_WIN},
  {on: "mode:blaze:end", do: ["set wizBlock, 1", "light stairLight, off", "light walkLight, off", "mood normal"]},
  {on: "mode:blaze:end", if: ALL_LIT, do: ["light bulb*, on"]},
];

export const lantern = {
  format: "penguin-pinball",
  id: "lantern-rock",
  name: "Lantern Rock",
  tagline: "A haunted lighthouse. Light the lamp.",
  author: "Penguin Suite",
  balls: 3,
  ballSave: 7,
  theme: {pattern: "lighthouse", bg: ["#233a52", "#0a121c"], accent: "#ffe08a", accent2: "#ef476f", wall: "#d5dcec", dmd: "#ffb000"},
  music: {preset: "haunted"},
  help: [
    "Knock down the three ghost sailors, or ride the left wire 3 times, to open the lamp room.",
    "Lock a ball in the lamp room, then shoot the stair to light the lamp: multiball.",
    "The cellar door starts a mission: Rescue the Keeper, Ring the Bell, Storm Night.",
    "Missions, ghosts and multiball light L-I-G-H-T. Light them all and the lamp blazes.",
  ],
  parts: PARTS,
  rules: {
    vars: {mission: 0, ghosts: 0, kL: 0, kI: 0, kG: 0, kH: 0, kT: 0},
    ballVars: {walks: 0, open: 0, keeper: 0, bells: 0, bellReady: 0, bolts: 0, wjp: 0, wizBlock: 0},
    modes: MODES,
    rules: RULES,
  },
};
