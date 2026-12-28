// Built-in demo documents (loaded lazily so the editor boots fast).
import { resetNames } from '../lib/model.js';

export const DEMOS = [
  {
    id: 'logos', title: 'Logo Exploration Sheet', tag: 'Branding',
    blurb: 'Twelve logo concepts for an invented studio, plus a chosen-mark presentation board.',
    load: () => import('./logos.js'),
  },
  {
    id: 'poster', title: 'Aurora Nights Poster', tag: 'Poster',
    blurb: 'A layered festival poster: aurora curtains, halftone moon, mountains, type on a path.',
    load: () => import('./poster.js'),
  },
  {
    id: 'icons', title: 'Floe Icon Set', tag: 'Icons',
    blurb: '32 stroke icons on a 48px grid, a gradient-chip version and a style guide.',
    load: () => import('./icons.js'),
  },
  {
    id: 'scene', title: 'Polar Twilight Scene', tag: 'Illustration',
    blurb: 'A twilight Antarctic scene with aurora, glaciers, reflections and a penguin colony.',
    load: () => import('./scene.js'),
  },
  {
    id: 'lab', title: 'Strokes & Gradients Lab', tag: 'Showcase',
    blurb: 'Dashes, caps, joins, arrowheads, gradients, booleans and text on a path in one sheet.',
    load: () => import('./lab.js'),
  },
];

export async function buildDemo(id) {
  const d = DEMOS.find((x) => x.id === id);
  if (!d) throw new Error('Unknown demo ' + id);
  const mod = await d.load();
  resetNames();
  const doc = mod.default();
  doc.name = d.title;
  return doc;
}
