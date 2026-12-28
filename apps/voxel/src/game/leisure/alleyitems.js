/**
 * Items and recipes of the full-size alley (alleyblocks.js, alley.js): the three blocks, and the six bowling balls. A ball is an item you carry: right click a rack
 * or a ball return to take one, right click on the approach of a lane to throw it (leisure/alleysite.js, runtime.js). `registerAlleyItems` runs at the very end of
 * items.js, so saved item ids never move.
 */
import {BALLS, TIER_NAMES} from "./alley.js";
import {hex, lighten, darken} from "../textures/color.js";

/** Pure function. The key of the item of ball `i` of BALLS. @example ballItemKey(0) // "bowling_ball_pink" */
export const ballItemKey = i => `bowling_ball_${BALLS[i].key}`;

/** The blocks that have an item of their own (the key of the first facing). */
const BLOCK_ITEMS = ["pinsetter", "ball_return", "bowling_rack", "pool_table", "pool_table_cell"];
/** Pixels: the ball's disc is a circle of this radius, centred in the 16 x 16 icon. */
const DISC_R = 6.2, CENTRE = 7.5;
/** The three finger holes (x, y) of the icon. */
const HOLES = [[6, 4], [8, 4], [7, 6]];

/** Command. Paints a bowling ball: a lit disc in the ball's colour (c1), darker toward the lower right, and three finger holes. */
function bowlingBall(p, ic) {
  const base = hex(ic.c1);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const dx = x - CENTRE, dy = y - CENTRE, d = Math.sqrt(dx * dx + dy * dy);
    if (d > DISC_R) continue;
    const lit = (-dx - dy) / (2 * DISC_R); // 1 toward the top left
    p.set(x, y, d > DISC_R - 1 ? darken(base, 0.45) : lit > 0.35 ? lighten(base, 0.25 + lit * 0.3) : lit < -0.35 ? darken(base, 0.25) : base);
  }
  for (const [x, y] of HOLES) p.set(x, y, darken(base, 0.8));
}

/** Painters by icon kind, for icons.js. */
export const ALLEY_ICON_PAINTERS = {bowling_ball: bowlingBall};

/**
 * Command. Registers the items of the alley and their recipes.
 *
 * @param {Function} item - items.js `item(key, name, kind, options)` @param {Function} R - items.js recipe function `R(out, n, inputs, station)`
 * @param {Array<object>} blocks - the block registry
 */
export function registerAlleyItems(item, R, blocks) {
  for (const key of BLOCK_ITEMS) {
    const b = blocks.find(block => block.key === key);
    item(b.key, b.name, "block", {block: b.id, cat: b.cat, desc: b.desc});
  }
  BALLS.forEach((b, i) => item(ballItemKey(i), `${b.name} Bowling Ball (${TIER_NAMES[b.tier]})`, "gadget", {
    stack: 1, hold: "arsenal_throw", icon: {kind: "bowling_ball", c1: `#${b.colour.toString(16).padStart(6, "0")}`},
    desc: `A ${TIER_NAMES[b.tier].toLowerCase()} ball. Hold right click to throw, turn to curve.`,
  }));
  R("pinsetter", 1, [["#plank", 4], ["iron_ingot", 3]], "bench");
  R("ball_return", 1, [["#plank", 2], ["iron_ingot", 2]], "bench");
  R("bowling_rack", 1, [["#plank", 3], ["stone", 1]], "bench");
  R("pool_table", 1, [["#plank", 4], ["#fluff", 3], ["hide", 1], ["iron_ingot", 1]], "bench"); // the corner block of a full-size table, as the small table's halves are made
  R("pool_table_cell", 7, [["#plank", 14], ["#fluff", 8], ["hide", 3]], "bench"); // the other seven cells
}
