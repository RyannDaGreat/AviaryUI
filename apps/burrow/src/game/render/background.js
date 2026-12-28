/** Sky and horizon colours by hour and biome. Pure data and helpers; the sky shader reads the result. */
import {lerp, smoothstep} from "../rng.js";

const SKY_KEYS = [  // [hour, top rgb, bottom rgb]
  [0, [0.02, 0.03, 0.1], [0.07, 0.09, 0.22]],
  [4.5, [0.04, 0.05, 0.14], [0.1, 0.12, 0.28]],
  [5.8, [0.33, 0.33, 0.62], [1.0, 0.62, 0.42]],
  [7.5, [0.32, 0.58, 0.95], [0.72, 0.86, 1.0]],
  [12, [0.24, 0.54, 0.95], [0.66, 0.86, 1.0]],
  [16.5, [0.3, 0.55, 0.92], [0.72, 0.84, 1.0]],
  [18.5, [0.36, 0.34, 0.6], [1.0, 0.55, 0.34]],
  [20, [0.04, 0.05, 0.14], [0.12, 0.12, 0.28]],
  [24, [0.02, 0.03, 0.1], [0.07, 0.09, 0.22]],
];

/**
 * Pure function. Sky gradient colours at a game hour.
 *
 * @param {number} hour 0..24
 * @returns {{top: number[], bottom: number[], night: number}} rgb 0..1 each; night 0 (day) .. 1 (deep night)
 *
 * @example skyGradient(12).night // 0
 */
export function skyGradient(hour) {
  const h = ((hour % 24) + 24) % 24;
  for (let i = 0; i < SKY_KEYS.length - 1; i++) {
    const [h0, t0, b0] = SKY_KEYS[i], [h1, t1, b1] = SKY_KEYS[i + 1];
    if (h >= h0 && h <= h1) {
      const t = smoothstep(h0, h1, h);
      const night = 1 - smoothstep(4.5, 7, h) + smoothstep(17.5, 20, h);
      return {top: t0.map((v, k) => lerp(v, t1[k], t)), bottom: b0.map((v, k) => lerp(v, b1[k], t)), night: Math.min(1, Math.max(0, night))};
    }
  }
  return {top: [0.3, 0.55, 0.9], bottom: [0.7, 0.85, 1], night: 0};
}

/** Hill colours (near, far), hill roughness and underground colour per biome key. */
export const BIOME_BG = {
  meadow: {hillA: [0.27, 0.56, 0.27], hillB: [0.38, 0.62, 0.48], rough: 0.1, under: [0.035, 0.03, 0.04]},
  shore: {hillA: [0.82, 0.76, 0.54], hillB: [0.52, 0.72, 0.82], rough: 0.04, under: [0.035, 0.03, 0.04]},
  dunes: {hillA: [0.86, 0.7, 0.4], hillB: [0.92, 0.8, 0.58], rough: 0.0, under: [0.05, 0.04, 0.03]},
  frost: {hillA: [0.84, 0.92, 0.98], hillB: [0.62, 0.76, 0.9], rough: 0.85, under: [0.03, 0.05, 0.08]},
  bog: {hillA: [0.3, 0.38, 0.2], hillB: [0.42, 0.5, 0.36], rough: 0.25, under: [0.04, 0.045, 0.03]},
  sky: {hillA: [0.8, 0.86, 0.96], hillB: [0.7, 0.8, 0.95], rough: 0.0, under: [0.03, 0.04, 0.08]},
  dirt: {hillA: [0.27, 0.56, 0.27], hillB: [0.38, 0.62, 0.48], rough: 0.1, under: [0.045, 0.032, 0.025]},
  caverns: {hillA: [0.2, 0.2, 0.24], hillB: [0.2, 0.2, 0.24], rough: 0.1, under: [0.03, 0.03, 0.045]},
  glowcap: {hillA: [0.2, 0.2, 0.24], hillB: [0.2, 0.2, 0.24], rough: 0.1, under: [0.035, 0.03, 0.09]},
  frost_caverns: {hillA: [0.2, 0.2, 0.24], hillB: [0.2, 0.2, 0.24], rough: 0.1, under: [0.03, 0.06, 0.1]},
  sand_caverns: {hillA: [0.2, 0.2, 0.24], hillB: [0.2, 0.2, 0.24], rough: 0.1, under: [0.07, 0.05, 0.03]},
  amberhive: {hillA: [0.2, 0.2, 0.24], hillB: [0.2, 0.2, 0.24], rough: 0.1, under: [0.1, 0.06, 0.02]},
  glimmerdeep: {hillA: [0.2, 0.2, 0.24], hillB: [0.2, 0.2, 0.24], rough: 0.1, under: [0.025, 0.025, 0.05]},
  cinderdeep: {hillA: [0.2, 0.2, 0.24], hillB: [0.2, 0.2, 0.24], rough: 0.1, under: [0.12, 0.03, 0.015]},
  vault: {hillA: [0.2, 0.2, 0.24], hillB: [0.2, 0.2, 0.24], rough: 0.1, under: [0.02, 0.03, 0.06]},
};

/** Smoothly chases the target background parameters (biome changes fade instead of jumping). */
export class BackgroundState {
  constructor() {
    this.hillA = [...BIOME_BG.meadow.hillA];
    this.hillB = [...BIOME_BG.meadow.hillB];
    this.under = [...BIOME_BG.meadow.under];
    this.rough = BIOME_BG.meadow.rough;
  }

  /** Command. Move the current values toward a biome's by `k` (0..1) of the remaining distance. */
  approach(biome, k) {
    const t = BIOME_BG[biome] ?? BIOME_BG.meadow;
    for (const key of ["hillA", "hillB", "under"]) this[key] = this[key].map((v, i) => lerp(v, t[key][i], k));
    this.rough = lerp(this.rough, t.rough, k);
  }
}
