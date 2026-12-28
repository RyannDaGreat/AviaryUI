// The rules of "Floe Slide" (the puzzle demo), in JS, for the level generator's solver. The cart's Lua (floe.lua,
// function try_move) implements the same rules: keep the two in step. SEMANTIC BINDING: floe-rules

export const T = {ICE: 1, SNOW: 2, ROCK: 3, WATER: 4, FISH: 5, EXIT: 6, SPAWN: 7, CRACK: 8, BLOCK: 9};
export const W = 20, H = 14;  // one level: a 20 x 14 cell region of the map (the HUD takes the screen's top row)
export const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];  // left, right, up, down (button order)

/**
 * Pure function. One move from a state. Returns the new state, or null when nothing happens (no move is counted).
 * A state is {grid: Uint8Array(W*H), x, y, fish, dead, won}.
 *
 * Rules: the penguin slides until the next cell is a rock, a block or a locked exit; it stops ON snow; it collects fish
 * it passes; water drowns it; the exit (open once every fish is taken) wins. Cracked ice turns to water when the
 * penguin leaves it. Moving into an adjacent block pushes it instead: the block slides over ice until anything else;
 * into water it sinks and the water becomes ice; a block that cannot move makes the push nothing.
 *
 * @example move(state, 1)  // slide right
 */
export function move(state, dir) {
  const [dx, dy] = DIRS[dir];
  const grid = state.grid.slice();
  let {x, y, fish} = state;
  const at = (cx, cy) => grid[cy * W + cx];
  const first = at(x + dx, y + dy);
  if (first === T.BLOCK) {
    let bx = x + dx, by = y + dy, moved = false;
    for (;;) {
      const next = at(bx + dx, by + dy);
      if (next === T.WATER) { grid[by * W + bx] = T.ICE; grid[(by + dy) * W + bx + dx] = T.ICE; return {grid, x, y, fish, dead: false, won: false}; }
      if (next !== T.ICE && next !== T.SPAWN) break;
      grid[by * W + bx] = T.ICE; bx += dx; by += dy; grid[by * W + bx] = T.BLOCK; moved = true;
    }
    return moved ? {grid, x, y, fish, dead: false, won: false} : null;
  }
  let moved = false;
  for (;;) {
    const next = at(x + dx, y + dy);
    if (next === T.ROCK || next === T.BLOCK || (next === T.EXIT && fish > 0)) break;
    if (at(x, y) === T.CRACK) grid[y * W + x] = T.WATER;
    x += dx; y += dy; moved = true;
    if (next === T.FISH) { grid[y * W + x] = T.ICE; fish--; }
    if (next === T.WATER) return {grid, x, y, fish, dead: true, won: false};
    if (next === T.EXIT) return {grid, x, y, fish, dead: false, won: true};
    if (next === T.SNOW) break;
  }
  return moved ? {grid, x, y, fish, dead: false, won: false} : null;
}

/**
 * Pure function. Fewest moves that win a level, by breadth-first search, or -1 if unsolvable within the state budget.
 *
 * @param {Uint8Array} grid - W*H level (spawn cell marked SPAWN)
 * @param {number} budget - states to explore before giving up (bounds generator time)
 * @returns {{par: number, path: number[], states: number}}
 */
export function solve(grid, budget = 200000) {
  const spawn = grid.indexOf(T.SPAWN);
  const start = {grid, x: spawn % W, y: Math.floor(spawn / W), fish: grid.filter(t => t === T.FISH).length, dead: false, won: false};
  // Only cells that can change matter for "seen": fish, cracks, water (filled by blocks), and where blocks are.
  const dynamic = [];
  grid.forEach((tile, cell) => { if (tile === T.FISH || tile === T.CRACK || tile === T.WATER || tile === T.BLOCK || tile === T.ICE || tile === T.SPAWN) dynamic.push(cell); });
  const hasMovers = grid.includes(T.BLOCK);
  const fixed = hasMovers ? dynamic : dynamic.filter(cell => grid[cell] !== T.ICE && grid[cell] !== T.SPAWN);
  const key = s => { let k = s.x * 64 + s.y + ":"; for (const cell of fixed) k += s.grid[cell]; return k; };
  const seen = new Set([key(start)]);
  let frontier = [{state: start, parent: null, dir: -1}];
  while (frontier.length && seen.size < budget) {
    const next = [];
    for (const node of frontier) for (let dir = 0; dir < 4; dir++) {
      const after = move(node.state, dir);
      if (!after || after.dead) continue;
      const child = {state: after, parent: node, dir};
      if (after.won) {
        const path = [];
        for (let n = child; n.parent; n = n.parent) path.unshift(n.dir);
        return {par: path.length, path, states: seen.size};
      }
      const k = key(after);
      if (seen.has(k)) continue;
      seen.add(k);
      next.push(child);
    }
    frontier = next;
  }
  return {par: -1, path: [], states: seen.size};
}
