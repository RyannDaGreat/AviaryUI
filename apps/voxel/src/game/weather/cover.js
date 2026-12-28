/**
 * Cover: is a point under something that stops rain? One definition for the shaders (`COVER_GLSL`) and for the CPU (the JS functions here), both
 * reading the rain heightmap (heightmap.js): the rain particles, the snow, the ground rules and the rain sound all ask the same question.
 *
 *   open  0..1  how much of the rain falls on a point. A drop falls along a slanted line (the wind leans it), so a point counts when that line
 *               reaches the sky (`openAlong`, a dropped point under a roof counts when the wind blows the rain in from the side). The rain
 *               thins out at the edge of a roof: the answer is an average over a few nearby spots (`SOFT_TAPS`), so stepping under a roof fades the rain
 *               over a few blocks and does not switch it.
 *   roof        how loud the rain is on whatever is over a point (`roofLevel`): a thin roof just above (a shed, a tent, a car cab) is a patter, a hall
 *               high up is a faint one, and a cave under ten blocks of rock has none.
 */

/**
 * The fall line of a drop is followed up and upwind in steps of 1 block of height (so a roof of any thickness, even one block, is always inside one
 * step: the old line took equal steps along the ground, which rise 4 blocks and more in a wind and jumped clean over thin roofs, so rain fell through them)
 * for CLIMB_STEPS steps. A drop whose line has not got above the top of its column by then is under something high (a hall, a mountain). Below DRIFT_MIN
 * (blocks per second of sideways speed) the fall is straight down.
 */
export const CLIMB_STEPS = 12, DRIFT_MIN = 0.05;

/**
 * The soft edge: the answer is the average of TAP_COUNT spots inside a disc of FADE_RADIUS blocks around the point (so the edge of a roof is about twice that wide).
 * The spots lie on a golden-angle spiral (equal area each), so no two share an x or a z: walking across an edge in any direction the rain rises in TAP_COUNT
 * even steps, not in a few big ones.
 */
export const FADE_RADIUS = 1.5, TAP_COUNT = 6;
const GOLDEN_ANGLE = 2.399963229728653;
export const SOFT_TAPS = Array.from({length: TAP_COUNT}, (_, i) => { const r = FADE_RADIUS * Math.sqrt((i + 0.5) / TAP_COUNT), a = i * GOLDEN_ANGLE; return [r * Math.cos(a), r * Math.sin(a)]; });

/**
 * How fast the patter of rain on a roof dies away: e-folding distance (blocks) of the roof's thickness, and of the height of the roof above the head.
 * A tent cloth or a plank roof (1 block) is loud, rock of 2 blocks is much quieter, a cave under 10 blocks of rock hears nothing. The scans for the
 * roof stop where the level is below PATTER_SILENT (the sound cannot be heard below it, and the scan would cost more for nothing).
 */
export const ROOF_THICK_SCALE = 3, ROOF_GAP_SCALE = 8, PATTER_SILENT = 0.001;

/**
 * Pure function. Whether a drop at (x, y, z) can have fallen from the open sky: its fall line, followed up and upwind, must cross no blocks (the JS twin of `openAlong` in the shader, step for step).
 *
 * @param {(x: number, z: number) => {top: number, under: number}} read - the top blocker of a column (heightmap `columnAt`)
 * @param {number} x @param {number} y @param {number} z - the point in blocks
 * @param {number} driftX @param {number} driftZ - sideways speed of the rain (blocks per second)
 * @param {number} fall - fall speed (blocks per second)
 * @returns {number} 1 or 0
 *
 * @example // flat ground at 10, open sky above it
 * openAlong(() => ({top: 10, under: 0}), 0, 12, 0, 0, 0, 27) // 1
 * @example // a roof (top 20, underside 18) over the point
 * openAlong(() => ({top: 20, under: 18}), 0, 12, 0, 0, 0, 27) // 0
 */
export function openAlong(read, x, y, z, driftX, driftZ, fall) {
  const here = read(Math.floor(x), Math.floor(z));
  const speed = Math.hypot(driftX, driftZ);
  if (speed < DRIFT_MIN) return y >= here.top ? 1 : 0;
  if (y < here.top && y >= here.under) return 0; // inside a solid mass
  const backX = -driftX / fall, backZ = -driftZ / fall; // blocks travelled upwind per block climbed
  let c = here;
  for (let i = 1; i <= CLIMB_STEPS; i++) {
    c = read(Math.floor(x + backX * i), Math.floor(z + backZ * i));
    if (y + i >= c.under && y + i - 1 < c.top) return 0; // the line crosses the blocks of this column between the last step and this one
  }
  return y + CLIMB_STEPS >= c.top ? 1 : 0;
}

/**
 * Pure function. The share of the rain that falls on a point, 0..1: `openAlong` averaged over SOFT_TAPS (the JS twin of `softOpen` in the shader).
 *
 * @param {Function} read - as for `openAlong`
 * @returns {number} 0 under a roof, 1 in the open, between at the edge of a roof
 *
 * @example // a roof over x < 0 only (top 20 at x < 0, open ground at x >= 0): the rain fades in across the edge
 * const edge = (x, z) => x < 0 ? {top: 20, under: 18} : {top: 10, under: 0};
 * [-3, -1, 0, 1, 3].map(x => softOpen(edge, x + 0.5, 12, 0.5, 0, 0, 27)) // [0, 0, 0.5, 1, 1]
 */
export function softOpen(read, x, y, z, driftX, driftZ, fall) {
  let sum = 0;
  for (const [dx, dz] of SOFT_TAPS) sum += openAlong(read, x + dx, y, z + dz, driftX, driftZ, fall);
  return sum / TAP_COUNT;
}

/**
 * Pure function. How loud rain is on what covers a point: exp(-thickness / ROOF_THICK_SCALE) * exp(-gap / ROOF_GAP_SCALE).
 *
 * @param {number} gap - blocks from the head up to the underside of the roof
 * @param {number} thickness - blocks of solid material of the roof (a layer of rock counts all of it: the rain is on the top)
 * @returns {number} 0..1
 *
 * @example roofLevel(0.5, 1) // 0.68 (a plank roof over your head)
 * @example roofLevel(40, 1) // 0.0023 (a roof far up)
 * @example roofLevel(3, 40) // 0 (a cave under a mountain)
 */
export const roofLevel = (gap, thickness) => Math.exp(-thickness / ROOF_THICK_SCALE - gap / ROOF_GAP_SCALE);

/** The largest gap and thickness (blocks) whose patter is still above PATTER_SILENT (the scans in `roofAbove` need not look further). */
export const SCAN_UP = -Math.log(PATTER_SILENT) * ROOF_GAP_SCALE, SCAN_THICK = -Math.log(PATTER_SILENT) * ROOF_THICK_SCALE;

/**
 * Query. The first roof above a point, scanned up block by block: how far above, how thick, and what it is made of.
 *
 * @param {(x: number, y: number, z: number) => number} stopAt - 0 where a block lets rain through, else 1 + the surface kind (heightmap `buildStopTable`: 1 solid, 2 leaf, 3 liquid)
 * @param {number} x @param {number} y @param {number} z - the point (the head), blocks
 * @param {number} top - the y of the top of the column's highest blocker (the point is open when it is at or above this: no scan)
 * @returns {{gap: number, thickness: number, stop: number}|null} null when nothing is above the point within the audible scan
 *
 * @example // a 1 block plank roof two blocks over the head
 * roofAbove((x, y) => y === 12 ? 1 : 0, 0, 10.5, 0, 40) // {gap: 1.5, thickness: 1, stop: 1}
 */
export function roofAbove(stopAt, x, y, z, top) {
  const ix = Math.floor(x), iz = Math.floor(z), from = Math.floor(y) + 1;
  for (let by = from; by < top && by - y <= SCAN_UP; by++) {
    const stop = stopAt(ix, by, iz);
    if (!stop) continue;
    let thickness = 1;
    while (thickness <= SCAN_THICK && stopAt(ix, by + thickness, iz)) thickness++;
    return {gap: by - y, thickness, stop};
  }
  return null;
}

/**
 * GLSL for the shaders (needs HEIGHT_GLSL above it): `softOpen(w, drift, fall)`, the twin of the JS function of the same name.
 */
export const COVER_GLSL = `
/** 1 when a drop at w can have fallen from the open sky, 0 when a roof, an overhang or the ground above a cave stops it (the twin of the JS \`openAlong\`). */
float openAlong(vec3 w, vec2 drift, float fall) {
  vec4 here = columnInfo(w);
  float speed = length(drift);
  if (speed < ${DRIFT_MIN.toFixed(2)}) return w.y >= here.x ? 1.0 : 0.0;
  if (w.y < here.x && w.y >= here.z) return 0.0; // inside a solid mass
  vec2 back = -drift / fall; // blocks upwind per block climbed
  vec4 c = here;
  for (int i = 1; i <= ${CLIMB_STEPS}; i++) {
    float h = float(i);
    c = columnInfo(vec3(w.x + back.x * h, 0.0, w.z + back.y * h));
    if (w.y + h >= c.z && w.y + h - 1.0 < c.x) return 0.0; // the line crosses the blocks of this column between the last step and this one
  }
  return w.y + ${CLIMB_STEPS}.0 >= c.x ? 1.0 : 0.0;
}
float softOpen(vec3 w, vec2 drift, float fall) {
  float sum = 0.0;
${SOFT_TAPS.map(([dx, dz]) => `  sum += openAlong(w + vec3(${dx.toFixed(3)}, 0.0, ${dz.toFixed(3)}), drift, fall);`).join("\n")}
  return sum / ${TAP_COUNT}.0;
}`;
