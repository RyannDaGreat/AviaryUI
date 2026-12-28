/**
 * Box models of the Amateria machine blocks (owner msg R173: "Amateria has many blocks that really shouldn't have been skewed cubes"). Every model is a
 * list of boxes in sixteenths of a block, `[x0, y0, z0, x1, y1, z1, layers]`, where `layers` is the six tile layers of the box (+x, -x, top, bottom, +z, -z).
 * The tiles are the ones Amateria already has (no new tile layer): a box takes the tile of an existing block.
 *
 * Cube test (p_grand rule 9), answer per block:
 *   amt_seal        door leaf in a frame with studs (a door is not a cube)         amt_cradle   dished pad with rivets
 *   amt_ride_lamp   foot, stem, glass bulb in a cage, cap, finial                  amt_hoop*    thin ring segment (4 wide) the orb passes through
 *   amt_flip_*      stepped paddle on a pivot, one pixel proud of the board        amt_pan      bowl on four chains with a ring
 *   amt_orb_weight  faceted glass ball on a hook                                   amt_dial_*   drum on a base with a raised pointer
 *   amt_lever*      base plate, arm and knob (the arm leans back or forward)       amt_peg_*    plate with a pin as tall as the setting
 *   amt_slot_*      plate with a weight disc (wood, bronze, lead)                  amt_hook_*   plate with a notched wheel
 *   amt_drum        octagonal drum with a skin                                     amt_board, amt_glyph_*, amt_lacquer, amt_gold: stay cubes (wall, panel, trim)
 * Pure data, no DOM.
 */

/**
 * Pure function. The six layers of a box that shows one tile on every face, or a tile on top and another on the other faces.
 *
 * @param {(tile: string) => number} layerOf - tile layer of a tile name
 * @param {string} side - tile name of the sides @param {string} [top] @param {string} [bottom]
 * @returns {number[]} six layers
 * @example faces(k => k.length, "amt_gold").length // 6
 */
export const faces = (layerOf, side, top = side, bottom = side) => [side, side, top, bottom, side, side].map(layerOf);

/**
 * Pure function. The model of every reshaped Amateria block, by block key.
 *
 * @param {(tile: string) => number} layerOf - tile layer of a tile name
 * @returns {Record<string, number[][]>}
 * @example Object.keys(amateriaModels(() => 1)).includes("amt_seal") // true
 */
export function amateriaModels(layerOf) {
  const gold = faces(layerOf, "amt_gold"), lacquer = faces(layerOf, "amt_lacquer"), board = faces(layerOf, "amt_board");
  const models = {};

  // the door: a recessed leaf between frame posts, with a rail at the top and the bottom of each block and a stud on both faces
  models.amt_seal = [
    [1, 0, 4, 15, 16, 12, faces(layerOf, "amt_seal")],
    [0, 0, 3, 2, 16, 13, lacquer], [14, 0, 3, 16, 16, 13, lacquer],
    [2, 14, 3, 14, 16, 13, lacquer], [2, 0, 3, 14, 2, 13, lacquer],
    [7, 7, 3, 9, 9, 4, gold], [7, 7, 12, 9, 9, 13, gold],
  ];
  // the cradle pad: a dished pad (the teal glass sits in the dish) with four rivets
  models.amt_cradle = [
    [0, 0, 0, 16, 13, 16, faces(layerOf, "amt_board", "amt_board", "amt_board")],
    [1, 13, 1, 15, 14, 15, faces(layerOf, "amt_gold", "amt_cradle")],
    [0, 13, 0, 2, 15, 2, gold], [14, 13, 0, 16, 15, 2, gold], [0, 13, 14, 2, 15, 16, gold], [14, 13, 14, 16, 15, 16, gold],
  ];
  // the blue lamp: foot, stem, a glass bulb inside a four-post cage, cap and finial
  const bulb = faces(layerOf, "amt_ride_lamp");
  models.amt_ride_lamp = [
    [4, 0, 4, 12, 3, 12, gold], [6, 3, 6, 10, 5, 10, gold],
    [5, 5, 5, 11, 13, 11, bulb],
    [4, 5, 4, 5, 13, 5, gold], [11, 5, 4, 12, 13, 5, gold], [4, 5, 11, 5, 13, 12, gold], [11, 5, 11, 12, 13, 12, gold],
    [3, 13, 3, 13, 15, 13, gold], [7, 15, 7, 9, 16, 9, gold],
  ];
  models.amt_ride_lamp_off = models.amt_ride_lamp.map(b => b.length === 7 && b[6] === bulb ? [...b.slice(0, 6), faces(layerOf, "amt_glyph_off")] : b);
  // the singing hoop: a thin ring segment, as wide as the orb's track, a bar a little in from each side so the ring has an edge
  for (const [key, tile] of [["amt_hoop", "amt_hoop"], ["amt_hoop_lit", "amt_hoop_lit"], ["amt_hoop_bad", "amt_hoop_bad"]]) {
    models[key] = [[6, 0, 2, 10, 16, 14, faces(layerOf, tile)], [5, 0, 4, 11, 16, 12, faces(layerOf, tile)]];
  }
  // the flippers: a paddle of five steps leaning left or right and falling toward its tip, a gold pivot on the board side, one pixel proud of the board
  for (const [key, right] of [["amt_flip_l", false], ["amt_flip_r", true]]) {
    const paddle = [0, 1, 2, 3, 4].map(k => {
      const u0 = 1 + k * 3, drop = 11 - k * 2, z0 = right ? 16 - (u0 + 3) : u0; // the paddle falls toward its tip; the board's right is -z, and the wall is on the -x side
      return [0, drop, z0, 4, drop + 3, z0 + 3, gold];
    });
    models[key] = [...paddle, [0, 6, 6, 5, 10, 10, faces(layerOf, "amt_lacquer")]];
  }
  // the weighbridge's pan and glass weight
  const bronze = faces(layerOf, "amt_pan", "amt_pan");
  models.amt_pan = [
    [2, 2, 2, 14, 5, 14, bronze], [1, 5, 1, 15, 7, 15, bronze], [3, 7, 3, 13, 8, 13, faces(layerOf, "amt_pan")],
    [2, 8, 2, 3, 14, 3, board], [13, 8, 2, 14, 14, 3, board], [2, 8, 13, 3, 14, 14, board], [13, 8, 13, 14, 14, 14, board],
    [5, 14, 5, 11, 15, 11, gold], [7, 15, 7, 9, 16, 9, gold],
  ];
  const glass = faces(layerOf, "amt_orb_glass");
  models.amt_orb_weight = [
    [7, 13, 7, 9, 16, 9, gold], [5, 2, 5, 11, 13, 11, glass], [3, 4, 5, 13, 11, 11, glass], [5, 4, 3, 11, 11, 13, glass], [4, 3, 4, 12, 12, 12, glass],
  ];
  // the dials: a round foot, a drum, and a pointer on top that points left, straight (north) or right
  for (const [k, pointer] of [["l", [2, 12, 7, 8, 13, 9]], ["s", [7, 12, 2, 9, 13, 8]], ["r", [8, 12, 7, 14, 13, 9]]]) {
    const drum = faces(layerOf, `amt_dial_${k}`, k === "s" ? "amt_dial_top" : "amt_gold", "amt_gold"); // the top tile paints a pointer that points north, so only the straight dial shows it
    models[`amt_dial_${k}`] = [
      [2, 0, 2, 14, 2, 14, gold], [3, 2, 3, 13, 11, 13, drum], [2, 4, 3, 14, 9, 13, drum], [3, 4, 2, 13, 9, 14, drum],
      [3, 11, 3, 13, 12, 13, k === "s" ? faces(layerOf, "amt_dial_top") : gold], [...pointer, faces(layerOf, "amt_glyph_off")],
    ];
  }
  // the levers: a base plate, an arm that leans back (waiting) or forward (pulled), a knob
  for (const [key, lean] of [["amt_lever", -1], ["amt_lever_down", 1]]) {
    models[key] = [
      [4, 0, 4, 12, 2, 12, board], [7, 2, 7, 9, 4, 9, gold],
      [7, 4, 7 + lean, 9, 8, 9 + lean, gold], [7, 8, 7 + 2 * lean, 9, 11, 9 + 2 * lean, gold], [6, 11, 6 + 3 * lean, 10, 14, 10 + 3 * lean, faces(layerOf, "amt_lacquer")],
    ];
  }
  // the pegs: a plate with a pin as tall as the setting (low 3, middle 6, high 9) in the colour of the pitch
  ["low", "middle", "high"].forEach((n, k) => {
    models[`amt_peg_${k}`] = [[1, 0, 1, 15, 4, 15, faces(layerOf, "oak_planks", `amt_peg_${k}`)], [6, 4, 6, 10, 4 + 3 + k * 3, 10, faces(layerOf, `amt_peg_${k}`)], [5, 4, 5, 11, 5, 11, gold]];
  });
  // the pan slots: a plate with a weight disc on it (none when empty)
  [0, 1, 2, 3].forEach(k => {
    models[`amt_slot_${k}`] = [[1, 0, 1, 15, 4, 15, faces(layerOf, "oak_planks", `amt_slot_${k}`)], ...(k ? [[4, 4, 4, 12, 8, 12, faces(layerOf, `amt_slot_${k}`)]] : [[3, 4, 3, 13, 5, 13, faces(layerOf, "amt_slot_0")]])];
  });
  // the hook wheel: a plate with a raised brass wheel
  [1, 2, 3].forEach(k => { models[`amt_hook_${k}`] = [[1, 0, 1, 15, 4, 15, faces(layerOf, "oak_planks", `amt_hook_${k}`)], [3, 4, 3, 13, 7, 13, faces(layerOf, `amt_hook_${k}`)], [7, 7, 7, 9, 9, 9, gold]]; });
  // the music drum: an octagonal body with a skin
  models.amt_drum = [
    [3, 0, 2, 13, 10, 14, faces(layerOf, "amt_drum_side", "amt_drum_top")], [2, 0, 3, 14, 10, 13, faces(layerOf, "amt_drum_side", "amt_drum_top")],
    [3, 10, 3, 13, 11, 13, faces(layerOf, "amt_drum_top", "amt_drum_top")],
  ];
  return models;
}
