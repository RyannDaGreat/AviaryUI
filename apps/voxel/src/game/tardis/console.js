/**
 * Box models of the inside of the Tardis: the roundel, the panels of the hexagonal console (levers, dials, toggles, buttons, meters, lights), the screen of the scanner and the
 * time rotor's foot. Every function is pure and returns boxes [x0, y0, z0, x1, y1, z1, tile spec] in 16ths of one block, drawn with the front (the side the player stands on) on -z;
 * tardis/blocks.js turns them to the four facings. Only tiles that already exist are named (no new tile layer).
 * Reference (agents/.scratchpad/tardis295/research.md): the 1963 console had six panels of switches with spherical tops, dials and meters (the radiation meter), a zigzag of five
 * lights for the door switch, the big Dematerialisation switch with a line to two round controls (gravity, attitude), the fast return switch and a scanner switch.
 * Cube test (rule 9): every control is its own box standing proud of the panel (a lever is a shaft and a knob, a dial a bezel with a needle one pixel proud).
 */

const STEEL = "fm_steel", IRON = "age_iron", BRASS = "age_brass", GOLD = "age_gold", RED = "plaster_red", DECK = "console_top", SKIRT = "console_side", GLOW = "lamp_glow";
/** Heights (16ths) of the two decks of a panel: the low one toward the player and the high one toward the column. */
const LOW_DECK = 10, HIGH_DECK = 12;

/**
 * Pure function. The bare panel: a skirt, a body and two steps rising toward the column, with the console's top tile on them. Controls stand on the low deck (z 2..8) and the high deck (z 8..16).
 *
 * @returns {Array}
 * @example panelBase().length // 4
 */
export function panelBase() {
  return [
    [0, 0, 0, 16, 8, 2, {all: STEEL, "-z": SKIRT}], [0, 0, 2, 16, 8, 16, STEEL],
    [0, 8, 2, 16, LOW_DECK, 16, {all: STEEL, top: DECK}], [0, LOW_DECK, 8, 16, HIGH_DECK, 16, {all: STEEL, top: DECK}],
  ];
}

/** Pure function. A toggle switch with a ball top: a post and a brass ball, standing on a deck of height `y`. @example toggle(4, 6, LOW_DECK).length // 2 */
export const toggle = (x, z, y, lean = 0) => [[x - 0.5, y, z - 0.5, x + 0.5, y + 2.5, z + 0.5, IRON], [x - 1 + lean, y + 2.5, z - 1, x + 1 + lean, y + 4, z + 1, BRASS]];
/** Pure function. A dial: a brass bezel with the dial face on top and a needle one pixel proud. @example dial(8, 12, HIGH_DECK, "age_dial_0").length // 2 */
export const dial = (x, z, y, face) => [[x - 2.5, y, z - 2.5, x + 2.5, y + 1, z + 2.5, {all: BRASS, top: face}], [x - 0.5, y + 1, z - 0.5, x + 0.5, y + 1.5, z + 1.5, RED]];
/** Pure function. A push button in a square socket. @example button(4, 4, LOW_DECK, "siren_red_tile").length // 1 */
export const button = (x, z, y, tile) => [[x - 1.5, y, z - 1.5, x + 1.5, y + 1.5, z + 1.5, {all: IRON, top: tile}]];
/** Pure function. A row of `n` small lamps (lit when `on`) starting at x0, `step` apart. @example lamps(2, 3, LOW_DECK, 5, 2.5, true).length // 5 */
export const lamps = (x0, z, y, n, step, on) => Array.from({length: n}, (_, i) => [x0 + i * step, y, z, x0 + i * step + 1.4, y + 1, z + 1.4, on ? GLOW : IRON]);
/** Pure function. A big meter: a square housing with the meter's face on its front-facing top and a needle. @example meter(8, 12, HIGH_DECK, "age_dial_1").length // 3 */
export const meter = (x, z, y, face) => [[x - 3.5, y, z - 3, x + 3.5, y + 2, z + 3, {all: IRON, top: face}], [x - 3.5, y + 2, z - 3, x + 3.5, y + 3, z - 2, BRASS], [x - 0.4, y + 2, z - 0.5, x + 0.4, y + 2.5, z + 2, RED]];

/**
 * Pure function. The boxes of one kind of console panel, with the front on -z.
 * Kinds: plainA (toggles and two dials), plainB (buttons and a lamp row), meters (two big meters: the radiation detector), gravity (two round controls and the line between them),
 * time (the time path detector: dials and a lamp row), demat (the big Dematerialisation lever; `on`: thrown), door (the five-lamp zigzag and a switch; `on`: lit), scanner (a square
 * screen switch; `on`: lit), selector (a big knob that picks where to go), fastreturn (the fast return switch under a guard).
 *
 * @param {string} kind
 * @param {boolean} [on] - the thrown or lit state, for the kinds that have one
 * @returns {Array}
 *
 * @example panelBoxes("plainA").length // 16
 * @example panelBoxes("demat", true).length > panelBoxes("demat", false).length - 1 // true
 */
export function panelBoxes(kind, on = false) {
  const out = panelBase();
  switch (kind) {
    case "plainA": out.push(...[3, 6, 9, 12].flatMap((x, i) => toggle(x, 5, LOW_DECK, i % 2 ? 0.5 : 0)), ...dial(4, 12, HIGH_DECK, "age_dial_0"), ...dial(11, 12, HIGH_DECK, "age_dial_2")); break;
    case "plainB": out.push(...button(3, 4, LOW_DECK, "siren_red_tile"), ...button(7, 4, LOW_DECK, "lab_button_top"), ...button(11, 4, LOW_DECK, "lab_lift"), ...lamps(2.5, 7, LOW_DECK, 5, 2.5, true), ...toggle(5, 12, HIGH_DECK), ...toggle(11, 12, HIGH_DECK, 0.5)); break;
    case "meters": out.push(...meter(4.5, 12, HIGH_DECK, "age_dial_1"), ...meter(11.5, 12, HIGH_DECK, "age_dial_3"), ...lamps(3, 5, LOW_DECK, 3, 3, true), ...toggle(13, 5, LOW_DECK)); break;
    case "gravity": out.push(...dial(3.5, 12, HIGH_DECK, "age_dial_3"), ...dial(12.5, 12, HIGH_DECK, "age_dial_1"), [4, HIGH_DECK, 11.7, 12, HIGH_DECK + 0.4, 12.3, IRON], ...toggle(5, 5, LOW_DECK), ...toggle(11, 5, LOW_DECK)); break;
    case "time": out.push(...dial(8, 12, HIGH_DECK, "age_dial_2"), ...lamps(2, 5, LOW_DECK, 6, 2, true), ...button(3, 12, HIGH_DECK, "lab_button_top"), ...button(13, 12, HIGH_DECK, "siren_red_tile")); break;
    case "demat":
      out.push([3, HIGH_DECK, 9, 13, HIGH_DECK + 1, 15, IRON], [7.5, HIGH_DECK + 1, 10, 8.5, HIGH_DECK + 1.4, 14.5, STEEL]); // a plate with a slot for the lever
      if (on) out.push([7, HIGH_DECK + 1, 9.4, 9, HIGH_DECK + 2, 14.6, BRASS], [7.4, HIGH_DECK + 0.8, 14, 8.6, HIGH_DECK + 3, 15.4, BRASS], [6.5, HIGH_DECK + 0.5, 15, 9.5, HIGH_DECK + 3.5, 16, RED]); // thrown: laid down toward the column
      else out.push([7.4, HIGH_DECK + 1, 10, 8.6, HIGH_DECK + 4, 11.2, BRASS], [6.5, HIGH_DECK + 4, 9.5, 9.5, HIGH_DECK + 4 + 0.001 + 0, 12.5, BRASS], [6.5, HIGH_DECK + 4, 9.5, 9.5, 16, 12.5, RED]); // raised: a shaft and a red knob
      out.push(...lamps(3, 5, LOW_DECK, on ? 5 : 2, 2.5, on), ...toggle(3, 12, HIGH_DECK), ...toggle(13, 12, HIGH_DECK)); break;
    case "door": out.push(...lamps(2, 5, LOW_DECK, 5, 2.7, on).map((b, i) => [b[0], b[1], b[2] + (i % 2 ? 2 : 0), b[3], b[4], b[5] + (i % 2 ? 2 : 0), b[6]]), ...toggle(8, 12, HIGH_DECK, on ? 1 : -1), ...button(3, 12, HIGH_DECK, "lab_hatch"), ...button(13, 12, HIGH_DECK, "lab_hatch")); break;
    case "scanner": out.push([3, HIGH_DECK, 9, 13, HIGH_DECK + 1, 15, {all: IRON, top: on ? "ap_tv_on" : "ap_tv_off"}], ...toggle(5, 5, LOW_DECK, on ? 1 : -1), ...dial(11, 5, LOW_DECK, "age_dial_0"), ...lamps(3, 7, LOW_DECK, 4, 3, on)); break;
    case "selector": out.push(...dial(8, 12, HIGH_DECK, "age_dial_2"), [6.5, HIGH_DECK + 1.5, 10.5, 9.5, HIGH_DECK + 4, 13.5, GOLD], [7.5, HIGH_DECK + 4, 11.5, 8.5, HIGH_DECK + 5, 12.5, BRASS], ...lamps(3, 5, LOW_DECK, 6, 2, true), ...button(3, 12, HIGH_DECK, "lab_lift"), ...button(13, 12, HIGH_DECK, "lab_lift")); break;
    case "fastreturn": out.push([3, LOW_DECK, 3, 8, LOW_DECK + 3, 8, {all: "glass_red", top: "glass_red"}], ...toggle(5.5, 5.5, LOW_DECK + 0), ...dial(12, 5, LOW_DECK, "age_dial_1"), ...meter(8, 12, HIGH_DECK, "age_dial_0")); break;
    default: throw new Error(`tardis: no console panel kind "${kind}"`);
  }
  return out;
}

/** Panel kinds that have a second, thrown or lit, form. */
export const TWO_STATE = ["demat", "door", "scanner"];
/** Every panel kind. */
export const PANEL_KINDS = ["plainA", "plainB", "meters", "gravity", "time", "demat", "door", "scanner", "selector", "fastreturn"];

/**
 * Pure function. The roundel: a wall block with a raised white frame round a recessed round light (an octagon of lit cream, the look of the pressed-plastic bowls of the 1963 set).
 *
 * @returns {Array}
 * @example roundelBoxes().length // 9
 */
export function roundelBoxes() {
  const wall = "lab_panel_white";
  return [
    [0, 0, 4, 16, 16, 16, wall],
    [0, 0, 0, 16, 2, 4, wall], [0, 14, 0, 16, 16, 4, wall], [0, 2, 0, 2, 14, 4, wall], [14, 2, 0, 16, 14, 4, wall],
    [3, 3, 3, 13, 13, 4, "lab_panel_white"], [4, 2, 3.4, 12, 14, 4, GLOW], [2, 4, 3.4, 14, 12, 4, GLOW], [3, 3, 3.4, 13, 13, 4, GLOW],
  ];
}

/**
 * Pure function. The scanner's screen: a steel frame, a screen set back in it showing the picture tile (the live picture is drawn over it by the runtime) and two small lamps.
 *
 * @returns {Array}
 * @example screenBoxes().length // 6
 */
export function screenBoxes() {
  return [
    [0, 0, 6, 16, 16, 16, STEEL], [0, 0, 4, 16, 1.5, 6, STEEL], [0, 14.5, 4, 16, 16, 6, STEEL], [0, 1.5, 4, 1.5, 14.5, 6, STEEL], [14.5, 1.5, 4, 16, 14.5, 6, STEEL],
    [1.5, 1.5, 5, 14.5, 14.5, 6, {all: IRON, "-z": "ap_tv_on"}],
  ];
}

/**
 * Pure function. The foot of the time rotor: a stepped hexagonal-looking plinth of brass and steel.
 *
 * @returns {Array}
 * @example rotorFootBoxes().length // 5
 */
export function rotorFootBoxes() {
  return [[0, 0, 0, 16, 5, 16, {all: STEEL, top: DECK}], [1, 5, 1, 15, 8, 15, BRASS], [3, 8, 3, 13, 10, 13, {all: STEEL, top: DECK}], [4, 10, 4, 12, 16, 12, BRASS], [2, 10, 2, 14, 11, 14, GOLD]];
}

/**
 * Pure function. The glass of the time rotor: an octagonal prism with brass bands (the column of the console, drawn in glass that shows what the runtime puts inside).
 *
 * @returns {Array}
 * @example rotorTubeBoxes().length // 4
 */
export function rotorTubeBoxes() {
  return [[4, 0, 3, 12, 16, 13, "glass_blue"], [3, 0, 4, 13, 16, 12, "glass_blue"], [3.5, 14, 3.5, 12.5, 16, 12.5, BRASS], [3.5, 0, 3.5, 12.5, 1.5, 12.5, BRASS]];
}

/**
 * Pure function. A plain pane of a white hall: the canopy's ring, a lit hexagonal-looking light (a flat panel hanging in the ceiling row).
 *
 * @returns {Array}
 * @example canopyBoxes().length // 4
 */
export function canopyBoxes() {
  return [[0, 12, 0, 16, 16, 16, {all: "lab_panel_white", bottom: GLOW}], [1, 10, 1, 15, 12, 15, {all: GOLD, bottom: GLOW}], [3, 9, 3, 13, 10, 13, {all: GLOW}], [0, 11.5, 0, 16, 12, 16, BRASS]];
}
