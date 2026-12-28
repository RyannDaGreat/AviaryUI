import {WIRE_COLORS, nextId, partDef, rotateOffset, worldPins} from "../parts/catalog.js";

/** Grid position of the Uno's origin (its SCL pin) and of the breadboard's top-left corner in the standard layout. */
export const UNO_ORIGIN = [10, 2];
export const BREADBOARD_ORIGIN = [4, 27];
export const UNO_ID = "uno";
export const BREADBOARD_ID = "bb";

/**
 * Pure function. A circuit with the Uno at its standard position and the breadboard below it. Part ids are "uno" and "bb".
 *
 * @returns {{parts: object[], wires: object[]}}
 *
 * @example createStandardBoard().parts.map(p => `${p.id}@${p.x},${p.y}`) // ["uno@10,2", "bb@4,27"]
 */
export function createStandardBoard() {
  return {
    parts: [
      {id: UNO_ID, type: "uno", x: UNO_ORIGIN[0], y: UNO_ORIGIN[1], rot: 0, props: {}},
      {id: BREADBOARD_ID, type: "breadboard", x: BREADBOARD_ORIGIN[0], y: BREADBOARD_ORIGIN[1], rot: 0, props: {}},
    ],
    wires: [],
  };
}

/**
 * Pure function. World grid point of a pin reference.
 *
 * @param {{parts: object[]}} circuit
 * @param {string} ref - "partId.pinName", for example "uno.D13", "bb.e5", "led1.A", "buzzer1.+"
 * @returns {[number, number]}
 *
 * @example pinPoint(createStandardBoard(), "bb.e5") // [10, 38]
 * @example pinPoint(createStandardBoard(), "uno.D13") // [14, 2]
 */
export function pinPoint(circuit, ref) {
  const dot = ref.indexOf(".");
  const partId = ref.slice(0, dot), pinName = ref.slice(dot + 1);
  const part = circuit.parts.find(p => p.id === partId);
  if (!part) throw new Error(`No part "${partId}" for pin reference "${ref}"`);
  const pin = worldPins(part).find(p => p.name === pinName);
  if (!pin) throw new Error(`Part "${partId}" (${part.type}) has no pin "${pinName}"`);
  return [pin.x, pin.y];
}

/**
 * Pure function. Adds a part so its first pin lands on a grid point: a breadboard hole ("e5": row letter, column) or [x, y].
 *
 * @param {{parts: object[], wires: object[]}} circuit
 * @param {{type: string, id?: string, at: string|[number, number], rot?: number, props?: object, board?: string}} spec
 *   `board` is the breadboard part id for hole names (default "bb")
 * @returns {{parts: object[], wires: object[]}} a new circuit
 *
 * @example
 * const c = plug(createStandardBoard(), {type: "led", id: "led1", at: "e5"});
 * pinPoint(c, "led1.A") // [10, 38]
 * pinPoint(c, "led1.K") // [11, 38]
 */
export function plug(circuit, {type, id, at, rot = 0, props = {}, board = BREADBOARD_ID}) {
  const target = typeof at === "string" ? pinPoint(circuit, `${board}.${at}`) : at;
  const first = partDef(type).pins({...partDef(type).defaults, ...props})[0];
  const [dx, dy] = rotateOffset(first.x, first.y, rot);
  const part = {id: id ?? nextId(circuit.parts, type), type, x: target[0] - dx, y: target[1] - dy, rot, props};
  return {...circuit, parts: [...circuit.parts, part]};
}

/**
 * Pure function. Adds a wire between two pin references.
 *
 * @param {{parts: object[], wires: object[]}} circuit
 * @param {string} from - "uno.D13", "bb.e5", "led1.A"
 * @param {string} to
 * @param {string} [color] - defaults to the first wire colour
 * @returns {{parts: object[], wires: object[]}} a new circuit
 *
 * @example
 * const c = wire(createStandardBoard(), "uno.D13", "bb.a1");
 * c.wires[0].a // [14, 2]
 * c.wires[0].b // [6, 42]
 */
export function wire(circuit, from, to, color = WIRE_COLORS[0]) {
  const wireItem = {id: nextId(circuit.wires, "w"), a: pinPoint(circuit, from), b: pinPoint(circuit, to), color};
  return {...circuit, wires: [...circuit.wires, wireItem]};
}
