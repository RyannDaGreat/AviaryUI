/*
 * (slides audit2) One shared probe one square wide and one line tall, watched by a ResizeObserver: it resizes when the unit
 * token (--toolbar-height) or the line width changes without a window resize (a theme or a script setting the token),
 * and every snapped element re-snaps then. Before, snaps ran only on text changes and window resizes, so a smaller unit
 * kept the old square counts and labels wrapped ("SLIDE / SHOW") or were cut.
 */
const snaps = new Set();
let probe = null;

/** Query. The current unit and line width in pixels, read from the shared probe. @returns {{unit: number, line: number}} */
function measureUnit() {
  const {width: unit, height: line} = probe.getBoundingClientRect();
  return {unit, line};
}

/** Command. Create the shared probe (once) and re-snap every element whenever its size (the unit) changes. */
function ensureProbe() {
  if (probe) return;
  probe = document.createElement("div");
  probe.setAttribute("aria-hidden", "true");
  probe.style.cssText = "position:absolute;visibility:hidden;pointer-events:none;width:var(--toolbar-height);height:var(--line-width)";
  document.body.append(probe);
  new ResizeObserver(() => snaps.forEach(snap => snap())).observe(probe);
}

/**
 * Svelte action. Snap an element's width up to whole Aviary squares (N × --toolbar-step + --line-width), so a text
 * button, tab or label of any length sits on the bar grid. Re-snaps when its text changes, the window resizes or the
 * unit token changes. Command: writes node.style.width.
 *
 * @param {HTMLElement} node - Bar control (button, tab, label, dropdown wrapper)
 * @param {{min?: number}} [options] - min: fewest squares (default 1)
 * @returns {{update: Function, destroy: Function}}
 *
 * @example // <button class="theme-control theme-tab" use:squares>SQL</button>  → 2 squares (79px at a 40px unit)
 */
export function squares(node, options = {}) {
  let min = options.min ?? 1;
  ensureProbe();
  const snap = () => {
    const {unit, line} = measureUnit();
    node.style.flex = "none";  // a bar must not shrink or grow it off the grid
    node.style.width = "max-content";
    const natural = node.getBoundingClientRect().width;
    const count = Math.max(min, Math.ceil((natural - line) / (unit - line) - 0.001));
    node.style.width = `calc(${count} * var(--toolbar-step) + var(--line-width))`;
    node.dataset.squares = String(count);
  };
  const observer = new MutationObserver(snap);
  observer.observe(node, {childList: true, characterData: true, subtree: true});
  addEventListener("resize", snap);
  document.fonts?.ready.then(snap);  // the bundled fonts change text widths once they load
  snaps.add(snap);
  snap();
  return {
    update(next = {}) { min = next.min ?? 1; snap(); },
    destroy() { observer.disconnect(); removeEventListener("resize", snap); snaps.delete(snap); },
  };
}
