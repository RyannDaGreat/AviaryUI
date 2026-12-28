/**
 * Player sprites: `registerPenguinSprites(atlas)` registers every pose of the digger penguin (pg_*), an armour overlay per armour item (armor:<key>)
 * and two flap frames per wings item (wings:<key>_0, _1). Contract: SPRITES.md. Nothing is painted until the atlas asks for a key.
 */
import {sidePenguin, frontPenguin, swimPenguin, deadPenguin, runPose, idlePose, airPose, newCanvas} from "./penguin_body.js";
import {drawArmorPiece} from "./penguin_armor.js";
import {drawWings} from "./penguin_wings.js";
import {ITEMS} from "../data/items.js";

const WING_FRAMES = 2;  // flap frames per wings item
const RUN_FRAMES = 6, IDLE_FRAMES = 2, CLIMB_FRAMES = 2, SWIM_FRAMES = 4;  // frame counts the scene cycles through (render/scene.js)

/** Pure function. The pose painters of the player body, keyed by sprite key. Each is () => a new 24 x 30 PixelArt. */
export function bodyPainters() {
  const out = {};
  for (let i = 0; i < IDLE_FRAMES; i++) out[`pg_idle_${i}`] = () => sidePenguin(newCanvas(), idlePose(i));
  for (let i = 0; i < RUN_FRAMES; i++) out[`pg_run_${i}`] = () => sidePenguin(newCanvas(), runPose(i));
  out.pg_jump = () => sidePenguin(newCanvas(), airPose("jump"));
  out.pg_fall = () => sidePenguin(newCanvas(), airPose("fall"));
  for (let i = 0; i < CLIMB_FRAMES; i++) out[`pg_climb_${i}`] = () => frontPenguin(newCanvas(), {leftUp: i === 0, dy: i});
  for (let i = 0; i < SWIM_FRAMES; i++) out[`pg_swim_${i}`] = () => swimPenguin(newCanvas(), i);
  out.pg_dead = () => deadPenguin(newCanvas());
  return out;
}

/** Pure function. Painters for every armour overlay (`armor:<key>`) and every wings flap frame (`wings:<key>_<frame>`) of the item table. */
export function gearPainters() {
  const out = {};
  for (const item of ITEMS) {
    if (item.kind === "armor") out[`armor:${item.key}`] = () => drawArmorPiece(item);
    if (item.kind === "wings") for (let f = 0; f < WING_FRAMES; f++) out[`wings:${item.key}_${f}`] = () => drawWings(item, f);
  }
  return out;
}

/** Command. Register the penguin sprites on a sprite atlas. */
export function registerPenguinSprites(atlas) {
  atlas.registerAll(bodyPainters());
  atlas.registerAll(gearPainters());
}
