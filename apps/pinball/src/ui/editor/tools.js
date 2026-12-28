/*
  The editor's tools: what each one places and how (a click, a drag between two points, or a path of clicks).
  The palette and the shortcut keys come from this list.
*/
import {withPartDefaults} from "../../game/table.js";
import {nextId} from "./geometry.js";

const DEFAULT_SEGMENT = 60;  // table units: a clicked (not dragged) two-point part is this long
const WIRE_WIDTH = 44;       // a wire habitrail is two thin rails; they must sit further apart than a ball is wide (26) or the ball cannot enter
const DEFAULT_TEXT = "TEXT";

/** The tools. mode: "select" | "point" (one click) | "two" (drag or two clicks) | "path" (clicks, Enter to finish). */
export const TOOLS = [
  {id: "select", label: "Select and move", icon: "mdi:cursor-default-outline", key: "V", mode: "select"},
  {id: "wall", label: "Wall", icon: "mdi:vector-polyline", key: "W", mode: "path", type: "wall", extra: {smooth: false}},
  {id: "curve", label: "Curved wall", icon: "mdi:vector-curve", key: "C", mode: "path", type: "wall", extra: {smooth: true}},
  {id: "post", label: "Post", icon: "mdi:circle-outline", key: "O", mode: "point", type: "post"},
  {id: "bumper", label: "Pop bumper", icon: "mdi:circle-double", key: "B", mode: "point", type: "bumper"},
  {id: "sling", label: "Slingshot", icon: "mdi:triangle-outline", key: "S", mode: "two", type: "sling"},
  {id: "target", label: "Standup target", icon: "mdi:target", key: "T", mode: "two", type: "target"},
  {id: "drop", label: "Drop target", icon: "mdi:arrow-collapse-down", key: "D", mode: "two", type: "drop"},
  {id: "spinner", label: "Spinner", icon: "mdi:autorenew", key: "N", mode: "point", type: "spinner"},
  {id: "rollover", label: "Rollover", icon: "mdi:ellipse-outline", key: "R", mode: "point", type: "rollover"},
  {id: "saucer", label: "Saucer", icon: "mdi:bowl-outline", key: "U", mode: "point", type: "saucer"},
  {id: "magnet", label: "Magnet", icon: "mdi:magnet", key: "M", mode: "point", type: "magnet"},
  {id: "gate", label: "One-way gate", icon: "mdi:boom-gate-outline", key: "G", mode: "two", type: "gate"},
  {id: "flipper", label: "Flipper", icon: "mdi:diving-flippers", key: "F", mode: "point", type: "flipper"},
  {id: "plunger", label: "Plunger", icon: "mdi:arrow-up-bold-box-outline", key: "P", mode: "point", type: "plunger"},
  {id: "light", label: "Light insert", icon: "mdi:lightbulb-outline", key: "L", mode: "point", type: "light"},
  {id: "ramp", label: "Ramp", icon: "mdi:slope-uphill", key: "A", mode: "path", type: "ramp"},
  {id: "wire", label: "Wire habitrail", icon: "mdi:sine-wave", key: "I", mode: "path", type: "ramp", extra: {wire: true, width: WIRE_WIDTH}},
  {id: "decor", label: "Painted text", icon: "mdi:format-text", key: "X", mode: "point", type: "decor", extra: {kind: "text", text: DEFAULT_TEXT}},
];

/**
 * Pure function. The tool with a given id.
 * @example toolById("bumper").type // "bumper"
 */
export function toolById(id) {
  const tool = TOOLS.find(each => each.id === id);
  if (!tool) throw new Error(`Unknown editor tool "${id}"`);
  return tool;
}

/**
 * Pure function. A new part from a tool and the points the user gave (one for a point tool, two for a two-point tool, many for a path).
 * A flipper is a left one on the left half of the table and a right one on the right half.
 * @param {object} tool  from TOOLS
 * @param {number[][]} points  [[x, y], ...]
 * @param {object} table  for the next free id and the table's middle
 * @returns {object} a part with every default filled in
 * @example makePart(toolById("bumper"), [[100, 200]], {parts: [], width: 520}).id // "bumper1"
 * @example makePart(toolById("flipper"), [[400, 900]], {parts: [], width: 520}).side // "right"
 * @example makePart(toolById("sling"), [[10, 10], [60, 10]], {parts: [], width: 520}).b // [60, 10]
 */
export function makePart(tool, points, table) {
  const base = {type: tool.type, id: nextId(table.parts, tool.type), ...tool.extra};
  if (tool.mode === "point") {
    const [x, y] = points[0];
    const side = x < table.width / 2 ? "left" : "right";
    return withPartDefaults({...base, x, y, ...(tool.type === "flipper" ? {side} : {})});
  }
  if (tool.mode === "two") return withPartDefaults({...base, a: points[0], b: points[1]});
  return withPartDefaults({...base, pts: points});
}

/**
 * Pure function. The two points of a two-point part from a press and a release: a drag between them, or (nearly no drag) a part of the default length.
 * @param {number[]} down
 * @param {number[]} up
 * @param {number} slop  below this distance the gesture counts as a click
 * @example twoPoints([0, 0], [0, 1], 5) // [[0, 0], [60, 0]]
 * @example twoPoints([0, 0], [40, 30], 5) // [[0, 0], [40, 30]]
 */
export function twoPoints(down, up, slop) {
  return Math.hypot(up[0] - down[0], up[1] - down[1]) < slop ? [down, [down[0] + DEFAULT_SEGMENT, down[1]]] : [down, up];
}
