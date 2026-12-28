/**
 * Drag to reorder the tiles of a list or a wrapping grid. Each tile is a child with `data-key`. A drop line shows where the
 * dragged tiles will land. The action reports the move; the caller changes the data.
 */

const DRAG_START_PX = 5;  // the pointer must travel this far before a press becomes a drag, so a click stays a click
const EDGE_PX = 48;  // within this distance of a scroll area's edge, dragging scrolls it
const SCROLL_PX = 14;  // px scrolled per pointer move near an edge
const ROW_TOLERANCE_PX = 2;  // tiles whose tops differ by less than this are in the same row
const LIFTED = "lifted";

/**
 * Pure function. Where a dragged tile would be inserted: before or after the tile nearest the pointer, in reading order
 * (a list reads down, a grid reads across then down).
 *
 * @param {{left: number, top: number, right: number, bottom: number}[]} rects - Tile rectangles in order
 * @param {number} x - Pointer x
 * @param {number} y - Pointer y
 * @param {boolean} grid - Tiles wrap into rows (true) or form one column (false)
 * @returns {{index: number, rect: object|null}} index: insertion position 0..rects.length; rect: the tile the drop line sits beside
 *
 * @example insertionIndex([{left: 0, top: 0, right: 10, bottom: 10}, {left: 0, top: 10, right: 10, bottom: 20}], 5, 16, false).index // 2
 * @example insertionIndex([{left: 0, top: 0, right: 10, bottom: 10}, {left: 10, top: 0, right: 20, bottom: 10}], 12, 5, true).index // 1
 */
export function insertionIndex(rects, x, y, grid) {
  if (!rects.length) return {index: 0, rect: null};
  let best = 0, bestDistance = Infinity;
  rects.forEach((r, i) => {
    const dx = x < r.left ? r.left - x : x > r.right ? x - r.right : 0;
    const dy = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0;
    const distance = dx * dx + dy * dy;
    if (distance < bestDistance) { best = i; bestDistance = distance; }
  });
  const r = rects[best];
  const after = grid ? x > (r.left + r.right) / 2 : y > (r.top + r.bottom) / 2;
  return {index: best + (after ? 1 : 0), rect: r};
}

/**
 * Command (adds listeners). Make a container's tiles draggable to reorder.
 *
 * @param {HTMLElement} node - The container
 * @param {{keysFor: (key: string) => string[], onmove: (keys: string[], before: number) => void}} options -
 *   keysFor: the keys that move when this tile is dragged (the selection, when the
 *   tile is in it); onmove: called on drop with the moving keys and the insertion index in the current order
 * @returns {{update: Function, destroy: Function}}
 */
export function dragOrder(node, options) {
  let opts = options;
  let press = null, line = null;

  const tiles = () => [...node.children].filter(c => c.dataset.key);
  const scroller = () => node.closest("[data-scroll]") ?? node;

  function down(event) {
    if (event.button !== 0 || event.target.closest("input, textarea, select")) return;
    const tile = event.target.closest("[data-key]");
    if (!tile || tile.parentElement !== node) return;
    press = {key: tile.dataset.key, x: event.clientX, y: event.clientY, dragging: false, target: {index: 0, rect: null}};
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
    addEventListener("pointercancel", cancel);
  }

  function begin() {
    press.dragging = true;
    press.keys = opts.keysFor(press.key);
    node.classList.add("reordering");
    for (const tile of tiles()) if (press.keys.includes(tile.dataset.key)) tile.classList.add(LIFTED);
    line = Object.assign(document.createElement("div"), {className: "drop-line"});
    document.body.append(line);
  }

  function move(event) {
    if (!press) return;
    if (!press.dragging) {
      if (Math.hypot(event.clientX - press.x, event.clientY - press.y) < DRAG_START_PX) return;
      begin();
    }
    const area = scroller().getBoundingClientRect();
    if (event.clientY < area.top + EDGE_PX) scroller().scrollTop -= SCROLL_PX;
    else if (event.clientY > area.bottom - EDGE_PX) scroller().scrollTop += SCROLL_PX;
    const rects = tiles().map(t => t.getBoundingClientRect());
    const grid = rects.length > 1 && Math.abs(rects[1].top - rects[0].top) < ROW_TOLERANCE_PX;  // a second tile level with the first: tiles flow across
    press.target = insertionIndex(rects, event.clientX, event.clientY, grid);
    const r = press.target.rect;
    if (!r) return;
    const after = press.target.index === rects.indexOf(r) + 1;
    Object.assign(line.style, grid
      ? {left: `${(after ? r.right : r.left)}px`, top: `${r.top}px`, height: `${r.height}px`, width: ""}
      : {left: `${r.left}px`, top: `${(after ? r.bottom : r.top)}px`, width: `${r.width}px`, height: ""});
    line.dataset.axis = grid ? "x" : "y";
  }

  function finish() {
    removeEventListener("pointermove", move);
    removeEventListener("pointerup", up);
    removeEventListener("pointercancel", cancel);
    node.classList.remove("reordering");
    for (const tile of tiles()) tile.classList.remove(LIFTED);
    line?.remove();
    line = null;
  }

  function up() {
    if (!press) return;
    const done = press;
    press = null;
    finish();
    if (done.dragging) {
      node.dataset.justDragged = "1";  // the click that follows the drop is not a click on a tile
      setTimeout(() => delete node.dataset.justDragged);
      opts.onmove(done.keys, done.target.index);
    }
  }

  function cancel() {
    press = null;
    finish();
  }

  node.addEventListener("pointerdown", down);
  return {
    update(next) { opts = next; },
    destroy() { node.removeEventListener("pointerdown", down); finish(); },
  };
}
