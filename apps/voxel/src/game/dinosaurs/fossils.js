/**
 * Fossil digging and the museum (Dinosaur Valley, dinosaurs/site.js): a Fossil Seam is stone full of bones. Dig it with a pick for Fossil Bones, and now and
 * then a Fossil Skull; Fossil Stone of the cave Fossil Gallery gives a bone now and then too (deep/biomes/blocks.js `bonusDrop`). Eight bones and a skull
 * make a Mounted Skeleton at the bench: a display block for a museum. Two bones and four stone bricks make two Duel Pads (dinosaurs/arena.js). The valley has a small museum with three mounted skeletons.
 * blocks.js calls `registerFossilBlocks(def)` and items.js `registerFossilItems` at their very end, so no older id moves (tests/registry_ids.mjs).
 * Every key starts with `fo_` or `fossil_`.
 */
import {lighten, darken} from "../textures/color.js";

/** What a mounted skeleton costs at the bench: bones and skulls. */
export const MOUNT_BONES = 8, MOUNT_SKULLS = 1;
/** What two Duel Pads cost at the bench: bones and stone bricks. */
export const PAD_BONES = 2, PAD_BRICKS = 4;
/** Seam yield: bones per dig (least, most) and the chance of a skull as well. */
export const SEAM_BONES = [1, 2], SKULL_CHANCE = 0.2;

/**
 * Command. Registers the three blocks (seam, mounted skeleton, duel pad), late and without automatic items (the items come from `registerFossilItems`).
 * @param {Function} def - the registry's def(key, name, tiles, options)
 */
export function registerFossilBlocks(def) {
  def("fo_seam", "Fossil Seam", "fo_seam", {late: true, noItem: true, foItem: true, hardness: 1.2, tool: "pick", sound: "stone", color: "#a89c84", cat: "stone",
    drop: "fossil_bone", dropMin: SEAM_BONES[0], dropMax: SEAM_BONES[1], bonusDrop: ["fossil_skull", SKULL_CHANCE], desc: "Stone full of bones. Dig it with a pick."});
  def("fo_mount", "Mounted Skeleton", {top: "fo_mount_top", bottom: "fo_mount_top", side: "fo_mount"}, {late: true, noItem: true, foItem: true, hardness: 1.5, tool: "pick", sound: "bone", color: "#e3dccb", cat: "build",
    desc: "A dinosaur skeleton on a stand, for a museum."});
  def("fo_pad", "Duel Pad", "fo_pad", {late: true, noItem: true, foItem: true, hardness: 1.5, tool: "pick", sound: "stone", color: "#c8a85a", cat: "stone",
    desc: "Two players stand on pads with their Buddies out: a duel starts."});
}

const PAD = [200, 168, 90], STONE = [150, 142, 128], BONE = [232, 224, 204], DARK = [74, 66, 56];
const painters = {
  fo_pad: (t, c, r) => {
    t.each(() => { const v = r(); return v < 0.2 ? darken(PAD, 0.12) : v > 0.85 ? lighten(PAD, 0.1) : PAD; });
    t.rect(0, 0, 16, 1, DARK); t.rect(0, 15, 16, 1, DARK); t.rect(0, 0, 1, 16, DARK); t.rect(15, 0, 1, 16, DARK); // a dark frame
    t.rect(4, 4, 8, 8, darken(PAD, 0.25)); t.rect(5, 5, 6, 6, PAD); t.rect(7, 7, 2, 2, BONE); // a ring round a bone speck
  },
  fo_seam: (t, c, r) => {
    t.each(() => { const v = r(); return v < 0.2 ? darken(STONE, 0.15) : v > 0.82 ? lighten(STONE, 0.1) : STONE; });
    t.rect(2, 4, 12, 1, BONE); for (const x of [3, 6, 9, 12]) t.rect(x, 5, 1, 5, BONE); t.rect(7, 11, 2, 2, BONE); t.set(8, 11, darken(BONE, 0.3)); // a spine and ribs
  },
  fo_mount: (t, c, r) => {
    t.each(() => (r() < 0.2 ? darken(DARK, 0.2) : DARK));
    t.rect(1, 1, 14, 1, BONE); for (const x of [3, 5, 7, 9, 11]) { t.rect(x, 2, 1, 9, BONE); t.set(x, 10, darken(BONE, 0.25)); } t.rect(1, 12, 14, 3, darken(STONE, 0.2)); // the spine, the ribs and the stand
  },
  fo_mount_top: (t, c, r) => {
    t.each(() => { const v = r(); return v < 0.2 ? darken(STONE, 0.15) : STONE; });
    t.rect(2, 2, 12, 12, darken(STONE, 0.1)); t.rect(5, 6, 6, 5, BONE); t.set(6, 8, DARK); t.set(9, 8, DARK); t.rect(7, 10, 2, 1, DARK); // a skull
  },
};
/** Pure function (builds painters). The tile painters of the fossil blocks. @example Object.keys(fossilTileRecipes()) // ["fo_pad", "fo_seam", "fo_mount", "fo_mount_top"] */
export const fossilTileRecipes = () => ({...painters});

/**
 * Command. Registers the fossil items, the two block items and the recipe of the Mounted Skeleton.
 * @param {Function} item - items.js item(key, name, kind, options)
 * @param {Function} R - items.js recipe function R(out, n, ins, station)
 * @param {object[]} blocks - the block registry
 */
export function registerFossilItems(item, R, blocks) {
  for (const b of blocks) if (b.foItem) item(b.key, b.name, "block", {block: b.id, cat: b.cat, desc: b.desc});
  item("fossil_bone", "Fossil Bone", "material", {icon: {kind: "chunk", c1: "#ece4d0", c2: "#a89878"}, desc: "A stone-hard bone from a dig."});
  item("fossil_skull", "Fossil Skull", "material", {icon: {kind: "chunk", c1: "#f0e8d4", c2: "#7a6a52"}, desc: "A rare skull from a dig."});
  R("fo_pad", 2, [["fossil_bone", PAD_BONES], ["stone_brick", PAD_BRICKS]], "bench");
  R("fo_mount", 1, [["fossil_bone", MOUNT_BONES], ["fossil_skull", MOUNT_SKULLS]], "bench");
}
