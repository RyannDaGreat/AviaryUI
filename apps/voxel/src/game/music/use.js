/**
 * Right click on a music box (called from interact.js `use`). A blank box records the theme that is playing where the player stands (the
 * place's theme, never another box's); a recorded box is wiped back to blank.
 */
import {blocks, ID} from "../blocks.js";
import {boxKey} from "./blockdefs.js";
import {THEMES} from "./themes.js";

/**
 * Command. Uses the aimed block when it is a music box. Returns true when it was handled.
 *
 * @param {object} g - the game (`g.music.ambient` is the theme of the place)
 * @param {{x: number, y: number, z: number, id: number}} t - aimed block
 */
export function useMusicBox(g, t) {
  const kind = blocks[t.id].musicBox;
  if (!kind) return false;
  if (kind === "blank") {
    const theme = g.music.ambient.theme;
    if (THEMES[theme].box === false) { g.say(`${THEMES[theme].name} cannot be recorded`); return true; }
    g.world.setBlock(t.x, t.y, t.z, ID[boxKey(theme)]);
    g.say(`Recorded: ${THEMES[theme].name}`);
  } else {
    g.world.setBlock(t.x, t.y, t.z, ID.music_box);
    g.say("The box is blank again");
  }
  g.sound("music_box_note", t.x + 0.5, t.y + 0.5, t.z + 0.5);
  return true;
}
