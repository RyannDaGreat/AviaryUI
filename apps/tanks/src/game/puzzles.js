/**
 * Puzzle levels: a fixed terrain, wind, weapons and a few shots. Every level has a `solution` (one shot that solves it);
 * `tests/puzzles.mjs` plays each solution in the real game and fails if one no longer works.
 *
 * Level fields:
 *   id, title, text, icon   - identity and what the player reads
 *   theme                   - terrain theme the edits start from (all use "plains": flat ground at y about 505)
 *   edits                   - terrain edits, see `applyEdits` in gen.js
 *   tank.x                  - where the player's tank stands
 *   targets                 - [{x, y?, hp?}]: y is only given for targets that sit inside the ground
 *   wind                    - px/s^2, positive blows to the right
 *   shots                   - how many shots the player may take
 *   weapons                 - weapon ids available (unlimited uses)
 *   solution                - {weapon, angle, power}: one shot that destroys every target
 */
import {STONE, BRICK} from "./terrain.js";

const GROUND = 505;  // plains ground height
const SEED = "puzzle";

export const PUZZLES = [
  {
    id: "first-light", title: "First light", icon: "mdi:white-balance-sunny", theme: "plains", seed: SEED,
    text: "A target, open ground, no wind. Find the angle and the power.",
    edits: [], tank: {x: 160}, targets: [{x: 700}], wind: 0, shots: 4, weapons: ["lancer", "wreckingorb"],
    solution: {weapon: "lancer", angle: 16, power: 41},
  },
  {
    id: "over-the-hill", title: "Over the hill", icon: "mdi:image-filter-hdr", theme: "plains", seed: SEED,
    text: "A hill hides the target. Lob the shell over it.",
    edits: [{op: "circle", cx: 450, cy: GROUND + 40, r: 200}], tank: {x: 150}, targets: [{x: 780}], wind: 12, shots: 4, weapons: ["lancer", "wreckingorb"],
    solution: {weapon: "wreckingorb", angle: 45, power: 87},
  },
  {
    id: "headwind", title: "Headwind", icon: "mdi:weather-windy", theme: "plains", seed: SEED,
    text: "A strong wind blows against you. Shoot higher and harder than it looks.",
    edits: [], tank: {x: 120}, targets: [{x: 800}], wind: -45, shots: 4, weapons: ["lancer", "wreckingorb"],
    solution: {weapon: "wreckingorb", angle: 45, power: 94},
  },
  {
    id: "split-pair", title: "Split pair", icon: "mdi:call-split", theme: "plains", seed: SEED,
    text: "Two targets, one shot. A big blast between them reaches both.",
    edits: [], tank: {x: 140}, targets: [{x: 720}, {x: 860}], wind: 0, shots: 4, weapons: ["lancer", "wreckingorb"],
    solution: {weapon: "wreckingorb", angle: 45, power: 89},
  },
  {
    id: "straight-down", title: "Straight down", icon: "mdi:arrow-collapse-down", theme: "plains", seed: SEED,
    text: "The target sits at the bottom of a shaft in stone walls. Drop a shell into it.",
    edits: [
      {op: "rect", x0: 860, y0: 425, x1: 879, y1: GROUND + 10, mat: STONE},
      {op: "rect", x0: 921, y0: 425, x1: 940, y1: GROUND + 10, mat: STONE},
      {op: "carveRect", x0: 880, y0: 425, x1: 920, y1: GROUND + 35},
    ],
    tank: {x: 640}, targets: [{x: 900, y: GROUND + 34}], wind: 0, shots: 4, weapons: ["lancer", "skipdisc"],
    solution: {weapon: "lancer", angle: 80, power: 36},
  },
  {
    id: "buried", title: "Buried", icon: "mdi:shovel", theme: "plains", seed: SEED,
    text: "The target is walled in under the ground. Dig to it.",
    edits: [
      {op: "rect", x0: 840, y0: GROUND + 20, x1: 960, y1: GROUND + 90, mat: BRICK},
      {op: "carveRect", x0: 870, y0: GROUND + 40, x1: 930, y1: GROUND + 80},
    ],
    tank: {x: 160}, targets: [{x: 900, y: GROUND + 79, hp: 24}], wind: 0, shots: 4, weapons: ["wreckingorb", "lancer"],
    solution: {weapon: "wreckingorb", angle: 45, power: 94},
  },
];
