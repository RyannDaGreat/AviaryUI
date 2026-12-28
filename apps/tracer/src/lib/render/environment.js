/**
 * Procedural HDR environments. Each preset is a radiance function of direction, baked into a float equirect texture
 * that the path tracer importance-samples (so a small, very bright sun or softbox converges fast).
 *
 * Equirect layout (three.js convention): u = atan2(z, x) / 2π + 0.5, v = asin(y) / π + 0.5; row 0 is straight down.
 * Radiance is linear, in arbitrary units where a sunlit white diffuse surface comes out near 1.
 */
import * as THREE from "three";

export const ENV_WIDTH = 1024;  // 0.35° per texel: the 0.5° to 3° suns and the softbox edges stay sharp
export const ENV_HEIGHT = ENV_WIDTH / 2;
const DEG = Math.PI / 180;

/**
 * Pure function. Smooth 0 -> 1 ramp between edge0 and edge1.
 *
 * Examples:
 *   >>> // smoothstep(0, 1, 0.5) -> 0.5
 */
function smoothstep(edge0, edge1, x) {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Pure function. Unit direction from azimuth and elevation in radians (azimuth 0 = +X, 90° = +Z).
 *
 * Examples:
 *   >>> // direction(0, Math.PI / 2) -> [0, 1, 0]
 */
export function direction(azimuth, elevation) {
  return [Math.cos(azimuth) * Math.cos(elevation), Math.sin(elevation), Math.sin(azimuth) * Math.cos(elevation)];
}

/**
 * Pure function. Colour of sunlight after the air mass at a given elevation: white at noon, orange then red at the horizon.
 *
 * Args:
 *   elevation (number): radians above the horizon
 *
 * Returns:
 *   [r, g, b] transmittance, 0..1
 *
 * Examples:
 *   >>> // sunTransmittance(Math.PI / 2) -> about [0.92, 0.85, 0.7]
 */
export function sunTransmittance(elevation) {
  const degrees = Math.max(elevation / DEG, -3);
  const airMass = 1 / (Math.sin(Math.max(elevation, -0.05)) + 0.50572 * Math.pow(degrees + 6.07995, -1.6364));  // Kasten and Young 1989
  const extinction = [0.08, 0.16, 0.36];  // Rayleigh-like: blue scatters out first
  return extinction.map(beta => Math.exp(-beta * airMass));
}

/** Radiance functions, one per preset: (dir [x,y,z], ctx) -> [r,g,b]. ctx holds the sun and parameters. */
const PRESETS = {
  /** Clear sky with a sun whose colour and the sky's follow its elevation. */
  sky(dir, ctx) {
    const [x, y, z] = dir, elevation = ctx.sunElevation;
    const cosSun = x * ctx.sun[0] + y * ctx.sun[1] + z * ctx.sun[2];
    const day = smoothstep(-0.12, 0.35, Math.sin(elevation));  // 0 at dusk, 1 by mid morning
    const zenith = [0.06 + 0.18 * day, 0.10 + 0.32 * day, 0.22 + 0.62 * day];
    const horizonTint = ctx.sunColor.map((channel, i) => channel * [1.25, 0.95, 0.75][i]);
    const horizon = [0.35 + 0.55 * day, 0.38 + 0.5 * day, 0.42 + 0.48 * day].map((channel, i) => channel * (0.35 + 0.65 * horizonTint[i]) * (0.25 + 0.75 * smoothstep(-0.2, 0.25, Math.sin(elevation))));
    if (y < 0) {  // ground: lit by sun and sky, fades into the horizon haze
      const ground = ctx.groundColor.map((albedo, i) => albedo * (ctx.sunColor[i] * Math.max(Math.sin(elevation), 0) * 1.2 + zenith[i] * 0.6));
      const blend = smoothstep(0, -0.08, y);
      return ground.map((channel, i) => channel * blend + horizon[i] * (1 - blend));
    }
    const altitude = Math.pow(1 - y, 4);  // 1 at the horizon, 0 at the zenith
    const mie = Math.pow(Math.max(cosSun, 0), 24) * 1.6 + Math.pow(Math.max(cosSun, 0), 4) * 0.3;  // glow around the sun
    const out = zenith.map((channel, i) => (channel * (1 - altitude) + horizon[i] * altitude + mie * ctx.sunColor[i] * (0.4 + altitude)) * ctx.skyIntensity);
    return addSun(out, cosSun, ctx);
  },

  /** Photo studio: dark paper-sweep backdrop, a big key softbox, a fill, two strip rims and an overhead light. */
  studio(dir, ctx) {
    const [x, y, z] = dir;
    const azimuth = Math.atan2(z, x), elevation = Math.asin(Math.max(-1, Math.min(1, y)));
    const base = 0.018 + 0.03 * smoothstep(-0.3, 0.6, y);
    let out = [base, base, base * 1.04];
    for (const box of STUDIO_BOXES) {
      const da = angleDifference(azimuth, box.azimuth * DEG), de = elevation - box.elevation * DEG;
      const inside = smoothstep(box.width * DEG / 2, box.width * DEG / 2 - box.soft * DEG, Math.abs(da)) * smoothstep(box.height * DEG / 2, box.height * DEG / 2 - box.soft * DEG, Math.abs(de));
      out = out.map((channel, i) => channel + inside * box.power * box.color[i]);
    }
    if (y < 0) out = out.map(channel => channel * 0.6 + 0.012);  // the floor bounce is darker than the backdrop
    return out;
  },

  /** Overcast sky: soft, bright at the zenith (CIE overcast falls to a third at the horizon), grey-green ground. */
  overcast(dir, ctx) {
    const y = dir[1];
    if (y < 0) { const blend = smoothstep(0, -0.1, y); return [0.22, 0.23, 0.2].map((ground, i) => ground * blend + [0.42, 0.44, 0.46][i] * (1 - blend)); }
    const luminance = (1 + 2 * y) / 3;
    return [0.95, 0.98, 1.04].map(channel => channel * luminance * 1.25 * ctx.skyIntensity);
  },

  /** Night: deep blue sky, a moon, warm city glow on the horizon and faint stars. */
  night(dir, ctx) {
    const [x, y, z] = dir;
    const cosMoon = x * ctx.sun[0] + y * ctx.sun[1] + z * ctx.sun[2];
    const glow = Math.exp(-Math.abs(y) * 14);
    let out = [0.004 + 0.06 * glow, 0.006 + 0.035 * glow, 0.018 + 0.02 * glow];
    if (y > 0) {
      const star = hash3(Math.floor(x * 700), Math.floor(y * 700), Math.floor(z * 700));
      if (star > 0.9985) out = out.map(channel => channel + (star - 0.9985) * 900 * y);
    } else out = out.map(channel => channel * smoothstep(-0.15, 0, y) + 0.003);
    return addSun(out, cosMoon, {...ctx, sunColor: [0.75, 0.82, 1.0], sunRadiance: ctx.sunRadiance * 0.012});
  },

  /** Neon dusk: violet-to-amber gradient with two coloured panel lights (a teal sign and a warm one) for product shots. */
  neon(dir, ctx) {
    const [x, y, z] = dir;
    const azimuth = Math.atan2(z, x), elevation = Math.asin(Math.max(-1, Math.min(1, y)));
    const t = smoothstep(-0.2, 0.8, y);
    let out = [0.09 * (1 - t) + 0.02 * t, 0.035 * (1 - t) + 0.015 * t, 0.06 * (1 - t) + 0.07 * t];
    for (const panel of NEON_PANELS) {
      const da = angleDifference(azimuth, panel.azimuth * DEG), de = elevation - panel.elevation * DEG;
      const inside = smoothstep(panel.width * DEG / 2, panel.width * DEG / 2 - 1.5 * DEG, Math.abs(da)) * smoothstep(panel.height * DEG / 2, panel.height * DEG / 2 - 1.5 * DEG, Math.abs(de));
      out = out.map((channel, i) => channel + inside * panel.power * panel.color[i]);
    }
    return out;
  },
};

const STUDIO_BOXES = [  // azimuth, elevation, width, height and edge softness in degrees; power in radiance
  {azimuth: -50, elevation: 28, width: 46, height: 34, soft: 6, power: 7, color: [1, 0.97, 0.92]},   // key
  {azimuth: 70, elevation: 12, width: 30, height: 26, soft: 10, power: 1.6, color: [0.92, 0.96, 1]},  // fill
  {azimuth: 160, elevation: 20, width: 7, height: 60, soft: 2, power: 9, color: [1, 1, 1]},          // rim strip left
  {azimuth: -150, elevation: 20, width: 7, height: 60, soft: 2, power: 7, color: [1, 1, 1]},         // rim strip right
  {azimuth: 0, elevation: 82, width: 60, height: 14, soft: 6, power: 3, color: [1, 1, 1]},           // overhead
];

const NEON_PANELS = [
  {azimuth: -60, elevation: 15, width: 10, height: 40, power: 6, color: [0.15, 0.95, 0.85]},
  {azimuth: 50, elevation: 10, width: 36, height: 8, power: 5, color: [1, 0.45, 0.12]},
  {azimuth: 170, elevation: 35, width: 30, height: 30, power: 1.2, color: [0.6, 0.4, 1]},
];

export const ENVIRONMENT_PRESETS = [
  {value: "sky", label: "Clear sky"},
  {value: "studio", label: "Studio"},
  {value: "overcast", label: "Overcast"},
  {value: "night", label: "Night"},
  {value: "neon", label: "Neon dusk"},
];

/**
 * Pure function. Signed smallest difference between two angles, in (-π, π].
 *
 * Examples:
 *   >>> // angleDifference(0.1, 2 * Math.PI) -> 0.1
 */
function angleDifference(a, b) {
  return Math.atan2(Math.sin(a - b), Math.cos(a - b));
}

/**
 * Pure function. A hash of three integers to [0, 1).
 *
 * Examples:
 *   >>> // hash3(1, 2, 3) -> 0.53... (the same every time)
 */
function hash3(a, b, c) {
  const s = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Pure function. Adds a sun disk with a soft limb to a radiance.
 *
 * Examples:
 *   >>> // addSun([0, 0, 0], 1, ctx) -> ctx.sunColor * ctx.sunRadiance
 */
function addSun(radiance, cosSun, ctx) {
  if (cosSun < ctx.sunCosOuter) return radiance;
  const limb = smoothstep(ctx.sunCosOuter, ctx.sunCosInner, cosSun);
  return radiance.map((channel, i) => channel + limb * ctx.sunRadiance * ctx.sunColor[i]);
}

/**
 * Pure function. The context a preset's radiance function reads, from the document's world settings.
 *
 * Args:
 *   world (object): document world {preset, sunElevation, sunAzimuth, sunSize}
 *
 * Returns:
 *   object
 *
 * Examples:
 *   >>> // environmentContext({sunElevation: 90, sunAzimuth: 0, sunSize: 1}).sun -> [0, 1, 0]
 */
export function environmentContext(world) {
  const elevation = world.sunElevation * DEG, radius = world.sunSize * DEG / 2;
  const solidAngle = 2 * Math.PI * (1 - Math.cos(radius));
  const sunIrradiance = 3.2;  // a sunlit white surface reads about 1 at exposure 1 after the sky's share
  return {
    sun: direction(world.sunAzimuth * DEG, elevation), sunElevation: elevation,
    sunColor: sunTransmittance(elevation).map(channel => channel * smoothstep(-0.06, 0.02, Math.sin(elevation))),
    sunRadiance: sunIrradiance / solidAngle, sunCosOuter: Math.cos(radius * 1.15), sunCosInner: Math.cos(radius * 0.85),
    skyIntensity: 1, groundColor: [0.3, 0.27, 0.23],
  };
}

/**
 * Pure function. Bakes a world into equirect float RGBA data.
 *
 * Args:
 *   world (object): document world settings
 *   width (number): texels across; height is half
 *
 * Returns:
 *   Float32Array: (H, W, 4) linear RGBA, row 0 = straight down
 *
 * Examples:
 *   >>> // bakeEnvironment({preset: "studio", ...}, 64).length -> 64 * 32 * 4
 */
export function bakeEnvironment(world, width = ENV_WIDTH) {
  const height = width / 2, radiance = PRESETS[world.preset];
  if (!radiance) throw new Error(`Unknown environment preset "${world.preset}"`);
  const ctx = environmentContext(world), data = new Float32Array(width * height * 4);
  for (let row = 0; row < height; row++) {
    const elevation = ((row + 0.5) / height - 0.5) * Math.PI;
    for (let column = 0; column < width; column++) {
      const azimuth = ((column + 0.5) / width - 0.5) * 2 * Math.PI;
      const [r, g, b] = radiance(direction(azimuth, elevation), ctx), i = (row * width + column) * 4;
      data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 1;
    }
  }
  return data;
}

/**
 * Near-pure function (allocates a GPU texture object). The baked world as an equirect DataTexture for scene.environment.
 *
 * Args:
 *   world (object): document world settings
 *
 * Returns:
 *   THREE.DataTexture
 *
 * Examples:
 *   >>> // environmentTexture(doc.world).mapping === THREE.EquirectangularReflectionMapping -> true
 */
export function environmentTexture(world) {
  const texture = new THREE.DataTexture(bakeEnvironment(world), ENV_WIDTH, ENV_HEIGHT, THREE.RGBAFormat, THREE.FloatType);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.wrapS = THREE.RepeatWrapping;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Pure function. The part of the world settings that changes the baked texture (intensity, rotation and background do not).
 *
 * Examples:
 *   >>> // environmentKey({preset: "sky", sunElevation: 30, sunAzimuth: 0, sunSize: 1, intensity: 2}) -> '["sky",30,0,1]'
 */
export function environmentKey(world) {
  return JSON.stringify([world.preset, world.sunElevation, world.sunAzimuth, world.sunSize]);
}
