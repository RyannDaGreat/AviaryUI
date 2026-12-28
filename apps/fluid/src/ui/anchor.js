/**
 * Anchored overlays (Aviary rule 4): a panel sits on its trigger's edge, shares one line with it, flips to another
 * edge-aligned placement when it does not fit, and never shifts a few pixels to fit the window.
 */
import {autoUpdate, computePosition, flip, offset} from "@floating-ui/dom";

/**
 * Command. Keep a fixed-position panel attached to its trigger until the returned function is called.
 *
 * @param {HTMLElement} trigger
 * @param {HTMLElement} panel - position: fixed; hidden (visibility) until placed
 * @param {"bottom-start"|"bottom-end"|"top-start"|"top-end"} [placement="bottom-start"] - preferred placement
 * @returns {() => void} stop following
 */
export function anchorPanel(trigger, panel, placement = "bottom-start") {
  const line = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--line-width"));
  const fallbackPlacements = ["bottom-start", "top-start", "bottom-end", "top-end"].filter(p => p !== placement);
  const place = async () => {
    const position = await computePosition(trigger, panel, {placement, strategy: "fixed",
      middleware: [offset(-line), flip({fallbackPlacements, padding: {top: 0, bottom: 0, left: 0, right: 0}})]});
    Object.assign(panel.style, {left: `${position.x}px`, top: `${position.y}px`, visibility: "visible"});
    panel.dataset.placement = position.placement;
  };
  return autoUpdate(trigger, panel, place);
}

/**
 * Command. Close an overlay the one Aviary way: a press outside it and its trigger, Escape, or focus leaving both.
 *
 * @param {() => HTMLElement[]} parts - the trigger and the panel (read at event time)
 * @param {(restoreFocus: boolean) => void} close - called once per dismissal; true for Escape (focus goes back to the trigger)
 * @returns {() => void} remove the listeners
 */
export function closeOnOutside(parts, close) {
  const inside = node => parts().some(p => p?.contains(node));
  const press = e => { if (!inside(e.target)) close(false); };
  const key = e => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(true); } };
  const focus = e => { if (e.target instanceof Node && !inside(e.target)) close(false); };
  document.addEventListener("pointerdown", press, true);
  document.addEventListener("keydown", key, true);
  document.addEventListener("focusin", focus, true);
  return () => {
    document.removeEventListener("pointerdown", press, true);
    document.removeEventListener("keydown", key, true);
    document.removeEventListener("focusin", focus, true);
  };
}
