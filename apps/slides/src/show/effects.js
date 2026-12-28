/**
 * Animation effects: the catalogue (names, icons, defaults) and pure functions that turn an effect and its progress
 * into CSS for an element's wrapper: {opacity, transform, clipPath, filter}. The slide plane is in slide units, so
 * every translate here is in slide units too (ElementView applies it before the element's own rotation).
 *
 * Direction is the slide edge an entrance comes in from, or an exit leaves to: "left", "right", "up" (top edge),
 * "down" (bottom edge). Emphasis effects ignore it.
 */

/** The effects of each kind, in gallery order. `directional` effects offer the four edges (split: two axes). */
export const EFFECTS = {
  entrance: [
    {id: "appear", label: "Appear", icon: "mdi:star-four-points-outline"},
    {id: "fade", label: "Fade", icon: "mdi:circle-opacity"},
    {id: "fly-in", label: "Fly in", icon: "mdi:arrow-collapse-up", directional: true},
    {id: "float-in", label: "Float in", icon: "mdi:arrow-up-thin", directional: true},
    {id: "wipe", label: "Wipe", icon: "mdi:format-horizontal-align-right", directional: true},
    {id: "split", label: "Split", icon: "mdi:arrow-split-vertical", directional: true},
    {id: "zoom", label: "Zoom", icon: "mdi:magnify-plus-outline"},
    {id: "grow-turn", label: "Grow turn", icon: "mdi:rotate-right"},
    {id: "rise", label: "Rise up", icon: "mdi:elevator-up"},
    {id: "bounce", label: "Bounce", icon: "mdi:basketball"},
  ],
  emphasis: [
    {id: "pulse", label: "Pulse", icon: "mdi:heart-pulse"},
    {id: "spin", label: "Spin", icon: "mdi:rotate-360"},
    {id: "grow", label: "Grow", icon: "mdi:arrow-expand-all"},
    {id: "teeter", label: "Teeter", icon: "mdi:seesaw"},
    {id: "flash", label: "Flash", icon: "mdi:flash-outline"},
    {id: "color-pulse", label: "Colour pulse", icon: "mdi:palette-outline"},
  ],
  exit: [
    {id: "disappear", label: "Disappear", icon: "mdi:star-four-points-outline"},
    {id: "fade", label: "Fade", icon: "mdi:circle-opacity"},
    {id: "fly-out", label: "Fly out", icon: "mdi:arrow-expand-down", directional: true},
    {id: "float-out", label: "Float out", icon: "mdi:arrow-up-thin", directional: true},
    {id: "wipe", label: "Wipe", icon: "mdi:format-horizontal-align-left", directional: true},
    {id: "zoom", label: "Zoom", icon: "mdi:magnify-minus-outline"},
    {id: "shrink-turn", label: "Shrink turn", icon: "mdi:rotate-left"},
    {id: "sink", label: "Sink down", icon: "mdi:elevator-down"},
  ],
};

export const KINDS = [
  {id: "entrance", label: "Entrance", icon: "mdi:location-enter"},
  {id: "emphasis", label: "Emphasis", icon: "mdi:star-shooting-outline"},
  {id: "exit", label: "Exit", icon: "mdi:location-exit"},
];

export const DIRECTIONS = [
  {value: "left", label: "Left", icon: "mdi:arrow-left"},
  {value: "right", label: "Right", icon: "mdi:arrow-right"},
  {value: "up", label: "Top", icon: "mdi:arrow-up"},
  {value: "down", label: "Bottom", icon: "mdi:arrow-down"},
];

export const TRIGGERS = [
  {value: "click", label: "On click", icon: "mdi:cursor-default-click-outline"},
  {value: "with", label: "With previous", icon: "mdi:arrow-collapse-vertical"},
  {value: "after", label: "After previous", icon: "mdi:clock-outline"},
];

const INSTANT = new Set(["appear", "disappear"]);  // these switch visibility; they take no time
const DEFAULT_SECONDS = 0.5;  // a calm, readable effect length (presentation programs default to about this)
const LONG_SECONDS = 1;  // effects whose motion needs room to read: bounce, spin, teeter, colour pulse
const LONG = new Set(["bounce", "spin", "teeter", "color-pulse", "grow-turn", "shrink-turn"]);
const DEFAULT_DIRECTION = {"fly-in": "down", "float-in": "down", wipe: "left", split: "left", "fly-out": "down", "float-out": "up"};  // from the bottom, as presentation programs default to

const FLOAT_DISTANCE = 64;  // slide units a float or rise travels: a short drift, about one line of body text
const BOUNCE_HEIGHT = 240;  // slide units a bouncing entrance drops from
const PULSE_SCALE = 0.08;  // pulse peaks at 108%: noticeable without jumping out of its layout
const GROW_SCALE = 1.5;  // emphasis grow ends at 150% and stays there, as presentation programs do
const TEETER_DEGREES = 8;  // the teeter's first swing; it dies down to zero
const TEETER_SWINGS = 2;  // full left-right swings in one teeter
const FLASH_BLINKS = 3;  // blinks in one flash
const COLOR_PULSE_BRIGHTNESS = 0.6;  // extra brightness at the colour pulse's peak
const COLOR_PULSE_SATURATE = 1.8;  // extra saturation at the peak
const COLOR_PULSE_HUE = 35;  // degrees of hue shift at the peak: warms the colour without changing its family
const WIPE_BLEED = 10;  // percent the wipe's clip reaches past the box, so strokes and shadows on the box edge are not cut
const GROW_TURN_DEGREES = 90;  // grow-turn starts a quarter turn back

/**
 * Pure function. The catalogue entry of an effect.
 *
 * @param {"entrance"|"emphasis"|"exit"} kind
 * @param {string} effect
 * @returns {{id: string, label: string, icon: string, directional?: boolean}}
 *
 * @example effectInfo("entrance", "fly-in").label // "Fly in"
 * @example effectInfo("exit", "sink").icon // "mdi:elevator-down"
 */
export function effectInfo(kind, effect) {
  const info = EFFECTS[kind]?.find(item => item.id === effect);
  if (!info) throw new Error(`Unknown ${kind} effect "${effect}"`);
  return info;
}

/**
 * Pure function. A new animation's default duration in seconds.
 *
 * @param {string} effect
 * @returns {number}
 *
 * @example defaultDuration("appear") // 0
 * @example defaultDuration("fade") // 0.5
 * @example defaultDuration("bounce") // 1
 */
export function defaultDuration(effect) {
  return INSTANT.has(effect) ? 0 : LONG.has(effect) ? LONG_SECONDS : DEFAULT_SECONDS;
}

/**
 * Pure function. A new animation's default direction, or undefined for effects without one.
 *
 * @param {string} effect
 * @returns {string|undefined}
 *
 * @example defaultDirection("fly-in") // "down"
 * @example defaultDirection("zoom") // undefined
 */
export function defaultDirection(effect) {
  return DEFAULT_DIRECTION[effect];
}

/**
 * Pure function. Easing curves on [0, 1] -> [0, 1] (the back and bounce curves overshoot or rebound inside it).
 *
 * @example EASE.outCubic(0.5) // 0.875
 * @example EASE.inOutCubic(0.5) // 0.5
 * @example EASE.outBounce(1) // 1
 * @example Math.round(EASE.outBack(0.6) * 1000) / 1000 // 1.099
 */
export const EASE = {
  linear: p => p,
  outQuad: p => 1 - (1 - p) * (1 - p),
  outCubic: p => 1 - (1 - p) ** 3,
  inCubic: p => p ** 3,
  inOutCubic: p => p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2,
  inOutSine: p => -(Math.cos(Math.PI * p) - 1) / 2,
  outBack: p => { const c = 1.70158; return 1 + (c + 1) * (p - 1) ** 3 + c * (p - 1) ** 2; },  // c: the standard back-overshoot constant (about 10%)
  outBounce: p => {  // the standard four-arc bounce (Penner): arcs at 1/2.75, 2/2.75, 2.5/2.75 of the time
    const n = 7.5625, d = 2.75;
    if (p < 1 / d) return n * p * p;
    if (p < 2 / d) return n * (p -= 1.5 / d) * p + 0.75;
    if (p < 2.5 / d) return n * (p -= 2.25 / d) * p + 0.9375;
    return n * (p -= 2.625 / d) * p + 0.984375;
  },
};

/**
 * Pure function. Round to 3 decimals, so the CSS strings stay short and stable.
 *
 * @example // r3(0.123456) -> 0.123
 */
const r3 = value => Math.round(value * 1000) / 1000;

/**
 * Pure function. The translate (slide units) that puts an element's box just off the slide on one edge.
 *
 * @param {string} direction - "left" | "right" | "up" | "down"
 * @param {{x: number, y: number, w: number, h: number}} box - the element's box
 * @param {{w: number, h: number}} slide - slide size
 * @returns {{dx: number, dy: number}}
 *
 * @example offSlide("left", {x: 100, y: 0, w: 200, h: 50}, {w: 1280, h: 720}) // {dx: -300, dy: 0}
 * @example offSlide("down", {x: 0, y: 600, w: 10, h: 50}, {w: 1280, h: 720}) // {dx: 0, dy: 120}
 */
export function offSlide(direction, box, slide) {
  switch (direction) {
    case "left": return {dx: -(box.x + box.w), dy: 0};
    case "right": return {dx: slide.w - box.x, dy: 0};
    case "up": return {dx: 0, dy: -(box.y + box.h)};
    case "down": return {dx: 0, dy: slide.h - box.y};
    default: throw new Error(`Unknown direction "${direction}"`);
  }
}

/**
 * Pure function. The clip-path inset that shows the fraction q of a box, revealed from one edge.
 *
 * @param {string} direction - the edge the reveal starts from
 * @param {number} q - 0 (nothing shown) .. 1 (all shown)
 * @returns {string}
 *
 * @example wipeInset("left", 0.5) // "inset(-10% 50% -10% -10%)"
 * @example wipeInset("down", 0) // "inset(110% -10% -10% -10%)"
 */
export function wipeInset(direction, q) {
  const hidden = `${r3(-WIPE_BLEED + (100 + 2 * WIPE_BLEED) * (1 - q))}%`, out = `${-WIPE_BLEED}%`;
  const sides = {left: [out, hidden, out, out], right: [out, out, out, hidden], up: [out, out, hidden, out], down: [hidden, out, out, out]}[direction];
  if (!sides) throw new Error(`Unknown direction "${direction}"`);
  return `inset(${sides.join(" ")})`;
}

/**
 * Pure function. An entrance effect's look at linear progress p: p = 0 is just before it shows, p = 1 is the element as
 * drawn ({}).
 *
 * @param {string} effect
 * @param {number} p - 0..1
 * @param {{direction?: string, box: {x, y, w, h}, slide: {w, h}}} ctx
 * @returns {{opacity?: number, transform?: string, clipPath?: string, filter?: string}}
 *
 * @example entranceState("fade", 0.5, {box: {x: 0, y: 0, w: 10, h: 10}, slide: {w: 1280, h: 720}}) // {opacity: 0.75}
 * @example entranceState("fly-in", 0, {direction: "left", box: {x: 100, y: 0, w: 200, h: 50}, slide: {w: 1280, h: 720}}) // {transform: "translate(-300px, 0px)"}
 * @example entranceState("zoom", 1, {box: {x: 0, y: 0, w: 10, h: 10}, slide: {w: 1280, h: 720}}) // {}
 */
export function entranceState(effect, p, ctx) {
  if (p >= 1) return {};
  const direction = ctx.direction ?? defaultDirection(effect);
  switch (effect) {
    case "appear": return p > 0 ? {} : {opacity: 0};
    case "fade": return {opacity: r3(EASE.outQuad(p))};
    case "fly-in": {
      const {dx, dy} = offSlide(direction, ctx.box, ctx.slide), k = 1 - EASE.outCubic(p);
      return {transform: `translate(${r3(dx * k)}px, ${r3(dy * k)}px)`};
    }
    case "float-in": {
      const sign = direction === "up" ? -1 : 1, q = EASE.outCubic(p);
      return {opacity: r3(q), transform: `translate(0px, ${r3(sign * FLOAT_DISTANCE * (1 - q))}px)`};
    }
    case "wipe": return {clipPath: wipeInset(direction, EASE.inOutSine(p))};
    case "split": {
      const half = `${r3(50 * (1 - EASE.outCubic(p)))}%`, out = `${-WIPE_BLEED}%`;
      const across = direction === "up" || direction === "down";  // top/bottom splits open from the middle line vertically
      return {clipPath: across ? `inset(${half} ${out} ${half} ${out})` : `inset(${out} ${half} ${out} ${half})`};
    }
    case "zoom": { const q = EASE.outCubic(p); return {opacity: r3(Math.min(1, 2 * p)), transform: `scale(${r3(q)})`}; }
    case "grow-turn": { const q = EASE.outCubic(p); return {opacity: r3(Math.min(1, 2 * p)), transform: `rotate(${r3(-GROW_TURN_DEGREES * (1 - q))}deg) scale(${r3(q)})`}; }
    case "rise": { const q = EASE.outBack(p); return {opacity: r3(Math.min(1, 2 * p)), transform: `translate(0px, ${r3(FLOAT_DISTANCE * 2 * (1 - q))}px)`}; }
    case "bounce": return {opacity: r3(Math.min(1, 4 * p)), transform: `translate(0px, ${r3(-BOUNCE_HEIGHT * (1 - EASE.outBounce(p)))}px)`};
    default: throw new Error(`Unknown entrance effect "${effect}"`);
  }
}

/**
 * Pure function. An emphasis effect's look at linear progress p. Grow stays at its end size; the others return to
 * the element as drawn.
 *
 * @param {string} effect
 * @param {number} p - 0..1
 * @returns {{opacity?: number, transform?: string, filter?: string}}
 *
 * @example emphasisState("pulse", 0.5) // {transform: "scale(1.08)"}
 * @example emphasisState("grow", 1) // {transform: "scale(1.5)"}
 * @example emphasisState("spin", 1) // {}
 */
export function emphasisState(effect, p) {
  if (p <= 0) return {};
  switch (effect) {
    case "pulse": return p >= 1 ? {} : {transform: `scale(${r3(1 + PULSE_SCALE * Math.sin(Math.PI * p))})`};
    case "spin": return p >= 1 ? {} : {transform: `rotate(${r3(360 * EASE.inOutCubic(p))}deg)`};
    case "grow": return {transform: `scale(${r3(1 + (GROW_SCALE - 1) * EASE.inOutCubic(Math.min(1, p)))})`};
    case "teeter": return p >= 1 ? {} : {transform: `rotate(${r3(TEETER_DEGREES * Math.sin(2 * Math.PI * TEETER_SWINGS * p) * (1 - p))}deg)`};
    case "flash": return p >= 1 ? {} : {opacity: r3(0.5 + 0.5 * Math.cos(2 * Math.PI * FLASH_BLINKS * p))};
    case "color-pulse": {
      if (p >= 1) return {};
      const s = Math.sin(Math.PI * p);
      return {filter: `brightness(${r3(1 + COLOR_PULSE_BRIGHTNESS * s)}) saturate(${r3(1 + COLOR_PULSE_SATURATE * s)}) hue-rotate(${r3(COLOR_PULSE_HUE * s)}deg)`};
    }
    default: throw new Error(`Unknown emphasis effect "${effect}"`);
  }
}

/** The entrance each exit plays backwards. */
const EXIT_MIRROR = {disappear: "appear", fade: "fade", "fly-out": "fly-in", "float-out": "float-in", wipe: "wipe", zoom: "zoom", "shrink-turn": "grow-turn", sink: "rise"};

/**
 * Pure function. An exit effect's look at linear progress p: its mirror entrance played backwards (p = 1 is gone; the
 * caller hides the element then).
 *
 * @param {string} effect
 * @param {number} p - 0..1
 * @param {{direction?: string, box, slide}} ctx
 * @returns {{opacity?: number, transform?: string, clipPath?: string}}
 *
 * @example exitState("fade", 0.5, {box: {x: 0, y: 0, w: 1, h: 1}, slide: {w: 1280, h: 720}}) // {opacity: 0.75}
 * @example exitState("fly-out", 0, {box: {x: 0, y: 0, w: 1, h: 1}, slide: {w: 1280, h: 720}}) // {}
 */
export function exitState(effect, p, ctx) {
  const mirror = EXIT_MIRROR[effect];
  if (!mirror) throw new Error(`Unknown exit effect "${effect}"`);
  if (p <= 0) return {};
  if (p >= 1) return {opacity: 0};
  return entranceState(mirror, 1 - p, {...ctx, direction: ctx.direction ?? defaultDirection(effect)});
}

/**
 * Pure function. Any effect's look at linear progress p.
 *
 * @param {"entrance"|"emphasis"|"exit"} kind
 * @param {string} effect
 * @param {number} p - 0..1
 * @param {{direction?: string, box, slide}} ctx
 * @returns {object}
 *
 * @example effectState("emphasis", "grow", 1, {}) // {transform: "scale(1.5)"}
 */
export function effectState(kind, effect, p, ctx) {
  if (kind === "entrance") return entranceState(effect, p, ctx);
  if (kind === "emphasis") return emphasisState(effect, p);
  if (kind === "exit") return exitState(effect, p, ctx);
  throw new Error(`Unknown animation kind "${kind}"`);
}

/**
 * Pure function. Several effect looks applied together: opacities multiply, transforms and filters chain in order,
 * the last clip wins.
 *
 * @param {object[]} states
 * @returns {{opacity?: number, transform?: string, clipPath?: string, filter?: string}}
 *
 * @example composeStates([{opacity: 0.5, transform: "scale(2)"}, {opacity: 0.5, transform: "rotate(10deg)"}]) // {opacity: 0.25, transform: "scale(2) rotate(10deg)"}
 * @example composeStates([]) // {}
 */
export function composeStates(states) {
  const out = {};
  for (const s of states) {
    if (s.opacity !== undefined) out.opacity = r3((out.opacity ?? 1) * s.opacity);
    if (s.transform) out.transform = out.transform ? `${out.transform} ${s.transform}` : s.transform;
    if (s.filter) out.filter = out.filter ? `${out.filter} ${s.filter}` : s.filter;
    if (s.clipPath) out.clipPath = s.clipPath;
  }
  return out;
}
