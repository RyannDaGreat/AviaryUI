// Parameter schema, defaults, helpers shared by UI, sim and file IO.

export const defaultParams = () => ({
  sim: {
    speed: 1,
    viscosity: 0,
    velDiss: 0.12,
    inkDiss: 0.03,
    smokeDiss: 0.35,
    glowDiss: 0.25,
    cooling: 1.6,
    smokeYield: 0.5,
    vorticity: 28,
    pressureIters: 20,
    gravity: 0,
    gravityAngle: 270,
    buoyancy: 1.3,
    inkWeight: 1,
    smokeLift: 1,
    open: false,
    heater: 0,
    cooler: 0,
    phase: 0,
    band: 0.12,
    sharp: true,
  },
  look: {
    bg0: '#0a1226',
    bg1: '#1c3158',
    exposure: 1,
    bloom: 0.7,
    bloomThreshold: 0.85,
    inkDensity: 1.2,
    opaque: 0.75,
    spec: 0.8,
    shadow: 0.8,
    lightAngle: 125,
    smokeColor: '#f4efe8',
    smokeDensity: 2.2,
    fire: 1,
    glow: 1,
    wall: '#4a5568',
    tempStyle: 0,
    waxA: '#ff2f6e',
    waxB: '#ffb02e',
    bump: 14,
    vignette: 0.8,
    bgGlow: 0,
  },
  res: { sim: 192, dye: 1024, scale: 1 },
});

export function deepMerge(target, src) {
  for (const k in src) {
    const v = src[k];
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      if (!target[k] || typeof target[k] !== 'object') target[k] = {};
      deepMerge(target[k], v);
    } else target[k] = v;
  }
  return target;
}

export function clone(o) {
  return JSON.parse(JSON.stringify(o));
}

// Replace everything in dst by defaults + overrides (keeps object identity for reactivity).
export function applyParams(dst, overrides) {
  const base = defaultParams();
  if (overrides) deepMerge(base, clone(overrides));
  for (const sec of Object.keys(base)) {
    if (!dst[sec]) dst[sec] = {};
    Object.assign(dst[sec], base[sec]);
  }
}

// Only keep known keys with correct types (for loading untrusted files).
export function sanitizeParams(src) {
  const base = defaultParams();
  const out = {};
  for (const sec of Object.keys(base)) {
    out[sec] = {};
    const s = (src && src[sec]) || {};
    for (const k of Object.keys(base[sec])) {
      const d = base[sec][k];
      const v = s[k];
      if (typeof d === 'number') out[sec][k] = Number.isFinite(v) ? v : d;
      else if (typeof d === 'boolean') out[sec][k] = typeof v === 'boolean' ? v : d;
      else if (typeof d === 'string') out[sec][k] = typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v : d;
    }
  }
  return out;
}

export function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
const s2l = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
export function hexToLinear(hex) {
  const c = hexToRgb(hex);
  return [s2l(c[0]), s2l(c[1]), s2l(c[2])];
}
export function hslToHex(h, s, l) {
  h = ((h % 360) + 360) % 360;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => {
    const k = (n + h / 30) % 12;
    const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(255 * c).toString(16).padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

// Built-in parameter presets ("materials")
export const BUILTIN_PRESETS = [
  { name: 'Water', desc: 'Thin and lively', sim: { viscosity: 0.02, velDiss: 0.1, vorticity: 30, inkDiss: 0.02 } },
  { name: 'Honey', desc: 'Thick and slow', sim: { viscosity: 0.75, velDiss: 0.3, vorticity: 6, inkDiss: 0.01, speed: 0.9 } },
  { name: 'Silk smoke', desc: 'Curly, wispy plumes', sim: { viscosity: 0, velDiss: 0.05, vorticity: 48, smokeDiss: 0.18, buoyancy: 1.6 } },
  { name: 'Zero-G', desc: 'Everything floats and lingers', sim: { gravity: 0, velDiss: 0.02, vorticity: 22, inkDiss: 0, smokeDiss: 0.05, glowDiss: 0.05, open: false } },
  { name: 'Heavy ink', desc: 'Pigment sinks in plumes', sim: { gravity: 1.2, gravityAngle: 270, inkWeight: 1.8, vorticity: 14, viscosity: 0.08 } },
  { name: 'Wind tunnel', desc: 'Open edges, fast flow', sim: { open: true, velDiss: 0.02, vorticity: 22 } },
];
