/**
 * Brush definitions, falloff curves and the per-dab kernels that move, mask or paint vertices.
 * A kernel receives the vertices inside the brush sphere and writes the mesh arrays directly (recording each vertex
 * for undo first).
 */

/** Falloff curves: weight at normalised distance t in [0, 1] from the brush centre (1 at the centre, 0 at the rim). */
export const FALLOFFS = [
  {id: "smooth", name: "Smooth", fn: t => { const s = 1 - t; return s * s * (3 - 2 * s); }},
  {id: "sphere", name: "Sphere", fn: t => Math.sqrt(Math.max(0, 1 - t * t))},
  {id: "sharp", name: "Sharp", fn: t => (1 - t) * (1 - t)},
  {id: "linear", name: "Linear", fn: t => 1 - t},
  {id: "constant", name: "Constant", fn: () => 1},
];

/**
 * Pure function. Look up a falloff curve by id.
 *
 * @param {string} id
 * @returns {(t: number) => number}
 *
 * @example falloff("linear")(0.25) // 0.75
 * @example falloff("smooth")(0.5)  // 0.5
 */
export function falloff(id) {
  const found = FALLOFFS.find(f => f.id === id);
  if (!found) throw new Error(`Unknown falloff ${id}`);
  return found.fn;
}

// Per-dab gains: how far one dab at strength 1 moves a vertex at the centre, as a fraction of the brush radius (or of
// the distance to the target for plane brushes). Tuned by hand for a 10%-of-radius dab spacing.
const DRAW_GAIN = 0.03;
const INFLATE_GAIN = 0.03;
const CREASE_GAIN = 0.035;
const CREASE_PINCH = 0.25;  // share of the distance to the stroke line closed per dab, sharpening the groove
const PINCH_GAIN = 0.2;
const CLAY_GAIN = 0.35;
const CLAY_OFFSET = 0.12;  // clay plane height above the area plane, in radii: adds material even on a flat surface
const STRIPS_OFFSET = 0.18;  // clay strips build up faster and flatter
const FLATTEN_GAIN = 0.3;
const SMOOTH_GAIN = 0.6;
const LAYER_HEIGHT = 0.12;  // a layer stroke never rises above this many radii (times strength)
const LAYER_GAIN = 0.25;  // share of the layer height added per dab
const MASK_GAIN = 0.5;
const PAINT_GAIN = 0.35;

/**
 * Brush catalogue. kind: how the stroke drives it (dab = stamps along the path, grab = drags captured vertices,
 * snake = drags vertices along the path). Icons are bundled Material Design Icons.
 */
export const BRUSHES = [
  {id: "draw", name: "Draw", key: "D", icon: "mdi:draw", kind: "dab", strength: 0.5, falloff: "smooth", topology: true},
  {id: "clay", name: "Clay", key: "C", icon: "mdi:layers-plus", kind: "dab", strength: 0.5, falloff: "smooth", topology: true},
  {id: "strips", name: "Clay strips", key: "T", icon: "mdi:view-agenda-outline", kind: "dab", strength: 0.6, falloff: "smooth", topology: true},
  {id: "layer", name: "Layer", key: "L", icon: "mdi:layers-triple-outline", kind: "dab", strength: 0.6, falloff: "smooth", topology: false},
  {id: "inflate", name: "Inflate", key: "I", icon: "mdi:balloon", kind: "dab", strength: 0.5, falloff: "smooth", topology: true},
  {id: "crease", name: "Crease", key: "E", icon: "mdi:vector-polyline", kind: "dab", strength: 0.5, falloff: "sharp", topology: true},
  {id: "pinch", name: "Pinch", key: "P", icon: "mdi:arrow-collapse-all", kind: "dab", strength: 0.5, falloff: "smooth", topology: true},
  {id: "flatten", name: "Flatten", key: "F", icon: "mdi:minus-box-outline", kind: "dab", strength: 0.5, falloff: "smooth", topology: true},
  {id: "smooth", name: "Smooth", key: "S", icon: "mdi:water-outline", kind: "dab", strength: 0.5, falloff: "smooth", topology: true},
  {id: "grab", name: "Grab", key: "G", icon: "mdi:hand-back-right-outline", kind: "grab", strength: 1, falloff: "smooth", topology: false},
  {id: "snake", name: "Snake hook", key: "K", icon: "mdi:hook", kind: "snake", strength: 1, falloff: "smooth", topology: true},
  {id: "mask", name: "Mask", key: "M", icon: "mdi:select-inverse", kind: "dab", strength: 0.7, falloff: "smooth", topology: false},
  {id: "paint", name: "Paint", key: "V", icon: "mdi:palette-outline", kind: "dab", strength: 0.6, falloff: "smooth", topology: false},
];

/**
 * Pure function. Brush definition by id.
 *
 * @example brushById("grab").kind // "grab"
 */
export function brushById(id) {
  const found = BRUSHES.find(b => b.id === id);
  if (!found) throw new Error(`Unknown brush ${id}`);
  return found;
}

/**
 * Pure function. Falloff-weighted centre and unit normal of the brush area (the "sculpt plane").
 *
 * @param {Float32Array} P - Positions; @param {Float32Array} N - Vertex normals
 * @param {number[]} verts - Vertices in the brush
 * @param {number[]} weights - Their falloff weights (same order)
 * @returns {{center: number[], normal: number[]}|null} null when the area is empty
 *
 * @example areaPlane(new Float32Array([0,0,0, 2,0,0]), new Float32Array([0,1,0, 0,1,0]), [0, 1], [1, 1]) // {center: [1, 0, 0], normal: [0, 1, 0]}
 */
export function areaPlane(P, N, verts, weights) {
  let cx = 0, cy = 0, cz = 0, nx = 0, ny = 0, nz = 0, sum = 0;
  for (let i = 0; i < verts.length; i++) {
    const v = verts[i] * 3, w = weights[i];
    cx += P[v] * w; cy += P[v + 1] * w; cz += P[v + 2] * w;
    nx += N[v] * w; ny += N[v + 1] * w; nz += N[v + 2] * w; sum += w;
  }
  const len = Math.hypot(nx, ny, nz);
  if (sum <= 0 || len === 0) return null;
  return {center: [cx / sum, cy / sum, cz / sum], normal: [nx / len, ny / len, nz / len]};
}

/**
 * Command. Apply one dab of a dab-kind brush.
 *
 * @param {object} d - The dab
 * @param {import('./sculpt-mesh.js').SculptMesh} d.mesh
 * @param {import('./history.js').StrokeRecord} d.record
 * @param {string} d.brush - Brush id
 * @param {number[]} d.verts - Vertices within the radius
 * @param {number[]} d.center - Brush centre [x, y, z]
 * @param {number} d.radius - World radius
 * @param {number} d.strength - 0..1 (pressure applied)
 * @param {(t: number) => number} d.curve - Falloff
 * @param {boolean} d.invert - Subtract / reverse
 * @param {number[]} d.tangent - Stroke direction (unit), for clay strips and crease
 * @param {number[]} d.color - Paint colour, linear rgb
 * @returns {number[]} vertices whose position changed (for normals)
 */
export function applyDab(d) {
  const {mesh, record, verts, center: [cx, cy, cz], radius, strength, curve, invert} = d;
  const P = mesh.pos, N = mesh.nrm, M = mesh.mask, sign = invert ? -1 : 1;
  const weights = new Array(verts.length);
  const strips = d.brush === "strips";
  let T = d.tangent, B = null;
  for (let i = 0; i < verts.length; i++) {
    const v = verts[i] * 3, dist = Math.hypot(P[v] - cx, P[v + 1] - cy, P[v + 2] - cz);
    weights[i] = curve(Math.min(1, dist / radius));
  }
  const plane = areaPlane(P, N, verts, weights);
  if (!plane) return [];
  const [nx, ny, nz] = plane.normal, [ax, ay, az] = plane.center;
  if (strips) {  // square footprint: distance is the larger of the offsets along the stroke and across it
    const td = T[0] * nx + T[1] * ny + T[2] * nz;
    T = normalize([T[0] - td * nx, T[1] - td * ny, T[2] - td * nz]) ?? anyPerpendicular(plane.normal);
    B = [ny * T[2] - nz * T[1], nz * T[0] - nx * T[2], nx * T[1] - ny * T[0]];
    for (let i = 0; i < verts.length; i++) {
      const v = verts[i] * 3, dx = P[v] - cx, dy = P[v + 1] - cy, dz = P[v + 2] - cz;
      const t = Math.max(Math.abs(dx * T[0] + dy * T[1] + dz * T[2]), Math.abs(dx * B[0] + dy * B[1] + dz * B[2])) / radius;
      weights[i] = curve(Math.min(1, t * Math.SQRT2 * 0.85));  // the square's corners reach the sphere's rim
    }
  }
  const moved = [];
  if (d.brush === "mask") {
    for (let i = 0; i < verts.length; i++) {
      const v = verts[i]; record.touchVert(v);
      M[v] = Math.min(1, Math.max(0, M[v] + sign * weights[i] * strength * MASK_GAIN));
      mesh.markVert(v);
    }
    return moved;
  }
  if (d.brush === "paint") {
    const C = mesh.col, target = invert ? [1, 1, 1] : d.color;
    for (let i = 0; i < verts.length; i++) {
      const v = verts[i], w = weights[i] * strength * PAINT_GAIN * (1 - M[v]);
      if (w <= 0) continue;
      record.touchVert(v);
      for (let k = 0; k < 3; k++) C[v * 3 + k] += (target[k] - C[v * 3 + k]) * w;
      mesh.markVert(v);
    }
    return moved;
  }
  const offset = d.brush === "clay" ? CLAY_OFFSET : STRIPS_OFFSET;
  const px = ax + nx * radius * offset * sign, py = ay + ny * radius * offset * sign, pz = az + nz * radius * offset * sign;  // clay plane
  const smoothTargets = d.brush === "smooth" ? laplacianTargets(mesh, verts) : null;
  for (let i = 0; i < verts.length; i++) {
    const v = verts[i], o = v * 3, w = weights[i] * strength * (1 - M[v]);
    if (w <= 0) continue;
    let dx = 0, dy = 0, dz = 0;
    switch (d.brush) {
      case "draw": { const s = sign * w * radius * DRAW_GAIN; dx = nx * s; dy = ny * s; dz = nz * s; break; }
      case "inflate": { const s = sign * w * radius * INFLATE_GAIN; dx = N[o] * s; dy = N[o + 1] * s; dz = N[o + 2] * s; break; }
      case "clay": case "strips": {
        const h = (P[o] - px) * nx + (P[o + 1] - py) * ny + (P[o + 2] - pz) * nz;  // signed height over the clay plane
        if (h * sign >= 0) break;  // only fill below the plane (or carve above it when inverted)
        const s = -h * w * CLAY_GAIN; dx = nx * s; dy = ny * s; dz = nz * s; break;
      }
      case "flatten": {
        const h = (P[o] - ax) * nx + (P[o + 1] - ay) * ny + (P[o + 2] - az) * nz;
        const s = -h * w * FLATTEN_GAIN * sign; dx = nx * s; dy = ny * s; dz = nz * s; break;
      }
      case "pinch": case "crease": {
        let tx = cx - P[o], ty = cy - P[o + 1], tz = cz - P[o + 2];
        const along = tx * nx + ty * ny + tz * nz;
        tx -= along * nx; ty -= along * ny; tz -= along * nz;  // towards the centre, in the surface
        if (d.brush === "pinch") { const s = sign * w * PINCH_GAIN; dx = tx * s; dy = ty * s; dz = tz * s; break; }
        const tl = tx * T[0] + ty * T[1] + tz * T[2];  // crease pinches towards the stroke line, not its centre point
        const s = w * CREASE_PINCH, depth = -sign * w * radius * CREASE_GAIN;
        dx = (tx - tl * T[0]) * s + nx * depth; dy = (ty - tl * T[1]) * s + ny * depth; dz = (tz - tl * T[2]) * s + nz * depth; break;
      }
      case "smooth": {
        const s = Math.min(1, w * SMOOTH_GAIN * 2);  // strength 0.5 → weight 0.6 at the centre
        dx = (smoothTargets[i * 3] - P[o]) * s; dy = (smoothTargets[i * 3 + 1] - P[o + 1]) * s; dz = (smoothTargets[i * 3 + 2] - P[o + 2]) * s; break;
      }
      case "layer": {
        const S = record.scratch, height = LAYER_HEIGHT * radius * strength, first = !record.touched(v);
        record.touchVert(v);  // the layer rises from each vertex's position and normal at the stroke's start
        if (first) S.layer[v] = 0;
        S.layer[v] = Math.min(height, S.layer[v] + weights[i] * (1 - M[v]) * height * LAYER_GAIN);
        const h = sign * S.layer[v];
        P[o] = S.pos[o] + S.nrm[o] * h; P[o + 1] = S.pos[o + 1] + S.nrm[o + 1] * h; P[o + 2] = S.pos[o + 2] + S.nrm[o + 2] * h;
        mesh.markVert(v); moved.push(v);
        continue;
      }
      default: throw new Error(`applyDab: ${d.brush} is not a dab brush`);
    }
    if (dx === 0 && dy === 0 && dz === 0) continue;
    record.touchVert(v);
    P[o] += dx; P[o + 1] += dy; P[o + 2] += dz;
    mesh.markVert(v); moved.push(v);
  }
  return moved;
}

/**
 * Query. Uniform Laplacian target (average of edge neighbours) for each vertex; boundary vertices of open meshes keep
 * their position (averaging them would shrink the border).
 *
 * @param {import('./sculpt-mesh.js').SculptMesh} mesh
 * @param {number[]} verts
 * @returns {Float32Array} targets, 3 per vertex in `verts` order
 */
export function laplacianTargets(mesh, verts) {
  const out = new Float32Array(verts.length * 3), P = mesh.pos, I = mesh.idx, vf = mesh.vf, ring = [];
  for (let i = 0; i < verts.length; i++) {
    const v = verts[i];
    ring.length = 0;
    for (const f of vf[v]) for (let k = 0; k < 3; k++) { const u = I[f * 3 + k]; if (u !== v) ring.push(u); }
    let boundary = false, x = 0, y = 0, z = 0;
    for (let j = 0; j < ring.length; j++) {
      let count = 0;
      for (let q = 0; q < ring.length; q++) if (ring[q] === ring[j]) count++;
      if (count === 1) { boundary = true; break; }  // an edge with one face: the open border
      x += P[ring[j] * 3]; y += P[ring[j] * 3 + 1]; z += P[ring[j] * 3 + 2];
    }
    if (boundary || !ring.length) { out[i * 3] = P[v * 3]; out[i * 3 + 1] = P[v * 3 + 1]; out[i * 3 + 2] = P[v * 3 + 2]; continue; }
    out[i * 3] = x / ring.length; out[i * 3 + 1] = y / ring.length; out[i * 3 + 2] = z / ring.length;
  }
  return out;
}

/**
 * Pure function. Unit vector, or null for a zero vector.
 *
 * @example normalize([3, 0, 4]) // [0.6, 0, 0.8]
 * @example normalize([0, 0, 0]) // null
 */
export function normalize([x, y, z]) {
  const len = Math.hypot(x, y, z);
  return len > 0 ? [x / len, y / len, z / len] : null;
}

/**
 * Pure function. Some unit vector perpendicular to unit vector n.
 *
 * @example anyPerpendicular([0, 1, 0]) // [1, 0, 0]
 */
export function anyPerpendicular([x, y, z]) {
  const axis = Math.abs(x) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const d = axis[0] * x + axis[1] * y + axis[2] * z;
  return normalize([axis[0] - d * x, axis[1] - d * y, axis[2] - d * z]);
}
