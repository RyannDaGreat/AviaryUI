/**
 * Flipped gravity: a room where "down" is up. The player body is simulated in a MIRRORED copy of the world, mirrored about the horizontal
 * plane y = C / 2 (the middle of the room), so the ordinary physics (gravity, jumping, landing, ladders, stairs) runs unchanged and the room's
 * ceiling is what the player walks on. After the step the body is mirrored back. A level's terrain says where the rooms are:
 * `terrain.flipAt(x, y, z)` returns C (the sum of the room's lowest and highest cell heights plus one: cell y maps to C - 1 - y) or null.
 * Game sets `player.flipC` from it each step (game.js); `Player.update` mirrors (player.js); the camera rolls half a turn and the mouse and the
 * strafe keys swap sides so the controls still feel the same on the screen (input.js, game.js).
 *
 * What is mirrored: block cells, collision boxes (a stair or slab hangs from the ceiling as it should), the body, its speed, its eye.
 * What is not: assemblies, movers and swinging doors (they stay in real space), light, creatures. A flipped room should be plain cubes,
 * stairs, slabs and furniture, with no water.
 */
import {boxesIn} from "../physics.js";

/** How fast (per second) the view turns over and the eye moves from the head of the body to its foot, as a share of the remaining turn. */
export const FLIP_RATE = 5;

/**
 * Pure function. The mirrored cell height: cell y of the real world is cell C - 1 - y of the mirror.
 *
 * @param {number} C - mirror constant
 * @param {number} y - cell height
 * @returns {number}
 *
 * @example mirrorCell(50, 29) // 20: a room whose cells run 20..29 has C = 50, and its top cell is mirrored to its bottom cell
 * @example mirrorCell(50, mirrorCell(50, 41)) // 41
 */
export const mirrorCell = (C, y) => C - 1 - y;

/**
 * Pure function. A box [x0, y0, z0, x1, y1, z1] mirrored about the plane y = C / 2.
 *
 * @param {number} C - mirror constant
 * @param {number[]} b - box
 * @returns {number[]}
 *
 * @example mirrorBox(50, [0, 20, 0, 1, 21, 1]) // [0, 29, 0, 1, 30, 1]: the block resting on the floor of the room hangs from its ceiling
 */
export const mirrorBox = (C, b) => [b[0], C - b[4], b[2], b[3], C - b[1], b[5]];

/**
 * Command. Mirrors a body in place about y = C / 2: its lowest point becomes its highest, and it moves the other way. Applying it twice
 * gives the body back.
 *
 * @param {{y: number, h: number, vy: number}} body
 * @param {number} C - mirror constant
 * @returns {object} the body
 *
 * @example flipBody({y: 22, h: 1.8, vy: 3}, 50) // {y: 26.2, h: 1.8, vy: -3}
 */
export function flipBody(body, C) {
  body.y = C - body.y - body.h;
  body.vy = -body.vy;
  return body;
}

/**
 * Query. A read-only view of a world mirrored about y = C / 2, for the physics step (physics.js `boxesIn` asks it for the boxes, `getBlock`
 * answers the mirrored cell). Everything else (the loaded columns, `movers`) is the real world's.
 *
 * @param {object} world - needs getBlock(x, y, z)
 * @param {number} C - mirror constant
 * @returns {object}
 */
export function mirrorWorld(world, C) {
  const view = Object.create(world);
  view.getBlock = (x, y, z) => world.getBlock(x, mirrorCell(C, y), z);
  view.mirrorBoxes = (lo, hi, out, holes) => {
    boxesIn(world, [lo[0], C - hi[1], lo[2]], [hi[0], C - lo[1], hi[2]], out, holes && ((x, y, z) => holes(x, mirrorCell(C, y), z)));
    for (let i = 0; i < out.length; i++) out[i] = mirrorBox(C, out[i]);
    return out;
  };
  view.extraBoxes = view.moverBoxes = view.animBoxes = undefined; // these live in real space
  view.movers = undefined;
  return view;
}

/**
 * Query. An input seen from a flipped player: left and right swap, so a key still moves toward that side of the (turned over) screen.
 *
 * @param {{isDown: Function, wasPressed: Function}} input
 * @returns {object}
 */
export function mirrorInput(input) {
  const swap = a => a === "left" ? "right" : a === "right" ? "left" : a;
  const view = Object.create(input);
  view.isDown = (a, chord) => input.isDown(swap(a), chord);
  view.wasPressed = (a, chord) => input.wasPressed(swap(a), chord);
  if (input.analog) view.analog = (plus, minus) => (plus === "right" ? -1 : 1) * input.analog(plus, minus); // the stick's right is the other way round too
  return view;
}

/**
 * Pure function. The height of the eye over the body's lowest point: a normal player's eye is `eyeHeight` above the feet; a flipped player's
 * feet are at the top of the body, so the eye is that far below it. `blend` (0..1) slides between the two while the view turns over.
 *
 * @param {number} eyeHeight - normal eye height over the feet
 * @param {number} bodyHeight
 * @param {number} blend - 0 normal, 1 flipped
 * @returns {number}
 *
 * @example eyeOver(1.62, 1.8, 0) // 1.62
 * @example eyeOver(1.62, 1.8, 1) // 0.18 (the head is at the bottom of the box)
 */
export const eyeOver = (eyeHeight, bodyHeight, blend) => eyeHeight + (bodyHeight - 2 * eyeHeight) * blend;
