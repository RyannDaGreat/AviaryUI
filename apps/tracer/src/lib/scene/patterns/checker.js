/** Checker: two colours in squares (the material colour and color2). */
import {makeCanvas} from "../patterns.js";

export default {
  name: "checker",
  label: "Checker",
  params: {scale: 8, color2: "#202020"},
  /**
   * Near-pure function (allocates a canvas). One 2 x 2 checker tile; the texture repeats it `scale` times.
   *
   * Args:
   *   size (number): canvas side in px
   *   base (string): first colour, "#rrggbb"
   *   params ({color2}): second colour
   *
   * Returns:
   *   {color: HTMLCanvasElement}
   *
   * Examples:
   *   >>> // paint({size: 4, base: "#ffffff", params: {color2: "#000000"}}).color -> 4x4 canvas, white top-left
   */
  paint({size, base, params}) {
    const color = makeCanvas(size), ctx = color.getContext("2d"), half = size / 2;
    ctx.fillStyle = base; ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = params.color2; ctx.fillRect(half, 0, half, half); ctx.fillRect(0, half, half, half);
    return {color};
  },
};
