/** Geometry of the transform handles the overlay draws around a box (screen pixels). */

export const HANDLE_SIZE = 8;  // side of a resize knob: big enough to grab with a mouse, small enough not to hide thin objects
export const ROTATE_ZONE = 14;  // radius of the invisible rotate zone around each corner knob

/** The eight resize handle ids in drawing order. */
export const RESIZE_HANDLES = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

const CURSORS = {nw: "nwse-resize", se: "nwse-resize", ne: "nesw-resize", sw: "nesw-resize", n: "ns-resize", s: "ns-resize", e: "ew-resize", w: "ew-resize"};

/**
 * Pure function. The eight handles of a box with their position and resize cursor.
 *
 * Args:
 *     b ({x, y, w, h}): box in screen pixels
 *
 * Returns:
 *     {id, x, y, cursor, corner}[]
 *
 * Examples:
 *     >>> boxHandles({x: 0, y: 0, w: 10, h: 20}).find(h => h.id === "se")
 *     {id: "se", x: 10, y: 20, cursor: "nwse-resize", corner: true}
 *     >>> boxHandles({x: 0, y: 0, w: 10, h: 20}).find(h => h.id === "n").x
 *     5
 */
export function boxHandles(b) {
  const at = {nw: [0, 0], n: [0.5, 0], ne: [1, 0], e: [1, 0.5], se: [1, 1], s: [0.5, 1], sw: [0, 1], w: [0, 0.5]};
  return RESIZE_HANDLES.map(id => ({id, x: b.x + at[id][0] * b.w, y: b.y + at[id][1] * b.h, cursor: CURSORS[id], corner: id.length === 2}));
}
