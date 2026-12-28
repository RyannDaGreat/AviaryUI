/**
 * Blocks of Downhold. One new block, for one special function: a note left on a table or a floor, which the silo's runtime reads out
 * on a right click (silo/runtime.js picks the text by its position). Its tiles are the Ages' paper, so nothing new is painted.
 */

/** A sheet of paper lying flat (16ths of a block). */
const SHEET = [[3, 0, 3, 13, 1, 13]];

/**
 * Command. Registers the blocks of the silo. Called once from vast/blocks.js; ids are appended, older ids never move.
 *
 * @param {Function} def - the block registry's def(key, name, tiles, options)
 */
export function registerSiloBlocks(def) {
  def("silo_note", "Note", {top: "age_paper", bottom: "age_paper", side: "age_paper"}, {
    shape: "box", boxes: SHEET, solid: false, opaque: false, hardness: -1, drop: null, noItem: true, sound: "wood", cat: "function", color: "#d8c8a0",
    desc: "A note somebody in Downhold wrote and left. Right click to read it.",
  });
}
