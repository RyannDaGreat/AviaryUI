/**
 * What stands at a story stop: the post that holds a note (a fence post, a cairn, a stump, a jar on a stump, a bench) and the little place
 * where the person at the end of a thread waits (a lighthouse, an easel, a campfire, beehives, a map table, a telescope). Each draws through
 * a scene (vignettes/scene.js), so it works both for the generator and for planning (entities only).
 */
import {ID} from "../blocks.js";
import {bench, firePit, scatter, MEADOW, SHORE_GROUND} from "../vignettes/scenery.js";

/** Pad radius and blend of a note stop and of an end stop. */
const NOTE_PAD = [2, 2], END_PAD = [4, 3];
/** Height of a note above the ground block for each post style (y of the note model's base, in blocks above the pad). */
const NOTE_HEIGHT = {post: 3.6, cairn: 3.1, stump: 2.1, jar: 2.1, bench: 1.6};
/** Heights of a seat surface above the pad: a slab seat, and a full log. */
const SLAB_SEAT = 1.5;

/**
 * Command. Draws a note stop and records its entities.
 *
 * @param {object} s - scene @param {{post: string, title: string, text: string}} note
 * @param {object} payload - what the note entity carries: {thread, index, text, target: {x, z}|null}
 */
export function drawNoteStop(s, note, payload) {
  s.pad(...NOTE_PAD);
  s.clear(-3, -3, 3, 3, 6);
  const post = POSTS[note.post];
  if (!post) throw new Error(`stories: unknown post style "${note.post}"`);
  post(s);
  s.entity("vg_note", 0, NOTE_HEIGHT[note.post], note.post === "bench" ? -0.3 : 0, {act: "read", hit: [0.8, 0.9, 0.8, 0.3], note: {...payload, title: note.title}});
  scatter(s, [-3, -3, 3, 3], MEADOW, 0.1, 50, SHORE_GROUND);
}

/** The posts: each draws the thing the note hangs on. */
const POSTS = {
  post: s => { s.fill(0, 1, 0, 0, 3, 0, ID.fence); s.set(1, 1, 0, ID.rock_small); },
  cairn: s => { s.set(0, 1, 0, ID.stone); s.set(0, 2, 0, ID.mossstone); s.set(0, 3, 0, ID.rubble); },
  stump: s => { s.set(0, 1, 0, ID.oak_log); s.set(0, 2, 0, ID.oak_planks_slab); },
  jar: s => { s.set(0, 1, 0, ID.oak_log); s.entity("vg_jar", 0, 2, 0.4, {}); },
  bench: s => { bench(s, -1, 1, 0); },
};

/**
 * Command. Draws a person at a stop: a model that talks (the dialogue tree `who`).
 *
 * @param {object} s @param {number} u @param {number} y @param {number} v - local spot @param {number} face - local facing
 * @param {{who: string, look: string, pose: string}} end
 */
function person(s, u, y, v, face, end) {
  s.entity("vg_person", u, y, v, {face, look: end.look, pose: end.pose, who: end.who, act: "talk", hit: [0.5, 1.0, 0.5, 0.9]});
}

/** The places where people wait, by style: each draws the set and puts the person in it. */
export const ENDS = {
  log_seat(s, end) {
    s.fill(-1, 1, 1, 1, 1, 1, ID.oak_planks_slab);
    s.set(2, 1, 0, ID.fence); s.set(2, 2, 0, ID.lantern);
    person(s, 0, SLAB_SEAT, 1, 0, end);
    s.entity("vg_jar", 1, 1, 0, {});
    scatter(s, [-4, -4, 4, 4], MEADOW, 0.12, 51);
  },

  lighthouse(s, end) {
    s.fill(-2, 1, -2, 2, 2, 2, ID.stone_brick);
    s.fill(-1, 1, -1, 1, 2, 1, 0); // a small hall
    s.set(0, 1, -2, s.door(0)); s.set(0, 2, -2, s.door(0));
    const bands = [ID.chalk_brick, ID.chalk_brick, ID.red_brick, ID.red_brick, ID.chalk_brick, ID.chalk_brick, ID.red_brick];
    bands.forEach((id, i) => s.fill(-1, 3 + i, -1, 1, 3 + i, 1, id));
    s.fill(-2, 10, -2, 2, 10, 2, ID.polished_slab);
    s.fill(-1, 11, -1, 1, 12, 1, ID.glass); s.fill(0, 11, 0, 0, 12, 0, ID.lumen); // the lamp room, lit all day
    s.fill(-2, 13, -2, 2, 13, 2, ID.shingle_red_slab); s.fill(-1, 13, -1, 1, 13, 1, ID.shingle_red); s.fill(0, 14, 0, 0, 14, 0, ID.shingle_red_slab);
    bench(s, 3, 5, -3);
    s.set(-3, 1, -3, ID.barrel);
    person(s, 4, SLAB_SEAT + 0, -3, 0, {...end, pose: "sit"});
    s.entity("", 0, 6, 0, {act: "inspect", hit: [1.6, 6, 1.6, 6], say: "The lamp room is lit even in daylight. A kettle steams somewhere inside."});
  },

  easel(s, end) {
    s.entity("vg_easel", 0, 1, -1.6, {face: 0});
    person(s, 0, 1, 0, 0, end);
    s.set(2, 1, 1, ID.barrel); s.set(-2, 1, 1, ID.oak_planks_slab);
    s.set(2, 2, 1, ID.flower_poppy);
    scatter(s, [-4, -4, 4, 4], MEADOW, 0.1, 52);
  },

  campfire(s, end) {
    firePit(s, 0, -1);
    s.set(-2, 1, -1, ID.fallen_oak_z); s.set(2, 1, -1, ID.fallen_oak_z); s.set(0, 1, 1, ID.oak_planks_slab);
    person(s, 0, SLAB_SEAT, 1, 0, end);
    s.set(3, 1, 1, ID.lantern);
    scatter(s, [-4, -4, 4, 4], MEADOW, 0.1, 53);
  },

  lakeside(s, end) {
    s.set(0, 1, 0, ID.fallen_oak_x); s.set(1, 1, 0, ID.fallen_oak_x);
    person(s, 0, SLAB_SEAT + 0.1, 0, 0, end);
    s.entity("vg_basket", 2, 1, 0, {act: "inspect", hit: [0.6, 0.5, 0.6, 0.3], say: "A bag with a pair of good grey socks in it, still dry."});
    scatter(s, [-4, -4, 4, 4], [ID.cattail, ID.reed, ID.flower_daisy], 0.1, 54, SHORE_GROUND);
  },

  hives(s, end) {
    for (const [u, v] of [[-3, 1], [3, 1], [0, 3]]) { s.fill(u, 1, v, u, 1, v, ID.fence); s.set(u, 2, v, ID.hive); }
    for (let u = -4; u <= 4; u++) if (Math.abs(u) > 1) s.set(u, 1, -3, ID.fence);
    person(s, 0, 1, 0, 0, end);
    scatter(s, [-5, -4, 5, 5], [ID.flower_lavender, ID.flower_daisy, ID.clover, ID.flower_marigold], 0.4, 55);
  },

  bench(s, end) {
    bench(s, -1, 1, 0);
    person(s, 0, SLAB_SEAT, 0, 0, end);
    s.fill(3, 1, 0, 3, 2, 0, ID.fence); s.set(3, 3, 0, ID.oak_planks); s.set(4, 3, 0, ID.fluff_red);
    s.entity("", 3, 3.2, 0, {act: "inspect", hit: [0.6, 0.6, 0.6, 0.2], say: "A post with a box on it, and a flag the colour of a postman's sleeve."});
    scatter(s, [-4, -4, 4, 4], MEADOW, 0.1, 56);
  },

  map_table(s, end) {
    for (const u of [-1, 1]) s.set(u, 1, 0, ID.fence);
    s.fill(-1, 2, 0, 1, 2, 0, ID.oak_planks_slab);
    s.set(0, 1, 1.0, ID.oak_log);
    person(s, 0, 2, 1, 0, {...end, pose: "sit"});
    s.entity("vg_note", 0, 2.55, 0, {act: "inspect", hit: [1.4, 0.4, 0.6, 0.1], say: "A map in progress. The coast has been argued with and rubbed out twice."});
    scatter(s, [-4, -4, 4, 4], MEADOW, 0.1, 57);
  },

  telescope(s, end) {
    s.fill(-2, 0, -2, 2, 0, 2, ID.polished);
    s.entity("vg_telescope", 0, 1, 0, {face: 0});
    s.entity("", 0, 1, 0, {act: "look", eye: 1.3, hit: [0.8, 0.9, 0.8, 0.9], hint: "Right click to look through it", say: "Everything far away is suddenly near."});
    person(s, 2, 1, 1, 0, end);
    s.set(-2, 1, 2, ID.barrel);
    scatter(s, [-4, -4, 4, 4], MEADOW, 0.08, 58);
  },
};

/**
 * Command. Draws the end stop of a thread.
 *
 * @param {object} s - scene @param {{who: string, look: string, pose: string, style: string}} end
 */
export function drawEndStop(s, end) {
  const style = ENDS[end.style];
  if (!style) throw new Error(`stories: unknown end style "${end.style}"`);
  s.pad(...END_PAD);
  s.clear(-6, -6, 6, 6, 16);
  style(s, end);
}
