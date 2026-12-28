// Checks of the Ossuary's plan (deep/biomes/ossuary.js): the maze is a connected maze, the hall, nave, throne and chests are where the layout says, and the plan cell by cell
// is reachable on foot from the nave. Writes a text map of one lens to the file named by OSSUARY_MAP when it is set.
// Run: node tests/ossuary294_layout.mjs     Exit code 1 when a check fails.
import fs from "fs";
import {mazeBlock, passages, openEast, openNorth, degree, throneRise, layoutOf, cellPlan, KIND, ZONE, MARK, domeTop} from "../src/game/deep/biomes/ossuary.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

// 1. the cell maze: 5 x 5 blocks of cells, every cell reachable from the middle; dead ends exist
{
  const seed = 7, N = 5 * 8, at = (i, j) => j * N + i, seen = new Uint8Array(N * N), stack = [[20, 20]];
  seen[at(20, 20)] = 1;
  let n = 0;
  while (stack.length) {
    const [i, j] = stack.pop(); n++;
    for (const [di, dj, open] of [[1, 0, openEast(seed, i, j)], [-1, 0, openEast(seed, i - 1, j)], [0, 1, openNorth(seed, i, j)], [0, -1, openNorth(seed, i, j - 1)]]) {
      const a = i + di, b = j + dj;
      if (open && a >= 0 && b >= 0 && a < N && b < N && !seen[at(a, b)]) { seen[at(a, b)] = 1; stack.push([a, b]); }
    }
  }
  check("every cell of 5 x 5 maze blocks is reachable from the middle", n === N * N, `${n} of ${N * N}`);
  let dead = 0, junction = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const d = degree(seed, i, j); dead += d === 1; junction += d >= 3; }
  check("the maze has dead ends and junctions", dead > 20 && junction > 20, `${dead} dead ends, ${junction} junctions in ${N * N} cells`);
  check("a maze block is the same each time", mazeBlock(seed, 3, -2) === mazeBlock(seed, 3, -2) && passages(seed, -1, -1) === passages(seed, -1, -1));
}

// 2. one lens: hall, nave, throne, chests; walked on foot from the nave
for (const [seed, radius, hash, origin] of [[7, 100, 123456, [10.4, -20.6]], [9, 140, 987654321, [-300.2, 80.9]], [3, 90, 42, [0, 0]]]) {
  const lay = layoutOf({r: radius, h: hash}, origin), R = radius, o = {}, W = 2 * R + 1, grid = new Uint8Array(W * W), marks = new Map();
  const cell = (dx, dz) => { cellPlan(seed, lay, lay.cx + dx, lay.cz + dz, o); return o; };
  for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) { const c = cell(dx, dz); grid[(dz + R) * W + dx + R] = c.kind; if (c.mark) marks.set(`${dx},${dz}`, c.mark); }
  const count = m => [...marks.values()].filter(v => v === m).length;
  const [ex, ez] = [[1, 0], [0, 1], [-1, 0], [0, -1]][lay.dir], naveStart = [-ex * (lay.H + 6), -ez * (lay.H + 6)];
  check(`seed ${seed}: the hall middle is open air`, cell(0, 0).kind === KIND.open && cell(0, 0).zone === ZONE.hall);
  check(`seed ${seed}: the nave start is open`, cell(...naveStart).kind === KIND.open, `H ${lay.H} dir ${lay.dir}`);
  // flood fill over open columns from the nave start
  const seen = new Uint8Array(W * W), stack = [[naveStart[0] + R, naveStart[1] + R]];
  seen[stack[0][1] * W + stack[0][0]] = 1;
  let reached = 0, open = 0;
  for (const v of grid) open += v === KIND.open;
  while (stack.length) {
    const [x, y] = stack.pop(); reached++;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + a, ny = y + b; if (nx >= 0 && ny >= 0 && nx < W && ny < W && !seen[ny * W + nx] && grid[ny * W + nx] === KIND.open) { seen[ny * W + nx] = 1; stack.push([nx, ny]); } }
  }
  check(`seed ${seed}: most open columns are reachable from the nave`, reached > 0.9 * open, `${reached} of ${open}`);
  const find = m => [...marks].filter(([, v]) => v === m).map(([k]) => k.split(",").map(Number));
  const [seat] = find(MARK.seat), chests = find(MARK.chest);
  check(`seed ${seed}: one throne seat, behind the hall's middle on the throne's side`, count(MARK.seat) === 1 && seat[0] * ex + seat[1] * ez > 0, JSON.stringify(seat));
  check(`seed ${seed}: the seat is solid-floored 4 blocks up`, cell(...seat).rise === 4);
  check(`seed ${seed}: a chest on the dais and a few in dead ends of the maze`, count(MARK.chest) >= 2 && count(MARK.chest) <= 40, `${count(MARK.chest)} chests`);
  check(`seed ${seed}: every chest and the seat is reachable`, [...find(MARK.chest), seat].every(([x, z]) => [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => seen[(z + b + R) * W + x + a + R] || grid[(z + b + R) * W + x + a + R] === KIND.open && seen[(z + b + R) * W + x + a + R]) || seen[(z + R) * W + x + R]), chests.map(c => c.join(",")).join(" "));
  check(`seed ${seed}: braziers and niches`, count(MARK.brazier) >= 8 && count(MARK.niche) >= 40, `${count(MARK.brazier)} braziers, ${count(MARK.niche)} niches`);
  check(`seed ${seed}: nothing is planned past the maze's end`, cell(Math.round(R * 0.99), 0).kind === KIND.none && cell(0, Math.round(R * 0.99)).kind === KIND.none);
  if (process.env.OSSUARY_MAP && seed === 7) {
    const rows = [];
    for (let dz = -R; dz <= R; dz++) { let line = ""; for (let dx = -R; dx <= R; dx++) { const c = cell(dx, dz); line += c.mark === MARK.chest ? "C" : c.mark === MARK.seat ? "T" : c.mark === MARK.brazier ? "*" : c.kind === KIND.open ? (c.zone === ZONE.dais ? "d" : ".") : c.kind === KIND.solid ? (c.zone === ZONE.pier ? "O" : "#") : c.kind === KIND.ruin ? "~" : " "; } rows.push(line); }
    fs.writeFileSync(process.env.OSSUARY_MAP, rows.join("\n"));
  }
}
check("the dome is highest in the middle", domeTop(0, 40) > domeTop(39, 40));
check("throne rises are never negative", [-12, 0, 5].every(u => [-12, -3, 0, 3, 12].every(v => throneRise(u, v) >= 0)));
console.log(failed ? `${failed} checks failed` : "all ossuary layout checks passed");
process.exit(failed ? 1 : 0);
