/**
 * The wizards' small spells. Each works with light: a rainbow arch of coloured glass, the evening brought closer, small glowing mushrooms
 * rising around you, the first hour of the day. A spell is a function (game) -> string (what to say). They change the world only a little:
 * the arch and the mushrooms are ordinary blocks that you can mine, and the time of day is set the way the /time command sets it.
 */
import {ID} from "../blocks.js";
import {CREW_SPELLS} from "../tardis/crewtalk.js";

/** Times of day (0 sunrise, 0.25 noon, 0.5 sunset, 0.75 midnight) the time spells set. */
const EVENING = 0.46, MORNING = 0.03;
/** The arch: bands from outside to inside (red, orange-yellow, green, blue), the outer radius, how far ahead it stands, and the sampling step in radians. */
const ARCH_BANDS = [ID.glass_red, ID.glass_amber, ID.glass_green, ID.glass_blue], ARCH_OUTER = 7, ARCH_AHEAD = 9, ARCH_STEP = 0.12;
/** The mushrooms: how many, how far around you (blocks), and which. */
const GLOW_COUNT = 9, GLOW_MIN = 2, GLOW_MAX = 4, GLOW_KINDS = [ID.lumcap_blue, ID.lumcap_violet, ID.lumcap_pink];

/**
 * Pure function. The cells of an arch standing across a direction: for each band a half circle in the vertical plane that contains the
 * `right` axis, around a centre on the ground.
 *
 * @param {number} cx @param {number} cy @param {number} cz - centre on the ground
 * @param {number[]} right - unit step [dx, dz] along the width of the arch
 * @param {number} outer - radius of the outer band, in blocks (each inner band is one block smaller)
 * @param {number} bands - how many bands
 * @returns {Array<{x: number, y: number, z: number, band: number}>}
 *
 * @example archCells(0, 10, 0, [1, 0], 3, 1).some(c => c.x === 3 && c.y === 10) // true
 * @example archCells(0, 10, 0, [1, 0], 3, 1).every(c => c.y >= 10) // true
 */
export function archCells(cx, cy, cz, right, outer, bands) {
  const out = [], seen = new Set();
  for (let band = 0; band < bands; band++) {
    const r = outer - band;
    for (let a = 0; a <= Math.PI + 1e-9; a += ARCH_STEP) {
      const x = Math.round(cx + right[0] * Math.cos(a) * r), z = Math.round(cz + right[1] * Math.cos(a) * r), y = Math.round(cy + Math.sin(a) * r);
      const key = `${x},${y},${z}`;
      if (!seen.has(key)) { seen.add(key); out.push({x, y, z, band}); }
    }
  }
  return out;
}

/** Command. Sets a block where the cell is air (never inside the ground). */
const setInAir = (g, x, y, z, id) => { if (g.world.getBlock(x, y, z) === 0) g.sim.set(x, y, z, id); };

export const SPELLS = {
  ...CREW_SPELLS, // the Tardis crew's Come with me and Stay here (tardis/crewtalk.js)

  /** Command. A rainbow arch of glass across the way you face, ahead of you on the ground. */
  rainbow(g) {
    const p = g.player, [dx, dz] = [-Math.sin(p.yaw), -Math.cos(p.yaw)], cx = Math.floor(p.body.x + dx * ARCH_AHEAD), cz = Math.floor(p.body.z + dz * ARCH_AHEAD);
    const cy = g.world.topY(cx, cz) + 1;
    for (const c of archCells(cx, cy, cz, [-dz, dx], ARCH_OUTER, ARCH_BANDS.length)) setInAir(g, c.x, c.y, c.z, ARCH_BANDS[c.band]);
    return "A rainbow of glass stands ahead of you, red outside and blue within.";
  },

  /** Command. The evening, brought closer. */
  dusk(g) {
    if (g.net.timeLocked) return "Online, the sky belongs to everyone, so the evening stays where it is.";
    g.timeOfDay = EVENING;
    return "The light goes gold and long.";
  },

  /** Command. Small glowing mushrooms come up around you. */
  glow(g) {
    const b = g.player.body;
    for (let i = 0; i < GLOW_COUNT; i++) {
      const a = (i / GLOW_COUNT) * 2 * Math.PI, r = GLOW_MIN + (i % 3) * (GLOW_MAX - GLOW_MIN) / 2;
      const x = Math.floor(b.x + Math.cos(a) * r), z = Math.floor(b.z + Math.sin(a) * r), y = g.world.topY(x, z) + 1;
      setInAir(g, x, y, z, GLOW_KINDS[i % GLOW_KINDS.length]);
    }
    return "Small lights come up through the ground around you.";
  },

  /** Command. The first hour of a day. */
  dawn(g) {
    if (g.net.timeLocked) return "Online, the sky belongs to everyone, so the morning stays where it is.";
    g.timeOfDay = MORNING;
    return "The floor turns amber, and then the sky does.";
  },
};
