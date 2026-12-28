/**
 * More showroom room sets for the grown Nookery, added to the old 16 (superstore/rooms.js). A set is a function of the room api (rooms.js roomApi): a room is
 * 7 x 7 (local u 0..6 across, v 0..6 into the room, v = 0 the open front next to the corridor, the back wall at v = 7); a piece at facing 0 shows its front to the
 * corridor; pieces on the back wall hang at v = 6, on the left wall (u = 0) look toward facing 1, on the right wall (u = 6) toward facing 3. Rugs are floor
 * patches (`patch`) and pattern pieces (`rug`) on the cells the furniture leaves free.
 *
 * Every set tells a small story with its details (a note in each docstring) and carries price tags like the real store's room settings. The 15 sets here and the
 * 16 old ones make 31. Kitchens come in four styles (the old `kitchen`, `kitchenGalley`, `kitchenCountry`, `kitchenModern`).
 */
import {SETS_BY_NAME} from "../rooms.js";
import {pick} from "../../structures/kit.js";

/** y offsets above the floor block + 1: counter top, wall cabinets. */
const ON_TOP = 1, WALL_CABINET = 2, LAST = 6;

/** Pure function. A pick from a list by a random float. @example choose(["a", "b"], 0.9) // "b" */
const choose = (list, x) => list[Math.floor(x * list.length) % list.length];

/** Command. Price tags: one on each of the given [u, v] cells (on a table or counter top), of a price tier from the room's random draw. */
function tags(r, cells) {
  const tier = ["price_tag_9", "price_tag_29", "price_tag_49", "price_tag_99"];
  cells.forEach(([u, v, dy = ON_TOP], i) => r.put(u, v, choose(tier, (r.rnd() + i * 0.37) % 1), 0, dy));
}

/** Galley kitchen in white: two runs of units facing each other with a one block aisle; the story is a late supper (a pan on the stove, one mug, the light over the sink on). */
function kitchenGalley(r) {
  const {pal} = r;
  r.patch(0, 0, 6, 6, "slate_tile");
  r.row(0, 6, ["fridge", "counter_drawers_white", "sink_kitchen_white", "counter_white", "stove_lit", "counter_white", "counter_drawers_white"]);
  r.row(1, 6, ["cabinet_wall_white", "cabinet_wall_white", null, "range_hood", "cabinet_wall_white", "cabinet_wall_white"], 0, WALL_CABINET);
  r.row(1, 4, ["counter_white", "counter_drawers_white", null, "counter_white", "counter_drawers_white"], 2);
  r.put(1, 4, "microwave", 2, ON_TOP); r.put(5, 4, "coffee_machine", 2, ON_TOP);
  r.put(3, 6, "goods_pans", 0, ON_TOP); r.put(2, 6, "goods_mugs", 0, ON_TOP);
  r.put(0, 2, "trash_bin", 1); r.put(LAST, 2, "plant_succulent", 3); r.put(LAST, 1, "washing_machine", 3);
  r.hang(2, 5, "lamp_pendant_white"); r.hang(4, 5, "lamp_pendant_white");
  tags(r, [[1, 4, ON_TOP + 1], [5, 6, ON_TOP + 1]]);
}

/** Country kitchen in oak: open shelves, a round table with two chairs, a hanging plant, a check rug; the story is Sunday baking (flour bag, loaf, a recipe poster). */
function kitchenCountry(r) {
  const set = r.set;
  r.patch(0, 0, 6, 6, "oak_planks");
  r.row(0, 6, ["fridge", "counter_oak", "sink_kitchen_oak", "counter_oak", "stove", "counter_oak", "counter_drawers_oak"]);
  r.row(1, 6, ["shelf_wall_oak", "shelf_wall_oak", null, "range_hood", "shelf_wall_oak", "shelf_wall_oak"], 0, WALL_CABINET);
  r.row(1, 6, ["goods_mugs", null, "goods_pans", null, "goods_candles", "goods_towels"], 0, WALL_CABINET + 1);
  r.put(3, 3, "table_round_oak"); r.put(2, 3, "chair_oak", 1); r.put(4, 3, "chair_oak", 3);
  r.put(3, 3, "goods_plants", 0, ON_TOP);
  r.put(0, 2, set.dresser, 1); r.put(0, 2, "clock_dark", 1, WALL_CABINET); r.put(0, 4, "plant_ficus", 1);
  r.put(LAST, 1, "plant_bush"); r.put(LAST, 4, "trunk", 3);
  r.hang(1, 3, "hanging_plant"); r.hang(5, 3, "lamp_paper_ball");
  r.rug(2, 1, 4, 5, "rug_check");
  r.art(1, 2, "poster_sun");
  tags(r, [[3, 3, ON_TOP + 1], [3, 6, ON_TOP + 1]]);
}

/** Modern kitchen with black counters: a long island with three bar stools, tall black fridge, a pendant over each stool; the story is a dinner party (glasses laid out, one empty stool pushed back). */
function kitchenModern(r) {
  r.patch(0, 0, 6, 6, "polished");
  r.row(0, 6, ["fridge_black", "counter_drawers_white", "counter_black", "sink_kitchen_white", "stove_lit", "counter_black", "fridge_black"]);
  r.row(1, 6, ["cabinet_wall_black", "cabinet_wall_black", null, "range_hood", "cabinet_wall_black", "cabinet_wall_black"], 0, WALL_CABINET);
  r.row(1, 3, ["counter_black", "kitchen_island", "kitchen_island", "kitchen_island", "counter_black"], 0);
  for (const u of [2, 3, 4]) r.put(u, 2, "stool_bar_black", 0);
  r.put(3, 2, "stool_bar_black", 3); // pushed back
  r.put(2, 3, "goods_mugs", 0, ON_TOP); r.put(4, 3, "goods_candles", 0, ON_TOP);
  r.put(0, 4, "coffee_machine", 1, ON_TOP);
  r.hang(2, 3, "lamp_pendant_brass"); r.hang(3, 3, "lamp_pendant_brass"); r.hang(4, 3, "lamp_pendant_brass");
  r.put(LAST, 2, "plant_snake"); r.art(3, 1, "picture_abstract");
  tags(r, [[2, 3, ON_TOP + 1], [4, 6, ON_TOP + 1]]);
}

/** Balcony: a deck with two chairs and a round table, planters of flowers along the wall, a hanging lantern and plants; the story is a cold cup of tea and a book left open (a lamp is on). */
function balcony(r) {
  r.patch(0, 0, 6, 6, "oak_planks");
  r.window(1, 5, "white");
  r.row(0, 6, ["planter_box", "plant_blooms_red", "planter_box", "plant_blooms_yellow", "planter_box", "plant_blooms_purple", "planter_box"]);
  r.put(2, 3, "chair_dining_rattan", 1); r.put(4, 3, "chair_dining_rattan", 3); r.put(3, 3, "table_side_round"); r.put(3, 3, "goods_mugs", 0, ON_TOP);
  r.put(0, 1, "plant_palm"); r.put(LAST, 1, "plant_bamboo"); r.put(0, 5, "plant_fern", 1); r.put(LAST, 5, "plant_cactus", 3);
  r.put(1, 2, "lamp_floor_teal"); r.put(5, 2, "bench_oak", 3);
  r.hang(1, 4, "hanging_plant"); r.hang(5, 4, "hanging_plant"); r.hang(3, 2, "lamp_paper_ball");
  r.rug(2, 2, 4, 4, "rug_stripe");
  tags(r, [[3, 3, ON_TOP + 1]]);
}

/** Hallway: a runner down the middle, wardrobes and a shoe rack on the left, a console with a mirror on the right, coats on the rack; the story is muddy boots by the door and an umbrella still dripping. */
function hallway(r) {
  const {pal, set} = r;
  r.patch(2, 0, 4, 6, "fluff_gray");
  r.col(0, 1, [set.wardrobe, set.wardrobe, "shoe_rack", set.wardrobe], 1);
  r.put(0, 5, "coat_rack", 1); r.put(0, 6, "plant_ficus");
  r.col(LAST, 1, ["table_console", "umbrella_stand", "table_console"], 3);
  r.put(LAST, 1, "mirror_black", 3, 1); r.put(LAST, 3, "mirror", 3, 1); r.put(LAST, 1, "lamp_table_white", 3, ON_TOP + 1);
  r.put(3, 6, set.dresser); r.put(3, 6, "mirror_standing", 0, 1); r.put(3, 6, "lamp_table_coral", 0, ON_TOP + 1);
  r.put(LAST, 5, "plant_orchid", 3); r.put(1, 0, "trash_bin");
  r.art(2, 2, pal.art[0]); r.art(4, 2, pal.art[1]);
  r.hang(3, 2, "lamp_pendant_brass"); r.hang(3, 5, "lamp_pendant_brass");
  r.rug(3, 0, 3, 6, "rug_stripe");
  tags(r, [[3, 6, ON_TOP + 2]]);
}

/** Laundry room: two washing machines, a folding counter, a drying space with towel rails, baskets; the story is a basket of one-sock-each pairs and a forgotten red scarf in the white wash. */
function laundry(r) {
  r.patch(0, 0, 6, 6, "slate_tile");
  r.col(0, 1, ["washing_machine", "washing_machine", "laundry_basket", "laundry_basket"], 1);
  r.row(1, 6, ["counter_white", "counter_white", "counter_drawers_white", "counter_white", "sink_bath"]);
  r.row(1, 6, ["cabinet_wall_white", "cabinet_wall_white", "cabinet_wall_white", "cabinet_wall_white", "cabinet_wall_white"], 0, WALL_CABINET);
  r.put(2, 6, "goods_towels", 0, ON_TOP); r.put(4, 6, "goods_towels", 0, ON_TOP);
  r.put(LAST, 1, "towel_rail_white", 3, 1); r.put(LAST, 2, "towel_rail_teal", 3, 1); r.put(LAST, 3, "towel_rail_white", 3, 1);
  r.put(4, 3, "table_side_white"); r.put(4, 3, "cushion_red", 0, ON_TOP);
  r.put(2, 3, "stool_white"); r.put(6, 5, "trash_bin", 3); r.put(5, 0, "plant_succulent");
  r.hang(2, 3, "lamp_pendant_white"); r.hang(4, 3, "lamp_pendant_white");
  tags(r, [[2, 6, ON_TOP + 1]]);
}

/** Walk-in wardrobe: wardrobes along the back and both side walls, a dresser island with drawers, a standing mirror, shoes; the story is an open suitcase (a trunk) half packed for a trip. */
function walkInWardrobe(r) {
  const {set} = r;
  r.patch(1, 0, 5, 6, "fluff_white");
  for (let u = 0; u <= LAST; u++) r.put(u, 6, u % 3 === 1 ? set.dresser : set.wardrobe);
  r.col(0, 1, [set.wardrobe, set.wardrobe, set.wardrobe, "shoe_rack"], 1);
  r.col(LAST, 1, [set.wardrobe, set.wardrobe, set.wardrobe, "shoe_rack"], 3);
  r.put(3, 3, set.dresser); r.put(3, 3, "goods_towels", 0, ON_TOP); r.put(2, 3, "ottoman_gray"); r.put(4, 3, "ottoman_gray");
  r.put(3, 1, "mirror_standing"); r.put(5, 5, "trunk", 2); r.put(1, 5, "laundry_basket");
  r.hang(3, 3, "lamp_pendant_white"); r.hang(1, 2, "lamp_paper_ball"); r.hang(5, 2, "lamp_paper_ball");
  tags(r, [[3, 3, ON_TOP + 1]]);
}

/** Guest bedroom: a single bed with a quilt, nightstand with a lamp, a bookcase, a chair with a folded blanket; the story is a made-up bed waiting for someone, a welcome note (a poster) over it. */
function guestBed(r) {
  const {pal, set} = r;
  r.patch(1, 1, 5, 5, "fluff_white");
  r.window(1, 3, pal.curtain);
  r.put(4, 6, `bed_single_${pal.bed}_head`); r.put(4, 5, `bed_single_${pal.bed}_foot`);
  r.put(5, 6, set.night); r.put(5, 6, "lamp_table_blue", 0, ON_TOP);
  r.put(0, 4, set.bookcase, 1); r.put(0, 5, set.bookcase, 1);
  r.put(1, 2, "chair_rocking", 0); r.put(1, 2, "cushion_teal", 0, ON_TOP);
  r.put(LAST, 2, "trunk", 3); r.put(0, 1, "plant_orchid"); r.put(3, 0, "plant_fern");
  r.art(4, 2, "poster_mountain"); r.hang(3, 3, "lamp_paper_ball");
  r.rug(1, 1, 5, 4, pal.rug);
  tags(r, [[5, 6, ON_TOP + 1]]);
}

/** Reading nook: bookcases on three sides, two armchairs and a side table with a lamp, a candle; the story is a half-read pile of books and a clock that says it is far too late. */
function readingNook(r) {
  const {pal, set} = r;
  r.patch(1, 1, 5, 5, "fluff_red");
  for (const u of [1, 2, 4, 5]) r.put(u, 6, set.bookcase);
  r.put(3, 6, set.glass); r.put(3, 6, "clock_dark", 0, 1);
  r.col(0, 1, [set.bookcase, set.bookcase, set.bookcase], 1); r.col(LAST, 1, [set.bookcase, set.bookcase, set.bookcase], 3);
  r.put(2, 3, `armchair_${pal.arm}`, 1); r.put(4, 3, `armchair_${pal.arm}`, 3); r.put(3, 3, set.side); r.put(3, 3, "candle_holder", 0, ON_TOP);
  r.put(1, 5, "lamp_floor_brass"); r.put(5, 5, "lamp_floor_brass"); r.put(1, 0, "plant_monstera"); r.put(LAST, 5, "stool_step", 3);
  r.hang(3, 3, "lamp_pendant_brass");
  r.rug(1, 1, 5, 5, "rug_persian");
  tags(r, [[3, 3, ON_TOP + 1]]);
}

/** Craft room: two big tables, drawers of supplies, a pegboard of shelves, a rolling stool; the story is a half-finished project (a stitched bear and a tower of blocks) under a work lamp. */
function craftRoom(r) {
  const {pal, set} = r;
  r.patch(1, 1, 5, 5, "fluff_orange");
  r.put(2, 3, set.dining); r.put(4, 3, set.dining); r.put(2, 3, "lamp_desk", 0, ON_TOP); r.put(4, 3, "toy_bear", 0, ON_TOP);
  r.put(2, 2, "stool_white"); r.put(4, 2, "stool_white"); r.put(3, 5, "stool_oak", 0);
  r.row(1, 6, [set.cubes, "filing_cabinet", set.cubes, "filing_cabinet", set.cubes]);
  r.row(1, 6, ["shelf_wall_white", "shelf_wall_white", "shelf_wall_white", "shelf_wall_white", "shelf_wall_white"], 0, WALL_CABINET);
  r.put(0, 3, set.drawers ?? "counter_drawers_white", 1); r.put(0, 3, "toy_blocks", 1, ON_TOP);
  r.put(LAST, 2, "plant_succulent"); r.put(LAST, 4, "laundry_basket", 3);
  r.window(2, 4, "yellow"); r.hang(2, 3, "lamp_paper_ball"); r.hang(4, 3, "lamp_paper_ball");
  r.rug(1, 1, 5, 5, pal.rug);
  tags(r, [[2, 3, ON_TOP + 1]]);
}

/** Game room: a big screen with speakers, a corner of beanbags and a sofa, a glass table with drinks, a fish tank for calm; the story is a game paused (the TV is on) and four controllers' worth of snacks. */
function gameRoom(r) {
  const {pal, set} = r;
  r.patch(1, 1, 5, 5, "fluff_black");
  r.put(3, 6, "tv_unit_on", 0); r.put(3, 6, "tv_wall", 0, 1); r.put(2, 6, "speaker_box"); r.put(4, 6, "speaker_box");
  r.row(2, 2, [`sofa_${pal.sofa}_end_l`, `sofa_${pal.sofa}_mid`, `sofa_${pal.sofa}_end_r`], 2);
  r.put(3, 4, "table_coffee_glass"); r.put(3, 4, "goods_mugs", 0, ON_TOP);
  r.put(1, 3, "beanbag_red"); r.put(5, 3, "beanbag_blue"); r.put(1, 5, "beanbag_green");
  r.put(0, 4, "fish_tank", 1); r.put(LAST, 1, "shelf_cubes_black", 3); r.put(LAST, 2, "shelf_cubes_black", 3);
  r.art(1, 2, "poster_lines"); r.art(5, 2, "poster_mountain"); r.hang(3, 3, "lamp_paper_ball");
  r.rug(1, 1, 5, 5, "rug_dots");
  tags(r, [[3, 4, ON_TOP + 1]]);
}

/** Breakfast nook: a corner bench with a round table, a window, a counter with a coffee machine; the story is a Saturday morning (two cups, a plate of toast: the jam jar is open). */
function breakfastNook(r) {
  const {pal, set} = r;
  r.patch(1, 1, 5, 5, "fluff_white");
  r.window(1, 5, pal.curtain);
  r.row(1, 5, ["bench_cushion", "bench_cushion", null, null, "bench_cushion"], 0);
  r.put(3, 4, "table_round_white"); r.put(3, 4, "goods_mugs", 0, ON_TOP); r.put(3, 3, "chair_white", 2); r.put(2, 3, "chair_white", 1);
  r.row(0, 6, ["fridge", "counter_white", "counter_white", "counter_drawers_white", "counter_white"]); r.put(2, 6, "coffee_machine", 0, ON_TOP + 0);
  r.put(LAST, 2, "plant_bush"); r.put(0, 1, "plant_ficus_white"); r.put(LAST, 4, set.side, 3); r.put(LAST, 4, "lamp_table_coral", 3, ON_TOP);
  r.hang(3, 4, "lamp_pendant_white"); r.rug(2, 2, 4, 5, "rug_stripe");
  tags(r, [[3, 4, ON_TOP + 1]]);
}

/** Dorm room: two single beds against opposite walls, two desks with chairs, a shared wardrobe, a mini fridge; the story is two roommates (one tidy side, one messy: a laundry basket, a poster crooked). */
function dorm(r) {
  const {pal, set} = r;
  r.patch(1, 1, 5, 5, "fluff_gray");
  r.window(2, 4, "gray");
  r.put(1, 6, `bed_single_${pal.bed}_head`); r.put(1, 5, `bed_single_${pal.bed}_foot`);
  r.put(5, 6, "bed_single_yellow_head"); r.put(5, 5, "bed_single_yellow_foot");
  r.put(0, 2, set.desk, 1); r.put(0, 2, "lamp_desk", 1, ON_TOP + 0); r.put(1, 2, "chair_office_blue", 3);
  r.put(LAST, 2, set.desk, 3); r.put(5, 2, "chair_office_red", 1); r.put(LAST, 3, "laundry_basket", 3); r.put(LAST, 4, "toy_chest", 3);
  r.put(3, 6, set.wardrobe); r.put(0, 4, "fridge", 1); r.art(1, 1, "poster_mountain"); r.art(5, 1, "poster_lines");
  r.hang(3, 3, "lamp_paper_ball");
  tags(r, [[0, 2, ON_TOP + 1]]);
}

/** Shared kids' room with two bunk beds, a toy chest, a table with chairs, a rug with a road on it; the story is a night light still on (a blue lamp) and a bear tucked into the bottom bunk. */
function bunkRoom(r) {
  r.patch(1, 1, 5, 5, "fluff_blue");
  r.window(2, 4, "yellow");
  r.put(1, 6, "bunk_low"); r.put(1, 6, "bunk_up", 0, 1); r.put(5, 6, "bunk_low"); r.put(5, 6, "bunk_up", 0, 1);
  r.put(1, 5, "toy_bear", 0); r.put(3, 6, "toy_chest"); r.put(3, 6, "lamp_table_blue", 0, ON_TOP + 1);
  r.put(3, 3, "kids_table"); r.put(2, 3, "kids_chair", 1); r.put(4, 3, "kids_chair", 3); r.put(3, 3, "toy_blocks", 0, ON_TOP);
  r.put(0, 1, "shelf_cubes_white", 1); r.put(LAST, 1, "shelf_cubes_white", 3);
  r.art(3, 2, "poster_sun"); r.hang(3, 3, "lamp_paper_ball");
  r.rug(1, 1, 5, 4, "rug_kids");
  tags(r, [[3, 6, ON_TOP + 2]]);
}

/** Pantry: floor-to-ceiling shelves of goods in every colour, a step stool, crates, a trolley; the story is a stocked shop in a home (labels, candles for a power cut, a jar of everything). */
function pantry(r) {
  r.patch(0, 0, 6, 6, "slate_tile");
  for (let u = 0; u <= LAST; u++) { r.put(u, 6, "shelf_cubes_white"); r.put(u, 6, ["goods_mugs", "goods_candles", "goods_pans", "goods_towels", "goods_plants", "goods_toys", "goods_candles"][u], 0, ON_TOP); r.put(u, 6, "goods_pans", 0, ON_TOP + 1); }
  r.col(0, 1, ["shelf_cubes_white", "shelf_cubes_white", "shelf_cubes_white"], 1); r.col(LAST, 1, ["shelf_cubes_white", "shelf_cubes_white", "shelf_cubes_white"], 3);
  for (let v = 1; v <= 3; v++) { r.put(0, v, "goods_candles", 1, ON_TOP); r.put(LAST, v, "goods_mugs", 3, ON_TOP); }
  r.put(3, 3, "stool_step"); r.put(2, 2, "trunk"); r.put(4, 2, "trunk"); r.put(3, 0, "shopping_trolley", 2);
  r.hang(3, 3, "lamp_pendant_white"); r.hang(3, 1, "lamp_paper_ball");
  tags(r, [[2, 6, ON_TOP + 2], [4, 6, ON_TOP + 2]]);
}

/** The new sets by name. */
export const GRAND_SETS = {kitchenGalley, kitchenCountry, kitchenModern, balcony, hallway, laundry, walkInWardrobe, guestBed, readingNook, craftRoom, gameRoom, breakfastNook, dorm, bunkRoom, pantry};
Object.assign(SETS_BY_NAME, GRAND_SETS); // rooms.js drawRoom finds sets here; the old plan keeps its own list (ROOM_SETS), so worlds of older eras do not change
/** Every set the grown store plans rooms with: the old ordinary ones and the new ones (never `passage`, which is only for shortcut rooms). */
export const GRAND_ROOM_SETS = Object.keys(SETS_BY_NAME).filter(n => n !== "passage");
/** Pure function. A pick helper kept for the sets that pick a colour. @example pickOf(["a", "b"], 3) // "b" */
export const pickOf = pick;
