/**
 * The Hollin house: seven rooms stacked round one ladder core, each room the story of one member of a family, in its own colours, offset
 * from the room below so the tower leans out over the sea. Every room has a letter on a desk and a keepsake that changes the hour of the
 * world; three loose bookshelves hide a way down to a cellar, a chest and a last letter. At night the house creaks (haunt.js).
 * The names, rooms and words are invented for this game.
 */
import {ID} from "../blocks.js";
import {SEA} from "../constants.js";
import {makeFrame, ladderId} from "../structures/kit.js";
import {yawToward, drawSignPost, drawGroves, noteKey} from "./common.js";
import {toWorld} from "./sites.js";
import {rotForBack} from "./lmbuild.js";
import {LAWN_Y} from "./house.js";
import {PLANNERS, VIEWS} from "./plan.js";

/** Height of one floor, number of floors, and the half width of the ladder core (outer 5 x 5, inside 3 x 3). */
const FLOOR_H = 6, FLOORS = 7, CORE_HW = 2;
/** The house centre on the lawn (local u), where the garden path and sign stand in front of it. */
export const HOUSE_U = 6;
/** Notes shown as toasts are read slowly: keep each text under this many characters. */
const MAX_TEXT = 170;

/**
 * The rooms, bottom to top. hu/hv: half size across and deep, ou/ov: offset from the core. `time` is the hour (0..1 of the day, 0.25 noon,
 * 0.5 sunset, 0.75 midnight) that the keepsake of the room moves the world to.
 */
const ROOMS = [
  {key: "hall", name: "The Hall", hu: 8, hv: 7, ou: 0, ov: 0, wall: "pine_planks", floor: "oak_planks", carpet: "fluff_red", pane: "window_lit",
    note: {title: "Gran Maren's table", text: "The house grew a room for every one of us. Seven rooms, seven stories. Mind the ladder, and do not take the shelves for granted."},
    relic: {text: "The old clock in the hall strikes once. When you look out, the day has gone red and low.", time: 0.47}},
  {key: "tide", name: "Orla's Tide Room", hu: 7, hv: 6, ou: 2, ov: -1, wall: "plaster_teal", floor: "bog_planks", carpet: "fluff_blue", pane: "window_lit",
    note: {title: "Orla's tide table", text: "Orla kept the tide tables for sixty winters. She said the sea only tells the truth when it leaves."},
    relic: {text: "You hold the shell to your ear. The tide goes out, and the light goes with it.", time: 0.5}},
  {key: "shop", name: "Bram's Workshop", hu: 8, hv: 6, ou: -2, ov: 2, wall: "plaster_gray", floor: "polished", carpet: "fluff_gray", pane: "window_lit",
    note: {title: "Bram's bench", text: "Bram built a clockwork bird that sang once a day. It sang at noon, and it was never wrong."},
    relic: {text: "The bird sings one clear note. Everything outside stands still at noon.", time: 0.25}},
  {key: "bees", name: "Wen's Bee Loft", hu: 6, hv: 7, ou: 1, ov: 2, wall: "plaster_yellow", floor: "oak_planks", carpet: "fluff_yellow", pane: "glass_amber",
    note: {title: "Wen's ledger", text: "Wen told her bees the news every dawn. They never stopped coming, even after she did."},
    relic: {text: "A low hum fills the room. The morning comes in through the amber glass.", time: 0.04}},
  {key: "cabin", name: "Isak's Cabin", hu: 7, hv: 6, ou: -2, ov: -1, wall: "pine_planks", floor: "pine_planks", carpet: "fluff_green", pane: "window_lit",
    note: {title: "Isak's log", text: "Isak sailed out one evening and left the lamp lit. We keep it lit. We keep it lit."},
    relic: {text: "The lamp gutters. Somewhere out on the water a bell rings, and the evening is back.", time: 0.55}},
  {key: "music", name: "Tamsin's Music Room", hu: 6, hv: 6, ou: 2, ov: 1, wall: "plaster_purple", floor: "polished", carpet: "fluff_purple", pane: "window_lit",
    note: {title: "Tamsin's score", text: "Tamsin wrote one song and never played it twice. She said it only works at midnight."},
    relic: {text: "A thin tune plays from the box and stops. It is the middle of the night.", time: 0.75}},
  {key: "aviary", name: "Pell's Aviary", hu: 7, hv: 7, ou: 0, ov: 0, wall: "glass", floor: "oak_planks", carpet: "fluff_white", pane: "glass",
    note: {title: "Pell's count", text: "Pell counted the finches every day: forty-one. The night he did not come down we counted forty-two."},
    relic: {text: "A feather drifts down. The stars are out and the finches have gone quiet.", time: 0.8}},
];
/** The three hidden ways, by room: the shelf opens a closet (a chest or a letter) in a bay on the west wall, or a ladder down to the cellar. */
const SECRETS = {hall: {kind: "cellar", text: "The shelf swings in. Cold air, salt, and a ladder going down."}, shop: {kind: "chest", text: "The shelf slides aside. Behind it, a bay with a chest nobody remembers."},
  cabin: {kind: "letter", text: "The shelf gives way. A window seat, and a letter on it."}};
const LAST_LETTER = {title: "Isak's last letter", text: "I am not lost. I am somewhere else with a long view. Leave the lamp on. It is how I find you."};
const CELLAR_LETTER = {title: "On the cellar wall", text: "Gran Maren kept lamp oil here, and the keys, and a sea window. It was never a secret. We just stopped looking down."};
/** Cellar: depth below the lawn, half sizes. */
const CELLAR_DEPTH = 9, CELLAR_HU = 3, CELLAR_HV = 3;
/** The haunting lines (said by haunt.js) are kept here with the house they belong to. */
export const HAUNT_LINES = ["Something moves in the room above you.", "A ladder creaks. Nobody is on it.", "Somewhere in the house a clock ticks, then stops.", "You hear someone humming, very far away.", "A door closes on a floor you have not visited."];

/** Pure function. Names of the rooms in order. @example roomNames()[0] // "The Hall" */
export const roomNames = () => ROOMS.map(r => r.name);

/** Pure function. Whether a text is short enough to read as a toast. @example fitsToast("A short line.") // true */
export const fitsToast = text => text.length <= MAX_TEXT;

/** Command. Sets blocks of a box in the frame (wall = solid fill, then hollow interior). */
function shell(f, u0, u1, v0, v1, y0, y1, wall) {
  f.fill(u0, y0, v0, u1, y1, v1, wall);
  f.fill(u0 + 1, y0 + 1, v0 + 1, u1 - 1, y1 - 1, v1 - 1, 0);
}

/** Command. A column of `id` from just under y down to the ground or the sea floor, where there is only air or water under it. */
function column(f, u, v, y, id) {
  for (let yy = y - 1; yy > SEA - 6; yy--) {
    const here = f.get(u, yy, v);
    if (here !== 0 && here !== ID.water_8) break;
    f.set(u, yy, v, id);
  }
}

/** Command. One room: the shell, windows, floor, ceiling, and its furnishings. Returns nothing; notes go into `notes`. */
function drawRoom(f, k, L0, room, notes) {
  const y0 = L0 + FLOOR_H * k, {hu, hv, ou, ov} = room, u0 = ou - hu, u1 = ou + hu, v0 = ov - hv, v1 = ov + hv;
  const wall = ID[room.wall], floor = ID[room.floor], pane = ID[room.pane];
  shell(f, u0, u1, v0, v1, y0, y0 + FLOOR_H, wall);
  f.fill(u0, y0, v0, u1, y0, v1, floor);
  for (const [u, v] of [[u0, v0], [u1, v0], [u0, v1], [u1, v1]]) f.fill(u, y0 + 1, v, u, y0 + FLOOR_H - 1, v, ID.pine_log);
  // windows: three along each long wall, two along the short ones
  for (const u of [ou - Math.floor(hu / 2), ou + Math.floor(hu / 2)]) for (const v of [v0, v1]) f.fill(u, y0 + 2, v, u, y0 + 3, v, pane);
  for (const v of [ov - Math.floor(hv / 2), ov + Math.floor(hv / 2)]) for (const u of [u0, u1]) f.fill(u, y0 + 2, v, u, y0 + 3, v, pane);
  // carpet, lantern, pillars under the overhang
  for (let u = ou - hu + 2; u <= ou + hu - 2; u++) for (let v = ov - hv + 2; v <= ov + hv - 2; v++) if (Math.abs(u) > CORE_HW || Math.abs(v) > CORE_HW) if ((u + v) % 2 === 0 || room.key === "hall") f.set(u, y0, v, ID[room.carpet]);
  f.set(ou + hu - 2, y0 + FLOOR_H - 1, ov - hv + 2, ID.lantern); f.set(ou - hu + 2, y0 + FLOOR_H - 1, ov + hv - 2, ID.lantern);
  if (k > 0) {
    for (let u = u0; u <= u1; u += 4) for (const v of [v0, v1]) column(f, u, v, y0, ID.pine_log);
    for (let v = v0; v <= v1; v += 4) for (const u of [u0, u1]) column(f, u, v, y0, ID.pine_log);
  } else for (let u = u0; u <= u1; u++) for (let v = v0; v <= v1; v++) column(f, u, v, y0, ID.stone_brick);
  // desk with the letter (back wall, over the sea) and the keepsake on a pedestal (near the door side)
  const du = ou + Math.floor(hu / 2), dv = v1 - 1;
  f.fill(du - 1, y0 + 1, dv, du + 1, y0 + 1, dv, ID.oak_planks);
  f.set(du, y0 + 2, dv, ID.story_note);
  notes.set(noteKey(f.wx(du, dv), y0 + 2, f.wz(du, dv)), {title: room.note.title, text: room.note.text});
  const ru = u0 + 2, rv = v0 + 2;
  f.set(ru, y0 + 1, rv, ID.polished); f.set(ru, y0 + 2, rv, ID.story_relic);
  notes.set(noteKey(f.wx(ru, rv), y0 + 2, f.wz(ru, rv)), {text: room.relic.text, time: room.relic.time});
  furnish(f, room, y0);
  if (room.key === "hall") { f.mb("door_oak", ou, y0 + 1, v0, 0); }
}

/** Command. The look of each room: a few things that say who lived there. */
function furnish(f, room, y0) {
  const {ou, ov, hu, hv} = room, back = ov + hv - 1, left = ou - hu + 1, right = ou + hu - 1;
  switch (room.key) {
    case "hall":
      for (let v = ov - hv + 1; v <= ov + hv - 4; v++) f.set(left, y0 + 1, v, ID.bookshelf);
      f.set(right, y0 + 1, ov - 2, ID.barrel); f.set(right, y0 + 1, ov - 3, ID.crate);
      break;
    case "tide": {
      const u = ou + hu - 3, v = back - 1;
      f.fill(u - 1, y0 + 1, v - 1, u + 1, y0 + 3, v + 1, ID.glass); f.fill(u, y0 + 1, v, u, y0 + 2, v, ID.water_8); f.set(u, y0 + 1, v, ID.water_8);
      for (const v2 of [ov - hv + 2, ov - hv + 3]) f.set(ou - 2, y0 + 1, v2, ID.barrel);
      break;
    }
    case "shop":
      f.set(left + 1, y0 + 1, ov - 2, ID.forge); f.set(left + 1, y0 + 1, ov - 4, ID.workbench);
      for (let v = ov - 1; v <= ov + 1; v++) f.set(right, y0 + 1, v, ID.iron_plate);
      f.set(right, y0 + 2, ov, ID.lantern);
      break;
    case "bees":
      for (let u = left + 1; u <= right - 1; u += 2) { f.set(u, y0 + 1, ov - hv + 1, ID.hay_bale); f.set(u, y0 + 2, ov - hv + 1, ID.flower_sunpoppy); }
      for (const v of [back - 2, back - 3]) f.set(left, y0 + 1, v, ID.hay_bale);
      break;
    case "cabin":
      f.set(left, y0 + 1, back - 1, ID.cot); f.set(right, y0 + 1, ov - 3, ID.barrel);
      for (let u = left + 1; u <= left + 3; u++) f.set(u, y0 + 5, ov - 2, ID.rope);
      break;
    case "music":
      for (let u = ou - 2; u <= ou + 2; u++) f.set(u, y0 + 1, back - 1, ID.polished_slab);
      f.set(ou, y0 + 1, back - 3, ID.chair_oak); f.set(left, y0 + 1, ov - 2, ID.lantern);
      break;
    case "aviary":
      for (let u = left + 1; u <= right - 1; u += 3) for (const v of [ov - 3, ov + 3]) { f.fill(u, y0 + 1, v, u, y0 + 2, v, ID.fence); f.set(u, y0 + 3, v, ID.fern); }
      for (let n = 0; n < 6; n++) f.spawn("finch", ou - 4 + n * 1.6, y0 + 3, ov + (n % 2 ? 3 : -3));
      break;
    default:
  }
}

/** Command. The ladder core: a 5 x 5 column of plaster with a 3 x 3 inside, a ladder up to the roof and a doorway to every floor. */
function drawCore(f, L0, top) {
  f.fill(-CORE_HW, L0 + 1, -CORE_HW, CORE_HW, top, CORE_HW, ID.plaster_white);
  f.fill(-CORE_HW + 1, L0 + 1, -CORE_HW + 1, CORE_HW - 1, top, CORE_HW - 1, 0);
  for (let k = 0; k < FLOORS; k++) {
    const y0 = L0 + FLOOR_H * k;
    f.fill(0, y0 + 1, CORE_HW, 0, y0 + 2, CORE_HW, 0);
    f.set(0, y0 + 3, CORE_HW, ID.window_lit);
    if (k > 0) f.fill(-CORE_HW + 1, y0, -CORE_HW + 1, CORE_HW - 1, y0, CORE_HW - 1, 0);
  }
  f.fill(0, L0 + 1, -CORE_HW + 1, 0, top - 1, -CORE_HW + 1, ladderId(f.face(2)));
}

/** Command. The ceiling slabs (own footprint, minus the core inside), ledge fences on the part of a ceiling the next room does not cover. */
function drawCeilings(f, L0) {
  for (let k = 0; k < FLOORS - 1; k++) {
    const r = ROOMS[k], nxt = ROOMS[k + 1], y = L0 + FLOOR_H * (k + 1);
    for (let u = r.ou - r.hu; u <= r.ou + r.hu; u++) for (let v = r.ov - r.hv; v <= r.ov + r.hv; v++) {
      if (Math.abs(u) <= CORE_HW - 1 && Math.abs(v) <= CORE_HW - 1) continue;
      f.set(u, y, v, ID[r.floor === "polished" ? "polished" : "oak_planks"]);
      const edge = u === r.ou - r.hu || u === r.ou + r.hu || v === r.ov - r.hv || v === r.ov + r.hv;
      const covered = u >= nxt.ou - nxt.hu - 0 && u <= nxt.ou + nxt.hu && v >= nxt.ov - nxt.hv && v <= nxt.ov + nxt.hv;
      if (edge && !covered) f.set(u, y + 1, v, ID.fence);
    }
  }
}

/** Command. A bay on the west wall of room k: a closet behind a loose shelf (the shelf is in the room wall). Returns the cells the shelf opens. */
function drawBay(f, room, y0, content, notes, secret) {
  const wallU = room.ou - room.hu, vc = room.ov, cells = [];
  f.fill(wallU - 3, y0 + 1, vc - 2, wallU - 1, y0 + 3, vc + 2, ID.plaster_white);
  f.fill(wallU - 2, y0 + 1, vc - 1, wallU - 1, y0 + 2, vc + 1, 0);
  f.fill(wallU - 3, y0 + 2, vc, wallU - 3, y0 + 2, vc, ID.glass);
  f.fill(wallU, y0 + 1, vc, wallU, y0 + 2, vc, ID.story_shelf);
  cells.push([f.wx(wallU, vc), y0 + 1, f.wz(wallU, vc)], [f.wx(wallU, vc), y0 + 2, f.wz(wallU, vc)]);
  f.set(wallU - 2, y0 + 1, vc, content === "chest" ? ID.crate : ID.oak_planks);
  if (content === "letter") { f.set(wallU - 2, y0 + 2, vc, ID.story_note); notes.set(noteKey(f.wx(wallU - 2, vc), y0 + 2, f.wz(wallU - 2, vc)), LAST_LETTER); }
  f.set(wallU - 1, y0 + 2, vc + 1, ID.lantern);
  notes.set(noteKey(f.wx(wallU, vc), y0 + 1, f.wz(wallU, vc)), {text: secret.text, open: cells});
  notes.set(noteKey(f.wx(wallU, vc), y0 + 2, f.wz(wallU, vc)), {text: secret.text, open: cells});
}

/** Command. The cellar under the hall: a ladder shaft from behind the hall shelf down into a rock room with a chest, barrels and a letter. */
function drawCellar(f, room, L0, notes, secret) {
  const wallU = room.ou - room.hu, vc = room.ov, shaftU = wallU - 1, bottom = L0 - CELLAR_DEPTH, cu0 = shaftU - 2 * CELLAR_HU, cells = [];
  // the closet behind the shelf, like the other bays
  f.fill(wallU - 3, L0 + 1, vc - 2, wallU - 1, L0 + 3, vc + 2, ID.plaster_white);
  f.fill(wallU - 2, L0 + 1, vc - 1, wallU - 1, L0 + 2, vc + 1, 0);
  f.fill(wallU, L0 + 1, vc, wallU, L0 + 2, vc, ID.story_shelf);
  cells.push([f.wx(wallU, vc), L0 + 1, f.wz(wallU, vc)], [f.wx(wallU, vc), L0 + 2, f.wz(wallU, vc)]);
  // the room, in a brick shell, then the shaft through its ceiling
  f.fill(cu0 - 1, bottom - 1, vc - CELLAR_HV - 1, shaftU + 1, bottom + CELLAR_DEPTH - 5, vc + CELLAR_HV + 1, ID.stone_brick);
  f.fill(cu0, bottom, vc - CELLAR_HV, shaftU, bottom + 3, vc + CELLAR_HV, 0);
  f.fill(shaftU, bottom + 4, vc, shaftU, L0, vc, 0);
  f.fill(shaftU, bottom, vc, shaftU, L0, vc, ladderId(f.face(1)));
  f.fill(cu0 - 1, bottom + 2, vc, cu0 - 1, bottom + 3, vc, ID.glass);
  f.set(cu0 + 1, bottom, vc, ID.fluff_red);
  f.set(cu0, bottom + 1, vc - 2, ID.barrel); f.set(cu0, bottom + 1, vc + 2, ID.barrel); f.set(cu0 + 1, bottom + 1, vc + 2, ID.crate);
  f.set(cu0 + 1, bottom + 1, vc - 2, ID.vault_chest);
  f.set(cu0 + 2, bottom + 1, vc, ID.oak_planks); f.set(cu0 + 2, bottom + 2, vc, ID.story_note);
  notes.set(noteKey(f.wx(cu0 + 2, vc), bottom + 2, f.wz(cu0 + 2, vc)), CELLAR_LETTER);
  f.set(shaftU - 1, bottom + 3, vc - 1, ID.lantern);
  for (const y of [L0 + 1, L0 + 2]) notes.set(noteKey(f.wx(wallU, vc), y, f.wz(wallU, vc)), {text: secret.text, open: cells});
}

/** Command. Roof of the aviary: a pyramid of glass with white ribs, an iron spire and a lantern. */
function drawRoof(f, L0) {
  const r = ROOMS[FLOORS - 1], y = L0 + FLOOR_H * FLOORS;
  for (let t = 0; y + t <= y + r.hu; t++) {
    const hu = r.hu - t, hv = r.hv - t, yy = y + t;
    if (hu < 0 || hv < 0) break;
    for (let u = r.ou - hu; u <= r.ou + hu; u++) for (let v = r.ov - hv; v <= r.ov + hv; v++) {
      const ring = Math.abs(u - r.ou) === hu || Math.abs(v - r.ov) === hv;
      if (ring) f.set(u, yy, v, t % 3 === 2 ? ID.plaster_white : ID.glass);
      else if (t === 0) f.set(u, yy, v, ID.plaster_white);
    }
  }
  f.fill(r.ou, y + r.hu, r.ov, r.ou, y + r.hu + 4, r.ov, ID.iron_plate); f.set(r.ou, y + r.hu + 5, r.ov, ID.lantern);
}

/** Command. The garden: a path from the door to the sign, gravestones (the family's own) in the side garden, a low wall and a few pines. */
function drawGarden(b, f, L0) {
  const path = ID.gravel;
  for (let v = -ROOMS[0].hv - 1; v >= -ROOMS[0].hv - 18; v--) { for (let u = -1; u <= 1; u++) { f.fill(u, L0, v, u, L0, v, path); f.fill(u, L0 + 1, v, u, L0 + 6, v, 0, id => id !== 0); } if (v % 5 === 0) { f.set(-3, L0 + 1, v, ID.fence); f.set(-3, L0 + 2, v, ID.lantern); } }
  drawSignPost(b, f.wx(2, -ROOMS[0].hv - 8), L0 + 1, f.wz(2, -ROOMS[0].hv - 8), f.face(0), "HOLLIN HOUSE\nSEVEN ROOMS, SEVEN STORIES\nPLEASE TOUCH THINGS", "plaque", 7.2, 2.6);
  ROOMS.forEach((room, i) => {
    const u = 12 + (i % 4) * 2, v = -ROOMS[0].hv - 5 - Math.floor(i / 4) * 3;
    f.fill(u, L0 + 1, v, u, L0 + 2, v, ID.stone_wall); f.set(u, L0 + 3, v, ID.rubble_brick_slab);
  });
}

/** Command. Draws the whole house into this column. */
function drawHouse(b, ctx) {
  const f = ctx.frame(b), L0 = ctx.L0, notes = ctx.notes, top = L0 + FLOOR_H * FLOORS + 1;
  f.fill(-14, L0 + 1, -ROOMS[0].hv - 20, 20, top + 14, ROOMS[0].hv + 16, 0, id => id !== 0);
  ROOMS.forEach((room, k) => drawRoom(f, k, L0, room, notes));
  drawCeilings(f, L0);
  ROOMS.forEach((room, k) => {
    const secret = SECRETS[room.key];
    if (!secret) return;
    if (secret.kind === "cellar") drawCellar(f, room, L0, notes, secret);
    else drawBay(f, room, L0 + FLOOR_H * k, secret.kind, notes, secret);
  });
  drawCore(f, L0, top);
  drawRoof(f, L0);
  drawGarden(b, f, L0);
}

/** Query. The house plan: {parts, notes}. */
export function planHouse(gen, site) {
  const notes = new Map(), L0 = LAWN_Y, [x, z] = toWorld(site, HOUSE_U, 0);
  const [x0, z0] = toWorld(site, 0, 0), [x1, z1] = toWorld(site, -1, 0);
  const rot = rotForBack(x1 - x0, z1 - z0);
  const ctx = {L0, notes, frame: b => makeFrame(b, x, z, rot)};
  // the plan is built once per drawn column set: notes are filled by a dry run through a recording builder
  const dry = {set() {}, get: () => 0, fill() {}, mb() {}, spawn() {}, prop() {}, inside: () => false};
  drawHouse(dry, ctx);
  const reach = 40, rect = [x - reach, z - reach, x + reach, z + reach];
  const parts = [{rect, draw: b => drawHouse(b, ctx)}];
  parts.push({rect: [site.x - site.radius, site.z - site.radius, site.x + site.radius, site.z + site.radius], draw: b => drawGroves(b, gen, {salt: 8941, attempts: 8, chance: 0.12, minHeight: 7, maxHeight: 13,
    accept: (p) => p.lm.kind === "house" && p.lm.cliff < 0.02 && Math.hypot(p.lm.u - HOUSE_U, p.lm.w) > 26 && Math.hypot(p.lm.u - viewU(), p.lm.w) > VIEW_CLEAR})});
  parts.push({rect: [x, z, x, z], draw: b => b.prop("poi", x + 0.5, L0 + 1, z + 0.5, {type: "wonder", name: site.name})});
  return {parts, notes};
}

PLANNERS.house = planHouse;
/** Trees keep this far from the view spot, so the visitor does not arrive inside a canopy. */
const VIEW_CLEAR = 10;
/** Pure function. The local u of the view spot: the end of the garden path. */
const viewU = () => HOUSE_U + ROOMS[0].hv + 22;
/** The end of the garden path, looking at the front of the house. */
VIEWS.house = (gen, site) => {
  const [x, z] = toWorld(site, viewU(), 0), [x0, z0] = toWorld(site, HOUSE_U, 0);
  return {x: x + 0.5, y: LAWN_Y + 1, z: z + 0.5, yaw: yawToward(x0 - x, z0 - z), pitch: 0.4, exact: true};
};
