/**
 * Sprite registration entry point the engine calls. Each group lives in its own file so that art work on one group never touches another:
 * penguin.js (player, armour, wings, effects), itemart.js (item icons), projart.js (projectiles). Contract: SPRITES.md.
 */
import {registerPenguinSprites} from "./penguin.js";
import {registerIconSprites} from "./itemart.js";
import {registerProjectileSprites} from "./projart.js";

/** Command. Register every painter on a sprite atlas. @param {object} atlas the renderer's sprite atlas */
export function registerSprites(atlas) {
  registerPenguinSprites(atlas);
  registerIconSprites(atlas);
  registerProjectileSprites(atlas);
}
