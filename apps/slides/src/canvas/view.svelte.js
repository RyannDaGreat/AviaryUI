/**
 * The canvas viewport and guide settings, shared with the status bar (zoom readout and buttons), the View tab and the
 * Arrange tab. Canvas.svelte sets `canvasActions` when it mounts.
 */
export const viewport = $state({zoom: 1, panX: 0, panY: 0});

/** Set by Canvas.svelte: fit() fits the slide in the window; zoomTo(z) zooms about the window centre. */
export const canvasActions = {fit: () => {}, zoomTo: () => {}};

const ZOOM_STEP = 1.25;  // each zoom click scales by a quarter, as presentation programs step 100 → 125 → 156 %

/** Command. Zoom the canvas one step in (direction 1) or out (-1), about the window centre. @param {1|-1} direction */
export function zoomStep(direction) {
  canvasActions.zoomTo(direction > 0 ? viewport.zoom * ZOOM_STEP : viewport.zoom / ZOOM_STEP);
}

const GRID_DEFAULT = 40;  // slide units: 32 x 18 cells on a 1280 x 720 slide, fine enough to lay out a dense slide

/**
 * Snapping and drawing aids (View tab and Arrange tab toggle them):
 * - snap: moving and resizing snap to the slide, other elements and equal spacing, showing guide lines (Alt disables it while dragging)
 * - grid: draw the grid and snap to it; gridSize is its spacing in slide units
 * - rulers: draw rulers along the canvas's top and left edges
 */
export const guides = $state({snap: true, grid: false, gridSize: GRID_DEFAULT, rulers: false});

/**
 * Canvas modes other modules read or start:
 * - crop: the id of the image being cropped, or null (the Arrange tab and the image section start cropping by setting it)
 * - group: the id of the group the user has entered (clicks select its children), or null
 */
export const canvasMode = $state({crop: null, group: null});
