/**
 * Ambient motes of the glowing places: spores drift up from the mushroom caps, gills and grass of the Moonspore Fen, glints from crystals,
 * and a faint cyan dust from the Halcyon Lattice's light strips. Decoration only: a few random probes per second around the player.
 */
import {blocks} from "../blocks.js";
import {PRISM_COLOURS} from "../enemies/looks.js";
import {mix, hex} from "../textures/color.js";
import {hueOfKey} from "./xtalmodels.js";

/** Random probes per second, the half width of the probe cube (blocks), and the share of hits that actually spawn a mote. */
const PROBES_PER_SECOND = 90, PROBE_REACH = 12, SPAWN_SHARE = 0.6;
/** Mote size (blocks), lifetime range (seconds) and the lift (a negative gravity, blocks per second squared) that makes it drift up. */
const MOTE = {size: 0.06, life: [3, 6], lift: -0.12, sway: 0.25, rise: 0.25};
/** Mote colours by block key: [r, g, b] in 0..1. Crystals use their hue, softened toward white. */
const SPORE_COLOURS = {lumcap_blue: [0.45, 0.65, 1], lumcap_violet: [0.75, 0.45, 1], lumcap_pink: [1, 0.5, 0.85], lumgill: [0.55, 0.95, 1], sporegrass: [0.55, 0.6, 1], lumbell: [0.6, 0.9, 1], hull_lit: [0.55, 0.9, 1]};

/** Pure function. The mote colour of a block key, or null for a block that sheds nothing. @example moteColour("lumgill") // [0.55, 0.95, 1] @example moteColour("stone") // null */
export function moteColour(key) {
  if (SPORE_COLOURS[key]) return SPORE_COLOURS[key];
  const hue = hueOfKey(key);
  return hue && PRISM_COLOURS[hue] ? mix(hex(PRISM_COLOURS[hue]), [255, 255, 255], 0.35).map(v => v / 255) : null;
}

/** Command-style class: owns the probe clock and spawns particles into the game's particle pool. */
export class Ambient {
  /** Command. Builds the colour table by block id (the registry is complete by now). @param {object} game */
  constructor(game) {
    this.game = game;
    this.byId = blocks.map(b => b && moteColour(b.key));
    this.carry = 0;
  }

  /** Command. Probes random cells around the player and lets motes rise from emitters that have air above. @param {number} dt */
  update(dt) {
    const {world, particles, player} = this.game, b = player.body;
    if (!world) return;
    this.carry += dt * PROBES_PER_SECOND;
    for (; this.carry >= 1; this.carry--) {
      const x = Math.floor(b.x + (Math.random() * 2 - 1) * PROBE_REACH), y = Math.floor(b.y + (Math.random() * 2 - 1) * PROBE_REACH), z = Math.floor(b.z + (Math.random() * 2 - 1) * PROBE_REACH);
      const id = world.getBlock(x, y, z), rgb = id > 0 ? this.byId[id] : null;
      if (!rgb || Math.random() > SPAWN_SHARE || world.getBlock(x, y + 1, z) !== 0) continue;
      const life = MOTE.life[0] + Math.random() * (MOTE.life[1] - MOTE.life[0]);
      particles.add([x + Math.random(), y + 1.05, z + Math.random()], [(Math.random() - 0.5) * MOTE.sway, MOTE.rise, (Math.random() - 0.5) * MOTE.sway], rgb, MOTE.size, life, MOTE.lift);
    }
  }
}
