/**
 * Workshop: the sounds of the crafting stations and the anvil. Recordings of a workshop (a saw, a grinder, a ratchet, hammers on wood and metal, a few
 * bubbles) put through the shared chain of agents/plans/sound_palette.md, the layers of the "workshop" group (`samples/layers.js`). Until the group is
 * decoded, the older sound of the same name plays (the generic `craft` for the stations).
 *
 *   craft_saw       the stone saw
 *   craft_grind     the whetstone wheel
 *   craft_tinker    the tinker table
 *   craft_fletch    the fletching bench
 *   craft_cauldron  the cauldron
 *   anvil_mend      the anvil mending a tool
 */
import {playLayer} from "./samples.js";
import {layerReady} from "./guns.js";

/** Name -> the sound to play until the recordings are decoded. */
const WORKSHOP = {craft_saw: "craft", craft_grind: "craft", craft_tinker: "craft", craft_fletch: "craft", craft_cauldron: "craft", anvil_mend: "anvil_mend"};

/**
 * Command. Registers the workshop sounds. Each falls back to the sound of its name registered before, or to the one named in WORKSHOP.
 *
 * @param {Function} sfx - `sfx(name, run, wet, trim, extra)`
 * @param {object} table - audio.js SFX table (the earlier sounds)
 */
export function registerWorkshopSfx(sfx, table) {
  for (const [name, fallbackName] of Object.entries(WORKSHOP)) {
    const old = (table[name] ?? table[fallbackName]).run;
    sfx(name, v => { if (layerReady(v, name)) playLayer(v, name); else old(v); }, 0.1);
  }
}
