/**
 * Right click on an arcade cabinet (called from interact.js `use`): the game of that cabinet opens over the world (ui/Cabinet.svelte listens for the
 * "cabinet" event, App.svelte opens it as a dialog, so the pointer is released, Escape closes it and the game is back after).
 */
import {blocks} from "../blocks.js";
import {cabinetById} from "./cabinets.js";

/** Volume of the click a cabinet answers with. */
const COIN_VOLUME = 0.5;

/**
 * Command. Uses the aimed block when it is a cabinet: tells the page which game to open. Returns true when it was handled.
 *
 * @param {object} g - the game (`g.emit`, `g.sound`)
 * @param {{x: number, y: number, z: number, id: number}} t - aimed block
 */
export function useCabinet(g, t) {
  const cabinet = cabinetById(blocks[t.id].cabinet);
  if (!cabinet) return false;
  g.sound("ui_open", t.x + 0.5, t.y + 0.5, t.z + 0.5, {volume: COIN_VOLUME});
  g.emit("cabinet", cabinet);
  return true;
}
