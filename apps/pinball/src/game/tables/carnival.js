/*
  Penguin Carnival: a cheerful fairground table. Bumper cars in the middle, a high striker ramp, a Ferris wheel wire up the
  left wall into the Big Top, a row of wheel-of-fortune spinners, a ring toss saucer with milk bottles, and a prize shelf
  (a drop bank) that cashes in your tickets. Win the three rides (Ring Toss, High Striker, Bumper Cars) and the Big Top
  starts the Grand Finale, the wizard mode. A ball locked in the Big Top and a shot at the ring toss saucer start a
  three-ball multiball.
  Easy to medium: a long ball save, wide lanes, and most shots pay something.
*/
import {frame, bottom, pair, CX} from "./common.js";

const WIRE_WIDTH = 54;                 // two balls and a bit: the Ferris wheel is easy to enter
const STRIKER_WIDTH = 54;
const BIGTOP_X = 112, BIGTOP_ROOF_Y = 150;   // the tent nook on the left; its walls are 43 either side, so 49 stay free to the left wall at y 172
const NOOK_HALF = 43, NOOK_DEPTH = 100;
const LANE_XS = [176, 239, 302];       // the top lanes, T-O-P
const LANE_LETTERS = ["T", "O", "P"];
const WHEEL_XS = [262, 322, 382];      // the wheel-of-fortune spinners
const WHEEL_Y = 232;
const SPINS_PER_PRIZE = 10;
const PRIZE_COUNT = 5;                 // the wheel has five prizes; `rand(5)` picks one
const PRIZE_DELAY = 0.4;               // seconds between the last spin and the prize: every prize rule listens to this one timer
const BOTTLES_NEEDED = 3, BUMPS_TO_START_CARS = 15, BUMPS_TO_WIN_CARS = 20, STRIKER_TOP = 5, STRIKER_MODE_AT = 3, JACKPOTS_NEEDED = 5;
const BUMPS_PER_TICKET = 5, TICKET_BONUS = 100, TICKET_PRIZE_POINTS = 500, EXTRA_BALL_TICKETS = 20;
const LOCK_SECONDS = 45;               // a locked ball is let go after this long: the game serves a fresh ball while one is locked, so a drained ball would cost nothing for ever
const MARQUEE_STEP = 0.5;              // seconds between the two phases of the marquee lights
const COLOR = {gold: "#ffd23f", pink: "#ff5d8f", cyan: "#5ee0ff", green: "#6ee7b7", violet: "#c4b5fd", orange: "#ff9a3d", cream: "#fff3d6", navy: "#1d2a44", ink: "#3b1257", red: "#e8264f"};
const QUIET = "!multiball && !active(toss) && !active(strike) && !active(cars) && !active(finale)";   // no ride, multiball or finale running
const ALL_DONE = "doneToss + doneStrike + doneCars == 3";

/**
 * Pure function. The walls of the Big Top: a tent-roofed U that a ball enters from below.
 * The roof is a gable, not flat: a ball that lands on a flat roof balances there and never rolls off.
 * @param {number} x  centre line
 * @param {number} top  y of the roof's peak
 * @returns {number[][]}
 * @example tentWalls(112, 150)[0] // [69, 250]
 * @example tentWalls(112, 150)[2] // [112, 150]
 */
export const tentWalls = (x, top) => [[x - NOOK_HALF, top + NOOK_DEPTH], [x - NOOK_HALF, top + 22], [x, top], [x + NOOK_HALF, top + 22], [x + NOOK_HALF, top + NOOK_DEPTH]];

/**
 * Pure function. Rule actions that hand out tickets: the counter and a little end-of-ball bonus.
 * @param {number} n
 * @returns {string[]}
 * @example tickets(3) // ["add tickets, 3", "bonus 300"]
 */
export const tickets = n => [`add tickets, ${n}`, `bonus ${n * TICKET_BONUS}`];

/**
 * Pure function. A penguin mascot painted from circles and a triangle, standing at (x, y) (its feet).
 * @param {string} id  id prefix
 * @param {number} x
 * @param {number} y
 * @returns {object[]} decor parts
 * @example penguin("mascot", 100, 700).length // 5
 */
export const penguin = (id, x, y) => [
  {id: `${id}Body`, type: "decor", kind: "circle", x, y: y - 26, r: 26, color: COLOR.navy, alpha: 0.55},
  {id: `${id}Belly`, type: "decor", kind: "circle", x, y: y - 22, r: 17, color: "#ffffff", alpha: 0.5},
  {id: `${id}Head`, type: "decor", kind: "circle", x, y: y - 58, r: 15, color: COLOR.navy, alpha: 0.55},
  {id: `${id}Beak`, type: "decor", kind: "poly", x, y: y - 54, pts: [[x - 7, y - 56], [x + 7, y - 56], [x, y - 46]], color: COLOR.orange, alpha: 0.7},
  {id: `${id}Hat`, type: "decor", kind: "box", x, y: y - 76, w: 20, h: 12, color: COLOR.pink, alpha: 0.7},
];

/**
 * Pure function. The rules of one wheel prize: it runs when the prize timer fires and the draw picked this number.
 * @param {number} pick  0 to 4
 * @param {string[]} actions  what the prize does
 * @returns {object} rule
 * @example prize(1, ["score 1"]).if // "pick == 1"
 */
export const prize = (pick, actions) => ({on: "timer:prize", if: `pick == ${pick}`, do: [...actions, "set pick, -1", "stinger jackpot"]});

/**
 * Pure function. The ladder of the high striker: the rule that lights rung n when the nth shot lands.
 * @param {number} n  1 to 5
 * @returns {object} rule
 * @example ladderRule(2).do // ["light power2, on"]
 */
export const ladderRule = n => ({on: "ramp:striker", if: `strength == ${n}`, do: [`light power${n}, on`]});

// ---- Parts -------------------------------------------------------------------------------------------------------------

const FERRIS = {id: "ferris", type: "ramp", wire: true, width: WIRE_WIDTH, height: 30, smooth: true, color: COLOR.cyan, points: 1500,
  pts: [[70, 668], [44, 560], [34, 440], [46, 360], [72, 310], [BIGTOP_X - 14, 284]]};
const STRIKER = {id: "striker", type: "ramp", wire: false, width: STRIKER_WIDTH, height: 40, smooth: true, color: COLOR.gold, points: 2000,
  pts: [[300, 660], [332, 570], [342, 460], [336, 350], [330, 276]]};

const BIG_TOP = [
  {id: "tent", type: "wall", pts: tentWalls(BIGTOP_X, BIGTOP_ROOF_Y), style: "metal", layer: 0},
  {id: "bigtop", type: "saucer", x: BIGTOP_X, y: BIGTOP_ROOF_Y + 42, r: 26, angle: 90, power: 760, hold: 900, points: 1000},
  {id: "lockLight", type: "light", x: BIGTOP_X + 58, y: 224, shape: "rect", size: 8, color: COLOR.gold, text: "LOCK", start: "blink"},
  {id: "bigTopLight", type: "light", x: BIGTOP_X, y: 262, shape: "arrow", size: 9, rotate: 0, color: COLOR.pink},
  {id: "tentLeft", type: "decor", kind: "poly", x: BIGTOP_X, y: 124, pts: [[BIGTOP_X - 56, 150], [BIGTOP_X, 96], [BIGTOP_X, 150]], color: COLOR.red, alpha: 0.85},
  {id: "tentRight", type: "decor", kind: "poly", x: BIGTOP_X, y: 124, pts: [[BIGTOP_X, 96], [BIGTOP_X + 56, 150], [BIGTOP_X, 150]], color: COLOR.cream, alpha: 0.85},
  {id: "tentText", type: "decor", kind: "text", text: "BIG TOP", x: BIGTOP_X, y: 134, size: 12, color: COLOR.ink, alpha: 0.85},
  {id: "deflector", type: "wall", pts: [[8, 336], [60, 372]], style: "rubber", restitution: 0.35, layer: 0},
];

const LANES = LANE_XS.flatMap((x, i) => [
  {id: `lane${i + 1}`, type: "rollover", x, y: 104, r: 11, points: 250},
  {id: `laneLight${i + 1}`, type: "light", x, y: 142, shape: "circle", size: 9, color: COLOR.gold, text: LANE_LETTERS[i]},
  ...(i < LANE_XS.length - 1 ? [{id: `laneGuide${i + 1}`, type: "wall", pts: [[x + 32, 80], [x + 32, 128]], style: "rubber", layer: 0}] : []),
]);

const MARQUEE = [160, 200, 239, 278, 318].map((x, i) => ({id: `marquee${i % 2 ? "B" : "A"}${i + 1}`, type: "light", x, y: 56, shape: "circle", size: 6, color: i % 2 ? COLOR.pink : COLOR.cyan}));

const WHEEL = [
  ...WHEEL_XS.map((x, i) => ({id: `wheel${i + 1}`, type: "spinner", x, y: WHEEL_Y, length: 50, angle: 0, points: 100})),
  {id: "wheelLight", type: "light", x: WHEEL_XS[1], y: WHEEL_Y + 30, shape: "star", size: 9, color: COLOR.gold, start: "pulse"},
  {id: "wheelText", type: "decor", kind: "text", text: "WHEEL OF FORTUNE", x: WHEEL_XS[1] + 10, y: WHEEL_Y - 30, size: 13, color: COLOR.ink, alpha: 0.7},
];

const CARS = [
  {id: "car1", type: "bumper", x: 168, y: 350, r: 26, color: COLOR.pink},
  {id: "car2", type: "bumper", x: 262, y: 320, r: 26, color: COLOR.cyan},
  {id: "car3", type: "bumper", x: 214, y: 436, r: 26, color: COLOR.gold},
  {id: "carsText", type: "decor", kind: "text", text: "BUMPER CARS", x: 214, y: 392, size: 12, color: COLOR.ink, alpha: 0.7},
];

const LADDER_X = 392;
const POWER_LIGHTS = Array.from({length: STRIKER_TOP}, (_, i) => ({id: `power${i + 1}`, type: "light", x: LADDER_X, y: 560 - i * 55, shape: i === STRIKER_TOP - 1 ? "star" : "circle", size: i === STRIKER_TOP - 1 ? 11 : 8, color: i < STRIKER_MODE_AT ? COLOR.green : COLOR.orange}));

const RIDES = [
  {id: "rideToss", type: "light", x: 205, y: 186, shape: "star", size: 9, color: COLOR.green},
  {id: "rideStrike", type: "light", x: 235, y: 186, shape: "star", size: 9, color: COLOR.gold},
  {id: "rideCars", type: "light", x: 265, y: 186, shape: "star", size: 9, color: COLOR.pink},
  {id: "ridesText", type: "decor", kind: "text", text: "RIDES", x: 235, y: 164, size: 12, color: COLOR.ink, alpha: 0.7},
];

const RING_TOSS = [
  {id: "ring", type: "saucer", x: 420, y: 640, r: 26, angle: 200, power: 1100, hold: 900, points: 1000},
  {id: "ringLight", type: "light", x: 420, y: 690, shape: "arrow", size: 9, color: COLOR.gold},
  {id: "ringHoop", type: "decor", kind: "circle", x: 420, y: 640, r: 40, color: COLOR.gold, alpha: 0.4, fill: false},
  {id: "ringText", type: "decor", kind: "text", text: "RING TOSS", x: 410, y: 592, size: 14, color: COLOR.ink, alpha: 0.7},
  ...[0, 1, 2].flatMap(i => [
    {id: `bottle${i + 1}`, type: "target", a: [462, 360 + i * 66], b: [462, 406 + i * 66], color: COLOR.green, points: 500},
    {id: `bottleLight${i + 1}`, type: "light", x: 440, y: 383 + i * 66, shape: "arrow", size: 8, rotate: 90, color: COLOR.green},
  ]),
];

const SHELF_X = [110, 160, 210, 260], SHELF_Y = 548, SHELF_HALF_WIDTH = 18;
const SHELF = [
  {id: "shelf", type: "decor", kind: "box", x: 185, y: SHELF_Y + 12, w: 190, h: 8, color: COLOR.violet, alpha: 0.5},
  ...SHELF_X.flatMap((x, i) => [
    {id: `prize${i + 1}`, type: "drop", group: "P", a: [x - SHELF_HALF_WIDTH, SHELF_Y], b: [x + SHELF_HALF_WIDTH, SHELF_Y], color: COLOR.violet, points: 800},
    {id: `prizeLight${i + 1}`, type: "light", x, y: SHELF_Y - 22, shape: "star", size: 7, color: COLOR.violet, start: "on"},
  ]),
  {id: "shelfText", type: "decor", kind: "text", text: "PRIZE SHELF", x: 185, y: SHELF_Y + 34, size: 13, color: COLOR.ink, alpha: 0.7},
];

const LOWER = [
  {id: "ferrisLight", type: "light", x: 70, y: 706, shape: "arrow", size: 9, color: COLOR.cyan},
  {id: "strikerLight", type: "light", x: 300, y: 706, shape: "arrow", size: 9, color: COLOR.gold},
  ...pair({id: "inL", type: "rollover", x: 71, y: 748, r: 12, points: 250}),
  {id: "title", type: "decor", kind: "text", text: "PENGUIN CARNIVAL", x: CX, y: 800, size: 26, color: "#ffffff", alpha: 0.32},
  {id: "slogan", type: "decor", kind: "text", text: "STEP RIGHT UP", x: CX, y: 834, size: 15, color: COLOR.gold, alpha: 0.4},
  ...penguin("mascot", CX, 760),
];

const PARTS = [...frame(), ...bottom(), ...BIG_TOP, FERRIS, STRIKER, ...LANES, ...MARQUEE, ...WHEEL, ...CARS, ...POWER_LIGHTS, ...RIDES, ...RING_TOSS, ...SHELF, ...LOWER];

// ---- Rules -------------------------------------------------------------------------------------------------------------

const MODES = [
  {id: "toss", title: "RING TOSS", seconds: 35},
  {id: "strike", title: "HIGH STRIKER", seconds: 35},
  {id: "cars", title: "BUMPER CARS", seconds: 30},
  {id: "finale", title: "GRAND FINALE", seconds: 60},
];

/**
 * Pure function. Rule actions that finish a ride: points, tickets, its star lit for good, and a message.
 * @example rideWin("doneToss", "rideToss", 25000, "RING TOSS WON")[0] // "score 25000"
 */
const rideWin = (flag, light, points, title) => [`score ${points}`, ...tickets(10), `set ${flag}, 1`, `light ${light}, on`, `message "${title}", "${points.toLocaleString("en-US")}"`];

const FINALE_WIN = [
  "score 250000", "extraBall", "stinger highScore", "message \"GRAND PRIZE\", \"250,000\"", "set doneToss, 0", "set doneStrike, 0", "set doneCars, 0",
  "light ride*, off", "light bigTopLight, off", "endMode finale",
];

const RULES = [
  // ---- start of a ball: bring back the rides that are done, start the marquee
  {on: "ball:start", do: ["timer marqueeA, 0.2"]},
  {on: "ball:start", if: "doneToss == 1", do: ["light rideToss, on"]},
  {on: "ball:start", if: "doneStrike == 1", do: ["light rideStrike, on"]},
  {on: "ball:start", if: "doneCars == 1", do: ["light rideCars, on"]},
  {on: "ball:start", if: ALL_DONE, do: ["light bigTopLight, blink"]},
  {on: "timer:marqueeA", do: ["light marqueeA*, on", "light marqueeB*, off", `timer marqueeB, ${MARQUEE_STEP}`]},
  {on: "timer:marqueeB", do: ["light marqueeA*, off", "light marqueeB*, on", `timer marqueeA, ${MARQUEE_STEP}`]},

  // ---- the top lanes: T-O-P raises the multiplier
  ...LANE_XS.map((_, i) => ({on: `rollover:lane${i + 1}`, do: [`light laneLight${i + 1}, on`, "bonus 250"]})),
  {on: "rollover:lane*", if: "lit(laneLight1) && lit(laneLight2) && lit(laneLight3)", do: ["mult min(mult + 1, 5)", "light laneLight*, off", "message \"MULTIPLIER\", \"X\" + mult", "score 3000", "sound lightOn"]},
  {on: "rollover:in*", do: ["bonus 500"]},

  // ---- bumper cars: tickets and the Bumper Cars ride
  {on: "bumper:*", do: ["bonus 50", "add bumps, 1", "add carHits, 1"]},
  {on: "bumper:*", if: `bumps % ${BUMPS_PER_TICKET} == 0`, do: tickets(1)},
  {on: "bumper:*", if: `carHits >= ${BUMPS_TO_START_CARS} && doneCars == 0 && ${QUIET}`, do: ["mode cars"]},
  {on: "mode:cars:start", do: ["set carHits, 0", "light rideCars, fast", "mood mode", "message \"BUMPER CARS\", \"HIT 20 BUMPS\""]},
  {on: "bumper:*", mode: "cars", if: `carHits >= ${BUMPS_TO_WIN_CARS}`, do: [...rideWin("doneCars", "rideCars", 25000, "CARS WIN"), "endMode cars"]},
  {on: "bumper:*", mode: "finale", do: ["score 500"]},

  // ---- the wheel of fortune: every ten spins pay a random prize (the ring toss saucer pays one too)
  {on: "spinner:wheel*", do: ["add spins, 1", "bonus 10"]},
  {on: "spinner:wheel*", if: `spins >= ${SPINS_PER_PRIZE}`, do: ["set spins, 0", `timer prize, ${PRIZE_DELAY}`, "light wheelLight, fast", "message \"WHEEL OF FORTUNE\", \"ROUND AND ROUND\""]},
  {on: "timer:prize", do: [`set pick, rand(${PRIZE_COUNT})`, "light wheelLight, pulse"]},
  prize(0, ["score 25000", "message \"BIG POINTS\", \"25,000\""]),
  prize(1, [...tickets(10), "message \"TEN TICKETS\", tickets + \" TOTAL\""]),
  prize(2, ["ballSave 15", "message \"BALL SAVE\", \"15 SECONDS\""]),
  prize(3, ["mult min(mult + 1, 5)", "message \"MULTIPLIER\", \"X\" + mult"]),
  prize(4, ["score 50000", "message \"MYSTERY PRIZE\", \"50,000\""]),

  // ---- ring toss: the saucer starts the ride, then three bottle hits win it. With a ball locked in the Big Top it starts the multiball instead.
  {on: "saucer:ring", if: "multiball && !active(finale)", do: ["jackpot 10000"]},
  {on: "saucer:ring", if: `locked == 1 && !multiball && !active(finale) && ${ALL_DONE}`, do: ["mode finale"]},
  {on: "saucer:ring", if: `locked == 1 && !multiball && !active(finale) && !(${ALL_DONE})`, do: ["releaseLocks", "cancel lockTimer", "multiball 3"]},
  {on: "saucer:ring", if: `locked == 0 && !multiball && !active(finale) && (!(${QUIET}) || doneToss == 1)`, do: [`timer prize, ${PRIZE_DELAY}`, "message \"RING TOSS\", \"WINNER\""]},
  {on: "saucer:ring", if: `locked == 0 && ${QUIET} && doneToss == 0`, do: ["mode toss"]},
  {on: "mode:toss:start", do: ["set bottles, 0", "light bottleLight*, fast", "light rideToss, fast", "mood mode", "message \"RING TOSS\", \"HIT 3 BOTTLES\""]},
  {on: "target:bottle*", mode: "toss", do: ["add bottles, 1", "score 1000"]},
  {on: "target:bottle*", mode: "toss", if: `bottles >= ${BOTTLES_NEEDED}`, do: [...rideWin("doneToss", "rideToss", 25000, "RING TOSS WON"), "endMode toss"]},

  // ---- high striker: each ramp shot climbs the ladder; the third starts the ride, the top rung rings the bell
  {on: "ramp:striker", do: ["add strength, 1", "combo", "bonus 500"]},
  ...[1, 2, 3, 4, 5].map(ladderRule),
  {on: "ramp:striker", if: `strength == ${STRIKER_MODE_AT} && ${QUIET} && doneStrike == 0`, do: ["mode strike"]},
  {on: "mode:strike:start", do: ["light power*, fast", "light rideStrike, fast", "mood mode", "message \"HIGH STRIKER\", \"RING THE BELL\""]},
  {on: "ramp:striker", if: `strength >= ${STRIKER_TOP} && !active(strike)`, do: ["score 10000", ...tickets(3), "message \"BELL RINGS\", \"10,000\"", "set strength, 0", "light power*, off"]},
  {on: "ramp:striker", mode: "strike", if: `strength >= ${STRIKER_TOP}`, do: [...rideWin("doneStrike", "rideStrike", 40000, "DING DING"), "endMode strike"]},

  // ---- the Ferris wheel and combos
  {on: "ramp:ferris", do: ["combo", ...tickets(2), "bonus 500"]},
  {on: "ramp:*", if: "combo >= 2", do: ["score 1500 * combo"]},
  {on: "ramp:striker", if: "multiball && !active(finale)", do: ["jackpot 15000"]},
  {on: "ramp:ferris", if: "multiball && !active(finale)", do: ["jackpot 10000"]},

  // ---- the prize shelf: cash in the tickets (twenty or more also pay an extra ball)
  {on: "dropbank:P", do: ["resetDrops P", "score 3000", "bonus 2000", "light prizeLight*, fast", "message \"PRIZE SHELF\", tickets + \" TICKETS\""]},
  {on: "dropbank:P", if: `tickets >= ${EXTRA_BALL_TICKETS}`, do: ["extraBall"]},
  {on: "dropbank:P", do: [`score tickets * ${TICKET_PRIZE_POINTS}`, "set tickets, 0"]},
  {on: "tick", do: ["light prizeLight*, on"]},

  // ---- the Big Top: the Grand Finale when all three rides are won, otherwise it locks a ball (the ring toss saucer then starts the multiball)
  {on: "saucer:bigtop", do: ["combo"]},
  {on: "saucer:bigtop", if: "multiball && !active(finale)", do: ["jackpot 25000"]},
  {on: "saucer:bigtop", if: `${ALL_DONE} && !active(finale) && !multiball`, do: ["mode finale"]},
  {on: "saucer:bigtop", if: `locked == 0 && !multiball && !active(finale) && !(${ALL_DONE})`, do: ["lock bigtop", `timer lockTimer, ${LOCK_SECONDS}`, "light lockLight, on", "light ringLight, fast", "message \"BALL LOCKED\", \"HIT THE RING TOSS\""]},
  {on: "timer:lockTimer", if: "locked == 1 && !multiball", do: ["releaseLocks", "light lockLight, blink", "light ringLight, off", "message \"BIG TOP OPEN\", \"TOO SLOW\""]},
  {on: "multiball:start", do: ["cancel lockTimer", "mood multiball", "ballSave 15", "light lockLight, off", "light ringLight, off", "light power*, fast", "light ferrisLight, fast", "message \"BIG TOP\", \"JACKPOTS ARE ON\""]},
  {on: "multiball:end", do: ["light lockLight, blink", "light power*, off", "light ferrisLight, off", "mood normal"]},

  // ---- the Grand Finale: three balls, every big shot pays a jackpot, five jackpots win
  {on: "mode:finale:start", do: ["set fjp, 0", "releaseLocks", "multiball 3", "ballSave 20", "light ride*, fast", "light bigTopLight, fast", "mood multiball", "stinger multiball", "message \"GRAND FINALE\", \"5 JACKPOTS\""]},
  {on: "ramp:striker", mode: "finale", do: ["jackpot 50000", "add fjp, 1"]},
  {on: "ramp:ferris", mode: "finale", do: ["jackpot 25000", "add fjp, 1"]},
  {on: "saucer:bigtop", mode: "finale", do: ["jackpot 75000", "add fjp, 1"]},
  {on: "ramp:*", mode: "finale", if: `fjp >= ${JACKPOTS_NEEDED}`, do: FINALE_WIN},
  {on: "saucer:bigtop", mode: "finale", if: `fjp >= ${JACKPOTS_NEEDED}`, do: FINALE_WIN},

  // ---- whenever a ride ends: lights back to what is done
  {on: "mode:*:end", do: ["light bottleLight*, off", "light power*, off", "set strength, 0", "set carHits, 0"]},
  {on: "mode:*:end", do: ["light rideToss, off", "light rideStrike, off", "light rideCars, off", "light bigTopLight, off"]},
  {on: "mode:*:end", if: "doneToss == 1", do: ["light rideToss, on"]},
  {on: "mode:*:end", if: "doneStrike == 1", do: ["light rideStrike, on"]},
  {on: "mode:*:end", if: "doneCars == 1", do: ["light rideCars, on"]},
  {on: "mode:*:end", if: `${ALL_DONE} && !active(finale)`, do: ["light bigTopLight, blink", "message \"GRAND FINALE\", \"SHOOT THE BIG TOP\""]},
  {on: "mode:finale:end", do: ["mood normal"]},
];

export const carnival = {
  format: "penguin-pinball",
  id: "penguin-carnival",
  name: "Penguin Carnival",
  tagline: "Rides, prizes and a big tent. Step right up.",
  author: "Penguin Suite",
  balls: 3,
  ballSave: 15,
  theme: {pattern: "carnival", bg: ["#ff9ecb", "#7b2ff7"], accent: "#ffd23f", accent2: "#ff5d8f", wall: "#fff3d6", dmd: "#ffb000"},
  music: {preset: "carnival"},
  help: [
    "Win three rides: Ring Toss, High Striker and Bumper Cars.",
    "Ring toss: shoot the saucer, then hit 3 bottles. Striker: ramp shot 3 starts it, shot 5 rings the bell.",
    "Spin the wheel 10 times for a prize. Drop the prize shelf to cash in your tickets.",
    "Lock a ball in the Big Top, then hit the ring toss saucer for a multiball. Win all rides, then shoot the Big Top: Grand Finale.",
  ],
  parts: PARTS,
  rules: {
    vars: {tickets: 0, bumps: 0, spins: 0, doneToss: 0, doneStrike: 0, doneCars: 0},
    ballVars: {carHits: 0, bottles: 0, strength: 0, pick: -1, fjp: 0},
    modes: MODES,
    rules: RULES,
  },
};
