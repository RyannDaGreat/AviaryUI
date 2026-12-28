/**
 * Pure function. Returns items with one source slot inserted at one target slot.
 *
 * @param {unknown[]} items - Complete local item sequence
 * @param {number} source - Existing item index
 * @param {number} target - Desired item index after removal
 * @returns {unknown[]} A new sequence with every input item exactly once
 *
 * @example movedItem(["a", "b", "c"], 0, 2) // ["b", "c", "a"]
 * @example movedItem(["a", "b", "c"], 2, 0) // ["c", "a", "b"]
 */
export function movedItem(items, source, target) {
  if (!Number.isInteger(source) || !Number.isInteger(target) || source < 0 || target < 0 || source >= items.length || target >= items.length) {
    throw new RangeError(`Item positions must be inside 0..${items.length - 1}`);
  }
  const next = [...items];
  const [item] = next.splice(source, 1);
  next.splice(target, 0, item);
  return next;
}

/** Pure function. The items on one side of the item at index open: 'left', 'right' or 'other' (both); what Close tabs to the left, right or other closes. @example besides(['a', 'b', 'c'], 1, 'right') // ['c'] @example besides(['a', 'b', 'c'], 1, 'other') // ['a', 'c'] */
export const besides = (items, open, side) => items.filter((item, index) => side === "left" ? index < open : side === "right" ? index > open : index !== open);

/**
 * Pure function. Returns the order while one item is dragged. Another item gives up its place once the dragged item's leading edge passes
 * that item's rest midpoint, so a neighbour moves at its own 50% mark, whatever the dragged item's width.
 *
 * @param {string[]} ids - Unique item IDs in their order at the drag's start
 * @param {string} draggedId - The dragged item
 * @param {number[]} span - The dragged item's start and end on the axis now
 * @param {Map<string, number>} midpoints - Each item's rest midpoint at the drag's start, increasing with the order
 * @returns {string[]} The IDs in their new order
 *
 * @example previewOrder(["a", "b", "c"], "a", [49, 149], new Map([["a", 50], ["b", 150], ["c", 250]])) // ["a", "b", "c"]
 * @example previewOrder(["a", "b", "c"], "a", [51, 151], new Map([["a", 50], ["b", 150], ["c", 250]])) // ["b", "a", "c"]: half of b's width
 * @example previewOrder(["a", "b", "c"], "c", [99, 129], new Map([["a", 10], ["b", 100], ["c", 195]])) // ["a", "c", "b"]: a 30 px item past half of a 160 px one
 */
export function previewOrder(ids, draggedId, [start, end], midpoints) {
  const source = ids.indexOf(draggedId);
  if (!Number.isFinite(start) || !Number.isFinite(end)) throw new RangeError("The dragged span must be finite");
  if (source < 0 || new Set(ids).size !== ids.length) throw new RangeError("Items must contain unique IDs including the dragged item");
  if (ids.some((id, index) => !Number.isFinite(midpoints.get(id)) || (index > 0 && midpoints.get(ids[index - 1]) >= midpoints.get(id)))) {
    throw new RangeError("Every item requires one finite midpoint, increasing with the order");
  }
  return movedItem(ids, source, ids.filter((id, index) => index !== source && midpoints.get(id) < (index < source ? start : end)).length);
}

export const DRAG_THRESHOLD = 4;  // pixels a press moves before it drags, so a click still clicks
export const GLIDE_MS = 300;  // how long a moved item glides to its new place: the user's 0.3 s from SvelteLib's slide list
const GLIDE = "reorder-glide";  // this module's animation id, so a new glide cancels only an old glide

/** Query. Where each element is drawn now, glides included. @param {Iterable<Element>} elements @returns {Map<Element, DOMRect>} */
const drawn = elements => new Map([...elements].map(element => [element, element.getBoundingClientRect()]));

/**
 * Query. Where layout puts an element on one axis, without its translate (a glide or a lift), so it is the same mid-animation.
 * @param {Element} element - Measured element.
 * @param {"x"|"y"} axis - Axis.
 * @returns {number[]} Start and end in viewport pixels.
 */
function rest(element, axis) {
  const rect = element.getBoundingClientRect(), [dx = 0, dy = 0] = getComputedStyle(element).translate.split(" ").map(parseFloat).filter(Number.isFinite);
  return axis === "x" ? [rect.left - dx, rect.right - dx] : [rect.top - dy, rect.bottom - dy];
}

/** Command. Stops this module's glides on the elements, so each is drawn where layout puts it. @param {Iterable<Element>} elements */
const halt = elements => { for (const element of elements) for (const animation of element.getAnimations()) if (animation.id === GLIDE) animation.cancel(); };

/**
 * Command. FLIP on both axes: each element `before` saw elsewhere is drawn there again and glides to where layout now puts it.
 * A glide still running restarts from where it is drawn, so a quick back-and-forth never jumps. Elements `before` lacks appear in place.
 * @param {Map<Element, DOMRect>} before - Where each element was drawn before the change.
 * @param {Element[]} elements - Elements that may have moved.
 * @returns {Animation[]} The glides it started.
 */
function glide(before, elements) {
  halt(elements);
  const duration = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : GLIDE_MS;
  const moved = [...drawn(elements)].map(([element, now]) => [element, now, before.get(element)]).filter(([, now, then]) => then && (then.left !== now.left || then.top !== now.top));
  return moved.map(([element, now, then]) => element.animate({translate: [`${then.left - now.left}px ${then.top - now.top}px`, "0 0"]}, {id: GLIDE, duration, easing: "ease"}));
}

/**
 * Command. Svelte action for an item of a list on one axis: the open hand over it; a press dragged past DRAG_THRESHOLD shows the closed hand
 * everywhere, lifts the item (class `reorder-dragged`) so it follows the pointer, and reorders live (previewOrder over the press's rest midpoints) while the
 * other items glide out of its way and leave its slot open. Each item that moves (lifted or gliding) and each item after one gets `data-reorder-edge` (the axis)
 * for its start-side line, which it keeps until every glide ends; then only the lifted item and the item after its slot keep it. The root gets class
 * `reordering`, so nothing under the held pointer hovers. On release it glides into that slot; Escape or a pointer cancel puts everything back. A press whose drag leaves the order unchanged stays a click.
 * @param {HTMLElement} node - The pressed control.
 * @param {{id:string, axis:"x"|"y", items:() => Map<string, HTMLElement|number[]>, parts?:() => Map<string, Element[]>, onorder:(ids:string[], done:boolean) => void}|null} options -
 *   Item ID; every item in order as its element or, when it may not be rendered (a virtualized grid), its rest start and end in the viewport; the drawn elements of each
 *   rendered item, which move (default: the items given as elements); order to show (from the drag's start, live, then once with done on release).
 *   Null makes the control inert.
 * @returns {{update:Function, destroy:Function}} Svelte action lifecycle.
 */
export function reorder(node, options) {
  node.classList.add("grab");
  const press = event => {
    if (event.button !== 0 || !options) return;
    const {id, axis, items, onorder, parts = () => new Map([...items()].filter(([, item]) => !Array.isArray(item)).map(([key, item]) => [key, [item]]))} = options;
    const side = axis === "x" ? "left" : "top", along = pointer => axis === "x" ? pointer.clientX : pointer.clientY, start = along(event);
    const spans = new Map([...items()].map(([key, item]) => [key, Array.isArray(item) ? item : rest(item, axis)])), ids = [...spans.keys()];
    const mids = new Map(ids.map(key => [key, (spans.get(key)[0] + spans.get(key)[1]) / 2])), [first, last] = spans.get(id) ?? [0, 0];
    const origin = parts().get(id)?.[0]?.getBoundingClientRect()[side] ?? first, lead = origin - first;  // where the press saw it drawn, a glide included
    let order = ids, travel = 0, dragging = false, cancelled = false, before = null, edges = [], edged = [], glides = [];
    /** Command. Once no glide runs, parts no longer beside the open slot lose their start line, so a line goes only after the motion that needs it ends. */
    const trim = () => { if (glides.every(animation => animation.playState === "finished")) { for (const part of edged) if (!edges.includes(part)) delete part.dataset.reorderEdge; edged = edges; glides = []; } };
    /** Command. After the framework draws `order`: the others glide from `before`; the lifted parts follow the pointer, or once dropped glide into their slot. */
    const paint = () => {
      const now = parts(), lifted = now.get(id) ?? [];
      halt(lifted);
      for (const part of lifted) part.style.removeProperty("translate");
      const shift = lifted.length ? origin + travel - lifted[0].getBoundingClientRect()[side] : 0;  // from layout each time, so parts the framework re-creates follow too
      for (const part of lifted) { part.classList.add("reorder-dragged"); if (dragging) part.style.translate = axis === "x" ? `${shift}px` : `0 ${shift}px`; }
      if (before) for (const animation of glides = glide(before, [...now.values()].flat().filter(part => !dragging || !lifted.includes(part)))) animation.onfinish = trim;
      const moving = new Set([...lifted, ...glides.map(animation => animation.effect.target)]), moves = key => now.get(key)?.some(part => moving.has(part));
      edges = [...lifted, ...now.get(order[order.indexOf(id) + 1]) ?? []];  // the start lines kept once nothing glides
      const gaps = order.filter((key, index) => moves(key) || moves(order[index - 1])).flatMap(key => now.get(key) ?? []);  // a gap can open before an item that moves or follows one
      for (const part of edged = [...new Set([...edged, ...edges, ...gaps])]) part.dataset.reorderEdge = axis;
      before = null; trim();
      for (const part of dragging ? [] : lifted) {  // it stays raised until it lands, unless a new drag lifted it again
        const land = () => { if (!part.style.translate) { part.classList.remove("reorder-dragged"); for (const edge of edged) delete edge.dataset.reorderEdge; } }, settling = part.getAnimations().find(animation => animation.id === GLIDE);
        if (settling) settling.onfinish = settling.oncancel = land; else land();
      }
    };
    /** Command. Hand the caller an order to show, remembering where everything is drawn first. @param {string[]} next - Item IDs. @param {boolean} done - Released. */
    const show = (next, done) => {
      before = drawn([...parts().values()].flat()); onorder(order = next, done);
      if (done) requestAnimationFrame(paint); else queueMicrotask(paint);  // after the framework's update, which onorder queued first; a drop also waits for what follows it, such as a strip scrolling its open tab into view
    };
    const move = pointer => {
      if (cancelled || (!dragging && Math.abs(along(pointer) - start) < DRAG_THRESHOLD)) return;
      if (!dragging) { dragging = true; document.documentElement.classList.add("reordering"); getSelection().removeAllRanges(); show(ids, false); }
      travel = along(pointer) - start;
      const next = previewOrder(ids, id, [first + lead + travel, last + lead + travel], mids);
      if (next.some((key, index) => key !== order[index])) show(next, false); else queueMicrotask(paint);
    };
    const drop = next => { dragging = false; document.documentElement.classList.remove("reordering"); show(next, true); };
    const escape = key => { if (key.key === "Escape" && dragging) { key.preventDefault(); key.stopPropagation(); cancelled = true; drop(ids); } };
    const swallow = click => click.stopImmediatePropagation();  // a release that reordered, or ends a cancelled drag, is not a click
    const release = pointer => {
      for (const type of ["pointermove", "pointerup", "pointercancel"]) removeEventListener(type, type === "pointermove" ? move : release);
      removeEventListener("keydown", escape, true);
      if (cancelled || (dragging && order.some((key, index) => key !== ids[index]))) { node.addEventListener("click", swallow, true); setTimeout(() => node.removeEventListener("click", swallow, true)); }
      if (dragging) drop(pointer.type === "pointercancel" ? ids : order);
    };
    for (const type of ["pointermove", "pointerup", "pointercancel"]) addEventListener(type, type === "pointermove" ? move : release);
    addEventListener("keydown", escape, true);
  };
  node.addEventListener("pointerdown", press);
  return {update: next => { options = next; }, destroy: () => node.removeEventListener("pointerdown", press)};
}
