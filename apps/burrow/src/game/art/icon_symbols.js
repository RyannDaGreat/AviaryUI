/**
 * Small 5 x 5 emblems (`#` is a lit pixel) stamped on potions, tomes, bags, idols and charms to tell items of the same colour apart.
 */
export const SYMBOL_SIZE = 5;

export const SYMBOLS = {
  heart: [".#.#.", "#####", "#####", ".###.", "..#.."],
  bolt: ["...##", "..##.", ".####", "..##.", ".##.."],
  leaf: ["..###", ".####", ".###.", "###..", "#...."],
  eye: [".###.", "#...#", "#.#.#", "#...#", ".###."],
  star: ["..#..", "..#..", "#####", ".###.", ".#.#."],
  hex: ["..#..", ".#.#.", ".#.#.", ".#.#.", "..#.."],
  snow: ["#.#.#", ".###.", "#####", ".###.", "#.#.#"],
  gear: [".#.#.", "#####", "##.##", "#####", ".#.#."],
  flame: ["..#..", "..##.", ".###.", "#####", ".###."],
  ring: [".###.", "#...#", "#...#", "#...#", ".###."],
  skull: [".###.", "#####", "#.#.#", ".###.", ".#.#."],
  drop: ["..#..", ".###.", "#####", "#####", ".###."],
  plus: ["..#..", "..#..", "#####", "..#..", "..#.."],
  wing: ["...##", "..###", ".####", "#####", "#.#.."],
  shield: ["#####", "#####", "#####", ".###.", "..#.."],
  sword: ["...##", "..##.", "#.#..", ".#...", "#.#.."],
  pick: [".###.", "#.#.#", "..#..", "..#..", "..#.."],
  feather: ["...##", "..##.", ".##..", "##...", "#...."],
  crown: ["#.#.#", "#####", "#####", "#####", "....."],
  wave: ["..#..", ".#.#.", "#...#", ".....", "#####"],
  arrow: ["..#..", ".###.", "#.#.#", "..#..", "..#.."],
  fang: ["#####", ".###.", ".###.", "..#..", "..#.."],
  bee: [".#.#.", "#####", "#.#.#", "#####", ".###."],
  gem: ["..#..", ".###.", "#####", ".###.", "..#.."],
  moon: [".###.", "##...", "##...", "##...", ".###."],
  spiral: ["####.", "#...#", "#.##.", "#....", ".####"],
  anvil: ["#####", ".###.", "..#..", "..#..", ".###."],
  bell: ["..#..", ".###.", ".###.", "#####", "..#.."],
  sun: ["..#..", "#.#.#", ".###.", "#.#.#", "..#.."],
  lines: ["#####", ".....", "#####", ".....", "#####"],
  drumstick: ["..##.", ".####", ".####", "#.##.", "##..."],
  down: ["..#..", "..#..", "#####", ".###.", "..#.."],
  up: ["..#..", ".###.", "#####", "..#..", "..#.."],
};

/**
 * Command. Stamp a named emblem with its top-left corner at (x, y) in one colour.
 *
 * @param {PixelArt} a
 * @param {string} name key of SYMBOLS
 * @param {number} x left column
 * @param {number} y top row
 * @param {string} color colour of the lit pixels
 * @param {number} [scale=1] each symbol pixel becomes scale x scale pixels
 */
export function drawSymbol(a, name, x, y, color, scale = 1) {
  const rows = SYMBOLS[name];
  if (!rows) throw new Error(`unknown symbol "${name}"`);
  rows.forEach((row, j) => [...row].forEach((ch, i) => { if (ch === "#") a.rect(x + i * scale, y + j * scale, scale, scale, color); }));
  return a;
}
