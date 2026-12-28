/**
 * Blocks and tiles of the Terror Hotel: damask wallpapers (red, green, blue, plum), mahogany panelling, four carpets with a gold border, a
 * coffered ceiling, the dark plaster the walls are cut from, a warm lamp, a pale steam lamp. Everything else is the game's marble, brass,
 * parquet, glass, doors and furniture. Red and gold, walnut and marble: nothing in it is yellow.
 */
import {darken, lighten, mix} from "../../../textures/color.js";

const SIZE = 16, LAST = SIZE - 1;
const GOLD = [204, 160, 74], GOLD_DARK = [140, 104, 44];
/** Wallpaper and carpet base colours, by name. */
const COLOURS = {
  red: {wall: [122, 28, 36], carpet: [116, 22, 32], hex: "#7a1c24"},
  green: {wall: [30, 82, 58], carpet: [26, 78, 54], hex: "#1e523a"},
  blue: {wall: [34, 52, 98], carpet: [30, 46, 100], hex: "#223462"},
  plum: {wall: [88, 36, 84], carpet: [84, 30, 80], hex: "#582454"},
};
const MAHOGANY = [92, 38, 28], DARK_PLASTER = [58, 42, 36], WALNUT = [64, 38, 24];
/** Light of the warm lamp and of the steam lamp (0..15), and their colours. */
const LAMP = {warm: 13, steam: 12}, LAMP_COLOUR = {warm: "#ffc47a", steam: "#d8e6e0"};

/** Command. Registers the hotel's blocks. @param {Function} def @param {object} own */
export function hotelBlocks(def, own) {
  const wall = {...own, hardness: 1, sound: "cloth"};
  for (const [name, c] of Object.entries(COLOURS)) {
    def(`lvl_damask_${name}`, `${name[0].toUpperCase()}${name.slice(1)} Damask`, `lvl_damask_${name}`, {...wall, color: c.hex});
    def(`lvl_carpet_${name}`, `${name[0].toUpperCase()}${name.slice(1)} Carpet`, `lvl_carpet_${name}`, {...own, hardness: 0.6, sound: "cloth", color: c.hex});
  }
  def("lvl_cardgame", "Unfinished Card Game", "lvl_cardgame", {...own, shape: "carpet", boxes: [[0, 0, 0, 16, 1, 16]], solid: false, opaque: false, alpha: "cutout", replaceable: true, hardness: 0, drop: null, color: "#1c4a30"});
  def("lvl_mahogany", "Mahogany Panelling", "lvl_mahogany", {...own, hardness: 1.5, sound: "wood", color: "#5c261c"});
  def("lvl_coffer", "Coffered Ceiling", "lvl_coffer", {...own, hardness: 1, sound: "wood", color: "#402618"});
  def("lvl_hotel_dark", "Dark Plaster", "lvl_hotel_dark", {...own, hardness: 1.5, sound: "stone", color: "#3a2a24"});
  def("lvl_hotel_lamp", "Warm Lamp Glass", "lvl_hotel_lamp", {...own, hardness: 0.4, sound: "glass", color: "#ffc47a", light: LAMP.warm, lightColor: LAMP_COLOUR.warm});
  def("lvl_steam_lamp", "Steam Lamp", "lvl_steam_lamp", {...own, hardness: 0.4, sound: "glass", color: "#d8e6e0", light: LAMP.steam, lightColor: LAMP_COLOUR.steam});
}

/** Command. A damask: the base colour with a lighter diamond lattice and a thin stripe between the motifs. */
function damask(t, r, base) {
  t.each(() => { const n = (r() - 0.5) * 8; return [base[0] + n, base[1] + n, base[2] + n * 0.8]; });
  const lit = lighten(base, 0.22), shade = darken(base, 0.25);
  for (let i = 0; i < SIZE; i++) { t.set(i, i, lit); t.set(LAST - i, i, lit); }
  for (let y = 0; y < SIZE; y++) { t.set(0, y, shade); t.set(8, y, shade); }
  t.set(4, 4, lighten(base, 0.4)); t.set(12, 12, lighten(base, 0.4)); t.set(4, 12, lighten(base, 0.4)); t.set(12, 4, lighten(base, 0.4));
}

/** Command. A carpet: a base with grain, a gold line round the edge and a darker band inside it. */
function carpet(t, r, base) {
  t.each(() => { const n = (r() - 0.5) * 12; return [base[0] + n, base[1] + n, base[2] + n * 0.7]; });
  for (let i = 0; i < SIZE; i++) for (const e of [0, LAST]) { t.set(i, e, GOLD); t.set(e, i, GOLD); }
  for (let i = 1; i < LAST; i++) for (const e of [1, LAST - 1]) { t.set(i, e, darken(base, 0.35)); t.set(e, i, darken(base, 0.35)); }
}

/** Command. Mahogany panelling: upright boards with a raised panel edged by a darker line. */
function mahogany(t, r) {
  t.each((x, y) => { const n = (r() - 0.5) * 10 + (x % 8 === 0 ? -14 : 0); return [MAHOGANY[0] + n, MAHOGANY[1] + n * 0.6, MAHOGANY[2] + n * 0.5]; });
  for (let i = 2; i < LAST - 1; i++) for (const e of [2, LAST - 2]) { t.set(i, e, darken(MAHOGANY, 0.4)); t.set(e, i, darken(MAHOGANY, 0.4)); }
  for (let i = 3; i < LAST - 2; i++) { t.set(i, 3, mix(MAHOGANY, GOLD, 0.35)); }
}

/** Command. A coffered ceiling square: dark walnut with a gold line round a recessed centre. */
function coffer(t, r) {
  t.each(() => { const n = (r() - 0.5) * 8; return [WALNUT[0] + n, WALNUT[1] + n * 0.7, WALNUT[2] + n * 0.5]; });
  for (let i = 1; i < LAST; i++) for (const e of [1, LAST - 1]) { t.set(i, e, GOLD_DARK); t.set(e, i, GOLD_DARK); }
  t.rect(4, 4, 8, 8, darken(WALNUT, 0.3));
}

/** Command. A card game seen from above: green felt, a few white cards in a fan, red and black chips, a hand face down. */
function cardGame(t, r) {
  t.each(() => { const n = (r() - 0.5) * 8; return [26 + n, 74 + n, 48 + n]; });
  for (const [x, y] of [[3, 3], [5, 3], [7, 4], [9, 4]]) t.rect(x, y, 2, 3, [236, 232, 220]);
  t.rect(10, 9, 2, 3, [60, 90, 140]); t.rect(12, 10, 2, 3, [60, 90, 140]); t.rect(2, 10, 2, 3, [236, 232, 220]);
  for (const [x, y, c] of [[3, 7, [170, 30, 36]], [4, 8, [170, 30, 36]], [12, 5, [20, 20, 24]], [13, 6, [20, 20, 24]], [8, 11, [170, 30, 36]]]) t.set(x, y, c);
}

/** Command. A glowing lamp pane: a bright warm centre in a dark metal frame. */
function lamp(t, c) {
  t.fill(darken(c, 0.55));
  t.rect(2, 2, 12, 12, c);
  t.rect(4, 4, 8, 8, lighten(c, 0.5));
}

/** Query. The hotel's tile painters. */
export function hotelTiles() {
  const out = {
    lvl_mahogany: (t, c, r) => mahogany(t, r),
    lvl_coffer: (t, c, r) => coffer(t, r),
    lvl_hotel_dark: (t, c, r) => t.each(() => { const n = (r() - 0.5) * 8; return [DARK_PLASTER[0] + n, DARK_PLASTER[1] + n, DARK_PLASTER[2] + n]; }),
    lvl_cardgame: (t, c, r) => cardGame(t, r),
    lvl_hotel_lamp: t => lamp(t, [255, 196, 122]),
    lvl_steam_lamp: t => lamp(t, [216, 230, 224]),
  };
  for (const [name, c] of Object.entries(COLOURS)) {
    out[`lvl_damask_${name}`] = (t, col, r) => damask(t, r, c.wall);
    out[`lvl_carpet_${name}`] = (t, col, r) => carpet(t, r, c.carpet);
  }
  return out;
}
