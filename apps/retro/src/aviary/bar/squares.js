/**
 * Svelte action. Snap an element's width up to whole Aviary squares (N × --toolbar-step + --line-width), so a text
 * button, tab or label of any length sits on the bar grid. Re-snaps when its text changes or the window resizes
 * (the unit token can change with zoom or theme). Command: writes node.style.width.
 *
 * @param {HTMLElement} node - Bar control (button, tab, label, dropdown wrapper)
 * @param {{min?: number}} [options] - min: fewest squares (default 1)
 * @returns {{update: Function, destroy: Function}}
 *
 * @example // <button class="theme-control theme-tab" use:squares>SQL</button>  → 2 squares (79px at a 40px unit)
 */
export function squares(node, options = {}) {
  let min = options.min ?? 1;
  const snap = () => {
    const root = getComputedStyle(document.documentElement);
    const probe = document.createElement("div");
    probe.style.cssText = "position:absolute;visibility:hidden;width:var(--toolbar-height);height:var(--line-width)";
    document.body.append(probe);
    const {width: unit, height: line} = probe.getBoundingClientRect();
    probe.remove();
    node.style.flex = "none";  // a bar must not shrink or grow it off the grid
    node.style.width = "max-content";
    const natural = node.getBoundingClientRect().width;
    const count = Math.max(min, Math.ceil((natural - line) / (unit - line) - 0.001));
    node.style.width = `calc(${count} * var(--toolbar-step) + var(--line-width))`;
    node.dataset.squares = String(count);
    return root;
  };
  const observer = new MutationObserver(snap);
  observer.observe(node, {childList: true, characterData: true, subtree: true});
  addEventListener("resize", snap);
  document.fonts?.ready.then(snap);  // the bundled fonts change text widths once they load
  snap();
  return {
    update(next = {}) { min = next.min ?? 1; snap(); },
    destroy() { observer.disconnect(); removeEventListener("resize", snap); },
  };
}

/**
 * Svelte attachment factory (Penguin Retro: Svelte 5.63 deprecates `use:`). Same as `squares`, for `{@attach}`.
 * Command: writes node.style.width.
 *
 * @param {{min?: number}} [options] - min: fewest squares (default 1)
 * @returns {(node: HTMLElement) => () => void}
 *
 * @example // <button class="theme-control" {@attach snapSquares({min: 2})}>Save</button>  → at least 2 squares
 */
export function snapSquares(options = {}) {
  return node => {
    const action = squares(node, options);
    return () => action.destroy();
  };
}
