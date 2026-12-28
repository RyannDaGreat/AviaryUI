/**
 * The demo documents, in the order of the Demos menu. Each demo is `{id, title, blurb, build()}`; `build()` returns a raw
 * document (the app runs `normalizeDocument` over it).
 */
import penguin from './penguin.js';
import projectile from './projectile.js';
import fourier from './fourier.js';
import tangent from './tangent.js';
import regression from './regression.js';
import polar from './polar.js';
import lissajous from './lissajous.js';
import inequalities from './inequalities.js';
import functions from './functions.js';

export const DEMOS = [penguin, projectile, fourier, tangent, regression, polar, lissajous, inequalities, functions];
