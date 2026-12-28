/*
  Orbit Station: a space-station table built around fast orbit shots.
  A docking-ring wire runs round the top of the table in both directions. Under it sit the reactor (four pop bumpers round a
  spinner), the docking saucer (locks a ball for Station Multiball), a hull-plate target bank, a fuel drop bank and a tractor beam.
  Missions: Repair (targets, then bumpers), Refuel (drop bank, then the pump spinner), Launch (a three-shot ring combo).
  Finish all three and the dock starts Warp, the wizard mode.
*/
import {frame, bottom, pair, row, CX} from "./common.js";

const RING_WIDTH = 54;            // two balls and a bit: a ball rolls between the rails with room to spare
const RING_HEIGHT = 18;           // low, so a medium flipper shot still climbs the ring (the climb costs sqrt(2 * g * height) of speed, plus the table slope)
const RING_POINTS = 1500;
const RING_MOUTH_Y = 400;         // where the ring starts and ends, on the side lanes
const RING_LEFT_X = 70;           // mouth centre; the mouth posts (27 either side) stay over 30 units from the outer walls, so a ball dropping down a wall passes them instead of balancing on one
const RING_COLOR = "#8fe3ff";

/**
 * Pure function. The centre line of the docking ring: up the left lane, over the top, down the right lane.
 * Both ends lean to the right (the path is not a mirror image of itself) on purpose: the physics tests a ball against the
 * start and end lines of a ramp as infinite lines, so a ball coming out at the right end must cross the end line before it
 * can cross the start line. A mirror-symmetric ring fails this and the ball "rolls back" at the exit.
 * @returns {number[][]} [x, y] points
 * @example ringPath()[0] // [70, 400]
 * @example ringPath().length // 11
 */
export const ringPath = () => [[RING_LEFT_X, RING_MOUTH_Y], [78, 320], [80, 240], [104, 150], [164, 92], [CX, 72], [314, 92], [374, 150], [398, 240], [400, 320], [2 * CX - RING_LEFT_X, RING_MOUTH_Y]];

/**
 * Pure function. A path walked backwards.
 * @example reversePath([[0, 0], [5, 9]]) // [[5, 9], [0, 0]]
 */
export const reversePath = points => [...points].reverse();

/**
 * Pure function. The nook round the docking saucer: an upside-down U that a ball enters from below and falls back out of.
 * @param {number} x  centre line
 * @param {number} top  y of the roof
 * @returns {number[][]}
 * @example nookPoints(239, 150)[2] // [214, 150]
 */
export const nookPoints = (x, top) => [[x - 43, top + 100], [x - 43, top + 22], [x - 25, top], [x + 25, top], [x + 43, top + 22], [x + 43, top + 100]];

const RING = [
  {id: "ringL", type: "ramp", pts: ringPath(), width: RING_WIDTH, wire: true, height: RING_HEIGHT, points: RING_POINTS, color: RING_COLOR},
  {id: "ringR", type: "ramp", pts: reversePath(ringPath()), width: RING_WIDTH, wire: true, height: RING_HEIGHT, points: RING_POINTS, color: RING_COLOR},
  {id: "ringLightL", type: "light", x: RING_LEFT_X, y: 452, shape: "arrow", size: 10, color: "#8fe3ff"},
  {id: "ringLightR", type: "light", x: 2 * CX - RING_LEFT_X, y: 452, shape: "arrow", size: 10, color: "#8fe3ff"},
];

const REACTOR = [
  ...pair({id: "reactorUpL", type: "bumper", x: 181, y: 300, color: "#ff7a59"}),
  ...pair({id: "reactorLowL", type: "bumper", x: 147, y: 392, color: "#ffb347"}),
  {id: "core", type: "spinner", x: CX, y: 350, length: 54, angle: 0, points: 60},
  {id: "reactorLight", type: "light", x: CX, y: 300, shape: "star", size: 11, color: "#ff7a59", start: "on"},
  {id: "reactorRing", type: "decor", kind: "circle", x: CX, y: 350, r: 62, color: "#ff7a59", alpha: 0.22, fill: false},
];

const DOCK = [
  {id: "dockNook", type: "wall", pts: nookPoints(CX, 150), style: "metal", layer: 0},
  {id: "dock", type: "saucer", x: CX, y: 192, r: 28, angle: 90, power: 760, hold: 900, points: 1000},
  {id: "dockLight", type: "light", x: CX, y: 268, shape: "arrow", size: 9, color: "#c4b5fd", start: "blink"},
  {id: "dockText", type: "decor", kind: "text", text: "DOCK", x: CX, y: 118, size: 22, color: "#c4b5fd", alpha: 0.4},
];

const MISSION_LIGHTS = [
  {id: "mRepair", type: "light", x: 112, y: 240, shape: "circle", size: 11, color: "#6ee7b7", text: "R"},
  {id: "mRefuel", type: "light", x: 142, y: 240, shape: "circle", size: 11, color: "#7dd3fc", text: "F"},
  {id: "mLaunch", type: "light", x: 172, y: 240, shape: "circle", size: 11, color: "#ffe066", text: "L"},
  {id: "lockLight", type: "light", x: 306, y: 240, shape: "rect", size: 8, color: "#c4b5fd", text: "LOCK"},
  {id: "warpLight", type: "light", x: 350, y: 240, shape: "star", size: 12, color: "#ff5d8f"},
];

const ORB_LANES = [
  ...row({type: "rollover", id: "orb"}, [185, 452], [293, 452], 3),
  ...row({type: "light", id: "orbLight", shape: "circle", size: 10, color: "#ffe066"}, [185, 482], [293, 482], 3).map((light, i) => ({...light, text: "ORB"[i]})),
];

const INLANES = [
  {id: "inL", type: "rollover", x: 71, y: 748, r: 12, points: 250},
  {id: "inR", type: "rollover", x: 2 * CX - 71, y: 748, r: 12, points: 250},
];

const HULL_TARGET_COUNT = 3, HULL_FIRST_Y = 500, HULL_STEP = 72, HULL_LENGTH = 54;
const HULL_PLATES = [
  ...Array.from({length: HULL_TARGET_COUNT}, (_, i) => ({id: `hull${i + 1}`, type: "target", a: [15, HULL_FIRST_Y + i * HULL_STEP], b: [15, HULL_FIRST_Y + HULL_LENGTH + i * HULL_STEP], color: "#6ee7b7", points: 500})),
  ...Array.from({length: HULL_TARGET_COUNT}, (_, i) => ({id: `repairLight${i + 1}`, type: "light", x: 46, y: HULL_FIRST_Y + HULL_LENGTH / 2 + i * HULL_STEP, shape: "arrow", size: 9, rotate: -90, color: "#6ee7b7"})),
];

const FUEL_X = 446, FUEL_FIRST_Y = 500, FUEL_LENGTH = 44, FUEL_STEP = 52;
const FUEL_DROPS = [
  ...[0, 1, 2].map(i => ({id: `fuel${i + 1}`, type: "drop", group: "A", a: [FUEL_X, FUEL_FIRST_Y + i * FUEL_STEP], b: [FUEL_X, FUEL_FIRST_Y + FUEL_LENGTH + i * FUEL_STEP], color: "#7dd3fc", points: 800})),
  ...[0, 1, 2].map(i => ({id: `refuelLight${i + 1}`, type: "light", x: 420, y: FUEL_FIRST_Y + FUEL_LENGTH / 2 + i * FUEL_STEP, shape: "arrow", size: 9, rotate: 90, color: "#7dd3fc"})),
];

const MIDFIELD = [
  {id: "tractor", type: "magnet", x: CX, y: 540, r: 90, strength: 2200},
  {id: "pump", type: "spinner", x: CX, y: 640, length: 60, angle: 0, points: 90},
  {id: "pumpText", type: "decor", kind: "text", text: "PUMP", x: CX, y: 676, size: 16, color: "#7dd3fc", alpha: 0.4},
  {id: "kickerL", type: "post", x: 96, y: 690, r: 9, layer: 0},
  {id: "kickerR", type: "post", x: 2 * CX - 96, y: 690, r: 9, layer: 0},
];

const PAINT = [
  {id: "title", type: "decor", kind: "text", text: "ORBIT STATION", x: CX, y: 780, size: 28, color: "#ffffff", alpha: 0.2},
];

const MODES = [
  {id: "repair", title: "REPAIR", seconds: 25},
  {id: "refuel", title: "REFUEL", seconds: 30},
  {id: "launch", title: "LAUNCH", seconds: 40},
  {id: "station", title: "STATION", seconds: 0},
  {id: "warp", title: "WARP", seconds: 45},
];

const HULL_RULES = [1, 2, 3].map(n => ({on: `target:hull${n}`, if: `!lit(repairLight${n})`, do: [`light repairLight${n}, on`, "add tg, 1"]}));

const RULES = [
  // ---- start of a ball: show what earlier missions finished
  {on: "ball:start", if: "m1 == 1", do: ["light mRepair, on"]},
  {on: "ball:start", if: "m2 == 1", do: ["light mRefuel, on"]},
  {on: "ball:start", if: "m3 == 1", do: ["light mLaunch, on"]},
  {on: "ball:start", if: "warpReady == 1", do: ["light warpLight, blink", "light dockLight, fast"]},

  // ---- small stuff: bonus and the ORB lanes
  {on: "bumper:*", do: ["bonus 25"]},
  {on: "spinner:core", do: ["bonus 10"]},
  {on: "rollover:in*", do: ["bonus 500"]},
  ...[1, 2, 3].map(n => ({on: `rollover:orb${n}`, do: [`light orbLight${n}, on`, "bonus 250"]})),
  {on: "rollover:orb*", if: "lit(orbLight1) && lit(orbLight2) && lit(orbLight3)", do: ["mult min(mult + 1, 4)", "light orbLight*, off", "message \"ORBIT BONUS\", \"X\" + mult", "score 3000", "sound lightOn"]},

  // ---- Repair: three hull plates start it, then eight reactor hits finish it
  ...HULL_RULES,
  {on: "target:hull*", if: "tg >= 3 && m1 == 0 && !active(repair)", do: ["set tg, 0", "light repairLight*, off", "mode repair"]},
  {on: "target:hull*", if: "tg >= 3 && m1 == 1", do: ["set tg, 0", "light repairLight*, off", "score 5000", "message \"HULL PATCHED\", \"5,000\""]},
  {on: "mode:repair:start", do: ["set hits, 0", "light reactorLight, fast", "mood mode", "message \"HIT THE REACTOR\", \"8 TIMES\""]},
  {on: "bumper:*", mode: "repair", do: ["add hits, 1", "score 300"]},
  {on: "bumper:*", mode: "repair", if: "hits >= 8", do: ["score 25000", "set m1, 1", "light mRepair, on", "message \"REACTOR FIXED\", \"25,000\"", "endMode repair"]},
  {on: "mode:repair:end", do: ["light reactorLight, on"]},

  // ---- Refuel: the fuel bank starts it, twenty pump spins finish it; the tractor beam tosses the ball at the pump
  {on: "dropbank:A", do: ["resetDrops A", "add banks, 1", "score 3000", "bonus 1500"]},
  {on: "dropbank:A", if: "m2 == 0 && !active(refuel)", do: ["mode refuel"]},
  {on: "dropbank:A", if: "banks >= 4", do: ["extraBall", "set banks, 0"]},
  {on: "mode:refuel:start", do: ["set pumps, 0", "light refuelLight*, blink", "magnet tractor, on", "timer beam, 3", "message \"SPIN THE PUMP\", \"20 TIMES\""]},
  {on: "spinner:pump", mode: "refuel", do: ["add pumps, 1"]},
  {on: "spinner:pump", mode: "refuel", if: "pumps >= 20", do: ["score 30000", "set m2, 1", "light mRefuel, on", "message \"TANKS FULL\", \"30,000\"", "endMode refuel"]},
  {on: "tick", mode: "refuel", if: "time % 6 == 3", do: ["magnet tractor, on", "timer beam, 2"]},
  {on: "timer:beam", do: ["magnet tractor, off"]},
  {on: "mode:refuel:end", do: ["light refuelLight*, off", "magnet tractor, off", "cancel beam"]},

  // ---- Ring shots: skill shot, combos, jackpots, Launch, and the multiball start (jackpots come before the start so the starting shot is not a jackpot)
  {on: "ramp:ring*", if: "skill", do: ["score 5000", "message \"SKILL SHOT\", \"5,000\""]},
  {on: "ramp:ring*", do: ["combo", "add orbits, 1", "bonus 300"]},
  {on: "ramp:ring*", mode: "station", if: "multiball", do: ["jackpot jp", "add jp, 5000"]},
  {on: "ramp:ring*", if: "locked == 1 && !multiball && !active(warp)", do: ["releaseLocks", "cancel dockTimer", "set jp, 10000", "mode station", "multiball 3", "light lockLight, off", "light ringLight*, fast"]},
  {on: "ramp:ring*", mode: "launch", if: "combo >= 3", do: ["score 40000", "set m3, 1", "light mLaunch, on", "message \"LAUNCHED\", \"40,000\"", "endMode launch"]},
  {on: "ramp:ring*", if: "orbits >= 3 && m3 == 0 && !active(launch) && !multiball", do: ["set orbits, 0", "mode launch"]},
  {on: "mode:launch:start", do: ["light ringLight*, fast", "mood mode", "message \"RING COMBO\", \"3 SHOTS\""]},
  {on: "mode:launch:end", if: "!active(station) && !active(warp)", do: ["light ringLight*, off"]},

  // ---- The dock: warp when ready, else lock a ball; in multiball it pays a super jackpot
  {on: "saucer:dock", if: "warpReady == 1 && !active(warp) && !multiball", do: ["mode warp"]},
  {on: "saucer:dock", if: "warpReady == 0 && !active(warp) && !multiball && locked == 0", do: ["lock dock", "timer dockTimer, 40", "light dockLight, off", "light lockLight, on", "light ringLight*, blink", "message \"SHOOT THE RING\", \"FOR MULTIBALL\""]},
  {on: "saucer:dock", if: "multiball && active(station)", do: ["jackpot jp * 2"]},
  {on: "saucer:dock", if: "active(warp)", do: ["score 10000", "message \"DOCKED\", \"10,000\""]},
  {on: "timer:dockTimer", if: "locked == 1 && !multiball", do: ["releaseLocks", "light lockLight, off", "light dockLight, blink", "light ringLight*, off", "message \"DOCK RELEASED\", \"TOO SLOW\""]},
  {on: "multiball:end", do: ["endMode station"]},
  {on: "mode:station:end", do: ["light ringLight*, off", "light lockLight, off", "light dockLight, blink", "mood normal", "message \"STATION CLEAR\", \"JACKPOT SCORES\""]},

  // ---- Warp: the wizard mode
  {on: "mode:warp:start", do: ["set warpReady, 0", "set wring, 0", "set warpWon, 0", "mult 3", "ballSave 10", "multiball 3", "light warpLight, fast", "light ringLight*, fast", "magnet tractor, on", "timer beam, 3", "mood danger", "message \"WARP\", \"X3 EVERYTHING\""]},
  {on: "ramp:ring*", mode: "warp", do: ["score 20000", "add wring, 1"]},
  {on: "ramp:ring*", mode: "warp", if: "wring >= 4", do: ["score 100000", "extraBall", "set warpWon, 1", "set m1, 0", "set m2, 0", "set m3, 0", "light mRepair, off", "light mRefuel, off", "light mLaunch, off", "stinger highScore", "message \"WARP COMPLETE\", \"100,000\"", "endMode warp"]},
  {on: "bumper:*", mode: "warp", do: ["score 500"]},
  {on: "tick", mode: "warp", if: "time % 6 == 3", do: ["magnet tractor, on", "timer beam, 2"]},
  {on: "mode:warp:end", do: ["mult 1", "light warpLight, off", "light ringLight*, off", "light dockLight, blink", "magnet tractor, off", "mood normal"]},
  {on: "mode:warp:end", if: "warpWon == 0", do: ["set warpReady, 1", "light warpLight, blink", "light dockLight, fast"]},
  {on: "mode:*:end", if: "m1 + m2 + m3 == 3 && warpReady == 0 && !active(warp)", do: ["set warpReady, 1", "light warpLight, blink", "light dockLight, fast", "message \"WARP READY\", \"SHOOT THE DOCK\""]},
];

export const orbit = {
  format: "penguin-pinball",
  id: "orbit-station",
  name: "Orbit Station",
  tagline: "Fast loops round a space station",
  author: "Penguin Suite",
  balls: 3,
  ballSave: 12,
  theme: {pattern: "space", bg: ["#10163a", "#03040f"], accent: "#5ee0ff", accent2: "#ff5d8f", wall: "#d5dcec", dmd: "#ffb000"},
  music: {preset: "space"},
  help: [
    "Shoot the ring over the top. It runs both ways.",
    "Repair: hit the 3 green plates, then the reactor bumpers 8 times.",
    "Refuel: drop the 3 blue targets, then spin the pump.",
    "Launch: hit the ring 3 times in a row. Lock a ball in the dock, then shoot the ring for multiball.",
    "Finish all three missions, then shoot the dock to start Warp.",
  ],
  parts: [...frame(), ...bottom(), ...PAINT, ...RING, ...REACTOR, ...DOCK, ...MISSION_LIGHTS, ...ORB_LANES, ...INLANES, ...HULL_PLATES, ...FUEL_DROPS, ...MIDFIELD],
  rules: {
    vars: {banks: 0, m1: 0, m2: 0, m3: 0, warpReady: 0, warpWon: 0, wring: 0, jp: 10000, hits: 0, pumps: 0},
    ballVars: {tg: 0, orbits: 0},
    modes: MODES,
    rules: RULES,
  },
};
