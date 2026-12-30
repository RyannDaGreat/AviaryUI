/**
 * Where a floating panel (ui/FloatPanel.svelte) may stand when the player drags it. One rule: the header stays inside the window, so the panel can always be grabbed again
 * (a panel dragged out of sight could not be brought back, the one hard limit). The rest of the panel may hang off the window.
 */

/**
 * Pure function. The top-left corner of a panel after a drag, kept so that at least the whole header stays inside the window.
 *
 * @param {{x: number, y: number}} wanted - the corner the pointer asks for, CSS px
 * @param {{w: number, h: number}} header - the header's size, CSS px
 * @param {{w: number, h: number}} win - the window's size, CSS px
 * @returns {{x: number, y: number}}
 * @example keepReachable({x: -50, y: 900}, {w: 200, h: 40}, {w: 1280, h: 720}) // {x: 0, y: 680}
 * @example keepReachable({x: 300, y: 100}, {w: 200, h: 40}, {w: 1280, h: 720}) // {x: 300, y: 100}
 */
export function keepReachable(wanted, header, win) {
  return {x: Math.max(0, Math.min(win.w - header.w, wanted.x)), y: Math.max(0, Math.min(win.h - header.h, wanted.y))};
}

/**
 * Pure function. The corner a dragged panel is at: where it started plus how far the pointer has moved, kept reachable.
 *
 * @param {{x: number, y: number}} start - the panel's corner when the drag began @param {{x: number, y: number}} grab - the pointer when the drag began
 * @param {{x: number, y: number}} pointer - the pointer now @param {{w: number, h: number}} header @param {{w: number, h: number}} win
 * @returns {{x: number, y: number}}
 * @example dragTo({x: 100, y: 100}, {x: 120, y: 110}, {x: 170, y: 150}, {w: 200, h: 40}, {w: 1280, h: 720}) // {x: 150, y: 140}
 */
export const dragTo = (start, grab, pointer, header, win) => keepReachable({x: start.x + pointer.x - grab.x, y: start.y + pointer.y - grab.y}, header, win);
