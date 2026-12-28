/*
  First Flip: the beginner table. Three pop bumpers, three top lanes, a row of targets, a drop-target bank and a saucer.
  Everything is forgiving: a long ball save, a spinner for easy points, and clear goals shown on the lights.
*/
import {frame, bottom, pair, row, CX} from "./common.js";

const BUMPERS = [
  {id: "bumper1", type: "bumper", x: 190, y: 340, color: "#ff7a59"},
  {id: "bumper2", type: "bumper", x: 288, y: 340, color: "#ffb347"},
  {id: "bumper3", type: "bumper", x: 239, y: 424, color: "#ff5d8f"},
];

const LANES = [
  ...row({type: "rollover", id: "lane"}, [170, 150], [308, 150], 3),
  ...row({type: "light", id: "laneLight", shape: "circle", size: 11, color: "#ffe066"}, [170, 190], [308, 190], 3).map((light, i) => ({...light, text: "ABC"[i]})),
  {id: "laneGuide1", type: "wall", pts: [[204, 118], [204, 172]], style: "rubber", layer: 0},
  {id: "laneGuide2", type: "wall", pts: [[274, 118], [274, 172]], style: "rubber", layer: 0},
];

const TARGETS = [
  ...[0, 1, 2].map(i => ({id: `target${i + 1}`, type: "target", a: [15, 430 + i * 74], b: [15, 484 + i * 74], color: "#6ee7b7", points: 500})),
  ...[0, 1, 2].map(i => ({id: `targetLight${i + 1}`, type: "light", x: 46, y: 457 + i * 74, shape: "arrow", size: 9, rotate: -90, color: "#6ee7b7"})),
];

const DROPS = [
  ...[0, 1, 2].map(i => ({id: `drop${i + 1}`, type: "drop", group: "A", a: [143 + i * 74, 650], b: [185 + i * 74, 650], color: "#7dd3fc", points: 800})),
  {id: "dropLight", type: "light", x: 239, y: 686, shape: "star", size: 12, color: "#7dd3fc"},
];

const SIDE_POSTS = [
  {id: "kickerL", type: "post", x: 96, y: 690, r: 9, layer: 0},
  {id: "kickerR", type: "post", x: 382, y: 690, r: 9, layer: 0},
];

const FEATURES = [
  {id: "spinner1", type: "spinner", x: 239, y: 236, length: 54, angle: 0, points: 120},
  {id: "spinner1Light", type: "light", x: 239, y: 268, shape: "diamond", size: 8, color: "#ffe066", start: "on"},
  {id: "saucer1", type: "saucer", x: 424, y: 540, r: 30, angle: -160, power: 1150, hold: 1100, points: 2000},
  {id: "saucerLight", type: "light", x: 424, y: 484, shape: "arrow", size: 10, rotate: 0, color: "#c4b5fd"},
  {id: "deflector", type: "wall", pts: [[8, 250], [70, 292]], style: "rubber", layer: 0},
  {id: "multLight", type: "light", x: 100, y: 330, shape: "rect", size: 9, color: "#ff7a59", text: "X"},
  {id: "title", type: "decor", kind: "text", text: "FIRST FLIP", x: 239, y: 560, size: 34, color: "#ffffff", alpha: 0.35},
  {id: "slogan", type: "decor", kind: "text", text: "HIT EVERYTHING", x: 239, y: 800, size: 20, color: "#ffffff", alpha: 0.28},
];

export const firstFlip = {
  format: "penguin-pinball",
  id: "first-flip",
  name: "First Flip",
  tagline: "A friendly table to learn on",
  author: "Penguin Suite",
  balls: 3,
  ballSave: 15,
  theme: {pattern: "meadow", bg: ["#6cc2ff", "#3a9c5c"], accent: "#ffe066", accent2: "#ef476f", wall: "#f4f1e8", dmd: "#ffb000"},
  music: {preset: "beginner"},
  help: [
    "Light A, B and C with the top lanes to raise the multiplier.",
    "Hit the three green targets to start Bumper Frenzy.",
    "Knock down all three blue drop targets, twice, for an extra ball.",
    "The purple saucer on the right pays a mystery award.",
  ],
  parts: [...frame(), ...bottom(), ...BUMPERS, ...LANES, ...TARGETS, ...DROPS, ...SIDE_POSTS, ...FEATURES],
  rules: {
    vars: {banks: 0, targets: 0},
    ballVars: {},
    modes: [{id: "frenzy", title: "BUMPER FRENZY", seconds: 20}],
    rules: [
      {on: "ball:start", do: ["light spinner1Light, on", "light laneLight*, off", "light targetLight*, off", "light dropLight, off", "light saucerLight, off", "light multLight, off", "set targets, 0"]},
      {on: "rollover:lane1", do: ["light laneLight1, on", "bonus 500"]},
      {on: "rollover:lane2", do: ["light laneLight2, on", "bonus 500"]},
      {on: "rollover:lane3", do: ["light laneLight3, on", "bonus 500"]},
      {on: "rollover:lane*", if: "lit(laneLight1) && lit(laneLight2) && lit(laneLight3)", do: ["mult min(mult + 1, 5)", "light laneLight*, off", "light multLight, on", "message \"MULTIPLIER\", \"X\" + mult", "score 2000"]},
      {on: "target:target1", do: ["light targetLight1, on", "add targets, 1"]},
      {on: "target:target2", do: ["light targetLight2, on", "add targets, 1"]},
      {on: "target:target3", do: ["light targetLight3, on", "add targets, 1"]},
      {on: "target:*", if: "targets >= 3 && !active(frenzy)", do: ["mode frenzy", "set targets, 0", "light targetLight*, off"]},
      {on: "bumper:*", mode: "frenzy", do: ["score 400"]},
      {on: "mode:frenzy:start", do: ["mood mode"]},
      {on: "dropbank:A", do: ["resetDrops A", "add banks, 1", "score 5000", "bonus 3000", "light dropLight, blink", "message \"DROP BANK\", \"5,000\""]},
      {on: "dropbank:A", if: "banks == 2", do: ["extraBall", "set banks, 0"]},
      {on: "saucer:saucer1", do: ["message \"MYSTERY\"", "score 1000 * (1 + rand(5))"]},
      {on: "spinner:spinner1", do: ["bonus 20"]},
    ],
  },
};
