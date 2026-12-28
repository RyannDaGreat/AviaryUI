/*
  Abyss Run: a deep-sea table built around one central ramp.
  The sub ramp runs up the middle; every ramp shot dives one level deeper (8 depth lights). Depth starts the missions in order:
  Reef Rush (bumpers), Wreck Dive (the treasure drop bank) and Vent Surge (the bubble spinner while the whirlpool magnet pulses).
  The kraken saucer on the left lane locks a ball; the treasure bank then frees it for Kraken Multiball, and the ramp pays the jackpots.
  Finish all three missions, reach depth 8 and shoot the kraken to start Trench, the wizard mode.
*/
import {frame, bottom, pair, row, CX} from "./common.js";

const SUB_WIDTH = 58;              // wider than the wire ring of Orbit Station: a solid ramp lets a ball ride in with room to spare
const SUB_HEIGHT = 34;             // costs about 820 u/s of entry speed; any flipper shot has more
const SUB_POINTS = 2000;
const SUB_COLOR = "#7fe0ff";
const DEPTH_LEVELS = 8;
const METRES_PER_LEVEL = 50;
const CHEST_COUNT = 4, CHEST_LENGTH = 34, CHEST_GAP = 8, CHEST_LEFT_X = 296, CHEST_LEFT_Y = 640;
const CHEST_RISE = 0.375;          // each chest sits this much higher per unit to the right (a 20 degree slope): a ball landing on top rolls off, it cannot rest

/**
 * Pure function. End points of one treasure drop target. The bank is a slanted line rising to the right.
 * @param {number} index  0 is the leftmost chest
 * @returns {{a: number[], b: number[]}}
 * @example chestEnds(0) // {a: [296, 640], b: [330, 627.25]}
 * @example chestEnds(1).a // [338, 624.25]
 */
export function chestEnds(index) {
  const heightAt = x => CHEST_LEFT_Y - (x - CHEST_LEFT_X) * CHEST_RISE;
  const x0 = CHEST_LEFT_X + index * (CHEST_LENGTH + CHEST_GAP);
  const x1 = x0 + CHEST_LENGTH;
  return {a: [x0, heightAt(x0)], b: [x1, heightAt(x1)]};
}

/**
 * Pure function. Where depth light n (1 to 8) sits: two columns of four beside the ramp, shallow at the bottom.
 * @example depthLightAt(1) // [190, 520]
 * @example depthLightAt(8) // [288, 400]
 */
export function depthLightAt(level) {
  const column = level <= DEPTH_LEVELS / 2 ? 190 : 2 * CX - 190;
  const step = (level - 1) % (DEPTH_LEVELS / 2);
  return [column, 520 - step * 40];
}

/**
 * Pure function. Colour of depth light n: pale cyan near the surface, deep blue in the trench, red at the very bottom.
 * @example depthColor(1) // "#7dd3fc"
 */
export const depthColor = level => ["#7dd3fc", "#4fb3f6", "#3b8ef0", "#4f6df0", "#7a5cf0", "#a855f7", "#e0529c", "#ff4d4d"][level - 1];

const SUB = [
  {id: "sub", type: "ramp", pts: [[CX, 566], [CX, 470], [CX, 380], [CX, 290]], width: SUB_WIDTH, wire: false, height: SUB_HEIGHT, points: SUB_POINTS, color: SUB_COLOR},
  {id: "subLight", type: "light", x: CX, y: 600, shape: "arrow", size: 10, color: SUB_COLOR, start: "on"},
  ...Array.from({length: DEPTH_LEVELS}, (_, i) => {
    const [x, y] = depthLightAt(i + 1);
    return {id: `depthLight${i + 1}`, type: "light", x, y, shape: "diamond", size: 8, color: depthColor(i + 1)};
  }),
];

const BUBBLES = [
  ...pair({id: "bubbleL", type: "bumper", x: 150, y: 235, color: "#7dd3fc"}),
  {id: "bubbleTop", type: "bumper", x: CX, y: 170, color: "#a7f3d0"},
  ...row({type: "rollover", id: "air"}, [185, 92], [293, 92], 3),
  ...row({type: "light", id: "airLight", shape: "circle", size: 10, color: "#a7f3d0"}, [185, 62], [293, 62], 3).map((light, i) => ({...light, text: "AIR"[i]})),
];

const KRAKEN = [
  {id: "kraken", type: "saucer", x: 46, y: 300, r: 28, angle: 0, power: 950, hold: 900, points: 1500},
  {id: "krakenLane", type: "wall", pts: [[92, 540], [92, 352]], style: "metal", layer: 0},
  {id: "krakenCap", type: "post", x: 92, y: 352, r: 5, layer: 0},
  {id: "bubble", type: "spinner", x: 50, y: 440, length: 52, angle: 0, points: 90},
  {id: "krakenLight", type: "light", x: 46, y: 352, shape: "arrow", size: 9, color: "#ff7ac6", start: "blink"},
  {id: "krakenText", type: "decor", kind: "text", text: "KRAKEN", x: 50, y: 490, size: 18, color: "#ff7ac6", alpha: 0.35, rotate: -90},
];

const WHIRLPOOL = [
  {id: "whirlpool", type: "magnet", x: 390, y: 330, r: 95, strength: 2000},
  ...[26, 52, 78].map((r, i) => ({id: `whirl${i + 1}`, type: "decor", kind: "circle", x: 390, y: 330, r, color: "#4de1ff", alpha: 0.22 - i * 0.05, fill: false})),
];

const TREASURE = [
  ...Array.from({length: CHEST_COUNT}, (_, i) => ({id: `chest${i + 1}`, type: "drop", group: "A", ...chestEnds(i), color: "#ffd24d", points: 800})),
  ...Array.from({length: CHEST_COUNT}, (_, i) => {
    const {a, b} = chestEnds(i);
    return {id: `chestLight${i + 1}`, type: "light", x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 - 28, shape: "star", size: 8, color: "#ffd24d"};
  }),
];

const SONAR = [
  ...[0, 1].map(i => ({id: `sonar${i + 1}`, type: "target", a: [455, 440 + i * 62], b: [455, 490 + i * 62], color: "#6ee7b7", points: 500})),
  ...[0, 1].map(i => ({id: `sonarLight${i + 1}`, type: "light", x: 426, y: 465 + i * 62, shape: "arrow", size: 9, rotate: 90, color: "#6ee7b7"})),
];

const MISSION_LIGHTS = [
  {id: "reefLight", type: "light", x: 118, y: 296, shape: "circle", size: 11, color: "#6ee7b7", text: "R"},
  {id: "wreckLight", type: "light", x: 148, y: 296, shape: "circle", size: 11, color: "#ffd24d", text: "W"},
  {id: "ventLight", type: "light", x: 178, y: 296, shape: "circle", size: 11, color: "#ff7ac6", text: "V"},
  {id: "lockLight", type: "light", x: 304, y: 296, shape: "rect", size: 8, color: "#ff7ac6", text: "LOCK"},
  {id: "trenchLight", type: "light", x: 346, y: 296, shape: "star", size: 12, color: "#ff4d4d"},
];

const LOWER_FIELD = [
  {id: "inL", type: "rollover", x: 71, y: 748, r: 12, points: 250},
  {id: "inR", type: "rollover", x: 2 * CX - 71, y: 748, r: 12, points: 250},
  {id: "kickerL", type: "post", x: 96, y: 690, r: 9, layer: 0},
  {id: "kickerR", type: "post", x: 2 * CX - 96, y: 690, r: 9, layer: 0},
  {id: "title", type: "decor", kind: "text", text: "ABYSS RUN", x: CX, y: 790, size: 30, color: "#ffffff", alpha: 0.22},
  {id: "gauge", type: "decor", kind: "text", text: "DEPTH", x: CX, y: 548, size: 14, color: "#7dd3fc", alpha: 0.4},
];

const MODES = [
  {id: "reef", title: "REEF RUSH", seconds: 30},
  {id: "wreck", title: "WRECK DIVE", seconds: 35},
  {id: "vent", title: "VENT SURGE", seconds: 35},
  {id: "kraken", title: "KRAKEN", seconds: 0},
  {id: "trench", title: "TRENCH", seconds: 60},
];

const DEPTH_RULES = Array.from({length: DEPTH_LEVELS}, (_, i) => ({on: "ramp:sub", if: `depth >= ${i + 1}`, do: [`light depthLight${i + 1}, on`]}));
const DEPTH_RESTORE_RULES = Array.from({length: DEPTH_LEVELS}, (_, i) => ({on: "ball:start", if: `depth >= ${i + 1}`, do: [`light depthLight${i + 1}, on`]}));
const AIR_RULES = [1, 2, 3].map(n => ({on: `rollover:air${n}`, do: [`light airLight${n}, on`, "bonus 250"]}));
const SONAR_RULES = [1, 2].map(n => ({on: `target:sonar${n}`, if: `!lit(sonarLight${n})`, do: [`light sonarLight${n}, on`]}));

const RULES = [
  // ---- start of a ball: show the depth and the missions already done
  ...DEPTH_RESTORE_RULES,
  {on: "ball:start", if: "reef == 1", do: ["light reefLight, on"]},
  {on: "ball:start", if: "wreck == 1", do: ["light wreckLight, on"]},
  {on: "ball:start", if: "vent == 1", do: ["light ventLight, on"]},
  {on: "ball:start", if: "trenchReady == 1", do: ["light trenchLight, blink", "light krakenLight, fast"]},

  // ---- small stuff: bonus, air lanes (multiplier and a little ball save), sonar targets
  {on: "bumper:*", do: ["bonus 25"]},
  {on: "spinner:bubble", do: ["bonus 10"]},
  {on: "rollover:in*", do: ["bonus 500"]},
  ...AIR_RULES,
  {on: "rollover:air*", if: "lit(airLight1) && lit(airLight2) && lit(airLight3)", do: ["mult min(mult + 1, 4)", "ballSave 6", "light airLight*, off", "message \"AIR TANK FULL\", \"X\" + mult", "score 3000", "sound lightOn"]},
  ...SONAR_RULES,
  {on: "target:sonar*", if: "lit(sonarLight1) && lit(sonarLight2)", do: ["light sonarLight*, off", "ballSave 8", "score 5000", "message \"SONAR PING\", \"BALL SAVE\"", "sound combo"]},

  // ---- The sub ramp: depth, combo, skill shot, jackpots
  {on: "ramp:sub", if: "skill", do: ["score 5000", "message \"SKILL SHOT\", \"5,000\""]},
  {on: "ramp:sub", do: ["add depth, 1", "combo", "bonus 400"]},
  {on: "ramp:sub", if: "combo >= 2", do: ["score combo * 4000"]},
  {on: "ramp:sub", if: "depth <= 8", do: ["message \"DEPTH\", depth * 50 + \" M\""]},
  ...DEPTH_RULES,
  {on: "ramp:sub", mode: "kraken", if: "multiball", do: ["jackpot jp", "add jp, 5000"]},
  {on: "ramp:sub", if: "depth >= 2 && reef == 0 && !active(reef)", do: ["mode reef"]},
  {on: "ramp:sub", if: "depth >= 4 && reef == 1 && wreck == 0 && !active(wreck)", do: ["mode wreck"]},
  {on: "ramp:sub", if: "depth >= 6 && wreck == 1 && vent == 0 && !active(vent)", do: ["mode vent"]},
  {on: "ramp:sub", if: "depth >= 8 && vent == 1 && trenchReady == 0 && !active(trench)", do: ["set trenchReady, 1", "light trenchLight, blink", "light krakenLight, fast", "message \"TRENCH OPEN\", \"SHOOT THE KRAKEN\""]},

  // ---- Reef Rush: ten bubble bumper hits
  {on: "mode:reef:start", do: ["set hits, 0", "light reefLight, fast", "mood mode", "message \"HIT THE BUBBLES\", \"10 TIMES\""]},
  {on: "bumper:*", mode: "reef", do: ["add hits, 1", "score 300"]},
  {on: "bumper:*", mode: "reef", if: "hits >= 10", do: ["score 20000", "set reef, 1", "message \"REEF CLEARED\", \"20,000\"", "endMode reef"]},
  {on: "mode:reef:end", if: "reef == 1", do: ["light reefLight, on"]},
  {on: "mode:reef:end", if: "reef == 0", do: ["light reefLight, off"]},

  // ---- Treasure bank: always resets and pays; inside Wreck Dive it finishes the mission; with a ball locked it frees the kraken
  {on: "dropbank:A", do: ["resetDrops A", "add banks, 1", "score 3000", "bonus 1500", "light chestLight*, off"]},
  {on: "drop:chest1", do: ["light chestLight1, on"]},
  {on: "drop:chest2", do: ["light chestLight2, on"]},
  {on: "drop:chest3", do: ["light chestLight3, on"]},
  {on: "drop:chest4", do: ["light chestLight4, on"]},
  {on: "mode:wreck:start", do: ["light wreckLight, fast", "mood mode", "message \"RAISE THE TREASURE\", \"ALL 4 CHESTS\""]},
  {on: "dropbank:A", mode: "wreck", do: ["score 30000", "set wreck, 1", "message \"TREASURE!\", \"30,000\"", "endMode wreck"]},
  {on: "mode:wreck:end", if: "wreck == 1", do: ["light wreckLight, on"]},
  {on: "mode:wreck:end", if: "wreck == 0", do: ["light wreckLight, off"]},
  {on: "dropbank:A", if: "locked == 1 && !multiball && !active(trench)", do: ["releaseLocks", "cancel krakenTimer", "set jp, 15000", "mode kraken", "multiball 3", "light lockLight, off", "light krakenLight, fast"]},

  // ---- Vent Surge: twenty bubble spins while the whirlpool pulses
  {on: "mode:vent:start", do: ["set spins, 0", "light ventLight, fast", "magnet whirlpool, on", "timer swirl, 4", "mood mode", "message \"SPIN THE BUBBLES\", \"20 TIMES\""]},
  {on: "spinner:bubble", mode: "vent", do: ["add spins, 1"]},
  {on: "spinner:bubble", mode: "vent", if: "spins >= 20", do: ["score 35000", "set vent, 1", "message \"VENT CAPPED\", \"35,000\"", "endMode vent"]},
  {on: "tick", mode: "vent", if: "time % 8 == 4", do: ["magnet whirlpool, on", "timer swirl, 3"]},
  {on: "timer:swirl", do: ["magnet whirlpool, off"]},
  {on: "mode:vent:end", do: ["magnet whirlpool, off", "cancel swirl"]},
  {on: "mode:vent:end", if: "vent == 1", do: ["light ventLight, on"]},
  {on: "mode:vent:end", if: "vent == 0", do: ["light ventLight, off"]},

  // ---- The kraken saucer: Trench when open, else lock a ball; in multiball a super jackpot
  {on: "saucer:kraken", do: ["combo"]},
  {on: "saucer:kraken", if: "combo >= 2", do: ["score combo * 4000"]},
  {on: "saucer:kraken", if: "trenchReady == 1 && !active(trench) && !multiball", do: ["mode trench"]},
  {on: "saucer:kraken", if: "trenchReady == 0 && !active(trench) && !multiball && locked == 0", do: ["lock kraken", "timer krakenTimer, 40", "light krakenLight, off", "light lockLight, on", "message \"HIT THE TREASURE\", \"TO FREE IT\""]},
  {on: "saucer:kraken", if: "multiball && active(kraken)", do: ["jackpot jp * 2"]},
  {on: "saucer:kraken", if: "active(trench)", do: ["score 10000", "message \"FED THE KRAKEN\", \"10,000\""]},
  {on: "timer:krakenTimer", if: "locked == 1 && !multiball", do: ["releaseLocks", "light lockLight, off", "light krakenLight, blink", "message \"KRAKEN ESCAPED\", \"TOO SLOW\""]},
  {on: "multiball:end", do: ["endMode kraken"]},
  {on: "mode:kraken:end", do: ["light lockLight, off", "light krakenLight, blink", "mood normal", "message \"KRAKEN SLEEPS\", \"JACKPOT RESETS\""]},

  // ---- Trench: the wizard mode
  {on: "mode:trench:start", do: ["set trenchReady, 0", "set tshots, 0", "set trenchWon, 0", "mult 2", "ballSave 10", "multiball 3", "light trenchLight, fast", "light krakenLight, fast", "magnet whirlpool, on", "timer swirl, 4", "mood danger", "message \"THE TRENCH\", \"X2 EVERYTHING\""]},
  {on: "ramp:sub", mode: "trench", do: ["score 25000", "add tshots, 1"]},
  {on: "ramp:sub", mode: "trench", if: "tshots >= 4", do: ["score 150000", "extraBall", "set trenchWon, 1", "set depth, 0", "set reef, 0", "set wreck, 0", "set vent, 0", "light depthLight*, off", "light reefLight, off", "light wreckLight, off", "light ventLight, off", "stinger highScore", "message \"TRENCH CLEARED\", \"150,000\"", "endMode trench"]},
  {on: "bumper:*", mode: "trench", do: ["score 500"]},
  {on: "tick", mode: "trench", if: "time % 8 == 4", do: ["magnet whirlpool, on", "timer swirl, 3"]},
  {on: "mode:trench:end", do: ["mult 1", "light trenchLight, off", "light krakenLight, blink", "magnet whirlpool, off", "mood normal"]},
  {on: "mode:trench:end", if: "trenchWon == 0", do: ["set trenchReady, 1", "light trenchLight, blink", "light krakenLight, fast"]},
];

export const abyss = {
  format: "penguin-pinball",
  id: "abyss-run",
  name: "Abyss Run",
  tagline: "Ride the sub ramp down to the trench",
  author: "Penguin Suite",
  balls: 3,
  ballSave: 12,
  theme: {pattern: "deepsea", bg: ["#0b4f6c", "#021521"], accent: "#4de1ff", accent2: "#ff9f43", wall: "#cfe9f3", dmd: "#5ef0d0"},
  music: {preset: "deepsea"},
  help: [
    "Shoot the sub ramp up the middle. Each shot goes one level deeper.",
    "Depth 2, 4 and 6 start Reef Rush (bumpers), Wreck Dive (drop targets) and Vent Surge (bubble spinner).",
    "Lock a ball in the kraken saucer, then drop all four treasure chests for Kraken Multiball.",
    "Reach depth 8 with all three missions done, then shoot the kraken to enter the Trench.",
  ],
  parts: [...frame(), ...bottom(), ...SUB, ...BUBBLES, ...KRAKEN, ...WHIRLPOOL, ...TREASURE, ...SONAR, ...MISSION_LIGHTS, ...LOWER_FIELD],
  rules: {
    vars: {depth: 0, reef: 0, wreck: 0, vent: 0, trenchReady: 0, trenchWon: 0, tshots: 0, jp: 15000, hits: 0, spins: 0, banks: 0},
    ballVars: {},
    modes: MODES,
    rules: RULES,
  },
};
