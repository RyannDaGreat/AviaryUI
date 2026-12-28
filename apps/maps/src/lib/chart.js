/*
  Helpers for the elevation chart: scales, ticks and paths. Pure functions of numbers.
*/

/**
 * Pure function. Round tick values covering a range (steps of 1, 2 or 5 times a power of ten).
 * @param {number} min
 * @param {number} max
 * @param {number} target roughly how many ticks
 * @returns {number[]}
 * @example niceTicks(0, 100, 5) // [0, 20, 40, 60, 80, 100]
 * @example niceTicks(1203, 1480, 4) // [1300, 1400]
 */
export function niceTicks(min, max, target) {
  if (max <= min) return [min];
  const rough = (max - min) / target;
  const base = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map(multiple => multiple * base).find(value => value >= rough);
  const first = Math.ceil(min / step) * step;
  const ticks = [];
  for (let value = first; value <= max + step * 1e-9; value += step) ticks.push(Math.round(value / step) * step);
  return ticks;
}

/**
 * Pure function. Ticks that are round in the unit people read (feet, miles) but returned in the unit the data uses (metres).
 * @param {number} min in data units
 * @param {number} max in data units
 * @param {number} target roughly how many ticks
 * @param {number} unit data units per label unit (0.3048 m per ft)
 * @returns {number[]} data units
 * @example niceTicksIn(0, 8000, 4, 1609.344) // [0, 3218.688, 6437.376]
 */
export function niceTicksIn(min, max, target, unit) {
  return niceTicks(min / unit, max / unit, target).map(tick => tick * unit);
}

/**
 * Pure function. A linear scale from a domain to a range.
 * @param {number[]} domain [d0, d1]
 * @param {number[]} range [r0, r1]
 * @returns {(value: number) => number}
 * @example linearScale([0, 10], [100, 200])(5) // 150
 */
export function linearScale([d0, d1], [r0, r1]) {
  const span = d1 - d0 || 1;
  return value => r0 + (value - d0) / span * (r1 - r0);
}

/**
 * Pure function. The SVG path of a filled area under a line, and of the line.
 * @param {number[]} xs pixel x per sample
 * @param {number[]} ys pixel y per sample
 * @param {number} floor pixel y of the bottom of the area
 * @returns {{line: string, area: string}}
 * @example linePaths([0, 10], [5, 3], 20) // {line: "M0,5L10,3", area: "M0,20L0,5L10,3L10,20Z"}
 */
export function linePaths(xs, ys, floor) {
  const points = xs.map((x, index) => `${round(x)},${round(ys[index])}`);
  const line = `M${points.join("L")}`;
  return {line, area: `M${round(xs[0])},${floor}L${points.join("L")}L${round(xs.at(-1))},${floor}Z`};
}

/** Pure function. A number with two decimals at most. @example round(1.23456) // 1.23 */
export function round(value) {
  return Math.round(value * 100) / 100;
}

/**
 * Pure function. The index of the sample nearest to a distance (binary search; distances are sorted).
 * @param {number[]} distances
 * @param {number} metres
 * @returns {number}
 * @example nearestIndex([0, 10, 20], 12) // 1
 * @example nearestIndex([0, 10, 20], 99) // 2
 */
export function nearestIndex(distances, metres) {
  let low = 0, high = distances.length - 1;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (distances[middle] <= metres) low = middle; else high = middle;
  }
  return Math.abs(distances[low] - metres) <= Math.abs(distances[high] - metres) ? low : high;
}
