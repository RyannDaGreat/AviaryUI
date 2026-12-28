/**
 * Blocks of the starship Hesper (PALETTE DISCIPLINE: placed only on the ship and at its beam station). One block: the beam pad, a floor
 * tile that sends whoever stands on it between the ship and the station (ship/runtime.js reads it). It reuses existing tiles: the glowing
 * core face on top and the graphite hull on the sides, so it sits in the ship palette (kind.js).
 */

/** Light of a beam pad: a soft glow on the floor, under the strip lights (13) so the pads do not outshine the room. */
const PAD_LIGHT = 10;
/** Hardness of the pad: like the hull plates around it (biomes2/depthsdefs.js hull blocks). */
const PAD_HARDNESS = 3;

/**
 * Command. Registers the blocks of the ship. Called once from vast/blocks.js; ids are appended, older ids never move.
 *
 * @param {Function} def - the block registry's def(key, name, tiles, options)
 */
export function registerShipBlocks(def) {
  def("ship_beam_pad", "Beam Pad", {top: "core_glow", bottom: "hull_dark", side: "hull_dark"},
    {hardness: PAD_HARDNESS, sound: "metal", cat: "light", light: PAD_LIGHT, late: true, color: "#78e0ff", desc: "Stand on it to be sent between a ship and the ground."});
}
