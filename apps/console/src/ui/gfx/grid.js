// Pure grid helpers for the sprite and map editors. A grid is a row-major Uint8Array of `w * h` values: colour indices
// (sprite sheet, an edit region) or tile numbers (the map). Shapes return point lists, so one plot loop serves pixels and
// cells alike; the transforms return new arrays and never touch their input.

/**
 * Pure function. The cells of a straight line from (x0, y0) to (x1, y1), both ends included (Bresenham).
 *
 * @param {number} x0
 * @param {number} y0
 * @param {number} x1
 * @param {number} y1
 * @returns {number[][]} [[x, y], ...] in order from the start
 *
 * @example linePoints(0, 0, 3, 1) // [[0,0],[1,0],[2,1],[3,1]]
 * @example linePoints(2, 2, 2, 2) // [[2,2]]
 */
export function linePoints(x0, y0, x1, y1) {
  const points = [];
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let error = dx + dy, x = x0, y = y0;
  for (;;) {
    points.push([x, y]);
    if (x === x1 && y === y1) return points;
    const e2 = 2 * error;
    if (e2 >= dy) { error += dy; x += sx; }
    if (e2 <= dx) { error += dx; y += sy; }
  }
}

/**
 * Pure function. The box spanned by two corner cells, corners in any order.
 *
 * @param {number} x0
 * @param {number} y0
 * @param {number} x1
 * @param {number} y1
 * @returns {{x: number, y: number, w: number, h: number}} both corners included
 *
 * @example boxOf(5, 1, 2, 3) // {x: 2, y: 1, w: 4, h: 3}
 */
export function boxOf(x0, y0, x1, y1) {
  return {x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0) + 1, h: Math.abs(y1 - y0) + 1};
}

/**
 * Pure function. The cells of a rectangle between two corner cells: its outline, or all of it when filled.
 *
 * @param {number} x0
 * @param {number} y0
 * @param {number} x1
 * @param {number} y1
 * @param {boolean} filled
 * @returns {number[][]} [[x, y], ...]
 *
 * @example rectPoints(0, 0, 2, 2, false).length // 8 (a 3x3 ring)
 * @example rectPoints(0, 0, 2, 2, true).length // 9
 */
export function rectPoints(x0, y0, x1, y1, filled) {
  const {x, y, w, h} = boxOf(x0, y0, x1, y1), points = [];
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (filled || i === 0 || j === 0 || i === w - 1 || j === h - 1) points.push([x + i, y + j]);
  return points;
}

/**
 * Pure function. The cells of the ellipse inscribed in the box between two corner cells: its outline (cells inside the
 * ellipse with a side neighbour outside it, so the ring is one cell thick and closed), or all of it when filled. A cell is
 * inside when its centre is: ((x+½−cx)/rx)² + ((y+½−cy)/ry)² ≤ 1, with the box's centre (cx, cy) and half sizes rx, ry.
 *
 * @param {number} x0
 * @param {number} y0
 * @param {number} x1
 * @param {number} y1
 * @param {boolean} filled
 * @returns {number[][]} [[x, y], ...]
 *
 * @example ellipsePoints(0, 0, 2, 2, true).length // 9 (a 3x3 box: every centre is inside)
 * @example ellipsePoints(0, 0, 4, 4, false).length // 12 (a round ring; the corners stay out)
 */
export function ellipsePoints(x0, y0, x1, y1, filled) {
  const {x, y, w, h} = boxOf(x0, y0, x1, y1), rx = w / 2, ry = h / 2;
  const inside = (i, j) => i >= 0 && j >= 0 && i < w && j < h && ((i + 0.5 - rx) / rx) ** 2 + ((j + 0.5 - ry) / ry) ** 2 <= 1;
  const points = [];
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    if (!inside(i, j)) continue;
    if (filled || !inside(i - 1, j) || !inside(i + 1, j) || !inside(i, j - 1) || !inside(i, j + 1)) points.push([x + i, y + j]);
  }
  return points;
}

/**
 * Pure function. Constrains a drag's end cell (Shift): a line snaps to the nearest of 0°, 45° and 90°; a box becomes a square.
 *
 * @param {number} x0 - start cell
 * @param {number} y0
 * @param {number} x1 - end cell
 * @param {number} y1
 * @param {"line"|"box"} kind
 * @returns {number[]} [x1, y1] constrained
 *
 * @example constrainEnd(0, 0, 5, 1, "line") // [5, 0]
 * @example constrainEnd(0, 0, 5, 4, "line") // [5, 5]
 * @example constrainEnd(0, 0, 5, -2, "box") // [5, -5]
 */
export function constrainEnd(x0, y0, x1, y1, kind) {
  const dx = x1 - x0, dy = y1 - y0, ax = Math.abs(dx), ay = Math.abs(dy);
  if (kind === "line" && ay * 2 < ax) return [x1, y0];  // within 22.5-ish of horizontal: tan(26.6°) = ½ is the 8-direction split
  if (kind === "line" && ax * 2 < ay) return [x0, y1];
  const size = Math.max(ax, ay);
  return [x0 + Math.sign(dx || 1) * size, y0 + Math.sign(dy || 1) * size];
}

/**
 * Pure function. The side-connected area of cells equal to the cell at (x, y), as a mask.
 *
 * @param {Uint8Array} data - w*h grid
 * @param {number} w
 * @param {number} h
 * @param {number} x
 * @param {number} y
 * @returns {Uint8Array} w*h: 1 inside the area, 0 elsewhere
 *
 * @example Array.from(floodArea(Uint8Array.from([0,1,0, 0,1,0, 0,0,0]), 3, 3, 2, 0)) // [1,0,1, 1,0,1, 1,1,1]
 * @example Array.from(floodArea(Uint8Array.from([0,1, 1,0]), 2, 2, 0, 0)) // [1,0, 0,0] (diagonals do not connect)
 */
export function floodArea(data, w, h, x, y) {
  const mask = new Uint8Array(w * h), target = data[y * w + x], stack = [y * w + x];
  mask[y * w + x] = 1;
  while (stack.length) {
    const index = stack.pop(), cx = index % w, cy = (index - cx) / w;
    for (const [nx, ny] of [[cx - 1, cy], [cx + 1, cy], [cx, cy - 1], [cx, cy + 1]]) {
      const next = ny * w + nx;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h || mask[next] || data[next] !== target) continue;
      mask[next] = 1;
      stack.push(next);
    }
  }
  return mask;
}

/**
 * Pure function. Flood fill: the grid with the side-connected area of equal values around (x, y) set to `value`.
 *
 * @param {Uint8Array} data - w*h grid
 * @param {number} w
 * @param {number} h
 * @param {number} x
 * @param {number} y
 * @param {number} value
 * @returns {Uint8Array} a new grid (the input is unchanged)
 *
 * @example Array.from(floodFill(Uint8Array.from([0,1,0, 0,1,0, 0,0,0]), 3, 3, 0, 0, 5)) // [5,1,5, 5,1,5, 5,5,5]
 */
export function floodFill(data, w, h, x, y, value) {
  const mask = floodArea(data, w, h, x, y);
  return data.map((old, i) => (mask[i] ? value : old));
}

/**
 * Pure function. The value of a repeating w x h pattern at a cell, the pattern's corner anchored at (ax, ay).
 *
 * @param {{w: number, h: number, data: Uint8Array}} pattern
 * @param {number} x
 * @param {number} y
 * @param {number} ax
 * @param {number} ay
 * @returns {number}
 *
 * @example patternAt({w: 2, h: 1, data: Uint8Array.from([4, 5])}, 3, 0, 0, 0) // 5
 * @example patternAt({w: 2, h: 1, data: Uint8Array.from([4, 5])}, -1, 0, 0, 0) // 5
 */
export function patternAt(pattern, x, y, ax, ay) {
  const mod = (a, n) => ((a % n) + n) % n;
  return pattern.data[mod(y - ay, pattern.h) * pattern.w + mod(x - ax, pattern.w)];
}

/**
 * Pure function. A copy of a w x h block of a grid; cells outside the grid read as `outside`.
 *
 * @param {Uint8Array} data - the grid
 * @param {number} gridW - its width
 * @param {number} gridH - its height
 * @param {{x: number, y: number, w: number, h: number}} box
 * @param {number} [outside] - value for cells past the grid's edge
 * @returns {Uint8Array} w*h
 *
 * @example Array.from(readBlock(Uint8Array.from([1,2,3, 4,5,6]), 3, 2, {x: 1, y: 0, w: 2, h: 2})) // [2,3, 5,6]
 */
export function readBlock(data, gridW, gridH, box, outside = 0) {
  const out = new Uint8Array(box.w * box.h);
  for (let j = 0; j < box.h; j++) for (let i = 0; i < box.w; i++) {
    const x = box.x + i, y = box.y + j;
    out[j * box.w + i] = x >= 0 && y >= 0 && x < gridW && y < gridH ? data[y * gridW + x] : outside;
  }
  return out;
}

/**
 * Command. Writes a w x h block into a grid at (box.x, box.y), in place; the parts past the grid's edge are dropped.
 * Cells equal to `skip` are not written (a transparent stamp); pass -1 to write every cell.
 *
 * @param {Uint8Array} data - the grid (mutated)
 * @param {number} gridW
 * @param {number} gridH
 * @param {{x: number, y: number, w: number, h: number}} box
 * @param {Uint8Array} block - w*h values
 * @param {number} [skip]
 * @returns {Uint8Array} data
 *
 * @example Array.from(writeBlock(new Uint8Array(4), 2, 2, {x: 1, y: 1, w: 2, h: 1}, Uint8Array.from([7, 8]))) // [0,0, 0,7]
 */
export function writeBlock(data, gridW, gridH, box, block, skip = -1) {
  for (let j = 0; j < box.h; j++) for (let i = 0; i < box.w; i++) {
    const x = box.x + i, y = box.y + j, value = block[j * box.w + i];
    if (x >= 0 && y >= 0 && x < gridW && y < gridH && value !== skip) data[y * gridW + x] = value;
  }
  return data;
}

/**
 * Pure function. A grid mirrored left-right.
 *
 * @param {Uint8Array} data
 * @param {number} w
 * @param {number} h
 * @returns {Uint8Array}
 *
 * @example Array.from(flipX(Uint8Array.from([1,2,3, 4,5,6]), 3, 2)) // [3,2,1, 6,5,4]
 */
export function flipX(data, w, h) {
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[y * w + x] = data[y * w + (w - 1 - x)];
  return out;
}

/**
 * Pure function. A grid mirrored top-bottom.
 *
 * @param {Uint8Array} data
 * @param {number} w
 * @param {number} h
 * @returns {Uint8Array}
 *
 * @example Array.from(flipY(Uint8Array.from([1,2,3, 4,5,6]), 3, 2)) // [4,5,6, 1,2,3]
 */
export function flipY(data, w, h) {
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) out.set(data.subarray((h - 1 - y) * w, (h - y) * w), y * w);
  return out;
}

/**
 * Pure function. A grid turned 90° clockwise: a w x h grid becomes h x w.
 *
 * @param {Uint8Array} data
 * @param {number} w
 * @param {number} h
 * @returns {Uint8Array} h*w, row-major with width h
 *
 * @example Array.from(rotateCW(Uint8Array.from([1,2,3, 4,5,6]), 3, 2)) // [4,1, 5,2, 6,3]
 */
export function rotateCW(data, w, h) {
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[x * h + (h - 1 - y)] = data[y * w + x];
  return out;
}

/**
 * Pure function. A grid shifted by (dx, dy) cells, wrapping round its edges.
 *
 * @param {Uint8Array} data
 * @param {number} w
 * @param {number} h
 * @param {number} dx - positive moves right
 * @param {number} dy - positive moves down
 * @returns {Uint8Array}
 *
 * @example Array.from(shiftWrap(Uint8Array.from([1,2,3, 4,5,6]), 3, 2, 1, 0)) // [3,1,2, 6,4,5]
 * @example Array.from(shiftWrap(Uint8Array.from([1,2,3, 4,5,6]), 3, 2, 0, -1)) // [4,5,6, 1,2,3]
 */
export function shiftWrap(data, w, h, dx, dy) {
  const out = new Uint8Array(w * h);
  const mod = (a, n) => ((a % n) + n) % n;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[mod(y + dy, h) * w + mod(x + dx, w)] = data[y * w + x];
  return out;
}

/**
 * Pure function. Is a cell inside a box?
 *
 * @param {{x: number, y: number, w: number, h: number}|null} box
 * @param {number} x
 * @param {number} y
 * @returns {boolean}
 *
 * @example inBox({x: 1, y: 1, w: 2, h: 2}, 2, 2) // true
 * @example inBox({x: 1, y: 1, w: 2, h: 2}, 3, 1) // false
 */
export function inBox(box, x, y) {
  return Boolean(box) && x >= box.x && y >= box.y && x < box.x + box.w && y < box.y + box.h;
}

/**
 * Pure function. Do two boxes overlap?
 *
 * @param {{x: number, y: number, w: number, h: number}} a
 * @param {{x: number, y: number, w: number, h: number}} b
 * @returns {boolean}
 *
 * @example boxesOverlap({x: 0, y: 0, w: 2, h: 2}, {x: 1, y: 1, w: 2, h: 2}) // true
 * @example boxesOverlap({x: 0, y: 0, w: 2, h: 2}, {x: 2, y: 0, w: 2, h: 2}) // false
 */
export function boxesOverlap(a, b) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}
