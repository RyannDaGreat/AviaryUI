// Effect metadata (UI + defaults). GPU implementations live in gl.js.
const R = (k, l, min, max, step, def, extra = {}) => ({ k, l, min, max, step, def, type: 'range', ...extra });
const C = (k, l, def) => ({ k, l, def, type: 'color' });

export const DEFAULT_CURVES = {
  m: [[0, 0], [1, 1]],
  r: [[0, 0], [1, 1]],
  g: [[0, 0], [1, 1]],
  b: [[0, 0], [1, 1]],
};

export const EFFECTS = {
  colorBasic: {
    name: 'Color Basic', cat: 'Color', icon: 'sun',
    desc: 'Exposure, contrast, saturation, temperature, tint, hue.',
    params: [
      R('exposure', 'Exposure', -3, 3, 0.01, 0),
      R('contrast', 'Contrast', -1, 1, 0.01, 0),
      R('highlights', 'Highlights', -1, 1, 0.01, 0),
      R('shadows', 'Shadows', -1, 1, 0.01, 0),
      R('saturation', 'Saturation', 0, 3, 0.01, 1),
      R('vibrance', 'Vibrance', -1, 1, 0.01, 0),
      R('temperature', 'Temperature', -1, 1, 0.01, 0),
      R('tint', 'Tint', -1, 1, 0.01, 0),
      R('hue', 'Hue shift', -180, 180, 1, 0),
    ],
  },
  wheels: {
    name: 'Lift / Gamma / Gain', cat: 'Color', icon: 'wheel', ui: 'wheels',
    desc: 'Three-way colour wheels: shadows, midtones, highlights.',
    params: [
      R('liftX', 'Lift X', -1, 1, 0.001, 0, { hidden: true }),
      R('liftY', 'Lift Y', -1, 1, 0.001, 0, { hidden: true }),
      R('liftM', 'Lift', -1, 1, 0.001, 0, { hidden: true }),
      R('gammaX', 'Gamma X', -1, 1, 0.001, 0, { hidden: true }),
      R('gammaY', 'Gamma Y', -1, 1, 0.001, 0, { hidden: true }),
      R('gammaM', 'Gamma', -1, 1, 0.001, 0, { hidden: true }),
      R('gainX', 'Gain X', -1, 1, 0.001, 0, { hidden: true }),
      R('gainY', 'Gain Y', -1, 1, 0.001, 0, { hidden: true }),
      R('gainM', 'Gain', -1, 1, 0.001, 0, { hidden: true }),
    ],
  },
  curves: {
    name: 'RGB Curves', cat: 'Color', icon: 'curve', ui: 'curves',
    desc: 'Master and per-channel tone curves.',
    params: [],
    data: { curves: DEFAULT_CURVES },
  },
  tint: {
    name: 'Duotone Tint', cat: 'Color', icon: 'drop',
    desc: 'Map shadows and highlights to two colours.',
    params: [C('shadow', 'Shadows', '#10203a'), C('highlight', 'Highlights', '#ffd9a0'), R('amount', 'Amount', 0, 1, 0.01, 1)],
  },
  blur: {
    name: 'Gaussian Blur', cat: 'Blur & Sharpen', icon: 'blur',
    desc: 'Smooth separable blur (resolution independent).',
    params: [R('radius', 'Radius', 0, 120, 0.1, 12, { unit: 'px' })],
  },
  dirBlur: {
    name: 'Motion Blur', cat: 'Blur & Sharpen', icon: 'blur',
    desc: 'Directional streak blur.',
    params: [R('length', 'Length', 0, 200, 0.5, 30, { unit: 'px' }), R('angle', 'Angle', -180, 180, 1, 0, { unit: '°' })],
  },
  sharpen: {
    name: 'Sharpen', cat: 'Blur & Sharpen', icon: 'blur',
    desc: 'Unsharp mask.',
    params: [R('amount', 'Amount', 0, 4, 0.01, 1)],
  },
  glow: {
    name: 'Glow', cat: 'Stylize', icon: 'glow',
    desc: 'Bright areas bloom outwards.',
    params: [
      R('threshold', 'Threshold', 0, 1, 0.01, 0.55),
      R('radius', 'Radius', 0, 150, 0.5, 40, { unit: 'px' }),
      R('intensity', 'Intensity', 0, 4, 0.01, 1.2),
      C('color', 'Tint', '#ffffff'),
    ],
  },
  chroma: {
    name: 'Chroma Key', cat: 'Keying', icon: 'key',
    desc: 'Remove a solid colour (green / blue screen) with spill suppression.',
    params: [
      C('key', 'Key colour', '#00ff00'),
      R('similarity', 'Similarity', 0, 1, 0.005, 0.32),
      R('smooth', 'Smoothness', 0, 1, 0.005, 0.12),
      R('spill', 'Spill suppression', 0, 1, 0.01, 0.7),
      R('choke', 'Edge choke', 0, 1, 0.01, 0.1),
      R('feather', 'Edge feather', 0, 8, 0.1, 0.8, { unit: 'px' }),
    ],
  },
  vignette: {
    name: 'Vignette', cat: 'Stylize', icon: 'vignette',
    desc: 'Darken (or lighten) the edges.',
    params: [
      R('amount', 'Amount', -1, 1, 0.01, 0.6),
      R('size', 'Size', 0, 1.5, 0.01, 0.55),
      R('softness', 'Softness', 0.01, 1.5, 0.01, 0.6),
      R('roundness', 'Roundness', 0, 1, 0.01, 0.5),
    ],
  },
  grain: {
    name: 'Film Grain', cat: 'Stylize', icon: 'grain',
    desc: 'Animated film grain.',
    params: [R('amount', 'Amount', 0, 1, 0.01, 0.18), R('size', 'Size', 1, 6, 0.1, 1.5)],
  },
  aberration: {
    name: 'Chromatic Aberration', cat: 'Stylize', icon: 'prism',
    desc: 'Split RGB channels towards the edges.',
    params: [R('amount', 'Amount', 0, 30, 0.1, 4, { unit: 'px' })],
  },
  pixelate: {
    name: 'Pixelate', cat: 'Stylize', icon: 'grid',
    desc: 'Mosaic blocks.',
    params: [R('size', 'Block size', 1, 100, 1, 12, { unit: 'px' })],
  },
  wave: {
    name: 'Wave Warp', cat: 'Distort', icon: 'wave',
    desc: 'Animated sine displacement.',
    params: [
      R('amount', 'Amplitude', 0, 80, 0.5, 12, { unit: 'px' }),
      R('freq', 'Frequency', 0, 30, 0.1, 6),
      R('phase', 'Phase', -50, 50, 0.01, 0),
      R('angle', 'Angle', -180, 180, 1, 0, { unit: '°' }),
    ],
  },
  invert: {
    name: 'Invert', cat: 'Color', icon: 'sun', desc: 'Invert colours.',
    params: [R('amount', 'Amount', 0, 1, 0.01, 1)],
  },
};

export const EFFECT_CATS = ['Color', 'Keying', 'Blur & Sharpen', 'Stylize', 'Distort'];

export function defaultEffectParams(type) {
  const def = EFFECTS[type];
  const p = {};
  for (const prm of def.params) p[prm.k] = prm.def;
  if (def.data) for (const k in def.data) p[k] = JSON.parse(JSON.stringify(def.data[k]));
  return p;
}

// One-click grading looks: arrays of [effectType, params-override]
export const LOOKS = {
  tealOrange: {
    name: 'Teal & Orange', desc: 'Cinematic complementary split-tone.',
    fx: [
      ['wheels', { liftX: -0.42, liftY: -0.34, liftM: -0.02, gammaX: 0.04, gammaY: 0.02, gammaM: 0.02, gainX: 0.45, gainY: 0.36, gainM: 0.04 }],
      ['colorBasic', { contrast: 0.14, saturation: 1.15, shadows: 0.06 }],
    ],
  },
  warmFilm: {
    name: 'Warm Film', desc: 'Faded blacks, warm highlights, soft grain.',
    fx: [
      ['colorBasic', { temperature: 0.22, contrast: -0.06, saturation: 0.95, tint: 0.04 }],
      ['wheels', { liftX: 0.2, liftY: 0.1, liftM: 0.05, gainX: 0.18, gainY: 0.2, gainM: 0 }],
      ['grain', { amount: 0.12, size: 1.6 }],
    ],
  },
  noir: {
    name: 'Noir', desc: 'High-contrast black and white.',
    fx: [
      ['colorBasic', { saturation: 0, contrast: 0.35, exposure: -0.1 }],
      ['vignette', { amount: 0.7, size: 0.5, softness: 0.7 }],
    ],
  },
  coolDawn: {
    name: 'Cool Dawn', desc: 'Blue shadows, lifted pastel highlights.',
    fx: [
      ['colorBasic', { temperature: -0.28, tint: -0.05, saturation: 1.08, exposure: 0.1 }],
      ['wheels', { liftX: -0.15, liftY: -0.4, liftM: 0.03, gainX: 0.22, gainY: 0.1, gainM: 0.02 }],
    ],
  },
  bleach: {
    name: 'Bleach Bypass', desc: 'Desaturated, punchy and gritty.',
    fx: [
      ['colorBasic', { saturation: 0.45, contrast: 0.42, exposure: 0.05 }],
      ['grain', { amount: 0.22, size: 1.2 }],
    ],
  },
  vivid: {
    name: 'Vivid Pop', desc: 'Saturated, bright and glowing.',
    fx: [
      ['colorBasic', { saturation: 1.45, vibrance: 0.3, contrast: 0.12 }],
      ['glow', { threshold: 0.6, radius: 30, intensity: 0.7 }],
    ],
  },
};
