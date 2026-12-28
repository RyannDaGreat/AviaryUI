/**
 * Inspector state that outlives the panel's components: which sections are open, the aspect lock, the swatch remove mode.
 * Module-level $state, so a section keeps its open state while the selection changes (and no localStorage is involved).
 */
export const ui = $state({
  open: {transform: true, appearance: true, fill: true, stroke: true, strokeDetails: false, shape: true, text: true, swatches: true, artboard: true, document: true, newFill: true, newStroke: false},
  lockAspect: false,
  removeSwatches: false,
});
