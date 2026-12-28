/**
 * Pure geometry API (typed arrays in, typed arrays out; no three.js). The worker pool lives in implicitClient.js,
 * imported separately because it is a Command module that needs a browser.
 */
export { surfaceMesh, wireframeIndices, gridLineSegments, spansJump, shouldFlip, finitePoint, median } from './surface.js';
export { curvePoints, odeTrajectory, tubeMesh, polylineSegments, transportFrames, finiteRuns } from './curve.js';
export { marchingCubes } from './marching.js';
export { fieldArrows, streamlines } from './field.js';
export { contourSegments, niceLevels } from './contour.js';
export { COLORMAPS, colormap, colorizeValues, colormapGradientCSS } from './colormap.js';
export { accumulateFaceNormals, flipMesh, grow } from './mesh.js';
