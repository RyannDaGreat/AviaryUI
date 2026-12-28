/*
  Pixel glyphs for title-bar buttons, drawn as ASCII art ("#" = ink) and turned into crisp SVG data URLs.
  Each set is one skin family's period button art (Floe classic: black on grey; Floe XB: white on blue).
*/

const CLASSIC = {
  min: ["######", "######"],
  max: ["#########", "#########", "#.......#", "#.......#", "#.......#", "#.......#", "#.......#", "#.......#", "#########"],
  restore: ["..######", "..######", "..#....#", "######.#", "######.#", "#....###", "#....#..", "#....#..", "######.."],
  close: ["##....##", ".##..##.", "..####..", "...##...", "..####..", ".##..##.", "##....##"],
  help: ["..####..", ".##..##.", ".....##.", "....##..", "...##...", "...##...", "........", "...##...", "...##..."],
};

const XB = {
  min: ["#######", "#######", "#######"],
  max: ["#########", "#########", "#########", "#.......#", "#.......#", "#.......#", "#.......#", "#.......#", "#########"],
  restore: ["...######", "...######", "...#....#", "#######.#", "#######.#", "#######.#", "#.....###", "#.....#..", "#.....#..",
    "#######.."],
  close: ["##.....##", "###...###", ".###.###.", "..#####..", "...###...", "..#####..", ".###.###.", "###...###", "##.....##"],
  help: ["..####..", ".######.", ".##..##.", ".....##.", "....##..", "...##...", "........", "...##...", "...##..."],
};

export const GLYPH_SETS = {classic: CLASSIC, xb: XB};

const cache = new Map();

/**
 * Pure function (memoized). An SVG data URL drawing ASCII pixel art: each "#" becomes one pixel of `color`.
 *
 * Args:
 *   rows (string[]): equal-length rows of "#" and "."
 *   color (string): CSS colour of the ink
 *
 * Returns:
 *   {url: string, w: number, h: number}  the image URL and its size in pixels
 *
 * Examples:
 *   glyph(["#.", ".#"], "#000").w // 2
 *   glyph(["##"], "#fff").url.includes("M0 0h1v1h-1z") // true
 */
export function glyph(rows, color) {
  const key = rows.join("|") + color;
  if (!cache.has(key)) {
    const w = rows[0].length, h = rows.length;
    const path = rows.flatMap((row, y) => [...row].map((ch, x) => ch === "#" ? `M${x} ${y}h1v1h-1z` : "")).join("");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" shape-rendering="crispEdges">`
      + `<path fill="${color}" d="${path}"/></svg>`;
    cache.set(key, {url: "data:image/svg+xml," + encodeURIComponent(svg), w, h});
  }
  return cache.get(key);
}
