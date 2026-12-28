/** Grid: thin lines of color2 on the material colour, like a studio cutting mat or graph paper. */
import {makeCanvas} from "../patterns.js";

export default {
  name: "grid",
  label: "Grid",
  params: {scale: 10, color2: "#404040", line: 0.02},
  /**
   * Near-pure function (allocates a canvas). One grid cell with its lines on the left and top edges.
   *
   * Args:
   *   size (number): canvas side in px
   *   base (string): fill colour
   *   params ({color2, line}): line colour, line width as a fraction of the cell
   *
   * Returns:
   *   {color: HTMLCanvasElement}
   *
   * Examples:
   *   >>> // paint({size: 100, base: "#fff", params: {color2: "#000", line: 0.02}}).color -> white cell, 2 px dark lines
   */
  paint({size, base, params}) {
    const color = makeCanvas(size), ctx = color.getContext("2d"), width = Math.max(1, params.line * size);
    ctx.fillStyle = base; ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = params.color2; ctx.fillRect(0, 0, width, size); ctx.fillRect(0, 0, size, width);
    return {color};
  },
};
