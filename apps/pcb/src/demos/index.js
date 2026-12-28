/**
 * The built-in demo projects. Each is a complete project file in ./data (made by scripts/make-demos.mjs in the scratch folder):
 * schematic, routed board, and for the beginner demo a breadboard. Loaded on demand, so they stay out of the main bundle.
 */
const files = import.meta.glob("./data/*.json");

const CATALOGUE = [
  {id: "blinker", name: "555 LED blinker", view: "breadboard", level: "Start here", desc: "A 555 timer flashes an LED about twice a second. Built on a breadboard first, then drawn as a schematic and laid out as a board.", parts: "8 parts, 2 layers"},
  {id: "usbc-mcu", name: "USB-C microcontroller board", view: "schematic", level: "Medium", desc: "Power comes in over USB-C, a 3.3 V regulator feeds a small microcontroller with a crystal, and every pin goes to a header. Four-layer board with ground and power planes.", parts: "23 parts, 4 layers"},
  {id: "audio-amp", name: "Audio amplifier", view: "schematic", level: "Medium", desc: "An audio amp chip with a volume knob, gain network and output filter. Takes a 3.5 mm jack in and drives a speaker. Through-hole parts on a 2 layer board.", parts: "15 parts, 2 layers"},
  {id: "macropad", name: "Keyboard matrix macropad", view: "board", level: "Bigger", desc: "Nine key switches in a 3 x 3 matrix with a diode on each, scanned by a USB microcontroller. A small keypad you can program.", parts: "33 parts, 2 layers"},
];

/** Query. Demos whose data file is present. @example DEMOS.every(d => typeof d.load === 'function') // true */
export const DEMOS = CATALOGUE.filter(d => files[`./data/${d.id}.json`]).map(d => ({...d, load: files[`./data/${d.id}.json`]}));
