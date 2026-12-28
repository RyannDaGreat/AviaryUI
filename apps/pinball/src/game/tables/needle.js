/*
  Needle: the expert table. Short flippers, narrow lanes, no ball save to speak of, and everything is a precise shot.
  Spell N-E-E-D-L-E with the six letter targets for the wizard mode, thread the centre ramp for jackpots, and lock two
  balls in the corner vaults for a three-ball multiball.
*/
import {frame, bottom, CX} from "./common.js";
import {mirrorPart} from "../table.js";

const FLIPPER_LENGTH = 84;             // shorter than the other tables: the expert table gives less reach
const LETTERS = ["N", "E", "E", "D", "L", "E"];
const LETTER_SPACING = 50;             // between letter targets; the gap left between neighbours is 14, too small for a ball, so the row is a wall
const LETTER_HALF_WIDTH = 18;
const LETTER_Y = 340;
const WIRE_WIDTH = 44;                 // wider than a ball (26) with room to enter
const NEON = {pink: "#ff3df2", cyan: "#3df2ff", yellow: "#ffe53d", green: "#4dff9e"};

/** Pure function. The left wire orbit; the right one is its mirror. @example orbitLeft().wire // true */
const orbitLeft = () => ({id: "orbitL", type: "ramp", wire: true, width: WIRE_WIDTH, height: 34, smooth: true, color: NEON.cyan,
  pts: [[70, 668], [46, 540], [44, 420], [64, 310], [112, 250]]});

const SPIKE = {id: "spike", type: "ramp", wire: false, width: 58, height: 40, smooth: true, color: NEON.pink, pts: [[CX, 656], [CX, 540], [CX, 440]]};

const FUNNEL = [
  {id: "funnelL", type: "wall", pts: [[142, 716], [206, 662]], style: "rubber", restitution: 0.35, layer: 0},
  {id: "funnelCapL", type: "post", x: 142, y: 718, r: 5},
];

const LETTER_TARGETS = LETTERS.flatMap((letter, i) => {
  const x = CX + (i - (LETTERS.length - 1) / 2) * LETTER_SPACING;
  return [
    {id: `letter${i + 1}`, type: "target", a: [x - LETTER_HALF_WIDTH, LETTER_Y], b: [x + LETTER_HALF_WIDTH, LETTER_Y], color: NEON.yellow, points: 1000},
    {id: `letterLight${i + 1}`, type: "light", x, y: LETTER_Y - 26, shape: "rect", size: 9, color: NEON.yellow, text: letter},
  ];
});

const LANES = [
  ...[140, 200, 278, 338].flatMap((x, i) => [
    {id: `lane${i + 1}`, type: "rollover", x, y: 108, r: 11, points: 250},
    {id: `laneLight${i + 1}`, type: "light", x, y: 142, shape: "circle", size: 8, color: NEON.green},
  ]),
  {id: "laneGuideA", type: "wall", pts: [[170, 84], [170, 130]], style: "rubber", layer: 0},
  {id: "laneGuideB", type: "wall", pts: [[239, 78], [239, 126]], style: "rubber", layer: 0},
  {id: "laneGuideC", type: "wall", pts: [[308, 84], [308, 130]], style: "rubber", layer: 0},
];

const TOP = [
  {id: "bumper1", type: "bumper", x: 190, y: 200, r: 24, color: NEON.pink},
  {id: "bumper2", type: "bumper", x: 288, y: 200, r: 24, color: NEON.cyan},
  {id: "vaultL", type: "saucer", x: 84, y: 190, r: 24, angle: 20, power: 1500, hold: 900, points: 2000},
  {id: "vaultR", type: "saucer", x: 394, y: 190, r: 24, angle: 160, power: 1500, hold: 900, points: 2000},
  {id: "vaultLightL", type: "light", x: 84, y: 232, shape: "arrow", size: 9, rotate: 0, color: NEON.pink},
  {id: "vaultLightR", type: "light", x: 394, y: 232, shape: "arrow", size: 9, rotate: 0, color: NEON.pink},
  {id: "spinnerL", type: "spinner", x: 52, y: 330, length: 40, angle: 0, points: 120},
  {id: "spinnerR", type: "spinner", x: 426, y: 330, length: 40, angle: 0, points: 120},
];

const LOWER = [
  {id: "spikeLight", type: "light", x: CX, y: 690, shape: "arrow", size: 11, rotate: -90, color: NEON.pink},
  {id: "orbitLightL", type: "light", x: 72, y: 700, shape: "arrow", size: 9, rotate: -90, color: NEON.cyan},
  {id: "orbitLightR", type: "light", x: 406, y: 700, shape: "arrow", size: 9, rotate: -90, color: NEON.cyan},
  {id: "title", type: "decor", kind: "text", text: "NEEDLE", x: CX, y: 520, size: 46, color: NEON.pink, alpha: 0.3},
  {id: "slogan", type: "decor", kind: "text", text: "THREAD IT", x: CX, y: 810, size: 20, color: NEON.cyan, alpha: 0.28},
];

const PARTS = [
  ...frame(), ...bottom({flipperLength: FLIPPER_LENGTH}),
  SPIKE, orbitLeft(), {...mirrorPart(orbitLeft(), CX), id: "orbitR"},
  ...FUNNEL, ...FUNNEL.map(part => ({...mirrorPart(part, CX), id: part.id.replace(/L$/, "R")})),
  ...LETTER_TARGETS, ...LANES, ...TOP, ...LOWER,
];

const ALL_LETTERS_LIT = LETTERS.map((_, i) => `lit(letterLight${i + 1})`).join(" && ");

export const needle = {
  format: "penguin-pinball",
  id: "needle",
  name: "Needle",
  tagline: "Expert table: short flippers, no mercy",
  author: "Penguin Suite",
  balls: 3,
  ballSave: 6,
  mirrorAxis: CX,
  theme: {pattern: "neon", bg: ["#2a0b4a", "#07010f"], accent: NEON.cyan, accent2: NEON.pink, wall: "#c9b6ff", dmd: "#ff4fd8"},
  music: {preset: "expert"},
  help: [
    "Hit all six letter targets to spell NEEDLE and start the wizard mode.",
    "Shoot the centre ramp three times to thread the needle: ramp jackpots.",
    "Lock a ball in each corner vault, then the third ball starts a three-ball multiball.",
    "Light all four top lanes to raise the multiplier.",
  ],
  parts: PARTS,
  rules: {
    vars: {spikes: 0, loops: 0},
    ballVars: {},
    modes: [
      {id: "thread", title: "THREAD THE NEEDLE", seconds: 30},
      {id: "wizard", title: "NEEDLE WIZARD", seconds: 40},
    ],
    rules: [
      {on: "game:start", do: ["light letterLight*, off", "light laneLight*, off", "light vaultLight*, off", "light spikeLight, pulse", "light orbitLight*, blink"]},
      {on: "rollover:lane*", do: ["bonus 250"]},
      {on: "rollover:lane1", do: ["light laneLight1, on"]},
      {on: "rollover:lane2", do: ["light laneLight2, on"]},
      {on: "rollover:lane3", do: ["light laneLight3, on"]},
      {on: "rollover:lane4", do: ["light laneLight4, on"]},
      {on: "rollover:lane*", if: "lit(laneLight1) && lit(laneLight2) && lit(laneLight3) && lit(laneLight4)", do: ["mult min(mult + 1, 6)", "light laneLight*, off", "message \"MULTIPLIER\", \"X\" + mult", "score 5000"]},
      ...LETTERS.map((_, i) => ({on: `target:letter${i + 1}`, do: [`light letterLight${i + 1}, on`, "bonus 500", "combo"]})),
      {on: "target:letter*", if: `${ALL_LETTERS_LIT} && !active(wizard)`, do: ["mode wizard", "light letterLight*, fast"]},
      {on: "mode:wizard:start", do: ["mood multiball", "message \"NEEDLE\", \"WIZARD\""]},
      {on: "mode:wizard:end", do: ["light letterLight*, off", "mood normal"]},
      {on: "ramp:spike", do: ["combo", "score 5000", "add spikes, 1", "bonus 2000", "message \"SPIKE\", \"SHOT \" + spikes"]},
      {on: "ramp:spike", if: "spikes >= 3 && !active(thread)", do: ["mode thread", "set spikes, 0", "light spikeLight, fast"]},
      {on: "ramp:spike", mode: "thread", do: ["jackpot 25000"]},
      {on: "ramp:spike", mode: "wizard", do: ["jackpot 50000"]},
      {on: "mode:thread:end", do: ["light spikeLight, pulse"]},
      {on: "ramp:orbit*", do: ["combo", "score 3000", "add loops, 1", "message \"ORBIT\", loops"]},
      {on: "ramp:orbit*", mode: "wizard", do: ["score 10000"]},
      {on: "ramp:orbit*", if: "loops >= 6", do: ["extraBall", "set loops, 0"]},
      {on: "bumper:*", do: ["bonus 50"]},
      {on: "saucer:vault*", if: "locked == 1 && !multiball", do: ["releaseLocks", "multiball 3", "light vaultLight*, fast"]},
      {on: "saucer:vaultL", if: "locked == 0 && !multiball", do: ["lock vaultL", "light vaultLightL, on", "message \"VAULT LOCKED\", \"ONE MORE\""]},
      {on: "saucer:vaultR", if: "locked == 0 && !multiball", do: ["lock vaultR", "light vaultLightR, on", "message \"VAULT LOCKED\", \"ONE MORE\""]},
      {on: "multiball:start", do: ["mood multiball", "ballSave 20"]},
      {on: "ramp:*", if: "multiball", do: ["jackpot 15000"]},
      {on: "multiball:end", do: ["light vaultLight*, off", "mood normal"]},
    ],
  },
};
