// Animated values. A parameter (A) is a plain number, a plain number array (a colour, a lift/gamma/gain vector), or a
// keyframed track {keys: [{t, v, ease}]}: t is seconds from the clip's start, v a number or an array of one length,
// ease shapes the segment from that key to the next one (the last key's ease is unused).

/** Named easing curves, as CSS-style cubic beziers [x1, y1, x2, y2]; "hold" and "linear" are special-cased. */
export const EASE_BEZIERS = {
  linear: [0, 0, 1, 1],
  easeIn: [0.42, 0, 1, 1],
  easeOut: [0, 0, 0.58, 1],
  easeInOut: [0.42, 0, 0.58, 1],
  smooth: [0.65, 0, 0.35, 1],
  expoOut: [0.16, 1, 0.3, 1],
  backOut: [0.34, 1.56, 0.64, 1],
  backIn: [0.36, 0, 0.66, -0.56],
};

/** Ease names in menu order, with their labels. "hold" keeps the value until the next key. */
export const EASES = [
  {value: "linear", label: "Linear"}, {value: "easeIn", label: "Ease in"}, {value: "easeOut", label: "Ease out"},
  {value: "easeInOut", label: "Ease in out"}, {value: "smooth", label: "Smooth"}, {value: "expoOut", label: "Expo out"},
  {value: "backOut", label: "Overshoot"}, {value: "backIn", label: "Anticipate"}, {value: "bounce", label: "Bounce"},
  {value: "elastic", label: "Elastic"}, {value: "hold", label: "Hold"},
];

const BEZIER_ITERATIONS = 12;  // Newton steps on x(s) = u; converges far below one 8-bit step for every curve above

/**
 * Pure function. Evaluates a CSS cubic-bezier timing curve at progress u.
 *
 * @param {number[]} bezier - [x1, y1, x2, y2], control points of a curve from (0,0) to (1,1)
 * @param {number} u - Progress in [0, 1]
 * @returns {number} Eased progress (may leave [0, 1] for overshooting curves)
 *
 * @example cubicBezier([0, 0, 1, 1], 0.25) // 0.25
 * @example cubicBezier([0.42, 0, 0.58, 1], 0.5) // 0.5
 * @example cubicBezier([0.42, 0, 1, 1], 0.5) // ≈ 0.315 (slow start)
 */
export function cubicBezier([x1, y1, x2, y2], u) {
  const curve = (a, b, s) => 3 * a * s * (1 - s) ** 2 + 3 * b * s * s * (1 - s) + s ** 3;
  const slope = (a, b, s) => 3 * a * (1 - s) ** 2 + 6 * (b - a) * s * (1 - s) + 3 * (1 - b) * s * s;
  let s = u;
  for (let i = 0; i < BEZIER_ITERATIONS; i++) {
    const dx = slope(x1, x2, s);
    if (Math.abs(dx) < 1e-6) break;
    s = Math.min(1, Math.max(0, s - (curve(x1, x2, s) - u) / dx));
  }
  return curve(y1, y2, s);
}

const BOUNCE_STRENGTH = 7.5625, BOUNCE_SPAN = 2.75;  // the standard four-bounce curve (Penner)
const ELASTIC_PERIOD = 0.3, ELASTIC_DECAY = 10;  // one third of the segment per swing, settling by its end

/**
 * Pure function. Eases progress u in [0, 1] by a named curve or a custom bezier.
 *
 * @param {string|number[]} ease - A name from EASES, or [x1, y1, x2, y2]
 * @param {number} u - Progress in [0, 1]
 * @returns {number}
 *
 * @example easeAt("linear", 0.3) // 0.3
 * @example easeAt("hold", 0.99) // 0
 * @example easeAt("easeOut", 0.5) // ≈ 0.685 (fast start)
 * @example easeAt("bounce", 1) // 1
 * @example easeAt([0.3, 0, 0.7, 1], 0.5) // 0.5
 */
export function easeAt(ease, u) {
  if (ease === "hold") return 0;
  if (Array.isArray(ease)) return cubicBezier(ease, u);
  if (ease === "bounce") {
    let x = u;
    if (x < 1 / BOUNCE_SPAN) return BOUNCE_STRENGTH * x * x;
    if (x < 2 / BOUNCE_SPAN) return BOUNCE_STRENGTH * (x -= 1.5 / BOUNCE_SPAN) * x + 0.75;
    if (x < 2.5 / BOUNCE_SPAN) return BOUNCE_STRENGTH * (x -= 2.25 / BOUNCE_SPAN) * x + 0.9375;
    return BOUNCE_STRENGTH * (x -= 2.625 / BOUNCE_SPAN) * x + 0.984375;
  }
  if (ease === "elastic") {
    if (u <= 0 || u >= 1) return u;
    return 2 ** (-ELASTIC_DECAY * u) * Math.sin((u - ELASTIC_PERIOD / 4) * (2 * Math.PI) / ELASTIC_PERIOD) + 1;
  }
  const bezier = EASE_BEZIERS[ease];
  if (!bezier) throw new Error(`Unknown ease "${ease}"`);
  return cubicBezier(bezier, u);
}

/**
 * Pure function. Linear blend of two numbers or two equal-length number arrays.
 *
 * @param {number|number[]} a
 * @param {number|number[]} b
 * @param {number} u - Blend amount, 0 gives a, 1 gives b
 * @returns {number|number[]}
 *
 * @example mix(10, 20, 0.25) // 12.5
 * @example mix([0, 0, 0], [1, 2, 4], 0.5) // [0.5, 1, 2]
 */
export function mix(a, b, u) {
  if (Array.isArray(a)) return a.map((value, i) => value + (b[i] - value) * u);
  return a + (b - a) * u;
}

/**
 * Pure function. True if a parameter is keyframed.
 *
 * @param {*} param
 * @returns {boolean}
 *
 * @example isAnimated({keys: [{t: 0, v: 1, ease: "linear"}]}) // true
 * @example isAnimated(0.5) // false
 */
export const isAnimated = param => Boolean(param && typeof param === "object" && !Array.isArray(param) && param.keys);

/**
 * Pure function. The value of a parameter at local time t (seconds from the clip's start).
 *
 * @param {number|number[]|{keys: Array<{t: number, v: number|number[], ease: string|number[]}>}} param
 * @param {number} t - Seconds from the clip's start
 * @returns {number|number[]}
 *
 * @example valueAt(3, 10) // 3
 * @example valueAt({keys: [{t: 0, v: 0, ease: "linear"}, {t: 2, v: 100, ease: "linear"}]}, 0.5) // 25
 * @example valueAt({keys: [{t: 0, v: 0, ease: "hold"}, {t: 2, v: 100, ease: "linear"}]}, 1.9) // 0
 * @example valueAt({keys: [{t: 1, v: [1, 0], ease: "linear"}, {t: 3, v: [0, 1], ease: "linear"}]}, 9) // [0, 1]
 */
export function valueAt(param, t) {
  if (!isAnimated(param)) return param;
  const keys = param.keys;
  if (t <= keys[0].t) return keys[0].v;
  const last = keys[keys.length - 1];
  if (t >= last.t) return last.v;
  let i = 0;
  while (keys[i + 1].t < t) i++;
  const a = keys[i], b = keys[i + 1];
  const span = b.t - a.t;
  return mix(a.v, b.v, span > 0 ? easeAt(a.ease ?? "linear", (t - a.t) / span) : 1);
}

const KEY_TIME_EPSILON = 1e-4;  // keys closer than a tenth of a millisecond are the same key (well under one frame at any rate)

/**
 * Pure function. Sets a key at time t (replacing one already there); turns a static value into a track.
 *
 * @param {*} param - Static value or keyframed track
 * @param {number} t - Seconds from the clip's start
 * @param {number|number[]} v - Value at t
 * @param {string|number[]} [ease] - Ease of the segment after this key (default: the replaced key's, else "easeInOut")
 * @returns {{keys: Array}}
 *
 * @example setKey(5, 1, 10) // {keys: [{t: 1, v: 10, ease: "easeInOut"}]}
 * @example setKey({keys: [{t: 0, v: 0, ease: "linear"}]}, 2, 8).keys.length // 2
 */
export function setKey(param, t, v, ease) {
  const keys = isAnimated(param) ? param.keys.filter(key => Math.abs(key.t - t) > KEY_TIME_EPSILON) : [];
  const replaced = isAnimated(param) ? param.keys.find(key => Math.abs(key.t - t) <= KEY_TIME_EPSILON) : null;
  keys.push({t, v, ease: ease ?? replaced?.ease ?? "easeInOut"});
  keys.sort((a, b) => a.t - b.t);
  return {keys};
}

/**
 * Pure function. Removes the key at time t; a track left with no keys becomes the static value of the removed key.
 *
 * @param {{keys: Array}} param
 * @param {number} t
 * @returns {*} The new parameter
 *
 * @example removeKey({keys: [{t: 0, v: 1, ease: "linear"}, {t: 1, v: 2, ease: "linear"}]}, 1) // {keys: [{t: 0, v: 1, ease: "linear"}]}
 * @example removeKey({keys: [{t: 0, v: 7, ease: "linear"}]}, 0) // 7
 */
export function removeKey(param, t) {
  if (!isAnimated(param)) return param;
  const keys = param.keys.filter(key => Math.abs(key.t - t) > KEY_TIME_EPSILON);
  if (keys.length) return {keys};
  return param.keys[0].v;
}

/**
 * Pure function. The key at time t, if any.
 *
 * @param {*} param
 * @param {number} t
 * @returns {object|undefined}
 *
 * @example keyAt({keys: [{t: 0.5, v: 1, ease: "linear"}]}, 0.5).v // 1
 * @example keyAt(3, 0) // undefined
 */
export const keyAt = (param, t) => isAnimated(param) ? param.keys.find(key => Math.abs(key.t - t) <= KEY_TIME_EPSILON) : undefined;

/**
 * Pure function. Shifts and scales every key time (for trimming a clip's head or changing its speed).
 *
 * @param {*} param
 * @param {number} offset - Seconds added after scaling
 * @param {number} [factor] - Time scale (default 1)
 * @returns {*}
 *
 * @example retime({keys: [{t: 1, v: 0, ease: "linear"}]}, -0.5).keys[0].t // 0.5
 * @example retime(4, 10) // 4
 */
export function retime(param, offset, factor = 1) {
  if (!isAnimated(param)) return param;
  return {keys: param.keys.map(key => ({...key, t: key.t * factor + offset}))};
}

/**
 * Pure function. A two-key track from a to b between t0 and t1 (presets: fade in, slide in, scale pop).
 *
 * @param {number|number[]} a
 * @param {number|number[]} b
 * @param {number} t0
 * @param {number} t1
 * @param {string|number[]} [ease]
 * @returns {{keys: Array}}
 *
 * @example ramp(0, 1, 0, 0.5).keys.map(key => key.v) // [0, 1]
 */
export const ramp = (a, b, t0, t1, ease = "easeInOut") => ({keys: [{t: t0, v: a, ease}, {t: t1, v: b, ease: "linear"}]});
