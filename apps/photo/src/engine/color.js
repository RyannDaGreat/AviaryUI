// Colour conversions. All functions are pure. RGB channels are 0..255; hue is degrees; s, v, l are 0..1.

/**
 * Pure function. "#rrggbb" (or "#rgb") → {r, g, b}.
 *
 * @example hexToRgb("#ff8000") // {r: 255, g: 128, b: 0}
 * @example hexToRgb("#0f0") // {r: 0, g: 255, b: 0}
 */
export function hexToRgb(hex) {
  let h = hex.replace("#", "");
  if (h.length === 3) h = [...h].map(c => c + c).join("");
  const n = parseInt(h.slice(0, 6), 16);
  return {r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255};
}

/**
 * Pure function. {r, g, b} → "#rrggbb" (channels rounded and clamped).
 *
 * @example rgbToHex({r: 255, g: 128, b: 0}) // "#ff8000"
 */
export function rgbToHex({r, g, b}) {
  const c = v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`;
}

/**
 * Pure function. {r, g, b} → {h, s, v}.
 *
 * @example rgbToHsv({r: 255, g: 0, b: 0}) // {h: 0, s: 1, v: 1}
 * @example rgbToHsv({r: 0, g: 128, b: 128}).h // 180
 */
export function rgbToHsv({r, g, b}) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return {h, s: max ? d / max : 0, v: max};
}

/**
 * Pure function. {h, s, v} → {r, g, b} (0..255, not rounded).
 *
 * @example hsvToRgb({h: 120, s: 1, v: 1}) // {r: 0, g: 255, b: 0}
 */
export function hsvToRgb({h, s, v}) {
  const f = n => {
    const k = (n + h / 60) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return {r: f(5) * 255, g: f(3) * 255, b: f(1) * 255};
}

/**
 * Pure function. Relative luminance-weighted grey level 0..255 of a colour (Rec. 601 weights).
 *
 * @example grey({r: 255, g: 255, b: 255}) // 255
 * @example grey({r: 255, g: 0, b: 0}) // 76.245
 */
export function grey({r, g, b}) {
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

/**
 * Pure function. Mix two hex colours (t = 0 gives a, 1 gives b).
 *
 * @example mixHex("#000000", "#ffffff", 0.5) // "#808080"
 */
export function mixHex(a, b, t) {
  const x = hexToRgb(a), y = hexToRgb(b);
  return rgbToHex({r: x.r + (y.r - x.r) * t, g: x.g + (y.g - x.g) * t, b: x.b + (y.b - x.b) * t});
}
