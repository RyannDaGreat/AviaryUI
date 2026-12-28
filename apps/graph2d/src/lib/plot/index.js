/**
 * Plotting algorithms: compiled math functions -> world-coordinate geometry for one view.
 * Geometry format: `lines` are polylines and `fills` are counter-clockwise rings, each a Float64Array [x0, y0, x1, y1, ...].
 */
export { plotExplicit } from './explicit.js';
export { plotParametric } from './parametric.js';
export { plotImplicit } from './implicit.js';
export { findPointsOfInterest, findIntersections, plotSpec } from './poi.js';
