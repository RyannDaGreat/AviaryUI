/**
 * One axis of the grid (rows or columns): a default size, sparse custom sizes, hidden indexes (size 0). Answers
 * "where does index i start" and "which index is at offset x" in O(log k) for k custom sizes, so a sheet of a million
 * rows with a hundred thousand filtered-out rows still scrolls without scanning.
 */
export class Axis {
  /**
   * @param {number} defaultSize - px at 100% zoom
   * @param {Map<number, number>} sizes - index -> px (custom sizes)
   * @param {Iterable<number>[]} hidden - sets of hidden indexes (manual, filtered)
   */
  constructor(defaultSize, sizes = new Map(), hidden = []) {
    this.defaultSize = defaultSize;
    const all = new Map(sizes);
    for (const set of hidden) for (const i of set) all.set(i, 0);
    this.keys = Float64Array.from([...all.keys()].sort((a, b) => a - b));
    this.values = this.keys.map(k => all.get(k));
    this.prefix = new Float64Array(this.keys.length + 1);  // prefix[k] = summed (size - default) of keys[0..k-1]
    for (let k = 0; k < this.keys.length; k++) this.prefix[k + 1] = this.prefix[k] + this.values[k] - defaultSize;
  }

  /**
   * Query. Number of custom entries with index < i.
   *
   * @example new Axis(20, new Map([[2, 40], [5, 10]])).countBefore(5) // 1
   */
  countBefore(i) {
    let lo = 0, hi = this.keys.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (this.keys[mid] < i) lo = mid + 1; else hi = mid; }
    return lo;
  }

  /**
   * Query. Size of index i.
   *
   * @example new Axis(20, new Map([[2, 40]])).size(2) // 40
   * @example new Axis(20, new Map(), [new Set([3])]).size(3) // 0
   */
  size(i) {
    const k = this.countBefore(i);
    return k < this.keys.length && this.keys[k] === i ? this.values[k] : this.defaultSize;
  }

  /**
   * Query. Start offset of index i (sum of the sizes before it).
   *
   * @example new Axis(20, new Map([[1, 50]])).offset(3) // 90
   */
  offset(i) {
    return i * this.defaultSize + this.prefix[this.countBefore(i)];
  }

  /**
   * Query. Index whose span contains offset x (the last visible index before x when x falls in hidden ones).
   *
   * @example new Axis(20, new Map([[1, 50]])).indexAt(75) // 2
   * @example new Axis(20).indexAt(-5) // 0
   */
  indexAt(x) {
    if (x <= 0) return 0;
    let lo = 0, hi = Math.ceil(x / Math.max(1, this.defaultSize)) + this.keys.length + 1;  // a first guess, doubled below until it lies past x (hidden rows make offsets smaller)
    while (this.offset(hi) <= x) hi *= 2;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (this.offset(mid) <= x) lo = mid; else hi = mid - 1; }
    while (lo > 0 && this.size(lo) === 0) lo--;
    return lo;
  }

  /**
   * Query. Next visible index from i in direction step (+1 or -1), or i itself if visible; -1 if none before 0.
   *
   * @example new Axis(20, new Map(), [new Set([1, 2])]).visible(1, 1) // 3
   */
  visible(i, step = 1) {
    while (i >= 0 && this.size(i) === 0) i += step;
    return i;
  }
}

