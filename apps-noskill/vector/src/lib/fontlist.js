// Pure font metadata (safe for Node). Binary data lives in fonts.js.
export const FONT_LIST = [
  { family: 'Inter', generic: 'sans-serif', faces: [[400, 0], [700, 0], [400, 1]] },
  { family: 'Playfair Display', generic: 'serif', faces: [[400, 0], [700, 0], [400, 1], [700, 1]] },
  { family: 'Bebas Neue', generic: 'sans-serif', faces: [[400, 0]] },
  { family: 'Pacifico', generic: 'cursive', faces: [[400, 0]] },
  { family: 'Space Mono', generic: 'monospace', faces: [[400, 0], [700, 0], [400, 1]] },
  { family: 'Caveat', generic: 'cursive', faces: [[400, 0], [700, 0]] },
];
export function fontStack(family) {
  const f = FONT_LIST.find((x) => x.family === family);
  return `'${family}', ${f ? f.generic : 'sans-serif'}`;
}
// choose the best available face (weight, italic) for a family
export function pickFace(family, weight = 400, italic = false) {
  const f = FONT_LIST.find((x) => x.family === family) || FONT_LIST[0];
  let best = null, bs = Infinity;
  for (const [w, i] of f.faces) {
    const score = Math.abs(w - weight) + (i === (italic ? 1 : 0) ? 0 : 1000);
    if (score < bs) { bs = score; best = [w, i]; }
  }
  return { family: f.family, weight: best[0], italic: !!best[1] };
}
