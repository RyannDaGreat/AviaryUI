/**
 * The set pieces of the Yellow Rooms. Each is drawn in its own local frame (frame.js) over a rectangle of its piece cell (layout.js), so it
 * can face any way; the base rooms around it keep a clear ring, so every piece can be walked into.
 *
 * A piece: {id, label, blurb, size: [w, d], weight, draw(L, P), spot?: [u, v, facing]}. `P` holds the piece cell's random numbers
 * (`P.rnd()`, seeded by the cell) and its seed. `spot` is where a visitor stands (local cell, facing 0 toward -v); the default is the middle,
 * facing -v. Weights are relative: how often a piece cell gets this piece.
 *
 * Inspiration, not copies: the motifs are the shared language of backrooms stories and liminal-space pictures (yellow rooms, hum, wet
 * carpet, wrong doors, stairs that end in the ceiling, pool halls), built with our own blocks and layouts.
 */
import {B} from "./frame.js";
import {FLOOR, CEIL} from "./layout.js";
import {flipKey, sunkKey} from "./blocks.js";
import {LINK_PIECES} from "./levels/links.js";

const F = FLOOR, CEILING = CEIL;
/** The stairwell: y of its last step, and the ring of cells its steps wind round (the edge of a 5 x 5 round a 3 x 3 core), starting by the door. */
const STAIRWELL_BOTTOM = 6;
const STAIRWELL_RING = [[4, 6], [3, 6], [2, 6], [2, 5], [2, 4], [2, 3], [2, 2], [3, 2], [4, 2], [5, 2], [6, 2], [6, 3], [6, 4], [6, 5], [6, 6], [5, 6]];
/** Local facing of a one-cell step (du, dv). */
const STEP_FACING = {"0,-1": 0, "1,0": 1, "0,1": 2, "-1,0": 3};

/** Command. Light panels (two cells long) in a row of a ceiling at height y, every `every` blocks along u, from u0 to u1, at v. */
function panelRow(L, y, u0, u1, v, every, id) {
  for (let u = u0; u + 1 <= u1; u += every) { L.set(u, y, v, id); L.set(u + 1, y, v, id); }
}

/** Command. A desk with a computer and a chair in front of it (the chair's front toward the desk). */
function desk(L, u, v, f, chair = true) {
  L.furn("desk_pc_white", u, F + 1, v, f);
  if (!chair) return;
  const back = [[0, 1], [-1, 0], [0, -1], [1, 0]][f];
  L.furn("chair_office_black", u + back[0], F + 1, v + back[1], (f + 2) & 3);
}

export const PIECES = [
  {
    id: "arrival", label: "the first room", weight: 0, size: [12, 12],
    blurb: "An ordinary-looking room where you land. The carpet is damp in one corner.",
    draw(L) {
      L.room({doors: [[0, 5, 2], [1, 5, 2], [2, 5, 2], [3, 5, 2]], every: 6});
      L.box(1, F, 1, 3, F, 3, B("lim_carpet_damp")); L.set(2, F + 1, 2, B("lim_puddle"));
      L.set(5, CEILING, 5, B("lim_fluoro_dim")); L.set(6, CEILING, 5, B("lim_fluoro_dim"));
    },
  },
  {
    id: "exit_wall", label: "the doorway to nowhere", weight: 3, size: [12, 9],
    blurb: "A doorway one step deep that ends in wallpaper. There is no exit sign over it: green exit signs only mark real ways out.",
    spot: [6, 7, 0],
    draw(L) {
      L.room({doors: [[2, 5, 2], [1, 3, 2], [3, 3, 2]]});
      L.box(0, F + 1, 0, L.W - 1, CEILING - 1, 1, B("lim_wallpaper")); // a thick north wall
      L.box(5, F + 1, 1, 5, F + 2, 1, 0); // the doorway, one step deep (no exit sign: the owner found a sign over a dead end a fake exit; signs mark real ways out only)
    },
  },
  {
    id: "doors", label: "the doors that open onto wall", weight: 3, size: [16, 8],
    blurb: "A corridor of doors. Open any of them: wallpaper behind every one.",
    spot: [8, 6, 0], focus: [8, 1],
    draw(L) {
      L.room({doors: [[1, 3, 2], [3, 3, 2]], every: 4});
      L.box(0, F + 1, 0, L.W - 1, CEILING - 1, 1, B("lim_wallpaper"));
      for (let u = 2; u < L.W - 2; u += 3) L.door("door_oak", u, F + 1, 1, 2);
      L.door("door_oak", 7, F + 1, L.D - 1, 0);
    },
  },
  {
    id: "stairs_up", label: "the stair into the ceiling", weight: 3, size: [11, 16],
    blurb: "A tall room with a carpeted stair. It climbs eleven steps and stops flat against the ceiling.",
    spot: [9, 14, 0], focus: [5, 3],
    draw(L) {
      const top = L.room({h: 11, doors: [[2, 4, 3], [1, 11, 2]], every: 4}), fill = B("plaster_yellow");
      for (let k = 0; k < top - F - 1; k++) { // step k sits at v = 12 - k, its top touching the ceiling at the last step
        const v = 12 - k;
        if (k > 0) L.box(3, F + 1, v, 7, F + k, v, fill);
        L.box(4, F + 1 + k, v, 6, F + 1 + k, v, L.stair("plaster_yellow", 0));
        L.set(3, F + 1 + k, v, fill); L.set(7, F + 1 + k, v, fill);
      }
    },
  },
  {
    id: "pit", label: "the hole in the carpet", weight: 2, size: [14, 14],
    blurb: "A square hole in the floor of an empty room. No bottom shows. Falling in takes you out of here.",
    spot: [6, 12, 0],
    draw(L) {
      L.room({doors: [[0, 6, 2], [2, 6, 2], [1, 6, 2]], every: 5});
      L.box(4, 4, 4, 9, F, 9, B("lim_void"));
      L.box(5, 4, 5, 8, F, 8, 0);
      for (const [u, v] of [[4, 3], [10, 5], [3, 9], [9, 10]]) L.set(u, F + 1, v, B("lim_stain"));
      L.box(5, CEILING, 5, 8, CEILING, 8, B("lim_ceiling")); L.set(6, CEILING, 6, B("lim_fluoro_dead")); L.set(7, CEILING, 6, B("lim_fluoro_dead"));
    },
  },
  {
    id: "vast_hall", label: "the room that is too big", weight: 2, size: [56, 56],
    blurb: "A hall far too large for its carpet: pillars every eight blocks, a ceiling four times too high, lights going on into the haze.",
    spot: [28, 50, 0],
    draw(L) {
      const top = L.room({h: 15, doors: [[0, 25, 6], [1, 25, 6], [2, 25, 6], [3, 25, 6]], light: null});
      for (let v = 4; v < L.D - 4; v += 4) panelRow(L, top, 3, L.W - 4, v, 4, B("lim_fluoro"));
      for (let v = 7; v < L.D - 4; v += 8) for (let u = 7; u < L.W - 4; u += 8) L.box(u, F + 1, v, u + 1, top - 1, v + 1, B("lim_wallpaper"));
      for (let v = 10; v < L.D; v += 17) for (let u = 5; u < L.W; u += 13) L.box(u, F, v, u + 3, F, v + 2, B("lim_carpet_damp"));
    },
  },
  {
    id: "low_ceiling", label: "the ceiling that comes down", weight: 2, size: [6, 42],
    blurb: "A long passage where the ceiling steps lower and lower until there is just room to walk.",
    spot: [2, 40, 0],
    draw(L) {
      L.room({doors: [[0, 2, 2], [2, 2, 2]], every: 6});
      L.box(1, CEILING - 1, 0, L.W - 2, CEILING - 1, 13, 0);
      L.box(1, CEILING - 1, 14, L.W - 2, CEILING - 1, 27, B("lim_ceiling_half"));
      L.box(1, CEILING - 1, 28, L.W - 2, CEILING - 1, L.D - 1, B("lim_ceiling"));
      L.set(2, CEILING - 1, 33, B("lim_fluoro_dim")); L.set(2, CEILING - 1, 38, B("lim_fluoro_dead"));
    },
  },
  {
    id: "long_hall", label: "the corridor that does not end", weight: 2, size: [56, 5],
    blurb: "A corridor one block wide and fifty-six long, every light working. The far end is a long time coming.",
    spot: [1, 2, 1], focus: [28, 2],
    draw(L) {
      L.box(0, F + 1, 0, L.W - 1, CEILING - 1, L.D - 1, B("lim_wallpaper"));
      L.box(0, F + 1, 2, L.W - 1, F + 3, 2, 0);
      for (let u = 2; u < L.W; u += 6) L.set(u, CEILING, 2, B("lim_fluoro"));
      L.box(28, F + 1, 0, 28, F + 2, 1, 0);
    },
  },
  {
    id: "pools", label: "the pool halls", weight: 2, size: [44, 44],
    blurb: "White tiled halls of still, warm water, too bright, with arches that lead to more of the same.",
    spot: [22, 40, 0],
    draw(L) {
      const tile = B("lim_pool_tile"), top = F + 10;
      L.box(0, F - 4, 0, L.W - 1, top, L.D - 1, tile);
      L.box(1, F + 1, 1, L.W - 2, top - 1, L.D - 2, 0);
      for (const side of [0, 1, 2, 3]) L.opening(side, 20, 4);
      L.box(20, F + 4, 0, 23, F + 4, 0, 0); L.box(21, F + 5, 0, 22, F + 5, 0, 0); // stepped arches on two sides, taller than the rooms outside
      L.box(L.W - 1, F + 4, 20, L.W - 1, F + 4, 23, 0); L.box(L.W - 1, F + 5, 21, L.W - 1, F + 5, 22, 0);
      const water = B("water_8");
      for (const [u0, v0, u1, v1, deep] of [[4, 4, 17, 17, 3], [26, 4, 39, 14, 2], [4, 26, 15, 39, 4], [25, 24, 39, 39, 1]]) {
        L.box(u0, F - deep, v0, u1, F, v1, water);
        L.box(u0 + 2, F - deep - 1, v0 + 2, u1 - 2, F - deep - 1, v1 - 2, B("lim_pool_trim"));
      }
      L.box(22, F - 2, 4, 23, F, 39, water); // a channel the length of the hall
      for (let v = 8; v < L.D - 4; v += 10) for (let u = 8; u < L.W - 4; u += 10) if (L.get(u, F, v) !== water) L.box(u, F + 1, v, u + 1, top - 1, v + 1, tile);
      for (let v = 5; v < L.D - 2; v += 6) panelRow(L, top, 4, L.W - 5, v, 6, B("lim_fluoro"));
      L.box(1, F + 1, 1, L.W - 2, F + 1, 1, B("lim_pool_trim"));
    },
  },
  {
    id: "flooded", label: "the flooded office", weight: 2, size: [22, 18],
    blurb: "An office under ankle-deep water. Ceiling tiles are missing; drips fall from the dark above.",
    spot: [10, 17, 0], focus: [11, 9],
    draw(L, P) {
      const top = L.room({doors: [[0, 10, 2], [2, 10, 2], [1, 8, 2], [3, 8, 2]], floor: "lim_carpet_damp", every: 5});
      L.box(1, F + 1, 1, L.W - 2, F + 1, L.D - 2, B("water_2"));
      for (let v = 3; v < L.D - 3; v += 4) for (let u = 3; u < L.W - 3; u += 5) desk(L, u, v, 2, P.rnd() < 0.7);
      for (let k = 0; k < 6; k++) { const u = 2 + Math.floor(P.rnd() * (L.W - 4)), v = 2 + Math.floor(P.rnd() * (L.D - 4)); L.box(u, top, v, u, top + 3, v, 0); L.set(u, top + 4, v, B("lim_void")); }
      L.box(1, F + 1, 1, L.W - 2, F + 1, 1, B("lim_wallpaper_damp"));
    },
  },
  {
    id: "lights_out", label: "the rooms with the lights out", weight: 2, size: [24, 24],
    blurb: "Every panel is dead here. One dim tube flickers somewhere inside. Bring a light.",
    spot: [14, 21, 0],
    draw(L) {
      L.room({doors: [[2, 11, 2], [0, 4, 2]], light: "lim_fluoro_dead", every: 5});
      for (const [u0, v0, u1, v1] of [[6, 1, 6, 14], [12, 8, 12, L.D - 2], [17, 1, 17, 16], [6, 18, 12, 18], [1, 10, 4, 10]]) L.box(u0, F + 1, v0, u1, CEILING - 1, v1, B("lim_wallpaper"));
      for (const [u, v] of [[6, 4], [12, 12], [17, 9], [9, 18]]) L.box(u, F + 1, v, u, F + 3, v + 1, 0);
      L.set(20, CEILING, 3, B("lim_fluoro_dim")); // the lone glow (it was an exit sign over nothing: a fake exit)
      L.set(3, CEILING, 3, B("lim_fluoro_dim"));
    },
  },
  {
    id: "party", label: "the party nobody came to", weight: 2, size: [16, 13],
    blurb: "Balloons against the ceiling, a cake on a long table, chairs pulled out. Nobody is here and nobody came.",
    spot: [8, 11, 0],
    draw(L, P) {
      L.room({doors: [[2, 7, 2], [1, 5, 2]], wall: "lim_wallpaper_party", every: 5});
      for (let u = 4; u <= 11; u++) L.furn("table_dining_white", u, F + 1, 6, 0);
      L.set(7, F + 2, 6, B("lim_cake"));
      for (let u = 4; u <= 11; u += 2) { L.furn("chair_white", u, F + 1, 5, 2); L.furn("chair_white", u + 1, F + 1, 7, 0); }
      const colours = ["red", "blue", "yellow"];
      for (let k = 0; k < 14; k++) { const u = 1 + Math.floor(P.rnd() * (L.W - 2)), v = 1 + Math.floor(P.rnd() * (L.D - 2)); if (L.get(u, CEILING - 1, v) === 0) L.set(u, CEILING - 1, v, B(`lim_balloon_${colours[k % 3]}`)); }
      for (let k = 0; k < 3; k++) L.set(2 + k * 5, F + 1, L.D - 3, B(`lim_balloon_${colours[k]}`));
      for (let u = 1; u < L.W - 1; u += 2) if (L.get(u, CEILING - 1, 3) === 0) L.set(u, CEILING - 1, 3, B("lim_streamer"));
      L.furn("toy_chest", 13, F + 1, 2, 2);
    },
  },
  {
    id: "cubicles", label: "the empty office", weight: 3, size: [28, 22],
    blurb: "Rows of cubicles with the computers left on, chairs pushed back as if everyone stood up at once.",
    spot: [14, 20, 0],
    draw(L, P) {
      L.room({doors: [[2, 13, 2], [0, 13, 2], [1, 10, 2], [3, 10, 2]], every: 4});
      for (let v = 3; v < L.D - 4; v += 5) for (let u = 2; u < L.W - 5; u += 5) {
        L.box(u, F + 1, v, u + 3, F + 1, v, L.axis("lim_partition", 0));
        L.box(u, F + 1, v, u, F + 1, v + 3, L.axis("lim_partition", 1));
        L.set(u, F + 1, v, B("lim_drywall"));
        L.furn("desk_pc_white", u + 2, F + 1, v + 1, 2);
        if (P.rnd() < 0.8) L.furn("chair_office_black", u + 2 + (P.rnd() < 0.3 ? 1 : 0), F + 1, v + 2 + (P.rnd() < 0.3 ? 1 : 0), Math.floor(P.rnd() * 4));
      }
      L.furn("filing_cabinet", L.W - 2, F + 1, 1, 2); L.furn("coffee_machine", 1, F + 1, 1, 2);
    },
  },
  {
    id: "vending", label: "the vending machine in the dark", weight: 2, size: [9, 9],
    blurb: "A dark side room where one vending machine hums and glows, its cans lit like a window at night.",
    spot: [4, 7, 0],
    draw(L) {
      L.room({doors: [[2, 3, 2]], light: "lim_fluoro_dead"});
      L.set(4, F + 1, 1, L.face("lim_vending_lo", 2)); L.set(4, F + 2, 1, L.face("lim_vending_hi", 2));
      L.set(4, F + 1, 3, B("lim_puddle")); L.set(3, F + 1, 3, B("lim_puddle"));
    },
  },
  {
    id: "electrical", label: "the breaker room", weight: 2, size: [16, 12],
    blurb: "Concrete, conduit and rows of breaker panels. The buzz here is loud enough to feel in your teeth.",
    spot: [11, 10, 0], focus: [8, 1],
    draw(L) {
      L.room({doors: [[2, 7, 2], [3, 5, 2]], floor: "concrete", wall: "concrete", ceiling: "concrete", light: "lim_fluoro_dim", every: 4});
      for (let u = 2; u < L.W - 2; u++) { L.set(u, F + 1, 0, L.face("lim_breaker", 2)); L.set(u, F + 2, 0, L.face("lim_breaker", 2)); }
      for (let v = 2; v < L.D - 2; v++) L.set(L.W - 1, F + 2, v, L.face("lim_breaker", 3));
      L.box(1, CEILING - 1, 2, L.W - 2, CEILING - 1, 2, L.axis("lim_pipe", 0)); L.box(1, CEILING - 1, 4, L.W - 2, CEILING - 1, 4, L.axis("lim_pipe", 0));
      for (const u of [3, 8, 13]) L.box(u, F + 1, 1, u, CEILING - 1, 1, B("lim_pipe_y"));
      L.box(6, F + 1, 6, 8, F + 2, 7, B("iron_plate"));
      L.set(7, F + 3, 6, B("iron_grating"));
    },
  },
  {
    id: "pipes", label: "the pipe tunnel", weight: 2, size: [40, 6],
    blurb: "A long concrete tunnel lined with pipes. Water drips and pools; the lights buzz and stutter.",
    spot: [1, 3, 1], focus: [20, 3],
    draw(L) {
      L.room({doors: [[3, 2, 2], [1, 2, 2]], floor: "concrete", wall: "concrete", ceiling: "concrete", light: null});
      for (const v of [1, L.D - 2]) { L.box(0, F + 2, v, L.W - 1, F + 2, v, L.axis("lim_pipe", 0)); L.box(0, CEILING - 1, v, L.W - 1, CEILING - 1, v, L.axis("lim_pipe", 0)); }
      for (let u = 3; u < L.W; u += 7) L.set(u, CEILING, 2, B(u % 3 ? "lim_fluoro_dim" : "lim_fluoro"));
      for (let u = 5; u < L.W; u += 9) { L.set(u, F + 1, 2, B("lim_puddle")); L.set(u + 1, F + 1, 3, B("lim_puddle")); L.box(u, F + 1, 1, u, F + 1, 1, B("lim_pipe_y")); }
    },
  },
  {
    id: "dark_door", label: "the doorway into black", weight: 2, size: [12, 18],
    blurb: "A plain room with one more doorway. Past it there is no floor colour, no wall colour, no light: only black.",
    spot: [5, 16, 0],
    draw(L) {
      L.room({doors: [[2, 5, 2], [1, 13, 2]], every: 5});
      L.box(0, F + 1, 0, L.W - 1, CEILING - 1, 8, B("lim_wallpaper"));
      L.box(2, F - 1, 0, 9, CEILING + 1, 8, B("lim_void"));
      L.box(3, F, 1, 8, CEILING, 7, 0); L.box(3, F, 1, 8, F, 7, B("lim_void"));
      L.box(5, F + 1, 8, 6, F + 2, 8, 0);
    },
  },
  {
    id: "repeat", label: "the room and its copy", weight: 2, size: [21, 9],
    blurb: "Two rooms side by side, the same in every way but one. Find the difference.",
    spot: [5, 7, 0],
    draw(L) {
      L.room({doors: [[2, 4, 2], [2, 15, 2]]});
      L.box(10, F + 1, 0, 10, CEILING - 1, L.D - 1, B("lim_wallpaper")); L.box(10, F + 1, 4, 10, F + 2, 4, 0);
      for (const o of [0, 11]) {
        L.furn("desk_oak", o + 4, F + 1, 1, 2); L.furn("lamp_desk", o + 4, F + 2, 1, 2);
        L.set(o + 2, F + 2, 0, B("lim_outlet_s") && L.face("lim_outlet", 2));
        L.furn("picture_hills", o + 6, F + 2, 1, 2);
      }
      L.furn("chair_office_black", 4, F + 1, 2, 0);
      L.set(15, CEILING - 1, 2, B(flipKey("chair_office_black")));
      L.furn("picture_sea", 17, F + 2, 1, 2);
    },
  },
  {
    id: "tv", label: "the television facing the wall", weight: 2, size: [10, 10],
    blurb: "A television on the carpet showing static, turned to face the wall. A camcorder on a tripod records it.",
    spot: [5, 8, 0],
    draw(L) {
      L.room({doors: [[2, 4, 2]], light: "lim_fluoro_dim", every: 6});
      L.furn("tv_unit_on", 5, F + 1, 1, 0);
      L.set(5, F + 1, 4, B("lim_tripod"));
      L.furn("rug_gray", 4, F + 1, 3, 0);
    },
  },
  {
    id: "chairs", label: "the heap of chairs", weight: 2, size: [12, 12],
    blurb: "Office chairs piled to the ceiling in one corner, dozens of them, all the same model.",
    spot: [6, 10, 0],
    draw(L, P) {
      L.room({doors: [[2, 5, 2], [1, 5, 2]], every: 5});
      for (let y = F + 1; y < CEILING; y++) { const n = CEILING - y + 2; for (let v = 1; v < 1 + n; v++) for (let u = 1; u < 1 + n - (v - 1); u++) L.furn("chair_office_black", u, y, v, Math.floor(P.rnd() * 4)); }
      L.furn("table_dining_oak", 8, F + 1, 7, 0); L.furn("chair_office_black", 9, F + 1, 8, 1);
    },
  },
  {
    id: "upside_down", label: "the upside-down room", weight: 2, size: [12, 12],
    blurb: "Carpet on the ceiling, ceiling tiles underfoot, a light shining up from the floor and the furniture hanging from above.",
    spot: [6, 10, 0],
    draw(L) {
      L.room({doors: [[2, 5, 2], [0, 5, 2]], floor: "lim_ceiling", ceiling: "lim_carpet", light: null});
      L.set(5, F, 5, B("lim_fluoro")); L.set(6, F, 5, B("lim_fluoro"));
      const y = CEILING - 1;
      L.set(4, y, 3, B(flipKey("table_dining_oak"))); L.set(5, y, 3, B(flipKey("table_dining_oak")));
      L.set(4, y, 2, B(flipKey("chair_office_black"))); L.set(6, y, 4, B(flipKey("chair_office_black")));
      L.set(9, y, 8, B(flipKey("lamp_floor_white"))); L.set(2, y, 8, B(flipKey("sofa_gray"))); L.set(8, y, 2, B(flipKey("trash_bin")));
      L.set(3, y, 9, B(flipKey("desk_pc_white")));
    },
  },
  {
    id: "inside_out", label: "the room made inside out", weight: 2, size: [12, 12],
    blurb: "The carpet is on the walls, the wallpaper is on the floor, and the lights are set into the walls.",
    spot: [6, 10, 0],
    draw(L) {
      L.room({doors: [[2, 5, 2], [1, 5, 2]], floor: "lim_wallpaper", wall: "lim_carpet", ceiling: "lim_carpet", light: null});
      for (const v of [3, 8]) { L.set(0, F + 2, v, B("lim_fluoro")); L.set(L.W - 1, F + 2, v, B("lim_fluoro")); }
      L.set(5, F + 2, 0, B("lim_fluoro")); L.set(6, F + 2, 0, B("lim_fluoro"));
    },
  },
  {
    id: "elevators", label: "the elevator lobby", weight: 2, size: [14, 9],
    blurb: "Elevator doors on both walls with their call buttons lit. None of them open. Behind them is wall.",
    spot: [7, 4, 1],
    draw(L) {
      L.room({doors: [[1, 3, 3], [3, 3, 3]], floor: "terrazzo", every: 4});
      for (const [v, f] of [[0, 2], [L.D - 1, 0]]) for (let u = 2; u < L.W - 2; u += 4) {
        L.box(u, F + 1, v, u + 1, F + 2, v, L.face("lim_elevator", f));
        L.set(u + 2, F + 2, v, L.face("lim_call", f));
      }
    },
  },
  {
    id: "hotel", label: "the hotel corridor", weight: 2, size: [6, 48],
    blurb: "A hotel corridor of red carpet and identical doors, too long, with sconces between the doors and none of the doors going anywhere.",
    spot: [2, 46, 0], focus: [2, 24],
    draw(L) {
      L.room({doors: [[0, 2, 2], [2, 2, 2]], floor: "lim_hotel_carpet", wall: "lim_hotel_wall", ceiling: "lim_drywall", light: "lim_fluoro_dim", every: 8});
      L.box(0, F + 1, 0, 1, CEILING - 1, L.D - 1, B("lim_hotel_wall")); L.box(L.W - 2, F + 1, 0, L.W - 1, CEILING - 1, L.D - 1, B("lim_hotel_wall"));
      L.box(2, F + 1, 0, 3, F + 3, 0, 0); L.box(2, F + 1, L.D - 1, 3, F + 3, L.D - 1, 0);
      for (let v = 3; v < L.D - 3; v += 4) {
        L.door("door_panel_oak", 1, F + 1, v, 1); L.door("door_panel_oak", L.W - 2, F + 1, v + 2, 3);
        L.furn("lamp_sconce", 2, F + 2, v + 2, 1); L.furn("lamp_sconce", L.W - 3, F + 2, v, 3);
      }
    },
  },
  {
    id: "warehouse", label: "the concrete warehouse", weight: 2, size: [40, 40],
    blurb: "A tall concrete storehouse with racks of boxes four high, lit by long lines of tubes far overhead.",
    spot: [24, 37, 0], focus: [24, 10],
    draw(L) {
      const top = L.room({h: 13, doors: [[0, 18, 4], [2, 18, 4], [1, 18, 4], [3, 18, 4]], floor: "concrete", wall: "concrete_panel", ceiling: "concrete_dark", light: null});
      for (let v = 3; v < L.D - 2; v += 4) panelRow(L, top, 2, L.W - 3, v, 3, B("lim_fluoro"));
      for (let v = 4; v < L.D - 4; v += 5) for (let u = 3; u < L.W - 3; u++) if (u % 12 !== 0) for (let y = F + 1; y <= F + 4; y++) L.furn(y === F + 1 ? "rack_bay_boxes" : "rack_bay_stock", u, y, v, 2);
    },
  },
  {
    id: "stairwell", label: "the stairwell down", weight: 2, size: [9, 9],
    blurb: "A concrete stairwell that winds down and down past identical landings, each with its own buzzing tube.",
    spot: [4, 7, 0],
    draw(L) {
      L.room({doors: [[2, 3, 2]], floor: "concrete", wall: "concrete", ceiling: "concrete", light: "lim_fluoro_dim"});
      const concrete = B("concrete"), steps = F - STAIRWELL_BOTTOM;
      L.box(1, STAIRWELL_BOTTOM - 1, 1, L.W - 2, F - 1, L.D - 2, concrete);
      L.box(1, STAIRWELL_BOTTOM, 6, 3, STAIRWELL_BOTTOM + 2, 7, 0); // the landing at the bottom
      for (let k = 0; k <= steps; k++) { // one step down per ring cell, round the concrete core
        const [u, v] = STAIRWELL_RING[k % STAIRWELL_RING.length], [pu, pv] = STAIRWELL_RING[(k + STAIRWELL_RING.length - 1) % STAIRWELL_RING.length], y = F - k;
        L.box(u, y + 1, v, u, Math.min(y + 3, F + 3), v, 0);
        L.set(u, y, v, L.stair("stone", STEP_FACING[`${pu - u},${pv - v}`]));
        if (k % 8 === 4) L.set(u + Math.sign(4 - u), y + 2, v + Math.sign(4 - v), B("lim_fluoro_dim"));
      }
      L.door("door_iron", 2, STAIRWELL_BOTTOM, 7, 0);
      L.set(1, STAIRWELL_BOTTOM + 2, 6, L.axis("lim_exit_sign", 1));
    },
  },
  {
    id: "phone", label: "the ringing phone", weight: 2, size: [8, 8],
    blurb: "A small room with a desk and a phone that starts ringing when you come near. Right click to answer it.",
    spot: [4, 6, 0],
    draw(L) {
      L.room({doors: [[2, 3, 2]], every: 4});
      L.furn("desk_oak", 3, F + 1, 2, 2); L.furn("desk_oak", 4, F + 1, 2, 2);
      L.set(4, F + 2, 2, B("lim_phone"));
      L.furn("chair_office_black", 4, F + 1, 3, 0);
    },
  },
  {
    id: "glimpse", label: "the crack in the wall", weight: 2, size: [14, 14],
    blurb: "A thin crack in one wall shows a bright tiled room with water in it. There is no way in.",
    spot: [6, 11, 0], focus: [6, 3],
    draw(L) {
      L.room({doors: [[2, 6, 2], [1, 10, 2]], every: 5});
      L.box(0, F + 1, 0, L.W - 1, CEILING + 2, 5, B("lim_pool_tile"));
      L.box(1, F - 2, 1, L.W - 2, CEILING + 1, 4, 0);
      L.box(1, F - 2, 1, L.W - 2, F, 4, B("water_8")); L.box(1, F - 3, 1, L.W - 2, F - 3, 4, B("lim_pool_tile"));
      for (let u = 2; u < L.W - 2; u += 3) L.set(u, CEILING + 2, 2, B("lim_fluoro"));
      L.box(0, F + 1, 6, L.W - 1, CEILING - 1, 6, B("lim_wallpaper_peel"));
      L.box(6, F + 1, 5, 6, F + 2, 6, B("glass"));
    },
  },
  {
    id: "mirror", label: "the mirrored room", weight: 2, size: [19, 11],
    blurb: "A room that is its own reflection down the middle: every stain, chair and dead light repeated the other way.",
    spot: [9, 9, 0],
    draw(L) {
      L.room({doors: [[2, 9, 1], [0, 9, 1]], every: 4});
      const both = (u, y, v, put) => { put(u, y, v, false); put(L.W - 1 - u, y, v, true); };
      both(3, F + 1, 3, (u, y, v, m) => L.furn("desk_white", u, y, v, 2));
      both(3, F + 1, 4, (u, y, v, m) => L.furn("chair_office_black", u, y, v, m ? 1 : 3));
      both(6, F + 1, 7, (u, y, v) => L.set(u, y, v, B("lim_stain")));
      both(2, CEILING, 6, (u, y, v) => L.set(u, y, v, B("lim_fluoro_dead")));
      both(1, F + 1, 8, (u, y, v) => L.furn("plant_ficus", u, y, v, 2));
      L.box(9, F, 1, 9, F, L.D - 2, B("lim_carpet_damp"));
    },
  },
  {
    id: "swallowed", label: "the room that is swallowing its furniture", weight: 2, size: [14, 12],
    blurb: "Chairs, a table and a sofa half sunk into the carpet, a pair of shoes poking up out of it, a couch pushed halfway into the wall.",
    spot: [7, 10, 0],
    draw(L, P) {
      L.room({doors: [[2, 6, 2], [1, 5, 2]], every: 5});
      for (const [key, u, v, f] of [["table_dining_oak", 5, 4, 0], ["chair_office_black", 4, 4, 1], ["chair_office_black", 6, 5, 3], ["sofa_gray", 9, 7, 3], ["desk_pc_white", 2, 8, 0], ["armchair_red", 10, 3, 2]]) {
        L.set(u, F + 1, v, B(sunkKey(key))); void f;
      }
      for (let k = 0; k < 4; k++) L.set(2 + Math.floor(P.rnd() * (L.W - 4)), F + 1, 2 + Math.floor(P.rnd() * (L.D - 4)), B("lim_shoes"));
      L.furn("sofa_gray", 0, F + 1, 6, 1); L.furn("sofa_gray", 0, F + 1, 7, 1); // half inside the west wall
    },
  },
  {
    id: "ceiling_door", label: "the door in the ceiling", weight: 2, size: [10, 10],
    blurb: "A taller room with a trapdoor set in its ceiling and a ladder that stops two rungs short of it.",
    spot: [5, 8, 0],
    draw(L) {
      const top = L.room({h: 6, doors: [[2, 4, 2]], every: 4});
      L.door("trapdoor_oak", 4, top - 1, 4, 0);
      for (let y = F + 1; y <= top - 4; y++) L.set(4, y, 1, L.face("ladder", 2));
      L.box(4, top, 4, 4, top + 3, 4, 0); L.set(4, top + 4, 4, B("lim_void"));
    },
  },
  {
    id: "doorways", label: "the wall of wrong doorways", weight: 2, size: [16, 12],
    blurb: "A wall across a tall room cut with doorways of every wrong size: knee-high, chin-high, one too narrow to pass, one far too tall.",
    spot: [8, 10, 0],
    draw(L) {
      const top = L.room({h: 6, doors: [[2, 7, 2], [0, 7, 2]], every: 4});
      L.box(1, F + 1, 5, L.W - 2, top - 1, 5, B("lim_wallpaper"));
      for (const [u, y0, y1, w] of [[2, F + 1, F + 1, 1], [4, F + 3, F + 3, 1], [6, F + 1, F + 2, 2], [9, F + 1, top - 1, 2], [12, F + 2, F + 4, 1], [13, F + 5, F + 5, 1]]) L.box(u, y0, 5, u + w - 1, y1, 5, 0);
    },
  },
  {
    id: "pit_grid", label: "the floor of holes", weight: 2, size: [20, 15],
    blurb: "A room whose floor is a grid of black holes with narrow strips of carpet between them, and a door on a ledge on the far side.",
    spot: [10, 13, 0],
    draw(L) {
      L.room({doors: [[2, 9, 2]], every: 4});
      for (let v = 3; v < L.D - 4; v += 3) for (let u = 1; u < L.W - 2; u += 3) { L.box(u, 6, v, u + 1, F, v + 1, B("lim_void")); L.box(u, 7, v, u + 1, F, v + 1, 0); }
      L.box(1, F + 1, 1, L.W - 2, F + 1, 1, B("lim_carpet"));
      L.door("door_oak", 9, F + 2, 0, 2);
    },
  },
  {
    id: "marks", label: "the room with marks on the walls", weight: 2, size: [12, 10],
    blurb: "Someone counted days on these walls, left handprints, and drew a window with a sun in it.",
    spot: [6, 8, 0],
    draw(L) {
      L.room({doors: [[2, 5, 2]], every: 5, light: "lim_fluoro_dim"});
      for (let u = 1; u < L.W - 1; u++) L.set(u, F + 2, 0, L.face(u % 3 === 0 ? "lim_hands" : "lim_tally", 2));
      for (let v = 1; v < L.D - 1; v++) L.set(0, F + 2, v, L.face("lim_tally", 1));
      L.set(L.W - 1, F + 2, 4, L.face("lim_drawing", 3)); L.set(L.W - 1, F + 2, 5, L.face("lim_hands", 3));
      L.furn("trash_bin", 1, F + 1, 8, 0);
    },
  },
  {
    id: "still_life", label: "the dinner that never ends", weight: 2, size: [12, 10],
    blurb: "A dining room set for a family: three pale, faceless figures sit at the table, perfectly still. The fridge hums.",
    spot: [6, 8, 0],
    draw(L) {
      L.room({doors: [[2, 5, 2]], wall: "lim_hotel_wall", every: 6});
      for (let u = 4; u <= 7; u++) L.furn("table_dining_walnut", u, F + 1, 4, 0);
      for (const [u, v] of [[4, 3], [6, 3], [5, 5]]) { L.set(u, F + 1, v, B("lim_figure_lo")); L.set(u, F + 2, v, B("lim_figure_hi")); }
      L.furn("chair_oak", 7, F + 1, 5, 0);
      L.furn("fridge", 1, F + 1, 1, 2); L.furn("lamp_pendant_white", 5, CEILING - 1, 4, 0);
    },
  },
  {
    id: "street_below", label: "the street under the floor", weight: 2, size: [18, 18],
    blurb: "A square hole in the carpet looks down onto a night street lit red, twelve blocks below. A ladder goes down to it.",
    spot: [9, 15, 0],
    draw(L) {
      L.room({doors: [[2, 8, 2], [1, 8, 2]], every: 5});
      const ground = F - 13;
      L.box(1, ground, 1, L.W - 2, F - 1, L.D - 2, 0);
      L.box(1, ground, 1, L.W - 2, ground, L.D - 2, B("basalt")); L.box(1, ground, 1, L.W - 2, ground, 4, B("concrete")); L.box(1, ground, L.D - 5, L.W - 2, ground, L.D - 2, B("concrete"));
      for (let u = 2; u < L.W - 2; u += 3) L.set(u, ground, 8, B("chalk"));
      L.box(1, ground + 1, 1, L.W - 2, ground + 6, 1, B("red_brick"));
      for (const u of [3, 8, 13]) L.box(u, ground + 2, 1, u + 1, ground + 3, 1, B("glass_amber"));
      for (const u of [3, 14]) { L.box(u, ground + 1, 4, u, ground + 4, 4, B("lim_stop_post")); L.set(u, ground + 5, 4, B("lim_red_lamp")); }
      L.box(1, F, 1, L.W - 2, F, L.D - 2, B("lim_carpet")); L.box(6, F, 6, 11, F, 11, 0); // the floor over the street, and the hole in it
      for (let y = ground + 1; y <= F; y++) L.set(6, y, 11, L.face("ladder", 0));
      L.set(6, F, 11, 0);
    },
  },
  {
    id: "half_kitchen", label: "the kitchen with parts missing", weight: 2, size: [12, 10],
    blurb: "Cabinets, a hood and a sink, but no stove under the hood; a table far too tall to sit at.",
    spot: [8, 8, 0], focus: [5, 3],
    draw(L) {
      L.room({doors: [[2, 5, 2]], floor: "tile_checker", every: 5});
      for (let u = 2; u <= 8; u++) { if (u !== 5) L.furn("counter_white", u, F + 1, 1, 2); L.furn("cabinet_wall_white", u, F + 3, 1, 2); }
      L.furn("range_hood", 5, F + 3, 1, 2); L.furn("sink_kitchen_white", 3, F + 1, 1, 2);
      for (const y of [F + 1, F + 2]) for (let u = 4; u <= 6; u++) L.furn("table_dining_white", u, y, 5, 0);
      L.furn("fridge", 9, F + 1, 1, 2);
    },
  },
  {
    id: "panelled", label: "the wood-panelled corridor", weight: 2, size: [6, 30],
    blurb: "The yellow gives way to dark wood panelling for one corridor, lit by a single warm lamp, then the yellow comes back.",
    spot: [2, 28, 0], focus: [2, 15],
    draw(L) {
      L.room({doors: [[0, 2, 2], [2, 2, 2]], wall: "panelled_oak", floor: "parquet_dark", light: null});
      L.box(1, F + 1, 1, 1, CEILING - 1, L.D - 2, B("panelled_oak")); L.box(L.W - 2, F + 1, 1, L.W - 2, CEILING - 1, L.D - 2, B("panelled_oak"));
      L.furn("lamp_floor_brass", 2, F + 1, 15, 0);
      L.set(3, CEILING, 6, B("lim_fluoro_dead"));
    },
  },
  {
    id: "tilted", label: "the tilted corridor", weight: 2, size: [6, 30],
    blurb: "A corridor whose floor leans steeply to one side while the walls and ceiling stay straight, so your head nearly brushes the tiles.",
    spot: [1, 28, 0], focus: [3, 15],
    draw(L) {
      L.room({doors: [[0, 1, 4], [2, 1, 4]], every: 6});
      L.box(2, F + 1, 1, 2, F + 1, L.D - 2, B("plaster_yellow_slab")); L.box(3, F + 1, 1, 3, F + 1, L.D - 2, B("plaster_yellow"));
      L.box(4, F + 1, 1, 4, F + 1, L.D - 2, B("plaster_yellow")); L.box(4, F + 2, 1, 4, F + 2, L.D - 2, B("plaster_yellow_slab"));
      L.box(2, F, 1, 4, F, L.D - 2, B("lim_carpet"));
    },
  },
  {
    id: "misplaced", label: "the room of things from outside", weight: 2, size: [14, 12],
    blurb: "A lit holiday tree, a stop sign, heaps of laundry and a cardboard figure that keeps saying hello: things that do not belong indoors.",
    spot: [7, 10, 0],
    draw(L) {
      L.room({doors: [[2, 6, 2], [3, 5, 2]], every: 5});
      const leaves = B("pine_leaves");
      for (let y = 0; y < 3; y++) L.box(3 - (2 - y), F + 1 + y, 3 - (2 - y), 3 + (2 - y), F + 1 + y, 3 + (2 - y), leaves);
      L.set(3, F + 1, 3, B("pine_log"));
      for (const [u, y, v, k] of [[2, F + 1, 2, "red"], [4, F + 2, 3, "warm"], [3, F + 3, 4, "blue"], [5, F + 1, 4, "green"]]) L.set(u, y, v, B(`fairy_${k}`));
      L.set(10, F + 1, 2, B("lim_stop_post")); L.set(10, F + 2, 2, L.axis("lim_stop_sign", 0));
      L.set(10, F + 1, 7, L.axis("lim_standee_lo", 0)); L.set(10, F + 2, 7, L.axis("lim_standee_hi", 0));
      for (const [u, v, k] of [[2, 8, "carpet_white"], [3, 8, "carpet_blue"], [2, 9, "carpet_red"], [5, 9, "carpet_white"]]) L.set(u, F + 1, v, B(k));
    },
  },
  {
    id: "way_out", label: "the way out", weight: 0.6, size: [10, 10],
    blurb: "A short passage that ends in white light under a working exit sign. Walk into the light to go home.",
    spot: [4, 8, 0], focus: [4, 1],
    draw(L) {
      L.room({doors: [[2, 4, 2]], every: 4});
      L.box(0, F + 1, 0, L.W - 1, CEILING - 1, 3, B("lim_drywall"));
      L.box(4, F + 1, 1, 4, F + 2, 3, 0); L.box(4, F + 1, 1, 4, F + 2, 1, B("lim_way_out")); // a passage through the drywall, light at its end
      L.set(4, CEILING - 1, 4, L.axis("lim_exit_sign", 0));
    },
  },
  ...LINK_PIECES, // the ways to the other levels (levels/links.js): weight 0, gen.js picks them in its own pass
];

/** The pieces by id. */
export const PIECE_BY_ID = Object.fromEntries(PIECES.map(p => [p.id, p]));
/** Pieces a piece cell can get (the first room only comes at the arrival cell), and the sum of their weights. */
export const PICKABLE = PIECES.filter(p => p.weight > 0);
export const PICK_TOTAL = PICKABLE.reduce((s, p) => s + p.weight, 0);
