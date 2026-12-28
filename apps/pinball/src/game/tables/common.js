/*
  Building blocks shared by the built-in tables: the outer frame with its plunger lane, the bottom (flippers, slingshots,
  inlanes, outlanes), and small helpers to place symmetric parts. Every function returns plain part objects.
  Table size is 520 x 1050 units (a ball is 26 across); the playfield is x 8..470 and the plunger lane x 470..512.
*/
import {mirrorPart} from "../table.js";

export const W = 520, H = 1050;
export const CX = 239;                 // centre line of the playfield (between the left wall at 8 and the lane wall at 470)
export const LANE_X = 491;             // centre of the plunger lane
const WALL_LEFT = 8, WALL_RIGHT = 512, LANE_WALL = 470;

/**
 * Pure function. The arch over the top of the table, as smooth-wall points.
 * @param {number} [top]  y of the highest point
 * @returns {number[][]}
 * @example archPoints()[0] // [8, 330]
 */
export const archPoints = (top = 16) => [[WALL_LEFT, 330], [10, 230], [40, 140], [110, top + 48], [200, top + 10], [260, top], [320, top + 10], [410, top + 48], [480, 140], [508, 230], [WALL_RIGHT, 330]];

/**
 * Pure function. The outer frame: arch, side walls, plunger lane with its one-way gate and floor, and the plunger.
 * @returns {object[]} parts
 * @example frame().filter(p => p.type === "plunger").length // 1
 */
export function frame({archTop = 16} = {}) {
  return [
    {id: "arch", type: "wall", pts: archPoints(archTop), smooth: true, layer: 2, style: "metal"},
    {id: "wallLeft", type: "wall", pts: [[WALL_LEFT, 330], [WALL_LEFT, H + 40]], layer: 2, style: "metal"},
    {id: "wallRight", type: "wall", pts: [[WALL_RIGHT, 330], [WALL_RIGHT, H + 40]], layer: 2, style: "metal"},
    {id: "laneWall", type: "wall", pts: [[LANE_WALL, 214], [LANE_WALL, H + 40]], layer: 2, style: "metal"},
    {id: "laneFloor", type: "wall", pts: [[LANE_WALL, 1034], [WALL_RIGHT, 1034]], layer: 2, style: "metal", visible: false},
    {id: "laneGate", type: "gate", a: [LANE_WALL, 150], b: [LANE_WALL, 214], dir: 1, layer: 2},
    {id: "plunger", type: "plunger", x: LANE_X, y: 952, width: 30, travel: 66, power: 1},
  ];
}

/**
 * Pure function. The bottom of the table: two flippers, inlane and outlane guides, and two slingshots with their back walls.
 * Everything is built for the left side and mirrored about CX.
 * @param {{flipperLength?: number, flipperY?: number, slings?: boolean}} [options]
 * @returns {object[]} parts
 * @example bottom().filter(p => p.type === "flipper").map(p => p.side) // ["left", "right"]
 */
export function bottom({flipperLength = 96, flipperY = 930, slings = true} = {}) {
  const pivotX = CX - 102;
  const guideEnd = [pivotX - 4, flipperY - 4];
  const left = [
    {id: "flipperL", type: "flipper", x: pivotX, y: flipperY, side: "left", length: flipperLength},
    {id: "guideL", type: "wall", pts: [[44, 770], [44, flipperY - 78], guideEnd], layer: 0, style: "metal"},
    {id: "guideCapL", type: "post", x: 44, y: 768, r: 5, layer: 0},
  ];
  if (slings) {
    left.push(
      {id: "slingL", type: "sling", a: [98, 782], b: [128, 874], side: -1, depth: 14, points: 10},
      {id: "slingBackL", type: "wall", pts: [[85, 786], [110, 858]], layer: 0, style: "rubber", restitution: 0.3},
      {id: "slingTopL", type: "post", x: 96, y: 780, r: 3, layer: 0},
    );
  }
  const right = left.map(part => ({...mirrorPart(part, CX), id: part.id.replace(/L$/, "R")}));
  return [...left, ...right];
}

/**
 * Pure function. A part and its mirror image about the centre line.
 * @param {object} part  needs an id ending in "L" or a free id; the mirror gets the id with "R"
 * @returns {object[]} [part, mirrored part]
 * @example pair({id: "popL", type: "post", x: 100, y: 5, r: 8}).map(p => p.x) // [100, 378]
 */
export function pair(part) {
  const mirrored = {...mirrorPart(part, CX), id: part.id.endsWith("L") ? part.id.replace(/L$/, "R") : `${part.id}R`};
  return [part, mirrored];
}

/**
 * Pure function. A row of N evenly spaced copies of a part template along a line.
 * @param {object} template  part without position (an id prefix is added: prefix1, prefix2, ...)
 * @param {number[]} from  [x, y] of the first
 * @param {number[]} to  [x, y] of the last
 * @param {number} n
 * @returns {object[]}
 * @example row({type: "rollover", id: "lane"}, [100, 200], [300, 200], 3).map(p => p.x) // [100, 200, 300]
 */
export function row(template, from, to, n) {
  return Array.from({length: n}, (_, i) => {
    const t = n === 1 ? 0 : i / (n - 1);
    return {...template, id: `${template.id}${i + 1}`, x: from[0] + (to[0] - from[0]) * t, y: from[1] + (to[1] - from[1]) * t};
  });
}
