// Drag-to-scrub for number fields and their labels: press and drag sideways to change the value (Shift fine, Ctrl
// coarse), release to commit once; a press without a drag is a click (the field starts typing). Escape during a drag
// puts the value back.
import {cancelPreview} from "../../store.svelte.js";
import {scrubRate, snapToStep} from "./params.js";

const DRAG_THRESHOLD = 3;  // pixels of travel before a press becomes a scrub, so a slightly shaky click still types

/**
 * Svelte action. Command (writes through the callbacks, sets the body cursor while dragging).
 *
 * @param {HTMLElement} node
 * @param {{get: () => number, step: number, floor?: number, onpreview: (v: number) => void, oncommit: (v: number) => void, onclick?: () => void}} options
 * @returns {{update: Function, destroy: Function}}
 *
 * @example // <span use:scrub={{get: () => x, step: 0.1, onpreview: v => preview(v), oncommit: v => commit(v)}}>X</span>
 */
export function scrub(node, options) {
  let current = options;
  let drag = null;  // {pointerId, startX, lastX, value, moved}

  /** Command. Starts tracking a press. */
  function down(event) {
    if (event.button !== 0 || event.target.closest("input, textarea")) return;
    const value = current.get();
    if (!Number.isFinite(value)) return;
    event.preventDefault();
    node.setPointerCapture(event.pointerId);
    drag = {pointerId: event.pointerId, startX: event.clientX, lastX: event.clientX, value, moved: false};
    addEventListener("keydown", escape, true);
  }

  /** Command. Scrubs by the pointer's travel since the last move, at the rate of the modifiers held now. */
  function move(event) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    if (!drag.moved && Math.abs(event.clientX - drag.startX) < DRAG_THRESHOLD) return;
    if (!drag.moved) { drag.moved = true; drag.lastX = drag.startX; document.body.classList.add("scrubbing"); }
    const raw = drag.value + (event.clientX - drag.lastX) * scrubRate(current.step, event);
    drag.lastX = event.clientX;
    drag.value = Math.max(current.floor ?? -Infinity, raw);
    current.onpreview(snapToStep(drag.value, current.step));
  }

  /** Command. Ends the press: a drag commits, a click calls onclick. */
  function up(event) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const finished = drag;
    end();
    if (finished.moved) current.oncommit(snapToStep(finished.value, current.step));
    else current.onclick?.();
  }

  /** Command. Escape cancels a running scrub and restores the value from before it. */
  function escape(event) {
    if (event.key !== "Escape" || !drag?.moved) return;
    event.preventDefault();
    event.stopPropagation();
    end();
    cancelPreview();
  }

  /** Command. The browser took the pointer away (a touch turned into a scroll): drop the scrub and its preview. */
  function cancel() {
    const moved = drag?.moved;
    end();
    if (moved) cancelPreview();
  }

  /** Command. Forgets the press. */
  function end() {
    if (drag && node.hasPointerCapture(drag.pointerId)) node.releasePointerCapture(drag.pointerId);
    drag = null;
    document.body.classList.remove("scrubbing");
    removeEventListener("keydown", escape, true);
  }

  node.addEventListener("pointerdown", down);
  node.addEventListener("pointermove", move);
  node.addEventListener("pointerup", up);
  node.addEventListener("pointercancel", cancel);
  return {
    update(next) { current = next; },
    destroy() {
      end();
      node.removeEventListener("pointerdown", down);
      node.removeEventListener("pointermove", move);
      node.removeEventListener("pointerup", up);
      node.removeEventListener("pointercancel", cancel);
    },
  };
}
