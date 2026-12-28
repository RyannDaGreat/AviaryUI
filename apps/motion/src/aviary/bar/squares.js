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
    if (!node.getClientRects().length) return;  // not rendered (inside a closed dialog): nothing to measure; the observer below snaps it once it shows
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
  const shown = new IntersectionObserver(entries => { if (entries.some(entry => entry.isIntersecting)) snap(); });  // (Penguin Motion) a closed dialog's buttons measured 0 px and wrapped once opened
  shown.observe(node);
  addEventListener("resize", snap);
  document.fonts?.ready.then(snap);  // the bundled fonts change text widths once they load
  snap();
  return {
    update(next = {}) { min = next.min ?? 1; snap(); },
    destroy() { observer.disconnect(); shown.disconnect(); removeEventListener("resize", snap); },
  };
}
