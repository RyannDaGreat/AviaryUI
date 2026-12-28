/**
 * Secrets of the open country: things you only find by looking closely. Each has an entity with a `secret` name; using it counts the secret
 * as found (the Places menu lists the found ones). Palette: leaf green, bark brown, white flowers, one small warm light.
 */
import {ID} from "../blocks.js";
import {groundSite} from "./probe.js";
import {anyCliff, anyFacing} from "./scenes_edge.js";
import {anyShore} from "./scenes_shore.js";
import {scatter, ring, MEADOW} from "./scenery.js";
import {BIOME} from "../biomes.js";

export const CARVED_TREE = {
  key: "carved_tree", name: "Initials carved in a tree", weight: 5, reach: 7, view: [1, -6], pitch: 0.1,
  site: (sv, rnd) => groundSite(sv, rnd, {r: 4, spread: 2}),
  draw(s) {
    s.pad(4, 3);
    s.clear(-7, -7, 7, 7, 16);
    s.tree({u: -1, v: 0, h: 8, trunk: 3, rx: 5.6, ry: 4.4, salt: 30});
    s.clear(-3, -4, 3, -1, 6);
    // a heart cut into the bark, lighter wood showing through
    const heart = ["#.#", "###", ".#."]; // rows from the top
    heart.forEach((row, r) => { for (let c = 0; c < 3; c++) if (row[c] === "#") s.set(1 - c, 5 - r, 0, ID.oak_planks); });
    s.entity("", 0, 4.9, -0.3, {act: "inspect", hit: [1.2, 1.2, 0.8, 0], secret: "Initials carved in a tree",
      say: "R and T, inside a heart. Under it, smaller and newer: still here."});
    scatter(s, [-6, -6, 6, 6], MEADOW, 0.1, 31);
  },
};

export const WATERFALL_ROOM = {
  key: "waterfall_room", name: "Room behind a waterfall", weight: 3, reach: 8, view: [0, -10], pitch: 0.0,
  site: (sv, rnd) => anyCliff(sv, rnd, 3, 3, anyFacing),
  draw(s) {
    s.pad(4, 3, (u, v) => v >= -2);
    s.clear(-4, -3, 4, 5, 12);
    const floor = s.groundAt(0, -4) - s.L; // y of the ground at the cliff foot, relative to the pad
    const base = floor, top = floor + 4;
    s.fill(-2, base, -3, 2, top, 1, ID.stone_brick); // a shell of stone, so the room does not depend on the rock being there
    s.fill(-1, base + 1, -2, 1, base + 3, 0, 0);
    s.fill(-1, base + 1, -3, 1, -1, -3, ID.water_8); // the curtain of water over the door
    s.fill(-1, 0, -3, 1, 0, -1, ID.water_8); // the stream along the top that feeds it
    s.set(0, base + 1, 0, ID.barrel); s.set(-1, base + 1, 0, ID.lantern); s.set(1, base + 1, -2, ID.moss_patch);
    s.entity("vg_note", 0, base + 2.05, 0, {act: "read", secret: "Room behind a waterfall", note: {key: "waterfall_note", title: "On the barrel lid",
      text: "Nobody can hear you in here. That is the whole idea.\nThe water never stops talking, so you do not have to.\nSit as long as you like. I did."}});
    s.entity("", 0, base + 1.2, 0, {act: "take", give: [["lens_fragment", 1]], say: "A glass fragment, wrapped in cloth, left on purpose.", after: "The barrel is empty now, and tidy."});
  },
};

export const FAIRY_DOOR = {
  key: "fairy_door", name: "A very small door in a tree", weight: 4, reach: 6, view: [0, -6], pitch: 0.05,
  site: (sv, rnd) => groundSite(sv, rnd, {r: 3, spread: 2}),
  draw(s) {
    s.pad(3, 3);
    s.clear(-6, -6, 6, 6, 14);
    s.tree({u: -1, v: 0, h: 7, trunk: 3, rx: 5, ry: 4, salt: 32});
    s.clear(-3, -4, 3, -1, 6);
    s.set(0, 1, 0, s.door(0)); s.set(0, 2, 0, ID.glass_amber); // a door half the height of a person
    s.set(0, 0, -1, ID.petals_pink);
    for (const u of [-1, 1]) s.set(u, 1, -1, ID.toadcap);
    s.set(1, 1, -2, ID.mushroom_brown); s.set(-1, 1, -2, ID.flower_bluebell);
    s.entity("", 0, 1.5, -0.3, {act: "inspect", hit: [0.6, 0.8, 0.5, 0], secret: "A very small door in a tree",
      say: "A door as tall as your arm, with a lit window. There is a mat. It says WELCOME, in a way you can only half read."});
  },
};

export const MUSHROOM_RING = {
  key: "mushroom_ring", name: "Ring of mushrooms", weight: 4, reach: 6, view: [0, -7], pitch: 0.2,
  site: (sv, rnd) => groundSite(sv, rnd, {r: 4, spread: 2, biomes: [BIOME.WOODS, BIOME.DELL, BIOME.GLADE, BIOME.WEALD, BIOME.TAIGA]}),
  draw(s) {
    s.pad(4, 3);
    s.clear(-6, -6, 6, 6, 8);
    ring(s, 0, 0, 3, (u, v, i) => s.set(u, 1, v, [ID.toadcap, ID.mushroom_brown, ID.puffball][i % 3]));
    s.fill(-2, 0, -2, 2, 0, 2, ID.turf_lush, id => id !== 0);
    s.set(0, 1, 0, ID.moss_patch);
    s.entity("", 0, 1, 0, {act: "inspect", hit: [2.6, 0.6, 2.6, 0.3], secret: "Ring of mushrooms",
      say: "You step inside. The air is warmer. You step out, and it is not."});
  },
};

export const WHALE_BONES = {
  key: "whale_bones", name: "Bones of something huge", weight: 3, reach: 11, view: [8, -13], pitch: 0.12,
  site: (sv, rnd) => groundSite(sv, rnd, {r: 6, spread: 3}),
  draw(s) {
    s.pad(7, 4);
    s.clear(-6, -10, 6, 10, 10);
    const bone = ID.bone_block;
    s.fill(0, 3, -5, 0, 3, 7, bone); // the spine
    for (let v = -4; v <= 6; v += 2) {
      const reach = 3 - Math.max(0, (v - 2) * 0.5); // ribs get shorter toward the tail
      const w = Math.max(1, Math.round(reach));
      for (const side of [-1, 1]) { s.fill(side, 3, v, side * w, 3, v, bone); s.fill(side * w, 1, v, side * w, 2, v, bone); }
    }
    s.fill(-1, 1, -9, 1, 3, -6, bone); s.set(-1, 3, -9, ID.slate); s.set(1, 3, -9, ID.slate); // the skull, with two dark hollows
    s.fill(0, 3, 8, 0, 3, 9, bone); s.set(0, 4, 10, bone);
    s.entity("", 0, 2, 0, {act: "inspect", hit: [3.4, 1.6, 6, 1.5], secret: "Bones of something huge",
      say: "A long way from any water. Someone has laid flowers inside the ribs, and the flowers are fresh."});
    scatter(s, [-3, -4, 3, 6], [ID.flower_daisy, ID.flower_bluebell, ID.flower_violet], 0.3, 33);
  },
};

export const FLOWER_SMILE = {
  key: "flower_smile", name: "A smile made of flowers", weight: 3, reach: 6, view: [0, -9], pitch: -0.4,
  site: (sv, rnd) => groundSite(sv, rnd, {r: 4, spread: 2}),
  draw(s) {
    s.pad(6, 3);
    s.clear(-6, -6, 6, 6, 6);
    // rows from the FRONT to the back, so the face reads right way up for a visitor in front
    const rows = ["  ooooo  ", " o     o ", "o  ppp  o", "o p   p o", "o       o", "o  y y  o", " o     o ", "  ooooo  "];
    s.fill(-4, 0, -3, 4, 0, 4, ID.turf_lush, id => id !== 0);
    s.layer(1, -4, -3, rows, {o: ID.flower_daisy, y: ID.flower_marigold, p: ID.flower_poppy});
  },
};

export const LONE_LAMP = {
  key: "lone_lamp", name: "A lit lamp deep in the woods", weight: 4, reach: 5, view: [0, -6], pitch: 0.05,
  site: (sv, rnd) => groundSite(sv, rnd, {r: 2, spread: 2, biomes: [BIOME.WOODS, BIOME.TAIGA, BIOME.NEEDLE, BIOME.WEALD]}),
  draw(s) {
    s.pad(2, 3);
    s.clear(-2, -2, 2, 2, 8);
    s.fill(0, 1, 0, 0, 3, 0, ID.fence);
    s.set(0, 4, 0, ID.lantern);
    s.set(1, 0, 0, ID.gravel); s.set(-1, 0, 0, ID.gravel); s.set(0, 0, 1, ID.gravel); s.set(0, 0, -1, ID.gravel);
    s.entity("", 0, 3, 0, {act: "inspect", hit: [0.7, 2, 0.7, 2], secret: "A lit lamp deep in the woods",
      say: "It is lit. It has been lit since before you were here. You find that you are not afraid."});
  },
};

export const BOTTLE_ON_SAND = {
  key: "bottle_on_sand", name: "Message in a bottle", weight: 4, reach: 4, view: [0, -5], pitch: 0.3,
  site: (sv, rnd) => anyShore(sv, rnd, 2, 1),
  draw(s) {
    s.pad(2, 2);
    s.entity("vg_bottle", 0, 1, 0, {act: "read", hit: [0.5, 0.4, 0.5, 0.2], secret: "Message in a bottle", note: {key: "bottle_note", title: "Rolled up in a bottle",
      text: "To the person who finds this,\nI threw it from a boat at the end of the summer. It is a long way to anywhere from here.\nI hope the tide was kind to it.\nIf you write back, leave it in the sand where the water cannot reach, and I will know."}});
    s.set(1, 1, 0, ID.beach_shells); s.set(-1, 1, 1, ID.driftwood);
  },
};

export const NATURE_SECRETS = [CARVED_TREE, WATERFALL_ROOM, FAIRY_DOOR, MUSHROOM_RING, WHALE_BONES, FLOWER_SMILE, LONE_LAMP, BOTTLE_ON_SAND];
