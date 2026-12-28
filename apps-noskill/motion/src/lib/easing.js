// Keyframe interpolation with easing curves.
export const BEZIER_PRESETS = {
  linear: [0, 0, 1, 1],
  easeIn: [0.42, 0, 1, 1],
  easeOut: [0, 0, 0.58, 1],
  easeInOut: [0.42, 0, 0.58, 1],
  sineInOut: [0.37, 0, 0.63, 1],
  cubicIn: [0.55, 0.055, 0.675, 0.19],
  cubicOut: [0.215, 0.61, 0.355, 1],
  expoOut: [0.16, 1, 0.3, 1],
  expoIn: [0.7, 0, 0.84, 0],
  backIn: [0.36, 0, 0.66, -0.56],
  backOut: [0.34, 1.56, 0.64, 1],
  backInOut: [0.68, -0.6, 0.32, 1.6],
};

export const EASE_LIST = [
  ['linear', 'Linear'],
  ['easeIn', 'Ease In'],
  ['easeOut', 'Ease Out'],
  ['easeInOut', 'Ease In-Out'],
  ['sineInOut', 'Sine'],
  ['cubicIn', 'Cubic In'],
  ['cubicOut', 'Cubic Out'],
  ['expoIn', 'Expo In'],
  ['expoOut', 'Expo Out'],
  ['backIn', 'Back In'],
  ['backOut', 'Back Out'],
  ['backInOut', 'Back In-Out'],
  ['bounce', 'Bounce'],
  ['elastic', 'Elastic'],
  ['hold', 'Hold'],
  ['bezier', 'Custom Bezier'],
];

function bezierSolve(x1, y1, x2, y2, x) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  // Newton + bisection on x(t)
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  let t = x;
  for (let i = 0; i < 6; i++) {
    const xt = ((ax * t + bx) * t + cx) * t - x;
    const d = (3 * ax * t + 2 * bx) * t + cx;
    if (Math.abs(xt) < 1e-5) break;
    if (Math.abs(d) < 1e-6) break;
    t -= xt / d;
  }
  if (t < 0 || t > 1) {
    let lo = 0, hi = 1;
    t = x;
    for (let i = 0; i < 24; i++) {
      const xt = ((ax * t + bx) * t + cx) * t;
      if (xt < x) lo = t; else hi = t;
      t = (lo + hi) / 2;
    }
  }
  return ((ay * t + by) * t + cy) * t;
}

function bounceOut(x) {
  const n1 = 7.5625, d1 = 2.75;
  if (x < 1 / d1) return n1 * x * x;
  if (x < 2 / d1) return n1 * (x -= 1.5 / d1) * x + 0.75;
  if (x < 2.5 / d1) return n1 * (x -= 2.25 / d1) * x + 0.9375;
  return n1 * (x -= 2.625 / d1) * x + 0.984375;
}

export function ease(name, u, b) {
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  if (name === 'hold') return 0;
  if (name === 'bounce') return bounceOut(u);
  if (name === 'elastic') {
    const c4 = (2 * Math.PI) / 3;
    return Math.pow(2, -10 * u) * Math.sin((u * 10 - 0.75) * c4) + 1;
  }
  let p = name === 'bezier' ? b : BEZIER_PRESETS[name];
  if (!p) p = BEZIER_PRESETS.linear;
  if (p === BEZIER_PRESETS.linear) return u;
  return bezierSolve(p[0], p[1], p[2], p[3], u);
}

// kfs sorted by t. Returns interpolated value at local time t.
export function evalKeyframes(kfs, t) {
  const n = kfs.length;
  if (n === 0) return undefined;
  if (t <= kfs[0].t) return kfs[0].v;
  if (t >= kfs[n - 1].t) return kfs[n - 1].v;
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (kfs[mid].t <= t) lo = mid; else hi = mid;
  }
  const a = kfs[lo], b = kfs[hi];
  const u = (t - a.t) / (b.t - a.t || 1);
  const e = ease(a.e || 'easeInOut', u, a.b);
  return a.v + (b.v - a.v) * e;
}

export function easeCss(name, b) {
  const p = name === 'bezier' ? b : BEZIER_PRESETS[name];
  return p || BEZIER_PRESETS.linear;
}
