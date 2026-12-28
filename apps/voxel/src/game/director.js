/**
 * Sound director: picks the ambience layers from where the player is (depth, time, water, lava) by sampling the blocks around them
 * a couple of times a second. The music is chosen elsewhere (music/index.js), not here.
 */
import {blocks} from "./blocks.js";
import {skyState} from "./render.js";
import {landY, isUnderground} from "./alive/height.js";
import {windExposure, windLevel, smoothToward, WIND_TAU} from "./sound/windlevel.js";

/** Seconds between decisions. */
const PERIOD = 1.2;
/** Sample box around the player (half sizes) and step in blocks; coarse on purpose. */
const SAMPLE = {rx: 7, ry: 4, rz: 7, step: 2};
/** Block counts (in the sample) at which water or lava ambience is full. */
const WATER_FULL = 30, LAVA_FULL = 6;

/** Block ids by group, computed once. */
const GROUPS = (() => {
  const g = {water: new Set(), lava: new Set()};
  for (const b of blocks) {
    if (b.liquid === "water") g.water.add(b.id);
    if (b.liquid === "lava") g.lava.add(b.id);
  }
  return g;
})();

export class Director {
  /** @param {import("./game.js").Game} game */
  constructor(game) { this.g = game; this.t = 0; this.last = null; this.exposure = null; }

  /** Query. Counts blocks of each group in a coarse box around the player. */
  sample() {
    const g = this.g, b = g.player.body, px = Math.floor(b.x), py = Math.floor(b.y + 1), pz = Math.floor(b.z);
    const n = {water: 0, lava: 0};
    for (let y = py - SAMPLE.ry; y <= py + SAMPLE.ry; y += SAMPLE.step) for (let z = pz - SAMPLE.rz; z <= pz + SAMPLE.rz; z += SAMPLE.step) for (let x = px - SAMPLE.rx; x <= px + SAMPLE.rx; x += SAMPLE.step) {
      const id = g.world.getBlock(x, y, z);
      if (id <= 0) continue;
      for (const k of Object.keys(n)) if (GROUPS[k].has(id)) n[k]++;
    }
    return n;
  }

  /** Command. Updates the ambience. */
  update(dt) {
    this.t += dt;
    if (this.t < PERIOD) return;
    this.t = 0;
    const g = this.g, p = g.player, b = p.body;
    const light = g.world.getLight(Math.floor(b.x), Math.floor(b.y + 1), Math.floor(b.z));
    const underground = isUnderground(light.sky, b.y + 1, landY(g.world, b.x, b.z)); // heights from the place, not the old 128-tall world (alive/height.js)
    const sky = skyState(g.timeOfDay), night = sky.night > 0.5;
    const n = this.sample();
    const wind = g.weather?.wind?.strength ?? 0; // 0..1 (weather/index.js; 0.12 in calm weather, 0 in a world without air)
    this.exposure = this.exposure === null ? windExposure(wind, b.y) : smoothToward(this.exposure, windExposure(wind, b.y), PERIOD, WIND_TAU); // gusts swell, they do not jump
    g.audio.setAmbience(g.soundscape.refine({ // the soundscape shapes the levels by place (sound/index.js)
      wind: underground ? 0 : windLevel(this.exposure), // the level under open sky; the soundscape shelters it by roof and leaves (sound/windlevel.js)
      water: Math.min(1, n.water / WATER_FULL) * 0.9 + (p.inWater ? 0.4 : 0),
      lava: Math.min(1, n.lava / LAVA_FULL),
      cave: underground ? 0.7 : 0,
      night: !underground && night ? 0.6 : 0,
      rain: 0,
    }));
  }
}
