/**
 * Cairn & Crest Outfitters — procedural three.js models, one builder per kind.
 *
 * Contract: agents/.scratchpad/store/cairn/kinds.md (kind names and params, shared with art.js and store.js).
 * `THREE` is passed in (never imported). `ctx = {colour, rng, product}`; `ctx.colour` is the chosen Colour swatch or null.
 * Units are metres, the front faces +Z, Y is up, y = 0 is the floor. The viewer centres and scales the result.
 *
 * Most shapes are parametric surfaces f(u, v) → [x, y, z] (see surfaceGeometry): pack bodies are "pillows" (a superellipse
 * outline swept through a superellipse depth profile), tents are superellipse domes, bags/sleeves/straps are lofted tubes.
 */

const TAU = Math.PI * 2;
/** Small offset that lifts decals, zips and seams off the surface they sit on (metres), so they never z-fight. */
const LIFT = 0.0025;

// ───────────────────────────── maths (pure) ─────────────────────────────

/**
 * Pure function. Linear interpolation.
 *
 * @example lerp(0, 10, 0.25) // 2.5
 */
function lerp(a, b, t) { return a + (b - a) * t; }

/**
 * Pure function. Clamp to [0, 1].
 *
 * @example clamp01(1.4) // 1
 */
function clamp01(x) { return Math.min(1, Math.max(0, x)); }

/**
 * Pure function. Hermite smoothstep of x between edges e0 and e1 (works with e0 > e1 too).
 *
 * @example smoothstep(0, 1, 0.5) // 0.5
 * @example smoothstep(0, 2, 1.5) // 0.84375
 */
function smoothstep(e0, e1, x) { const t = clamp01((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); }

/**
 * Pure function. Signed power: keeps the sign of x, raises |x| to p (the building block of superellipses).
 *
 * @example spow(-0.25, 0.5) // -0.5
 */
function spow(x, p) { return Math.sign(x) * Math.abs(x) ** p; }

/**
 * Pure function. Cosine-eased interpolation through sorted [u, value] keys; clamps outside the first/last key.
 *
 * @param {number[][]} keys - [[u, value], …] sorted by u
 * @param {number} u
 * @returns {number}
 *
 * @example keyed([[0, 1], [1, 3]], 0.5) // 2
 * @example keyed([[0, 1], [0.5, 2], [1, 0]], 0.75) // 1
 */
function keyed(keys, u) {
  if (u <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [u1, v1] = keys[i];
    if (u <= u1) {
      const [u0, v0] = keys[i - 1];
      return lerp(v0, v1, (1 - Math.cos(Math.PI * (u - u0) / (u1 - u0))) / 2);
    }
  }
  return keys[keys.length - 1][1];
}

/**
 * Pure function. Positions of the count − 1 stitch lines that split [from, to] into count equal baffles.
 *
 * @example stitchLines(4, 0, 1) // [0.25, 0.5, 0.75]
 */
function stitchLines(count, from, to) {
  return Array.from({length: Math.max(0, count - 1)}, (_, i) => from + (to - from) * (i + 1) / count);
}

/**
 * Pure function. Depth of the nearest stitch valley at u: 1 on a line, falling off as a Gaussian of the given width.
 *
 * @example valley(0.5, [0.5], 0.01) // 1
 * @example valley(0.52, [0.5], 0.01).toFixed(3) // "0.018"
 */
function valley(u, lines, width) {
  let best = 0;
  for (const line of lines) best = Math.max(best, Math.exp(-(((u - line) / width) ** 2)));
  return best;
}

/**
 * Pure function. Rounded-end envelope on [0, 1]: 0 at both ends, rising like a superellipse of exponent p to 1 inside.
 *
 * @example endCap(0.5, 8) // 1
 * @example endCap(0, 8) // 0
 */
function endCap(u, p) { return (1 - Math.abs(2 * u - 1) ** p) ** (1 / p); }

// ───────────────────────────── colour (pure) ─────────────────────────────

/**
 * Pure function. "#rrggbb" → [r, g, b] bytes.
 *
 * @example hexRgb("#ff8000") // [255, 128, 0]
 */
function hexRgb(hex) { const v = parseInt(hex.slice(1), 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; }

/**
 * Pure function. [r, g, b] bytes → "#rrggbb" (clamped to 0..255 because a hex byte cannot hold more).
 *
 * @example rgbHex([255, 128, 0]) // "#ff8000"
 */
function rgbHex(rgb) { return "#" + rgb.map(c => Math.round(Math.min(255, Math.max(0, c))).toString(16).padStart(2, "0")).join(""); }

/**
 * Pure function. Mix two hex colours.
 *
 * @example mix("#000000", "#ffffff", 0.5) // "#808080"
 */
function mix(a, b, t) { const ca = hexRgb(a), cb = hexRgb(b); return rgbHex(ca.map((c, i) => lerp(c, cb[i], t))); }

/**
 * Pure function. Lighten (k > 0, towards white) or darken (k < 0, towards black) a hex colour.
 *
 * @example shade("#808080", -0.5) // "#404040"
 * @example shade("#2f6f6a", 0.2) // "#59 8c 88" without spaces → "#598c88"
 */
function shade(hex, k) { return k < 0 ? mix(hex, "#000000", -k) : mix(hex, "#ffffff", k); }

/**
 * Pure function. Relative luminance (0..1, sRGB approximation).
 *
 * @example luminance("#ffffff") // 1
 */
function luminance(hex) { const [r, g, b] = hexRgb(hex); return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; }

/**
 * Pure function. Ink colour (fog or granite) that reads on a background.
 *
 * @example inkOn("#2f6f6a") // "#f1efe8"
 * @example inkOn("#eef0ee") // "#2b2f33"
 */
function inkOn(hex) { return luminance(hex) > 0.6 ? "#2b2f33" : "#f1efe8"; }

/**
 * Pure function. The params a builder reads: defaults, then product params, then the chosen Colour swatch.
 *
 * @example resolve({colour: "#111111", n: 2}, {n: 3}, {colour: null}) // {colour: "#111111", n: 3}
 * @example resolve({colour: "#111111"}, {}, {colour: "#abcdef"}).colour // "#abcdef"
 */
function resolve(defaults, params, ctx) {
  const merged = {...defaults, ...(params || {})};
  return {...merged, colour: (ctx && ctx.colour) || merged.colour};
}

// ───────────────────────────── geometry kit ─────────────────────────────

/**
 * Pure function. Unit normal of the parametric surface f at (u, v), from central differences; ∂f/∂u × ∂f/∂v (or the
 * reverse when flip). Samples are clamped inside the domain so closed ends (poles, tips) still get a usable normal.
 *
 * @example surfaceNormal((u, v) => [u, v, 0], 0.5, 0.5, false) // [0, 0, 1]
 */
function surfaceNormal(f, u, v, flip) {
  const e = 1e-4;
  // A pole or a capped end collapses a whole row to a point, where ∂f/∂u × ∂f/∂v vanishes; step the sample a little
  // further into the domain (towards the centre) until the surface has a tangent plane there.
  for (const inset of [e, 0.004, 0.02]) {
    const uc = Math.min(1 - inset, Math.max(inset, u)), vc = Math.min(1 - inset, Math.max(inset, v));
    const a = f(uc + e, vc), b = f(uc - e, vc), c = f(uc, vc + e), d = f(uc, vc - e);
    const du = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dv = [c[0] - d[0], c[1] - d[1], c[2] - d[2]];
    const n = [du[1] * dv[2] - du[2] * dv[1], du[2] * dv[0] - du[0] * dv[2], du[0] * dv[1] - du[1] * dv[0]];
    const len = Math.hypot(...n) * (flip ? -1 : 1);
    if (len !== 0) return n.map(x => x / len);
  }
  throw new Error(`surfaceNormal: degenerate surface at u=${u}, v=${v}`);
}

/**
 * Near-pure function (allocates a three.js BufferGeometry). Indexed grid over the surface f(u, v) → [x, y, z], u, v ∈ [0, 1].
 * Winding follows ∂f/∂u × ∂f/∂v (reversed with flip) and matches the analytic normals. uv = (u, v).
 *
 * @param {object} THREE
 * @param {(u: number, v: number) => number[]} f
 * @param {number} nu - segments along u
 * @param {number} nv - segments along v
 * @param {{flip?: boolean, colourAt?: (u: number, v: number) => string}} options - colourAt adds vertex colours
 * @returns {THREE.BufferGeometry} with 2·nu·nv triangles
 *
 * @example surfaceGeometry(THREE, (u, v) => [u, v, 0], 2, 2) // a unit square facing +Z, 8 triangles
 */
function surfaceGeometry(THREE, f, nu, nv, {flip = false, colourAt = null} = {}) {
  const positions = [], normals = [], uvs = [], colours = [], index = [], colour = new THREE.Color();
  for (let i = 0; i <= nu; i++) {
    for (let j = 0; j <= nv; j++) {
      const u = i / nu, v = j / nv;
      positions.push(...f(u, v));
      normals.push(...surfaceNormal(f, u, v, flip));
      uvs.push(u, v);
      if (colourAt) colours.push(...colour.set(colourAt(u, v)).toArray());
    }
  }
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const a = i * (nv + 1) + j, b = a + nv + 1, c = a + 1, d = b + 1;
      if (flip) index.push(a, d, b, a, c, d); else index.push(a, b, d, a, d, c);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  if (colourAt) geometry.setAttribute("color", new THREE.Float32BufferAttribute(colours, 3));
  geometry.setIndex(index);
  return geometry;
}

/**
 * Near-pure function (allocates a three.js curve). Catmull-Rom curve through [x, y, z] points.
 *
 * @example curve(THREE, [[0, 0, 0], [1, 1, 0], [2, 0, 0]]).getPointAt(0.5) // ≈ (1, 1, 0)
 */
function curve(THREE, points, closed = false) {
  return new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), closed, "centripetal");
}

/**
 * Near-pure function (allocates a three.js geometry). Round tube through points (zips, poles, laces, cords, wires).
 *
 * @example tube(THREE, [[0, 0, 0], [0, 1, 0]], 0.01) // a 1 m rod, 1 cm radius
 */
function tube(THREE, points, radius, {segments = 48, radial = 8, closed = false} = {}) {
  return new THREE.TubeGeometry(curve(THREE, points, closed), segments, radius, radial, closed);
}

/**
 * Near-pure function (allocates a three.js geometry). A flattened tube (strap, webbing, padded belt) along a curve: an
 * elliptical section of half-width halfW along the fixed `side` direction and half-thickness halfT across it. halfW/halfT
 * may be functions of u ∈ [0, 1] (tapers). capEnds rounds both ends shut.
 *
 * @example ribbon(THREE, curve(THREE, [[0, 0, 0], [0, 1, 0.2], [0, 2, 0]]), 0.03, 0.01, [1, 0, 0]) // a padded strap 6 cm wide
 */
function ribbon(THREE, path, halfW, halfT, side, {segments = 48, radial = 12, capEnds = false} = {}) {
  const sideVec = new THREE.Vector3(...side), point = new THREE.Vector3(), tangent = new THREE.Vector3();
  const s = new THREE.Vector3(), n = new THREE.Vector3();
  const width = typeof halfW === "function" ? halfW : () => halfW, thick = typeof halfT === "function" ? halfT : () => halfT;
  const f = (u, v) => {
    path.getPointAt(u, point);
    path.getTangentAt(u, tangent);
    s.copy(sideVec).addScaledVector(tangent, -sideVec.dot(tangent)).normalize();
    n.crossVectors(tangent, s);
    const cap = capEnds ? endCap(u, 6) : 1, a = v * TAU;
    const w = width(u) * cap * Math.cos(a), t = thick(u) * cap * Math.sin(a);
    return [point.x + s.x * w + n.x * t, point.y + s.y * w + n.y * t, point.z + s.z * w + n.z * t];
  };
  return surfaceGeometry(THREE, f, segments, radial, {flip: true});
}

/**
 * Pure function. Point on a superellipsoid centred at c with radii r = [rx, ry, rz]; u ∈ [0, 1] goes around Y (u = 0 faces
 * +Z), v ∈ [0, 1] from the top pole to the bottom. e = [around exponent, top-to-bottom exponent]; 2 is round, bigger is boxier.
 *
 * @example superellipsoid([0, 0, 0], [1, 1, 1], [2, 2], 0, 0.5) // ≈ [0, 0, 1]
 */
function superellipsoid(c, r, e, u, v) {
  const a = u * TAU, b = v * Math.PI;
  const ring = spow(Math.sin(b), 2 / e[1]);
  return [c[0] + r[0] * ring * spow(Math.sin(a), 2 / e[0]), c[1] + r[1] * spow(Math.cos(b), 2 / e[1]), c[2] + r[2] * ring * spow(Math.cos(a), 2 / e[0])];
}

/**
 * Near-pure function (allocates a three.js geometry). Superellipsoid surface (see superellipsoid).
 *
 * @example blob(THREE, [0, 0, 0], [0.03, 0.02, 0.015], [3, 2.5]) // a rounded pebble 6 × 4 × 3 cm
 */
function blob(THREE, c, r, e, nu = 40, nv = 24) {
  return surfaceGeometry(THREE, (u, v) => superellipsoid(c, r, e, u, v), nu, nv, {flip: true});
}

/**
 * Near-pure function (allocates three.js geometry). Smooth lathe from [radius, y] profile points.
 *
 * @example lathe(THREE, [[0, 0], [1, 0], [1, 1], [0, 1]]) // a closed unit cylinder
 */
function lathe(THREE, profile, segments = 64) {
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(Math.max(r, 1e-5), y)), segments);
}

/**
 * Pure function. Arc of [x, y] points around (cx, cy), from angle a0 to a1 (radians), count + 1 points.
 *
 * @example arc(0, 0, 1, 0, Math.PI / 2, 1) // [[1, 0], [≈0, 1]]
 */
function arc(cx, cy, r, a0, a1, count) {
  return Array.from({length: count + 1}, (_, i) => { const a = lerp(a0, a1, i / count); return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
}

/**
 * Near-pure function (allocates a three.js Shape). Rounded rectangle centred on the origin.
 *
 * @example roundedRect(THREE, 0.06, 0.04, 0.01) // a 6 × 4 cm card with 1 cm corners
 */
function roundedRect(THREE, w, h, r) {
  const s = new THREE.Shape(), x = w / 2, y = h / 2;
  s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r);
  s.quadraticCurveTo(x, y, x - r, y); s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r);
  s.quadraticCurveTo(-x, -y, -x + r, -y);
  return s;
}

/**
 * Near-pure function (allocates a three.js geometry). Rounded box: a rounded rectangle extruded with a soft bevel.
 *
 * @example roundedBox(THREE, 0.02, 0.01, 0.005, 0.002) // a zip-pull sized tab
 */
function roundedBox(THREE, w, h, d, r) {
  const bevel = Math.min(r, d / 2 - 1e-4);
  const g = new THREE.ExtrudeGeometry(roundedRect(THREE, w - 2 * bevel, h - 2 * bevel, Math.max(1e-4, r - bevel)),
    {depth: d - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 4});
  g.translate(0, 0, -(d - 2 * bevel) / 2);
  return g;
}

/**
 * Near-pure function (reads whether `document` exists; allocates a canvas and a texture). A CanvasTexture drawn by
 * draw(context2d, w, h), or null when there is no DOM (then callers skip the decal).
 *
 * @example canvasTexture(THREE, 256, 64, (g, w, h) => g.fillText("400 LM", 8, 40)) // texture, or null without a DOM
 */
function canvasTexture(THREE, w, h, draw) {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  draw(canvas.getContext("2d"), w, h);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/**
 * Command (adds a mesh to group). Mesh with shadows on, optional position p, Euler rotation r and scale s.
 *
 * @returns {THREE.Mesh}
 * @example add(THREE, group, tube(THREE, pts, 0.01), steel, {p: [0, 0.1, 0]})
 */
function add(THREE, group, geometry, material, {p, r, s} = {}) {
  const mesh = new THREE.Mesh(geometry, material);
  if (p) mesh.position.set(...p);
  if (r) mesh.rotation.set(...r);
  if (s) mesh.scale.set(...s);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

// ───────────────────────────── materials ─────────────────────────────

/**
 * Near-pure function (allocates a material). Woven nylon / polyester: soft sheen, fairly rough.
 *
 * @example fabric(THREE, "#2f6f6a", {side: THREE.DoubleSide})
 */
function fabric(THREE, colour, extra = {}) {
  return new THREE.MeshPhysicalMaterial({color: colour, roughness: 0.74, sheen: 0.6, sheenRoughness: 0.5,
    sheenColor: new THREE.Color(shade(colour, 0.3)), ...extra});
}

/**
 * Near-pure function (allocates a material). Moulded plastic or rubber (roughness picks which).
 *
 * @example plastic(THREE, "#2b2f33", 0.6)
 */
function plastic(THREE, colour, roughness = 0.45, extra = {}) {
  return new THREE.MeshStandardMaterial({color: colour, roughness, metalness: 0, ...extra});
}

/**
 * Near-pure function (allocates a material). Brushed stainless steel / aluminium.
 *
 * @example metal(THREE) // brushed steel
 */
function metal(THREE, colour = "#c9cdd1", roughness = 0.35) {
  return new THREE.MeshPhysicalMaterial({color: colour, metalness: 1, roughness, anisotropy: 0.5});
}

/**
 * Near-pure function (allocates a material). Material that paints the vertex colours of a geometry (fabric look).
 *
 * @example vertexFabric(THREE)
 */
function vertexFabric(THREE, extra = {}) {
  return new THREE.MeshPhysicalMaterial({color: "#ffffff", vertexColors: true, roughness: 0.7, sheen: 0.5, sheenRoughness: 0.5,
    sheenColor: new THREE.Color("#ffffff").multiplyScalar(0.25), ...extra});
}

// ───────────────────────────── shared details ─────────────────────────────

/**
 * Command (adds meshes to group). Zip: dark coil along points, plus a slider and pull tab at the first point (pulls hang
 * along `hang`, a unit [x, y, z], default down).
 *
 * @example addZip(THREE, group, [[0, 0.3, 0.1], [0.1, 0.3, 0.1]], {tape: "#2b2f33", pull: "#e0703a"})
 */
function addZip(THREE, group, points, {tape, pull, radius = 0.0032, hang = [0, -1, 0], pullSize = 1}) {
  add(THREE, group, tube(THREE, points, radius, {segments: Math.max(16, points.length * 6), radial: 6}), plastic(THREE, tape, 0.55));
  const [x, y, z] = points[0], len = 0.022 * pullSize;
  add(THREE, group, roundedBox(THREE, 0.008 * pullSize, 0.011 * pullSize, 0.005 * pullSize, 0.002), metal(THREE, "#9aa0a6", 0.3), {p: [x, y, z]});
  const tab = add(THREE, group, roundedBox(THREE, 0.009 * pullSize, len, 0.004 * pullSize, 0.002), plastic(THREE, pull, 0.5),
    {p: [x + hang[0] * len * 0.6, y + hang[1] * len * 0.6, z + hang[2] * len * 0.6 + 0.002]});
  tab.rotation.z = Math.atan2(hang[0], -hang[1]);
}

/**
 * Near-pure function (allocates three.js geometry). The Cairn & Crest mark: two overlapping peaks, extruded thin, facing +Z.
 *
 * @example markGeometry(THREE, 0.03) // a 3 cm wide badge
 */
function markGeometry(THREE, width) {
  const s = new THREE.Shape(), w = width / 2, h = width * 0.62;
  s.moveTo(-w, 0); s.lineTo(-w * 0.25, h); s.lineTo(w * 0.05, h * 0.55); s.lineTo(w * 0.35, h * 0.82); s.lineTo(w, 0); s.lineTo(-w, 0);
  const g = new THREE.ExtrudeGeometry(s, {depth: width * 0.06, bevelEnabled: true, bevelThickness: width * 0.02, bevelSize: width * 0.02, bevelSegments: 2});
  g.translate(0, -h / 2, 0);
  return g;
}

// ───────────────────────────── backpack ─────────────────────────────

/** Body proportions per pack style (metres): width, height, depth, outline exponents (top, bottom), top taper, hip belt size. */
const PACK_STYLES = {
  day: {w: 0.30, h: 0.45, d: 0.17, nTop: 2.3, nBottom: 4.2, taper: 0.08, mFront: 3.2, mBack: 6, belt: 0},
  trek: {w: 0.32, h: 0.58, d: 0.22, nTop: 3.6, nBottom: 4.2, taper: 0.12, mFront: 3.4, mBack: 6, belt: 1},
  expedition: {w: 0.34, h: 0.72, d: 0.25, nTop: 3.4, nBottom: 4.0, taper: 0.18, mFront: 3.2, mBack: 6, belt: 1.3},
};

/**
 * Pure function. Point on a pack "pillow": the superellipse outline (front view) at angle θ, swept through a superellipse
 * depth profile ψ ∈ [0, π] (0 = back centre, π = front centre). inflate grows the surface outward (for overlays).
 *
 * @param {object} spec - a PACK_STYLES entry with h already scaled
 * @returns {number[]} [x, y, z]
 *
 * @example pillowPoint(PACK_STYLES.trek, 0, Math.PI / 2) // ≈ [0.16, 0.29, 0] (right side, half height)
 */
function pillowPoint(spec, theta, psi, inflate = 0) {
  const s = Math.sin(theta), n = s > 0 ? spec.nTop : spec.nBottom;
  const ov = spow(s, 2 / n), ox = spow(Math.cos(theta), 2 / n) * (1 - spec.taper * (ov + 1) / 2);
  const m = psi > Math.PI / 2 ? spec.mFront : spec.mBack;
  const R = Math.abs(Math.sin(psi)) ** (2 / m), Z = spow(-Math.cos(psi), 2 / m);
  return [(spec.w / 2 + inflate) * R * ox, spec.h / 2 + (spec.h / 2 + inflate) * R * ov, (spec.d / 2 + inflate) * Z];
}

/**
 * Pure function. The scale R ∈ (0, ∞) of the outline that passes through (x, y): 0 at the centre, 1 on the silhouette.
 *
 * @example pillowRadius(PACK_STYLES.trek, 0, 0.29).toFixed(3) // "0.000"
 * @example pillowRadius(PACK_STYLES.trek, 0.08, 0.29).toFixed(2) // "0.50"
 */
function pillowRadius(spec, x, y) {
  const v = (y - spec.h / 2) / (spec.h / 2), xn = x / (spec.w / 2);
  const outside = R => {
    const vr = v / R, n = vr > 0 ? spec.nTop : spec.nBottom;
    return Math.abs(xn / R / (1 - spec.taper * (Math.max(-1, Math.min(1, vr)) + 1) / 2)) ** n + Math.abs(vr) ** n - 1;
  };
  let lo = 1e-6, hi = 4;
  for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (outside(mid) > 0) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}

/**
 * Pure function. Point on the front (+Z, side = 1) or back (side = −1) face of a pack pillow above (x, y), lifted by lift.
 *
 * @example packFace(PACK_STYLES.trek, 0, 0.29, 1, 0) // [0, 0.29, 0.11] (front centre)
 */
function packFace(spec, x, y, side, lift = 0) {
  const R = Math.min(1, pillowRadius(spec, x, y)), m = side > 0 ? spec.mFront : spec.mBack;
  return [x, y, side * ((spec.d / 2) * (1 - R ** m) ** (1 / m) + lift)];
}

/**
 * Pure function. Point on a rounded-rectangle patch (pocket, panel) laid on a pack face: angle u ∈ [0, 1] around the
 * patch, radius v ∈ [0, 1] from its centre; domed by puff at the centre.
 *
 * @example packPatch(PACK_STYLES.trek, {cx: 0, cy: 0.2, rx: 0.1, ry: 0.08, n: 5, puff: 0.02, side: 1}, 0, 0) // centre, 2 cm proud
 */
function packPatch(spec, patch, u, v) {
  const a = u * TAU, x = patch.cx + patch.rx * v * spow(Math.cos(a), 2 / patch.n), y = patch.cy + patch.ry * v * spow(Math.sin(a), 2 / patch.n);
  return packFace(spec, x, y, patch.side, LIFT + patch.puff * (1 - v ** 4));
}

/**
 * Near-pure function (allocates three.js objects). Backpack in three styles (see kinds.md).
 *
 * @returns {THREE.Group}
 * @example kinds.backpack.build(THREE, {style: "day"}, {colour: "#5a6b3c"})
 */
function buildBackpack(THREE, params, ctx) {
  const p = resolve(kinds.backpack.defaults, params, ctx);
  const base = PACK_STYLES[p.style];
  if (!base) throw new Error(`backpack: unknown style "${p.style}"`);
  const spec = {...base, h: base.h * p.height};
  const {w, h, d} = spec, group = new THREE.Group();
  const body = fabric(THREE, p.colour), darker = fabric(THREE, shade(p.colour, -0.22)), trim = fabric(THREE, p.trim, {roughness: 0.85});
  const accent = fabric(THREE, p.accent), webbing = fabric(THREE, p.trim, {roughness: 0.9});
  const buckle = plastic(THREE, shade(p.trim, -0.2), 0.4);
  const front = (x, y, lift = LIFT) => packFace(spec, x, y, 1, lift), back = (x, y, lift = LIFT) => packFace(spec, x, y, -1, lift);

  add(THREE, group, surfaceGeometry(THREE, (u, v) => pillowPoint(spec, u * TAU, v * Math.PI), 96, 40), body);

  // Bottom panel: a darker, tougher base wrapped around the lower edge.
  add(THREE, group, surfaceGeometry(THREE, (u, v) => pillowPoint(spec, lerp(-0.5 - 0.16, -0.5 + 0.16, u) * Math.PI, lerp(0.12, 0.88, v) * Math.PI, 0.003), 24, 24), trim);

  // Back panel (padded, trim colour), shoulder straps, sternum strap, haul loop.
  const backPanel = {cx: 0, cy: h * 0.5, rx: w * 0.36, ry: h * 0.4, n: 4, puff: 0.012, side: -1};
  add(THREE, group, surfaceGeometry(THREE, (u, v) => packPatch(spec, backPanel, u, v), 48, 8), trim);
  const strapZ = -d / 2 - 0.004;
  for (const side of [-1, 1]) {
    const strap = curve(THREE, [[side * 0.045, h * 0.9, strapZ + 0.03], [side * 0.06, h * 0.8, strapZ - 0.045], [side * 0.085, h * 0.55, strapZ - 0.07],
      [side * 0.11, h * 0.3, strapZ - 0.055], [side * 0.13, h * 0.16, strapZ - 0.02]]);
    add(THREE, group, ribbon(THREE, strap, u => 0.03 - 0.008 * u, 0.012, [1, 0, 0], {segments: 40, capEnds: true}), trim);
    add(THREE, group, ribbon(THREE, curve(THREE, [[side * 0.13, h * 0.17, strapZ - 0.015], [side * w * 0.36, h * 0.07, strapZ + 0.01], [side * w * 0.42, h * 0.03, strapZ + 0.03]]),
      0.011, 0.002, [-side * 0.4, 1, 0], {segments: 12, radial: 6}), webbing);
  }
  add(THREE, group, ribbon(THREE, curve(THREE, [[-0.085, h * 0.6, strapZ - 0.08], [0, h * 0.6, strapZ - 0.088], [0.085, h * 0.6, strapZ - 0.08]]), 0.008, 0.002, [0, 1, 0], {segments: 10, radial: 6}), webbing);
  add(THREE, group, roundedBox(THREE, 0.03, 0.02, 0.008, 0.003), buckle, {p: [0, h * 0.6, strapZ - 0.09]});
  const top = pillowPoint(spec, Math.PI / 2, Math.PI * 0.32);
  add(THREE, group, tube(THREE, [[-0.03, top[1] - 0.01, top[2]], [-0.022, top[1] + 0.035, top[2] - 0.006], [0.022, top[1] + 0.035, top[2] - 0.006], [0.03, top[1] - 0.01, top[2]]], 0.006, {segments: 24}), webbing);

  // Hip belt with padded wings, webbing tails and buckle halves.
  if (spec.belt > 0) {
    const y = h * 0.13, bw = 0.045 * spec.belt;
    const belt = curve(THREE, [[-w * 0.62, y, d * 0.12], [-w * 0.56, y, -d * 0.32], [-w * 0.3, y, -d * 0.56], [0, y, -d * 0.6], [w * 0.3, y, -d * 0.56], [w * 0.56, y, -d * 0.32], [w * 0.62, y, d * 0.12]]);
    add(THREE, group, ribbon(THREE, belt, u => bw * (0.55 + 0.45 * Math.sin(Math.PI * u) ** 0.5), 0.016, [0, 1, 0], {segments: 64, capEnds: true}), trim);
    for (const side of [-1, 1]) {
      add(THREE, group, ribbon(THREE, curve(THREE, [[side * w * 0.6, y, d * 0.05], [side * w * 0.5, y, d * 0.42], [side * w * 0.18, y, d * 0.62]]), 0.012, 0.002, [0, 1, 0], {segments: 16, radial: 6}), webbing);
      add(THREE, group, roundedBox(THREE, 0.04, 0.03, 0.01, 0.004), buckle, {p: [side * w * 0.12, y, d * 0.64], r: [0, side * 0.35, 0]});
      // Hip pocket on each wing.
      // A padded zip pocket on the outside of each wing: a flat pillow aligned with the belt there.
      const t = side < 0 ? 0.12 : 0.88, at = belt.getPointAt(t), along = belt.getTangentAt(t), out = 0.014;
      const normal = [along.z, 0, -along.x], sign = Math.sign(normal[0] * at.x + normal[2] * at.z) || 1;
      add(THREE, group, blob(THREE, [0, 0, 0], [0.01, bw * 0.5, 0.05], [3, 3], 24, 16), darker,
        {p: [at.x + sign * normal[0] * out, y, at.z + sign * normal[2] * out], r: [0, Math.atan2(along.x, along.z), 0]});
    }
  }

  // Front: main zip, pockets, panel style, logo.
  if (p.style === "day") {
    const R = 0.86, psi = Math.PI - Math.asin(R ** (spec.mFront / 2));
    addZip(THREE, group, Array.from({length: 33}, (_, i) => pillowPoint(spec, lerp(-0.08, 1.08, i / 32) * Math.PI, psi, LIFT)), {tape: p.trim, pull: p.accent, hang: [0.6, -0.8, 0]});
  }
  if (p.frontPanel === "zip") {
    const pocket = {cx: 0, cy: h * 0.3, rx: w * 0.36, ry: h * 0.2, n: 4.5, puff: 0.025, side: 1};
    add(THREE, group, surfaceGeometry(THREE, (u, v) => packPatch(spec, pocket, u, v), 64, 12), darker);
    addZip(THREE, group, Array.from({length: 25}, (_, i) => packPatch(spec, pocket, lerp(0.04, 0.46, i / 24), 0.96)).map(([x, y, z]) => [x, y, z + LIFT]), {tape: p.trim, pull: p.accent});
    add(THREE, group, tube(THREE, Array.from({length: 49}, (_, i) => packPatch(spec, pocket, i / 48, 1)), 0.0035, {segments: 96, closed: true, radial: 6}), trim);
  } else if (p.frontPanel === "shove") {
    const pocket = {cx: 0, cy: h * 0.33, rx: w * 0.38, ry: h * 0.25, n: 4, puff: 0.03, side: 1};
    const meshMap = canvasTexture(THREE, 128, 128, (g, cw, ch) => {
      g.fillStyle = shade(p.colour, -0.35); g.fillRect(0, 0, cw, ch);
      g.strokeStyle = shade(p.colour, -0.05); g.lineWidth = 5;
      for (let i = -ch; i < cw * 2; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i - ch, ch); g.moveTo(i - ch, 0); g.lineTo(i, ch); g.stroke(); }
    });
    if (meshMap) { meshMap.wrapS = meshMap.wrapT = THREE.RepeatWrapping; meshMap.repeat.set(10, 3); }
    const stretch = fabric(THREE, meshMap ? "#ffffff" : shade(p.colour, -0.3), {map: meshMap, roughness: 0.9});
    const flat = (u, v) => { const q = packPatch(spec, pocket, 0, 0); const r = packPatch(spec, pocket, u, v); return r; };
    add(THREE, group, surfaceGeometry(THREE, flat, 64, 12), stretch);
    add(THREE, group, tube(THREE, Array.from({length: 25}, (_, i) => packPatch(spec, pocket, lerp(0.02, 0.48, i / 24), 1)), 0.006, {segments: 48, radial: 8}), trim);
  } else if (p.frontPanel === "bungee") {
    const rows = 4, cord = plastic(THREE, p.accent, 0.6), points = [];
    for (let i = 0; i <= rows * 2; i++) {
      const side = i % 2 ? 1 : -1, y = lerp(h * 0.2, h * 0.72, i / (rows * 2));
      const x = side * (pillowRadius(spec, 0, y) * 0 + w * 0.36 * (1 - spec.taper * (y / h)));
      points.push(front(x, y, 0.012));
      add(THREE, group, roundedBox(THREE, 0.016, 0.022, 0.012, 0.004), buckle, {p: front(x, y, 0.006)});
    }
    add(THREE, group, tube(THREE, points, 0.0045, {segments: 160, radial: 8}), cord);
  } else throw new Error(`backpack: unknown frontPanel "${p.frontPanel}"`);

  if (p.pockets % 2 === 1) {
    const y = h * (p.style === "day" ? 0.66 : 0.72);
    addZip(THREE, group, Array.from({length: 13}, (_, i) => { const x = lerp(-w * 0.27, w * 0.27, i / 12); return front(x, y - 0.012 * Math.cos(Math.PI * (i / 12 - 0.5))); }), {tape: p.trim, pull: p.accent});
  }
  const mark = add(THREE, group, markGeometry(THREE, 0.04), accent);
  const markAt = front(0, h * (p.style === "day" ? 0.56 : p.pockets % 2 ? 0.62 : 0.68), 0.001);
  mark.position.set(...markAt);
  mark.lookAt(markAt[0], markAt[1], markAt[2] + 1);

  if (p.pockets >= 2) {
    for (const side of [-1, 1]) {
      const theta = u => side > 0 ? lerp(-0.38, -0.02, u) * Math.PI : Math.PI - lerp(-0.38, -0.02, u) * Math.PI;
      const pocketAt = (u, v) => pillowPoint(spec, theta(u), lerp(0.26, 0.74, v) * Math.PI, 0.004 + 0.022 * Math.sin(Math.PI * u) ** 0.6 * Math.sin(Math.PI * v) ** 0.6);
      add(THREE, group, surfaceGeometry(THREE, pocketAt, 20, 20, {flip: side < 0}), darker);
      add(THREE, group, tube(THREE, Array.from({length: 13}, (_, i) => pocketAt(0.97, i / 12)), 0.005, {segments: 24}), trim);
    }
  }

  // Side compression straps with buckles.
  for (const side of [-1, 1]) {
    for (const t of [0.12, 0.34]) {
      const theta = side > 0 ? t * Math.PI : Math.PI - t * Math.PI;
      const pts = Array.from({length: 9}, (_, i) => pillowPoint(spec, theta, lerp(0.18, 0.82, i / 8) * Math.PI, 0.006));
      add(THREE, group, ribbon(THREE, curve(THREE, pts), 0.011, 0.0018, [0, 1, 0], {segments: 24, radial: 6}), webbing);
      const at = pillowPoint(spec, theta, 0.62 * Math.PI, 0.011);
      add(THREE, group, roundedBox(THREE, 0.03, 0.028, 0.01, 0.004), buckle, {p: at, r: [0, Math.PI / 2, 0]});
    }
  }

  // Lid (trek / expedition) with a zip and two straps down the front; expedition adds ice-axe loops.
  if (p.lid && p.style !== "day") {
    const lidH = 0.075 * (p.style === "expedition" ? 1.15 : 1), c = [0, h + lidH * 0.32, 0.012];
    const r = [w * 0.47 * (1 - spec.taper * 0.9), lidH / 2, d * 0.56];
    add(THREE, group, blob(THREE, c, r, [3.2, 2.6], 64, 28), shade(p.colour, -0.12) === p.colour ? body : fabric(THREE, shade(p.colour, -0.12)));
    addZip(THREE, group, Array.from({length: 17}, (_, i) => superellipsoid(c, r.map(x => x + LIFT), [3.2, 2.6], lerp(-0.13, 0.13, i / 16), 0.5)),
      {tape: p.trim, pull: p.accent, hang: [0, -1, 0]});
    for (const side of [-1, 1]) {
      const x = side * w * 0.22;
      const pts = [superellipsoid(c, r.map(v => v + 0.004), [3.2, 2.6], side * 0.08, 0.3), superellipsoid(c, r.map(v => v + 0.004), [3.2, 2.6], side * 0.08, 0.72),
        front(x, h * 0.9, 0.006), front(x, h * 0.78, 0.006)];
      add(THREE, group, ribbon(THREE, curve(THREE, pts), 0.011, 0.002, [1, 0, 0], {segments: 32, radial: 6}), webbing);
      add(THREE, group, roundedBox(THREE, 0.028, 0.032, 0.01, 0.004), buckle, {p: front(x, h * 0.84, 0.01)});
    }
  }
  if (p.style === "expedition") {
    for (const side of [-1, 1]) {
      const x = side * w * 0.2;
      add(THREE, group, new THREE.TorusGeometry(0.016, 0.004, 8, 24), webbing, {p: front(x, h * 0.07, 0.01), r: [Math.PI / 2.4, 0, 0]});
      add(THREE, group, ribbon(THREE, curve(THREE, [front(x, h * 0.09, 0.005), front(x, h * 0.5, 0.005)]), 0.009, 0.0018, [1, 0, 0], {segments: 12, radial: 6}), webbing);
    }
  }
  return group;
}

// ───────────────────────────── tent ─────────────────────────────

/** Footprint half-sizes a (x) and b (z), height h, footprint exponent nf, profile exponent m, panel sag per style (metres). */
const TENT_STYLES = {
  dome: {a: 1.1, b: 0.78, h: 1.05, nf: 3.0, m: 2.0, sag: 0.07},
  geodesic: {a: 1.05, b: 0.9, h: 1.2, nf: 2.5, m: 1.7, sag: 0.06},
  cabin: {a: 1.55, b: 1.15, h: 1.85, nf: 7, m: 5, sag: 0.025},
};
/** Height of the fly's lower edge above the floor (metres): flies stop short of the ground so air can move. */
const FLY_GAP = 0.05;

/**
 * Pure function. Angle θ0 of the first pole end, chosen so the front door (θ = π/2) sits midway between two pole ends.
 *
 * @example (firstPoleAngle(2) * 180 / Math.PI).toFixed(0) // "45"
 */
function firstPoleAngle(poles) { return Math.PI / 2 - Math.PI / (2 * poles); }

/**
 * Pure function. Point on a tent fly: θ around the footprint (θ = π/2 is the front, +Z), α ∈ [0, π/2] from the apex down
 * to the ground. Panels between pole ends sag inwards (sag), lifted by inflate (for sleeves and zips).
 *
 * @example tentPoint(TENT_STYLES.dome, 2, 0, 0) // [0, 1.1, 0] (apex, fly gap included)
 */
function tentPoint(spec, poles, theta, alpha, inflate = 0) {
  const c = spow(Math.cos(theta), 2 / spec.nf), s = spow(Math.sin(theta), 2 / spec.nf);
  const r = Math.sin(alpha) ** (2 / spec.m), y = Math.cos(alpha) ** (2 / spec.m);
  const scallop = 1 - spec.sag * (1 - Math.cos(2 * poles * (theta - firstPoleAngle(poles)))) / 2 * r ** 1.5;
  return [(spec.a + inflate) * r * c * scallop, FLY_GAP + (spec.h - FLY_GAP + inflate) * y, (spec.b + inflate) * r * s * scallop];
}

/**
 * Near-pure function (allocates three.js objects). Tent: dome / geodesic / cabin (see kinds.md).
 *
 * @returns {THREE.Group}
 * @example kinds.tent.build(THREE, {style: "geodesic", poles: 4}, {colour: "#e0703a"})
 */
function buildTent(THREE, params, ctx) {
  const p = resolve(kinds.tent.defaults, params, ctx);
  const spec = TENT_STYLES[p.style];
  if (!spec) throw new Error(`tent: unknown style "${p.style}"`);
  const poles = Math.round(p.poles), group = new THREE.Group(), theta0 = firstPoleAngle(poles);
  const fly = fabric(THREE, p.colour, {side: THREE.DoubleSide, roughness: 0.6});
  const sleeve = fabric(THREE, shade(p.colour, -0.2), {roughness: 0.7});
  const trim = plastic(THREE, p.accent, 0.7), zipTape = "#2b2f33";
  const at = (theta, alpha, inflate = 0) => tentPoint(spec, poles, theta, alpha, inflate);

  add(THREE, group, surfaceGeometry(THREE, (u, v) => at(u * TAU, v * Math.PI / 2), 128, 40), fly);

  // Floor: a bathtub slab a little inside the fly.
  const floorShape = new THREE.Shape(Array.from({length: 96}, (_, i) => {
    const t = i / 96 * TAU; return new THREE.Vector2(spec.a * 0.97 * spow(Math.cos(t), 2 / spec.nf), spec.b * 0.97 * spow(Math.sin(t), 2 / spec.nf));
  }));
  add(THREE, group, new THREE.ExtrudeGeometry(floorShape, {depth: 0.035, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.012, bevelSegments: 2}),
    plastic(THREE, p.floor, 0.8), {r: [Math.PI / 2, 0, 0], p: [0, 0.045, 0]});

  // Pole sleeves: each pole crosses the apex from end θ to end θ + π.
  const ends = [];
  for (let i = 0; i < poles; i++) {
    const t = theta0 + i * Math.PI / poles;
    ends.push(t, t + Math.PI);
    const pts = [];
    for (let k = 0; k <= 24; k++) pts.push(at(t, (1 - k / 24) * Math.PI / 2, 0.012));
    for (let k = 1; k <= 24; k++) pts.push(at(t + Math.PI, (k / 24) * Math.PI / 2, 0.012));
    add(THREE, group, tube(THREE, pts, 0.02, {segments: 128, radial: 10}), sleeve);
  }

  // Stakes, guylines and pole-end grommets.
  const stakeMat = metal(THREE, p.accent, 0.4), lineMat = plastic(THREE, p.accent, 0.6);
  const addStake = ([x, , z]) => {
    add(THREE, group, new THREE.CylinderGeometry(0.006, 0.004, 0.09, 8), stakeMat, {p: [x, 0.02, z], r: [Math.atan2(z, 1) * 0.3, 0, -Math.atan2(x, 1) * 0.3]});
    add(THREE, group, new THREE.TorusGeometry(0.012, 0.003, 6, 16), stakeMat, {p: [x, 0.065, z]});
  };
  for (const t of ends) {
    const foot = at(t, Math.PI / 2, 0.02);
    add(THREE, group, new THREE.SphereGeometry(0.025, 16, 12), sleeve, {p: [foot[0], FLY_GAP, foot[2]]});
    const anchor = at(t, Math.PI * 0.3, 0.03), ground = at(t, Math.PI / 2, 0).map((v, k) => k === 1 ? 0.01 : v * 1.45);
    add(THREE, group, tube(THREE, [anchor, anchor.map((v, k) => lerp(v, ground[k], 0.5) - (k === 1 ? 0.02 : 0)), ground], 0.0035, {segments: 16, radial: 5}), lineMat);
    addStake(ground);
  }

  // Doors (D-shaped zips) and vestibules (ruled surfaces from a seam on the fly to a curved ground edge).
  const doorSides = p.doors >= 2 ? [1, -1] : [1];
  for (const side of doorSides) {
    const mid = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    if (p.vestibule) {
      const t0 = mid - Math.PI / (2 * poles), t1 = mid + Math.PI / (2 * poles), apexAlpha = p.style === "cabin" ? 0.32 * Math.PI : 0.26 * Math.PI;
      const reach = p.style === "cabin" ? 0.75 : 0.6;
      const seam = s => at(lerp(t0, t1, s), Math.PI / 2 - (Math.PI / 2 - apexAlpha) * Math.sin(Math.PI * s), 0.01);
      const A = seam(0), B = seam(1), tip = [0, FLY_GAP, side * (spec.b + reach)];
      const Q = tip.map((v, k) => 2 * v - (A[k] + B[k]) / 2);
      const edge = s => A.map((v, k) => (1 - s) ** 2 * v + 2 * s * (1 - s) * Q[k] + s * s * B[k]);
      const vest = (s, t) => { const a = seam(s), b = edge(s); return a.map((v, k) => lerp(v, b[k], t) - (k === 1 ? 0.06 * Math.sin(Math.PI * t) * Math.sin(Math.PI * s) : 0)); };
      add(THREE, group, surfaceGeometry(THREE, vest, 48, 20), fly);
      add(THREE, group, tube(THREE, Array.from({length: 21}, (_, i) => edge(i / 20)), 0.006, {segments: 48, radial: 6}), sleeve);
      if (side > 0) {
        // The front door is unzipped and rolled back to the right: a dark inner-mesh opening, widest at the ground,
        // with the rolled fly as a fat tube along its edge (as in the 2D art).
        const doorWidth = t => 0.03 + 0.3 * t, lift = 0.006;
        const outward = q => { const r = Math.hypot(q[0], q[2]) || 1; return [q[0] + q[0] / r * lift, q[1], q[2] + q[2] / r * lift]; };
        const door = (u, v) => { const t = lerp(0.1, 0.97, v); return outward(vest(0.5 + doorWidth(t) * u, t)); };
        add(THREE, group, surfaceGeometry(THREE, door, 12, 16), fabric(THREE, "#23272b", {roughness: 0.95, side: THREE.DoubleSide}));
        add(THREE, group, tube(THREE, Array.from({length: 13}, (_, i) => door(1, i / 12)), 0.028, {segments: 32, radial: 10}), sleeve);
      }
      const zipPts = Array.from({length: 11}, (_, i) => { const q = vest(0.5, i / 10); return [q[0], q[1] + 0.006, q[2] + side * 0.006]; });
      addZip(THREE, group, zipPts.slice().reverse().slice(3).reverse().concat([]).reverse().reverse(), {tape: zipTape, pull: p.accent, pullSize: 2.4, hang: [0, -0.5, side * 0.85]});
      addStake([tip[0], 0, tip[2] + side * 0.05]);
    } else {
      const spread = p.style === "cabin" ? 0.36 : 0.3, topAlpha = p.style === "cabin" ? 0.3 * Math.PI : 0.22 * Math.PI;
      const pts = Array.from({length: 33}, (_, i) => { const s = i / 32; return at(mid + spread * Math.cos(Math.PI * s), Math.PI / 2 - (Math.PI / 2 - topAlpha) * Math.sin(Math.PI * s) ** 0.8, 0.006); });
      addZip(THREE, group, pts.slice(16).concat(pts.slice(0, 16).reverse()).slice(0, 17).reverse(), {tape: zipTape, pull: p.accent, pullSize: 2.4});
      addZip(THREE, group, pts.slice(0, 17), {tape: zipTape, pull: p.accent, pullSize: 2.4});
    }
  }

  // Style extras: snow skirt (geodesic), big windows (cabin).
  if (p.style === "geodesic") {
    add(THREE, group, surfaceGeometry(THREE, (u, v) => {
      const q = at(u * TAU, Math.PI / 2, 0.004); return [q[0] * (1 + 0.07 * v), FLY_GAP + 0.07 * (1 - v), q[2] * (1 + 0.07 * v)];
    }, 128, 2, {flip: true}), fabric(THREE, shade(p.colour, -0.45), {side: THREE.DoubleSide}));
  }
  if (p.style === "cabin") {
    const glass = fabric(THREE, shade(p.colour, -0.55), {roughness: 0.9, side: THREE.DoubleSide});
    for (const mid of [0, Math.PI]) {
      for (const off of [-0.2, 0.2]) {
        add(THREE, group, surfaceGeometry(THREE, (u, v) => at(mid + off + lerp(-0.12, 0.12, u), lerp(0.36, 0.44, v) * Math.PI, 0.006), 8, 8, {flip: true}), glass);
      }
    }
  }
  return group;
}

// ───────────────────────────── sleeping bag ─────────────────────────────

/** Bag length (metres), and half-width / top-height keys along the length (u = 0 head end, 1 foot end). section is the
 * cross-section superellipse exponent: the camp quilt is boxy (flat top, steep side walls) like a folded duvet; the mummy
 * is rounder. */
const BAG_LENGTH = 2.05;
const BAG_SHAPES = {
  mummy: {width: [[0, 0.56], [0.12, 0.6], [0.28, 0.8], [0.6, 0.66], [0.9, 0.48], [1, 0.46]], top: [[0, 0.3], [0.1, 0.26], [0.2, 0.2], [0.5, 0.19], [1, 0.16]],
    capHead: 4, capFoot: 6, hood: true, from: 0.19, section: 2.4},
  quilt: {width: [[0, 1.12], [0.5, 1.0], [0.85, 0.66], [1, 0.58]], top: [[0, 0.12], [1, 0.14]], capHead: 40, capFoot: 5, hood: false, from: 0.04, section: 4},
};
/** Height of the flattened underside of a bag (metres): bags lie on the floor. */
const BAG_BASE = 0.035;

/**
 * Pure function. Point on a sleeping bag lying along X (head at −X): u along the length, φ ∈ [0, 1] around the section
 * (0.25 = top). lines are baffle stitch positions along u; lift grows the surface outward.
 *
 * @example bagPoint(BAG_SHAPES.mummy, 1, [], 0.5, 0.25, 0)[1].toFixed(2) // "0.23" (top at mid-length)
 */
function bagPoint(shape, loft, lines, u, phi, lift = 0) {
  const cap = u < 0.5 ? endCap(Math.min(0.5, u), shape.capHead) : endCap(u, shape.capFoot);
  const dip = shape.hood && u < shape.from ? 0 : valley(u, lines, 0.012);
  const W = keyed(shape.width, u) / 2 * cap * (1 - 0.04 * dip) + lift;
  const top = keyed(shape.top, u) * loft * cap * (1 - 0.22 * dip) + lift, a = phi * TAU, s = Math.sin(a);
  const e = 2 / shape.section, y = BAG_BASE * cap + (s > 0 ? top : BAG_BASE * cap + lift) * spow(s, e);
  return [-BAG_LENGTH / 2 + BAG_LENGTH * u, Math.max(0, y), W * spow(Math.cos(a), e)];
}

/**
 * Pure function. How far (u, φ) is inside the mummy hood opening: < 1 inside, 1 on the rim.
 *
 * @example hoodRho(0.085, 0.25) // 0
 */
function hoodRho(u, phi) { return Math.hypot((u - 0.085) / 0.055, (phi - 0.25) / 0.14); }

/**
 * Near-pure function (allocates three.js objects). Sleeping bag: hooded mummy or open quilt (see kinds.md).
 *
 * @returns {THREE.Group}
 * @example kinds["sleeping-bag"].build(THREE, {style: "quilt", baffles: 7}, {colour: "#5b8fb0"})
 */
function buildSleepingBag(THREE, params, ctx) {
  const p = resolve(kinds["sleeping-bag"].defaults, params, ctx);
  const shape = BAG_SHAPES[p.style];
  if (!shape) throw new Error(`sleeping-bag: unknown style "${p.style}"`);
  const group = new THREE.Group(), lines = stitchLines(Math.round(p.baffles), shape.from, 0.97);
  const point = (u, phi, lift = 0) => bagPoint(shape, p.loft, lines, u, phi, lift);
  const surface = (u, phi) => {
    const q = point(u, phi);
    if (!shape.hood) return q;
    const rho = hoodRho(u, phi), sink = smoothstep(1, 0.55, rho);
    return [q[0] + 0.03 * sink, lerp(q[1], BAG_BASE + 0.05, sink), q[2] * (1 - 0.25 * sink)];
  };
  const colourAt = (u, phi) => shape.hood && hoodRho(u, phi) < 0.97 ? shade(p.lining, -0.05) : p.colour;
  add(THREE, group, surfaceGeometry(THREE, surface, 220, 56, {colourAt}), vertexFabric(THREE, {clearcoat: 0.35, clearcoatRoughness: 0.5}));

  const cord = fabric(THREE, shade(p.colour, -0.25));
  if (shape.hood) {
    const rim = Array.from({length: 48}, (_, i) => { const a = i / 48 * TAU; return point(0.085 + 0.055 * Math.cos(a), 0.25 + 0.14 * Math.sin(a), 0.004); });
    add(THREE, group, tube(THREE, rim, 0.014, {segments: 96, radial: 10, closed: true}), fabric(THREE, p.lining));
    const toggle = point(0.14, 0.27, 0.02);
    add(THREE, group, new THREE.CapsuleGeometry(0.01, 0.018, 4, 10), plastic(THREE, "#2b2f33", 0.5), {p: toggle, r: [0, 0, Math.PI / 2]});
    // Side zip with a lining-coloured piping next to it, pull at the shoulder.
    const zipPts = Array.from({length: 25}, (_, i) => point(lerp(0.17, 0.66, i / 24), 0.06, 0.003));
    addZip(THREE, group, zipPts, {tape: "#2b2f33", pull: p.lining, radius: 0.005, pullSize: 1.8, hang: [0, -0.4, 0.9]});
    add(THREE, group, tube(THREE, Array.from({length: 25}, (_, i) => point(lerp(0.17, 0.66, i / 24), 0.08, 0.002)), 0.004, {segments: 48, radial: 6}), fabric(THREE, p.lining));
  } else {
    // Open head end: lining-coloured cap and a bound edge; snaps along the sides.
    // The body closes to a point at u = 0; the opening is the ring just inside it (QUILT_RIM), drawn on the end face.
    const QUILT_RIM = 0.002, end = Array.from({length: 64}, (_, i) => point(QUILT_RIM, i / 64, 0)).map(([, y, z]) => [-BAG_LENGTH / 2 - 0.002, y, z]);
    const shapeEnd = new THREE.Shape(end.map(([, y, z]) => new THREE.Vector2(z, y)));
    add(THREE, group, new THREE.ShapeGeometry(shapeEnd, 4), fabric(THREE, p.lining, {side: THREE.DoubleSide}), {p: [-BAG_LENGTH / 2 - 0.001, 0, 0], r: [0, -Math.PI / 2, 0]});
    add(THREE, group, tube(THREE, end, 0.012, {segments: 96, radial: 8, closed: true}), fabric(THREE, shade(p.lining, -0.1)));
    for (const side of [-1, 1]) {
      for (const u of [0.08, 0.3, 0.52]) add(THREE, group, new THREE.CylinderGeometry(0.012, 0.012, 0.006, 16), metal(THREE, "#8a9096", 0.3), {p: point(u, side > 0 ? 0.04 : 0.46, 0.002), r: [Math.PI / 2 * side, 0, 0]});
    }
  }
  return group;
}

// ───────────────────────────── jacket ─────────────────────────────

/** Torso height (metres) and its half-width keys from hem (u = 0) to neck (u = 1). Depth is TORSO_DEPTH × width. */
const TORSO_TOP = 0.72;
const TORSO_KEYS = [[0, 0.235], [0.08, 0.24], [0.45, 0.235], [0.68, 0.245], [0.82, 0.235], [0.9, 0.2], [0.96, 0.14], [1, 0.11]];
const TORSO_DEPTH = 0.62;

/**
 * Pure function. Point on the jacket torso: u from hem to neck, φ ∈ [0, 1] around (0 = front centre, +Z). puff/lines add
 * down baffles; lift grows it outward.
 *
 * @example torsoPoint(0, [], 0.5, 0, 0) // ≈ [0, 0.36, 0.146]
 */
function torsoPoint(puff, lines, u, phi, lift = 0) {
  const r = keyed(TORSO_KEYS, u) * (1 + puff * (1 - valley(u, lines, 0.016)) - puff) + lift, a = phi * TAU;
  return [r * Math.sin(a), u * TORSO_TOP, r * TORSO_DEPTH * Math.cos(a) + lift * (1 - TORSO_DEPTH) * Math.cos(a)];
}

/**
 * Near-pure function (allocates three.js objects). Jacket on an invisible mannequin: down / shell / fleece (see kinds.md).
 *
 * @returns {THREE.Group}
 * @example kinds.jacket.build(THREE, {style: "shell"}, {colour: "#b8442e"})
 */
function buildJacket(THREE, params, ctx) {
  const p = resolve(kinds.jacket.defaults, params, ctx);
  if (!["down", "shell", "fleece"].includes(p.style)) throw new Error(`jacket: unknown style "${p.style}"`);
  const group = new THREE.Group(), down = p.style === "down";
  const puff = down ? 0.07 : 0, lines = down ? stitchLines(Math.max(2, Math.round(p.baffles)), 0.02, 0.86) : [];
  const fleeceBump = p.style === "fleece" ? canvasTexture(THREE, 256, 256, (g, w, h) => {
    g.fillStyle = "#808080"; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) { g.fillStyle = ctx.rng() > 0.5 ? "#a8a8a8" : "#5c5c5c"; g.beginPath(); g.arc(ctx.rng() * w, ctx.rng() * h, 1 + ctx.rng() * 2.2, 0, TAU); g.fill(); }
  }) : null;
  if (fleeceBump) { fleeceBump.wrapS = fleeceBump.wrapT = THREE.RepeatWrapping; fleeceBump.repeat.set(6, 6); fleeceBump.colorSpace = THREE.NoColorSpace; }
  const looks = {
    down: {roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.35, sheen: 0.4},
    shell: {roughness: 0.5, clearcoat: 0.25, clearcoatRoughness: 0.5, sheen: 0.2},
    fleece: {roughness: 1, sheen: 1, sheenRoughness: 0.8, bumpMap: fleeceBump, bumpScale: 1.2},
  };
  const outer = fabric(THREE, p.colour, looks[p.style]), lining = fabric(THREE, shade(p.colour, -0.55), {side: THREE.BackSide, roughness: 0.9});
  const accent = fabric(THREE, p.accent, {roughness: 0.6}), seam = fabric(THREE, shade(p.colour, -0.12), {roughness: 0.55});
  const torso = (u, phi, lift = 0) => torsoPoint(puff, lines, u, phi, lift);

  add(THREE, group, surfaceGeometry(THREE, (u, v) => torso(u, v), 72, 72, {flip: true}), outer);
  add(THREE, group, surfaceGeometry(THREE, (u, v) => torso(u, v, -0.006), 24, 48, {flip: true}), lining);

  // Sleeves: lofted tubes hanging slightly away from the body; down sleeves are baffled too.
  const sleeveLines = down ? stitchLines(Math.round(p.baffles) + 2, 0.12, 0.95) : [];
  for (const side of [-1, 1]) {
    const path = curve(THREE, [[side * 0.15, 0.63, -0.005], [side * 0.25, 0.6, 0], [side * 0.31, 0.42, 0.012], [side * 0.34, 0.2, 0.03], [side * 0.35, 0.05, 0.045]]);
    const radius = u => (0.085 - 0.022 * u) * (1 + puff * 1.4 * (1 - valley(u, sleeveLines, 0.02)) - puff * 1.4);
    add(THREE, group, ribbon(THREE, path, radius, radius, [0, 0, 1], {segments: 64, radial: 32}), outer);
    const cuffAt = path.getPointAt(1), tan = path.getTangentAt(1);
    const cuff = add(THREE, group, new THREE.TorusGeometry(0.06, 0.011, 10, 32), p.style === "shell" ? seam : accent, {p: [cuffAt.x, cuffAt.y, cuffAt.z]});
    cuff.lookAt(cuffAt.x + tan.x, cuffAt.y + tan.y, cuffAt.z + tan.z);
    const hole = add(THREE, group, new THREE.CircleGeometry(0.058, 24), plastic(THREE, shade(p.colour, -0.7), 0.9), {p: [cuffAt.x + tan.x * 0.004, cuffAt.y + tan.y * 0.004, cuffAt.z + tan.z * 0.004]});
    hole.lookAt(cuffAt.x + tan.x, cuffAt.y + tan.y, cuffAt.z + tan.z);
  }

  // Collar (a short open tube) and hem binding.
  const collar = (u, v) => { const a = v * TAU, r = 0.112 + 0.008 * u; return [r * Math.sin(a), TORSO_TOP - 0.02 + 0.085 * u, r * 0.86 * Math.cos(a) + 0.006]; };
  add(THREE, group, surfaceGeometry(THREE, collar, 6, 48, {flip: true}), outer);
  add(THREE, group, surfaceGeometry(THREE, collar, 6, 48), lining);
  add(THREE, group, tube(THREE, Array.from({length: 48}, (_, i) => collar(1, i / 48)), 0.007, {segments: 96, radial: 8, closed: true}), p.style === "fleece" ? accent : seam);
  add(THREE, group, tube(THREE, Array.from({length: 64}, (_, i) => torso(0.008, i / 64, 0.002)), 0.008, {segments: 128, radial: 8, closed: true}), p.style === "fleece" ? accent : seam);

  // Hood (up, empty): a partial superellipsoid open at the front, with a rim (and a brim on the shell).
  if (p.hood) {
    const gap = 0.14, c = [0, TORSO_TOP + 0.13, -0.035], r = [0.125, 0.15, 0.14];
    const hood = (u, v, grow = 0) => superellipsoid(c, r.map(x => x + grow), [2.2, 2.2], lerp(gap, 1 - gap, u), v * 0.66);
    add(THREE, group, surfaceGeometry(THREE, (u, v) => hood(u, v), 48, 24, {flip: true}), outer);
    add(THREE, group, surfaceGeometry(THREE, (u, v) => hood(u, v, -0.008), 32, 16, {flip: true}), lining);
    const rim = [...Array.from({length: 16}, (_, i) => hood(0, 0.66 * (1 - i / 16) / 0.66)), ...Array.from({length: 17}, (_, i) => hood(1, i / 16))];
    add(THREE, group, tube(THREE, rim, down ? 0.016 : 0.009, {segments: 96, radial: 10}), down ? outer : seam);
    if (p.style === "shell") {
      add(THREE, group, ribbon(THREE, curve(THREE, [hood(0, 0.3, 0.004), hood(0, 0.06, 0.012), hood(1, 0.06, 0.012), hood(1, 0.3, 0.004)].map(([x, y, z], i) => [x, y, z + (i === 1 || i === 2 ? 0.03 : 0.015)])),
        0.02, 0.003, [0, 1, 0.6], {segments: 32, radial: 8}), outer);
    }
  }

  // Front zip up through the collar, with the pull at the top.
  const zipPts = [...Array.from({length: 24}, (_, i) => torso(lerp(0.995, 0.01, i / 23), 0, LIFT)).map(([x, y, z]) => [x, y, z]), ];
  zipPts.unshift(collar(0.9, 0).map((v, k) => k === 2 ? v + LIFT : v));
  addZip(THREE, group, zipPts, {tape: p.style === "fleece" ? p.accent : "#2b2f33", pull: p.accent, radius: 0.004, pullSize: 1.6});

  // Pockets: hand pockets (pockets ≥ 2), chest pocket (odd pockets, and always on fleece as a contrast patch).
  const zipAlong = (from, to, n = 10) => Array.from({length: n + 1}, (_, i) => torso(lerp(from[0], to[0], i / n), lerp(from[1], to[1], i / n), LIFT));
  if (p.pockets >= 2) for (const side of [-1, 1]) addZip(THREE, group, zipAlong([0.42, side * 0.07], [0.14, side * 0.15]), {tape: "#2b2f33", pull: p.accent, pullSize: 1.3});
  if (p.pockets % 2 === 1 || p.style === "fleece") {
    if (p.style === "fleece") {
      add(THREE, group, surfaceGeometry(THREE, (u, v) => torso(lerp(0.6, 0.8, u), lerp(-0.12, -0.04, v), 0.004), 8, 8, {flip: true}), accent);
    }
    addZip(THREE, group, zipAlong([0.8, -0.115], [0.62, -0.115], 6), {tape: "#2b2f33", pull: p.accent, pullSize: 1.3});
  }

  // Style seams: shell taped seams and pit zips; logo mark on the chest.
  if (p.style === "shell") {
    for (const side of [-1, 1]) {
      add(THREE, group, tube(THREE, zipAlong([0.93, side * 0.09], [0.7, side * 0.24], 12), 0.0035, {segments: 24, radial: 6}), seam);
      add(THREE, group, tube(THREE, zipAlong([0.0, side * 0.25], [0.7, side * 0.25], 12), 0.0035, {segments: 24, radial: 6}), seam);
      addZip(THREE, group, zipAlong([0.84, side * 0.23], [0.66, side * 0.235], 6), {tape: "#2b2f33", pull: p.accent});
    }
  }
  const markAt = torso(0.74, 0.085, 0.002);
  const mark = add(THREE, group, markGeometry(THREE, 0.032), accent, {p: markAt});
  mark.lookAt(markAt[0] * 2, markAt[1], markAt[2] * 2 + 0.3);
  return group;
}

// ───────────────────────────── boots ─────────────────────────────

/** Boot length heel → toe (metres) and half-width keys along it (t = 0 heel, 1 toe). */
const BOOT_LENGTH = 0.29;
const FOOT_WIDTH = [[0, 0.036], [0.15, 0.041], [0.42, 0.037], [0.68, 0.049], [0.85, 0.046], [1, 0.04]];
/** Per style: collar height above the sole top, upper height scale, outsole and midsole thickness, lug depth (metres). */
const BOOT_STYLES = {
  mid: {collar: 0.14, upper: 1, outsole: 0.014, midsole: 0.012, lug: 0.006, shaftLen: 0.4, lean: 0.006},
  alpine: {collar: 0.2, upper: 1.08, outsole: 0.016, midsole: 0.012, lug: 0.007, shaftLen: 0.42, lean: 0.0},
  trail: {collar: 0.065, upper: 0.86, outsole: 0.008, midsole: 0.024, lug: 0.004, shaftLen: 0.36, lean: 0.012},
};
/** Toe spring: how far the toe of the sole rises off the floor (metres). */
const TOE_SPRING = 0.022;

/**
 * Pure function. Half-width of the boot footprint at t (heel → toe), rounded shut at both ends.
 *
 * @example footHalfWidth(0.5).toFixed(3) // "0.040"
 */
function footHalfWidth(t) {
  const heel = t < 0.1 ? Math.sqrt(1 - ((0.1 - t) / 0.1) ** 2) : 1, toe = t > 0.82 ? Math.sqrt(Math.max(0, 1 - ((t - 0.82) / 0.18) ** 2)) : 1;
  return keyed(FOOT_WIDTH, t) * heel * (0.35 + 0.65 * toe);
}

/**
 * Pure function. Footprint x at t, and the toe-spring lift of the sole there.
 *
 * @example footX(0) // -0.145
 * @example toeSpring(1).toFixed(3) // "0.022"
 */
function footX(t) { return -BOOT_LENGTH / 2 + BOOT_LENGTH * t; }
/** Pure function. Toe-spring lift at t. @example toeSpring(0) // 0 */
function toeSpring(t) { return TOE_SPRING * smoothstep(0.62, 1.04, t) ** 1.6; }

/**
 * Near-pure function (allocates three.js objects). Single boot, toe towards +X: mid / alpine / trail (see kinds.md).
 *
 * @returns {THREE.Group}
 * @example kinds.boots.build(THREE, {style: "alpine", hooks: 4}, {colour: "#b8442e"})
 */
function buildBoots(THREE, params, ctx) {
  const p = resolve(kinds.boots.defaults, params, ctx);
  const st = BOOT_STYLES[p.style];
  if (!st) throw new Error(`boots: unknown style "${p.style}"`);
  const group = new THREE.Group(), soleTop = st.lug + st.outsole + st.midsole;
  const leather = new THREE.MeshPhysicalMaterial({color: p.colour, roughness: p.style === "trail" ? 0.8 : 0.5, sheen: 0.3, sheenColor: new THREE.Color(shade(p.colour, 0.3)),
    clearcoat: p.style === "alpine" ? 0.4 : 0.15, clearcoatRoughness: 0.4});
  const darkLeather = fabric(THREE, shade(p.colour, -0.3), {roughness: 0.55});
  const meshPanel = fabric(THREE, mix(p.colour, "#d9d3c4", p.style === "trail" ? 0.15 : 0.35), {roughness: 0.95});
  const rubber = plastic(THREE, p.sole, 0.75), midsoleMat = plastic(THREE, p.style === "trail" ? "#eceae4" : shade(p.sole, 0.18), 0.6);
  const laceMat = plastic(THREE, p.accent, 0.65), hookMat = metal(THREE, "#5d6369", 0.3);

  // Sole: outline extruded in two layers (outsole, midsole), toe-sprung, with lugs round the edge.
  const outline = (grow) => {
    const pts = [];
    for (let i = 0; i <= 40; i++) { const t = i / 40; pts.push([footX(t), footHalfWidth(t) + grow]); }
    for (let i = 40; i >= 0; i--) { const t = i / 40; pts.push([footX(t), -footHalfWidth(t) - grow]); }
    return new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, z)));
  };
  const slab = (grow, y0, thick, mat) => {
    const g = new THREE.ExtrudeGeometry(outline(grow), {depth: thick, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.003, bevelSegments: 2, curveSegments: 4});
    g.rotateX(Math.PI / 2); g.translate(0, y0 + thick, 0);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setY(i, pos.getY(i) + toeSpring((pos.getX(i) + BOOT_LENGTH / 2) / BOOT_LENGTH));
    g.computeVertexNormals();
    return add(THREE, group, g, mat);
  };
  slab(0.006, st.lug, st.outsole, rubber);
  slab(0.004, st.lug + st.outsole, st.midsole, midsoleMat);
  const lug = roundedBox(THREE, 0.012, st.lug + 0.004, 0.012, 0.002);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 14; i++) {
      const t = 0.03 + 0.94 * i / 13, z = side * (footHalfWidth(t) + 0.002);
      add(THREE, group, lug, rubber, {p: [footX(t), (st.lug + 0.004) / 2 + toeSpring(t), z], r: [0, Math.atan2(side * (footHalfWidth(t + 0.01) - footHalfWidth(t)), 0.0029), 0]});
    }
  }
  if (p.style === "alpine") {
    // Welts: ledges at toe and heel for crampon bails.
    for (const [t, dir] of [[0.985, 1], [0.015, -1]]) add(THREE, group, new THREE.CylinderGeometry(0.03, 0.03, 0.006, 24, 1, false, dir > 0 ? 0 : Math.PI, Math.PI),
      rubber, {p: [footX(t) - dir * 0.022, soleTop + 0.002 + toeSpring(t), 0], r: [0, 0, 0]});
  }

  // Upper over the foot: lofted arch from the shaft forward to the toe.
  const upperH = [[0.3, 0.1], [0.45, 0.088], [0.6, 0.066], [0.75, 0.052], [0.9, 0.044], [1, 0.038]];
  const upper = (t, phi, lift = 0) => {
    const hw = footHalfWidth(t) + 0.002 + lift, H = keyed(upperH, t) * st.upper * (t > 0.82 ? Math.sqrt(Math.max(0, 1 - ((t - 0.82) / 0.18) ** 2)) * 0.7 + 0.3 : 1) + lift;
    const a = phi * Math.PI;
    return [footX(t), soleTop + toeSpring(t) + H * Math.sin(a) ** (2 / 2.6), hw * spow(Math.cos(a), 2 / 2.6)];
  };
  add(THREE, group, surfaceGeometry(THREE, (u, v) => upper(lerp(0.26, 1, u), v), 60, 32), leather);
  // Toe cap / rand overlay, and a mesh side panel (mid, trail).
  add(THREE, group, surfaceGeometry(THREE, (u, v) => upper(lerp(0.8, 1, u), v, 0.0025), 16, 32), p.style === "alpine" ? rubber : darkLeather);
  if (p.style !== "alpine") {
    for (const [v0, v1] of [[0.06, 0.32], [0.68, 0.94]]) add(THREE, group, surfaceGeometry(THREE, (u, v) => upper(lerp(0.46, 0.74, u), lerp(v0, v1, v), 0.0015), 12, 10, {flip: true}), meshPanel);
  } else {
    add(THREE, group, ribbon(THREE, curve(THREE, Array.from({length: 21}, (_, i) => { const t = lerp(0.35, 1, i / 20) ; return [footX(t), soleTop + toeSpring(t) + 0.01, footHalfWidth(t) + 0.005]; })
      .concat(Array.from({length: 20}, (_, i) => { const t = lerp(1, 0.35, (i + 1) / 20); return [footX(t), soleTop + toeSpring(t) + 0.01, -footHalfWidth(t) - 0.005]; }))),
    0.011, 0.003, [0, 1, 0], {segments: 120, radial: 8}), rubber);
  }

  // Shaft: elliptical tube rising from the heel to the collar, open at the top, padded collar ring.
  const heelRx = BOOT_LENGTH * st.shaftLen / 2, heelCx = -BOOT_LENGTH / 2 + heelRx;
  const shaftRing = (u) => ({y: soleTop + st.collar * u, cx: heelCx + st.lean * u * 4, rx: lerp(heelRx, heelRx * 0.82, smoothstep(0, 0.6, u)), rz: lerp(0.042, 0.039, u)});
  const shaft = (u, v, lift = 0) => { const r = shaftRing(u), a = v * TAU; return [r.cx + (r.rx + lift) * spow(Math.cos(a), 2 / 2.3), r.y, (r.rz + lift) * spow(Math.sin(a), 2 / 2.3)]; };
  add(THREE, group, surfaceGeometry(THREE, (u, v) => shaft(u, v), 24, 48), leather);
  add(THREE, group, surfaceGeometry(THREE, (u, v) => shaft(u, v, -0.004), 12, 32, {flip: false}), plastic(THREE, shade(p.colour, -0.6), 0.9, {side: THREE.BackSide}));
  add(THREE, group, tube(THREE, Array.from({length: 48}, (_, i) => shaft(1, i / 48, 0.003)), p.style === "trail" ? 0.008 : 0.011, {segments: 96, radial: 10, closed: true}),
    p.style === "alpine" ? fabric(THREE, p.accent) : darkLeather);
  add(THREE, group, surfaceGeometry(THREE, (u, v) => shaft(lerp(0, 0.45, u), lerp(0.35, 0.65, v), 0.002), 8, 16), darkLeather);
  const footbed = shaftRing(0.75);
  add(THREE, group, new THREE.CircleGeometry(1, 32), plastic(THREE, shade(p.colour, -0.7), 0.9), {p: [footbed.cx, footbed.y, 0], r: [-Math.PI / 2, 0, 0], s: [footbed.rx * 0.95, footbed.rz * 0.95, 1]});
  // Heel pull loop.
  const heelTop = shaft(1, 0.5, 0.004);
  add(THREE, group, tube(THREE, [[heelTop[0] + 0.006, heelTop[1] - 0.02, -0.008], [heelTop[0] - 0.012, heelTop[1] + 0.022, -0.006], [heelTop[0] - 0.012, heelTop[1] + 0.022, 0.006], [heelTop[0] + 0.006, heelTop[1] - 0.02, 0.008]], 0.004, {segments: 24, radial: 6}), laceMat);

  // Lacing: a spine from the instep up the shaft front; tongue under it, eyelets / speed hooks either side, criss-cross laces.
  const front = shaftRing(1), spineTop = [front.cx + front.rx * 0.88, front.y + 0.012, 0];
  const spineMid = [shaftRing(0.45).cx + shaftRing(0.45).rx * 0.98, shaftRing(0.45).y + 0.004, 0];
  const instep = upper(0.56, 0.5, 0.004), toeward = upper(0.68, 0.5, 0.003);
  const spine = curve(THREE, [toeward, instep, spineMid, spineTop]);
  add(THREE, group, ribbon(THREE, curve(THREE, [upper(0.7, 0.5, -0.004), instep, spineMid, [spineTop[0] - 0.006, spineTop[1] + 0.02, 0]]), u => 0.026 * (1 - 0.25 * u), 0.005, [0, 0, 1], {segments: 32, radial: 12, capEnds: true}), meshPanel);
  const holes = p.style === "trail" ? 6 : 6, hooks = Math.min(Math.round(p.hooks), holes - 1);
  const eyes = [];
  for (let i = 0; i < holes; i++) {
    const s = 0.04 + 0.9 * i / (holes - 1), c = spine.getPointAt(s), t = spine.getTangentAt(s), spread = lerp(0.02, 0.028, s);
    for (const side of [-1, 1]) {
      const pos = [c.x + t.y * 0.002, c.y - t.x * 0.002, side * spread];
      eyes.push(pos);
      const isHook = i >= holes - hooks;
      const ring = add(THREE, group, isHook ? new THREE.TorusGeometry(0.006, 0.0018, 6, 12, Math.PI * 1.3) : new THREE.TorusGeometry(0.0045, 0.0015, 6, 12), hookMat, {p: [pos[0], pos[1], side * (spread + 0.004)]});
      ring.lookAt(pos[0] + t.y, pos[1] - t.x, side * (spread + 0.004));
      if (isHook) ring.rotateZ(side > 0 ? -1 : 2);
    }
  }
  for (let i = 0; i + 1 < holes; i++) {
    for (const [a, b] of [[eyes[2 * i], eyes[2 * i + 3]], [eyes[2 * i + 1], eyes[2 * i + 2]]]) {
      const midPt = a.map((v, k) => (v + b[k]) / 2), c = spine.getPointAt(0.04 + 0.9 * (i + 0.5) / (holes - 1)), lift = 0.007;
      add(THREE, group, tube(THREE, [a, [midPt[0] + (midPt[0] - c.x) * 0 + 0.002, midPt[1] + lift, midPt[2]], b], 0.0022, {segments: 12, radial: 6}), laceMat);
    }
  }
  const knot = spine.getPointAt(0.98);
  for (const side of [-1, 1]) {
    add(THREE, group, new THREE.TorusGeometry(0.014, 0.0022, 6, 20), laceMat, {p: [knot.x + 0.006, knot.y + 0.008, side * 0.016], r: [0.3, side * 0.5, 0.4]});
    add(THREE, group, tube(THREE, [[knot.x + 0.003, knot.y + 0.004, side * 0.004], [knot.x + 0.016, knot.y - 0.02, side * 0.03], [knot.x + 0.02, knot.y - 0.055, side * 0.04]], 0.0022, {segments: 16, radial: 6}), laceMat);
  }
  return group;
}

// ───────────────────────────── bottle ─────────────────────────────

/**
 * Pure function. [radius, y] lathe profile of an insulated bottle body (shape "bottle") or tumbler, height H (metres).
 * Goes from the base centre round the bottom corner, up the wall, over the shoulder to the open rim.
 *
 * @example bottleProfile("bottle", 0.25).at(-1) // [0.0265, 0.225] (neck rim)
 */
function bottleProfile(shape, H) {
  if (shape === "tumbler") {
    const R0 = 0.034, R1 = 0.046;
    return [[0, 0.003], [R0 - 0.01, 0.0025], ...arc(R0 - 0.006, 0.006, 0.006, -Math.PI / 2, 0, 6), [lerp(R0, R1, 0.5), H * 0.5], [R1, H - 0.004], [R1 - 0.0015, H]];
  }
  const R = 0.037, neck = 0.0265;
  return [[0, 0.004], [R - 0.012, 0.0025], ...arc(R - 0.007, 0.007, 0.007, -Math.PI / 2, 0, 6), [R, H * 0.7],
    ...Array.from({length: 9}, (_, i) => { const t = (i + 1) / 9; return [lerp(R, neck, smoothstep(0, 1, t)), H * 0.7 + (H * 0.9 - H * 0.7) * t]; })];
}

/**
 * Near-pure function (allocates three.js objects). Insulated bottle with loop cap, or tumbler with slide lid (see kinds.md).
 *
 * @returns {THREE.Group}
 * @example kinds.bottle.build(THREE, {shape: "tumbler", finish: "gloss"}, {colour: "#e0703a"})
 */
function buildBottle(THREE, params, ctx) {
  const p = resolve(kinds.bottle.defaults, params, ctx);
  if (!["bottle", "tumbler"].includes(p.shape)) throw new Error(`bottle: unknown shape "${p.shape}"`);
  if (!["matte", "gloss"].includes(p.finish)) throw new Error(`bottle: unknown finish "${p.finish}"`);
  const group = new THREE.Group(), tumbler = p.shape === "tumbler", H = (tumbler ? 0.165 : 0.25) * p.height;
  const coat = p.finish === "gloss" ? {roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08, metalness: 0.1}
    : {roughness: 0.78, clearcoat: 0, sheen: 0.25, sheenRoughness: 0.8, sheenColor: new THREE.Color(shade(p.colour, 0.2))};
  const body = new THREE.MeshPhysicalMaterial({color: p.colour, ...coat}), steel = metal(THREE), cap = plastic(THREE, p.cap, 0.55);
  const profile = bottleProfile(p.shape, H);
  add(THREE, group, lathe(THREE, profile, 72), body);

  // Logo decal: the mark and the brand, printed in ink that reads on the body colour.
  const ink = inkOn(p.colour), labelMap = canvasTexture(THREE, 256, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h); g.fillStyle = ink; g.strokeStyle = ink;
    g.beginPath(); g.moveTo(68, 128); g.lineTo(108, 66); g.lineTo(130, 98); g.lineTo(150, 78); g.lineTo(188, 128); g.closePath(); g.fill();
    g.font = "bold 26px sans-serif"; g.textAlign = "center"; g.fillText("CAIRN & CREST", w / 2, 172);
    g.font = "17px sans-serif"; g.fillText(tumbler ? "THERMAL · 20 OZ" : "VACUUM · 750 ML", w / 2, 202);
  });
  if (labelMap) {
    const R = profile[Math.floor(profile.length / 2)][0] + 0.0006, y = tumbler ? H * 0.45 : H * 0.42, arcLen = 1.1, height = R * arcLen;
    add(THREE, group, new THREE.CylinderGeometry(R, R, height, 24, 1, true, -arcLen / 2, arcLen), new THREE.MeshStandardMaterial({map: labelMap, transparent: true, roughness: coat.roughness, depthWrite: false}), {p: [0, y, 0]});
  }

  if (tumbler) {
    const rim = profile.at(-2)[0];
    add(THREE, group, lathe(THREE, [[rim - 0.003, H - 0.006], [rim + 0.0005, H - 0.006], [rim + 0.0005, H + 0.004], [rim - 0.003, H + 0.004]], 72), steel);
    add(THREE, group, lathe(THREE, [[0, H + 0.013], [rim - 0.012, H + 0.013], ...arc(rim - 0.007, H + 0.008, 0.005, Math.PI / 2, 0, 5), [rim + 0.002, H + 0.002], [rim - 0.002, H - 0.004]], 72), cap);
    add(THREE, group, roundedBox(THREE, 0.026, 0.005, 0.014, 0.002), plastic(THREE, shade(p.cap, -0.4), 0.4), {p: [0, H + 0.0145, rim - 0.022]});
    add(THREE, group, roundedBox(THREE, 0.02, 0.006, 0.012, 0.003), plastic(THREE, shade(p.cap, 0.15), 0.5), {p: [0, H + 0.016, rim - 0.04]});
    return group;
  }
  const neck = profile.at(-1)[0], top = profile.at(-1)[1];
  add(THREE, group, lathe(THREE, [[neck - 0.002, top - 0.001], [neck + 0.0008, top - 0.001], [neck + 0.0008, top + 0.006], [neck - 0.002, top + 0.006]], 64), steel);
  const capR = neck + 0.003, capH = 0.036, c0 = top + 0.006;
  const capProfile = [[capR - 0.002, c0], [capR, c0 + 0.002], [capR, c0 + capH * 0.42], [capR - 0.0012, c0 + capH * 0.48], [capR, c0 + capH * 0.54], [capR, c0 + capH - 0.006],
    ...arc(capR - 0.006, c0 + capH - 0.006, 0.006, 0, Math.PI / 2, 6), [0, c0 + capH]];
  add(THREE, group, lathe(THREE, capProfile, 64), cap);
  // Carry loop: a flattened ring standing on the cap, with two posts.
  add(THREE, group, new THREE.TorusGeometry(0.019, 0.0048, 12, 40, Math.PI), cap, {p: [0, c0 + capH - 0.002, 0], s: [1, 1.05, 1.25]});
  for (const side of [-1, 1]) add(THREE, group, new THREE.CylinderGeometry(0.006, 0.007, 0.006, 16), cap, {p: [side * 0.019, c0 + capH, 0]});
  return group;
}

// ───────────────────────────── stove ─────────────────────────────

/** Gas canister sizes: radius and height (metres) and the net weight printed on the band. */
const CANISTERS = {small: {R: 0.045, H: 0.064, label: "100 g"}, large: {R: 0.055, H: 0.094, label: "230 g"}};

/**
 * Pure function. [radius, y] lathe profile of a screw-valve gas canister: rolled bottom rim, straight wall, domed top
 * rising to the valve collar.
 *
 * @example canisterProfile(CANISTERS.small).at(-1) // [0, 0.0805]
 */
function canisterProfile({R, H}) {
  const dome = H * 0.22;
  return [[0, 0.012], [R * 0.7, 0.008], [R - 0.004, 0.002], ...arc(R - 0.003, 0.003, 0.003, -Math.PI / 2, Math.PI / 2, 6), [R - 0.001, 0.007], [R, 0.01],
    [R, H - 0.006], [R + 0.0015, H - 0.004], [R, H - 0.002],
    ...Array.from({length: 10}, (_, i) => { const t = (i + 1) / 10; return [lerp(R, 0.014, t), H + dome * Math.sin(t * Math.PI / 2)]; }),
    [0.014, H + dome + 0.0025], [0, H + dome + 0.0025]];
}

/**
 * Near-pure function (allocates three.js objects). Canister stove: gas canister, brushed-steel burner, folding pot
 * supports and a flame-adjust wire handle (see kinds.md).
 *
 * @returns {THREE.Group}
 * @example kinds.stove.build(THREE, {canister: "large", arms: 4}, {colour: null})
 */
function buildStove(THREE, params, ctx) {
  const p = resolve(kinds.stove.defaults, params, ctx);
  const can = CANISTERS[p.canister];
  if (!can) throw new Error(`stove: unknown canister "${p.canister}"`);
  const group = new THREE.Group(), steel = metal(THREE), darkSteel = metal(THREE, "#6d7378", 0.45), brass = metal(THREE, "#b99a5b", 0.4);
  const paint = new THREE.MeshPhysicalMaterial({color: p.colour, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.2});
  const profile = canisterProfile(can);
  add(THREE, group, lathe(THREE, profile, 72), paint);

  // Printed band around the canister wall.
  const ink = inkOn(p.colour), bandMap = canvasTexture(THREE, 1024, 128, (g, w, h) => {
    g.fillStyle = shade(p.colour, -0.55); g.fillRect(0, 0, w, h);
    g.fillStyle = p.colour; g.fillRect(0, 10, w, 4); g.fillRect(0, h - 14, w, 4);
    g.fillStyle = inkOn(shade(p.colour, -0.55)); g.font = "bold 46px sans-serif"; g.textAlign = "center";
    for (const x of [w * 0.25, w * 0.75]) { g.fillText(`ALPINE MIX · ${can.label}`, x, 82); }
  });
  const bandH = can.H * 0.36, bandY = can.H * 0.48;
  add(THREE, group, new THREE.CylinderGeometry(can.R + 0.0006, can.R + 0.0006, bandH, 72, 1, true),
    bandMap ? new THREE.MeshPhysicalMaterial({map: bandMap, roughness: 0.4, clearcoat: 0.5}) : plastic(THREE, shade(p.colour, -0.55), 0.4), {p: [0, bandY, 0], r: [0, -Math.PI / 2, 0]});
  if (!bandMap) void ink;

  // Burner: threaded collar, valve block, stem, flared cup, grill head.
  const y0 = profile.at(-1)[1];
  add(THREE, group, new THREE.CylinderGeometry(0.0145, 0.0155, 0.012, 32), steel, {p: [0, y0 + 0.006, 0]});
  add(THREE, group, roundedBox(THREE, 0.03, 0.016, 0.022, 0.004), steel, {p: [0.003, y0 + 0.02, 0]});
  add(THREE, group, new THREE.CylinderGeometry(0.006, 0.006, 0.028, 16), steel, {p: [0, y0 + 0.042, 0]});
  const cupBase = y0 + 0.054, cupH = 0.016, headR = 0.025;
  add(THREE, group, lathe(THREE, [[0.006, cupBase - 0.002], [0.012, cupBase + 0.002], [headR - 0.004, cupBase + cupH * 0.8], [headR, cupBase + cupH], [headR - 0.002, cupBase + cupH + 0.002], [0, cupBase + cupH + 0.002]], 48), steel);
  add(THREE, group, new THREE.CylinderGeometry(headR - 0.004, headR - 0.004, 0.003, 48), brass, {p: [0, cupBase + cupH + 0.003, 0]});
  for (const r of [0.007, 0.012, 0.017]) add(THREE, group, new THREE.TorusGeometry(r, 0.0012, 6, 48), darkSteel, {p: [0, cupBase + cupH + 0.0048, 0], r: [Math.PI / 2, 0, 0]});
  add(THREE, group, new THREE.CylinderGeometry(0.0045, 0.0045, 0.004, 24), darkSteel, {p: [0, cupBase + cupH + 0.006, 0]});

  // Pot supports: thin serrated arms hinged under the head, folded out evenly.
  const arm = new THREE.Shape(), teeth = 5, reach = 0.045, rise = 0.024;
  arm.moveTo(0, 0); arm.lineTo(reach, rise - 0.006);
  for (let i = 0; i < teeth; i++) { const x = reach - i * reach * 0.75 / teeth; arm.lineTo(x, rise); arm.lineTo(x - reach * 0.75 / teeth / 2, rise - 0.003); }
  arm.lineTo(reach * 0.2, rise - 0.004); arm.lineTo(0, 0.006); arm.lineTo(0, 0);
  const armGeo = new THREE.ExtrudeGeometry(arm, {depth: 0.0025, bevelEnabled: false});
  armGeo.translate(0, 0, -0.00125);
  const arms = Math.round(p.arms);
  for (let i = 0; i < arms; i++) {
    const a = i / arms * TAU + Math.PI / 6;
    add(THREE, group, armGeo, steel, {p: [0.018 * Math.cos(a), cupBase - 0.004, -0.018 * Math.sin(a)], r: [0, a, 0]});
  }

  // Flame-adjust: a folding wire loop out of the valve block, with an accent rubber grip.
  const handle = [[0.018, y0 + 0.02, 0.006], [0.045, y0 + 0.016, 0.012], [0.07, y0 + 0.012, 0.012], [0.074, y0 + 0.012, 0], [0.07, y0 + 0.012, -0.012], [0.045, y0 + 0.016, -0.012], [0.018, y0 + 0.02, -0.006]];
  add(THREE, group, tube(THREE, handle, 0.0016, {segments: 48, radial: 6}), steel);
  add(THREE, group, new THREE.CapsuleGeometry(0.0045, 0.018, 4, 12), plastic(THREE, p.accent, 0.6), {p: [0.071, y0 + 0.012, 0], r: [Math.PI / 2, 0, 0]});
  return group;
}

// ───────────────────────────── headlamp ─────────────────────────────

/** Head-strap ring half-sizes (metres): side to side (x) and front to back (z), and the strap's half-height. */
const STRAP_RX = 0.082, STRAP_RZ = 0.1, STRAP_HALF_H = 0.0125;

/**
 * Near-pure function (allocates three.js objects). Headlamp: rounded housing with lens and LED, printed lumens, tilt
 * bracket, elastic head strap (striped or plain) (see kinds.md).
 *
 * @returns {THREE.Group}
 * @example kinds.headlamp.build(THREE, {lumens: 600, strapPattern: "plain"}, {colour: "#e0703a"})
 */
function buildHeadlamp(THREE, params, ctx) {
  const p = resolve(kinds.headlamp.defaults, params, ctx);
  if (!["stripe", "plain"].includes(p.strapPattern)) throw new Error(`headlamp: unknown strapPattern "${p.strapPattern}"`);
  const group = new THREE.Group(), housing = new THREE.MeshPhysicalMaterial({color: p.colour, roughness: 0.42, clearcoat: 0.4, clearcoatRoughness: 0.3});
  const dark = plastic(THREE, "#22262a", 0.5), hr = [0.034, 0.022, 0.014], cy = hr[1] + 0.001;
  // The housing is taller than the band, so it rests on the floor and lifts the front of the strap; the band sags back
  // down to the floor behind it (a = 0 is the front).
  const strapY = a => lerp(STRAP_HALF_H + 0.001, cy, ((1 + Math.cos(a)) / 2) ** 2);

  // Strap: elastic band around an elliptical head; the stripe is a canvas zig-zag (or a thin reflective ring without a DOM).
  const ring = curve(THREE, Array.from({length: 32}, (_, i) => { const a = i / 32 * TAU; return [STRAP_RX * Math.sin(a), strapY(a), -STRAP_RZ + STRAP_RZ * Math.cos(a)]; }), true);
  const stripeMap = p.strapPattern === "stripe" ? canvasTexture(THREE, 256, 128, (g, w, h) => {
    g.fillStyle = p.strap; g.fillRect(0, 0, w, h);
    g.strokeStyle = mix(p.strap, "#f1efe8", 0.85); g.lineWidth = 7; g.lineJoin = "round";
    for (const yc of [h * 0.25, h * 0.75]) { g.beginPath(); for (let x = 0; x <= w; x += 32) g.lineTo(x, yc + (x / 32 % 2 ? 1 : -1) * h * 0.11); g.stroke(); }
  }) : null;
  if (stripeMap) { stripeMap.wrapS = THREE.RepeatWrapping; stripeMap.repeat.set(26, 1); }
  const strapGeo = ribbon(THREE, ring, STRAP_HALF_H, 0.0018, [0, 1, 0], {segments: 160, radial: 12});
  add(THREE, group, strapGeo, fabric(THREE, stripeMap ? "#ffffff" : p.strap, {map: stripeMap, roughness: 0.85}));
  if (p.strapPattern === "stripe" && !stripeMap) add(THREE, group, ribbon(THREE, ring, 0.003, 0.0022, [0, 1, 0], {segments: 160, radial: 6}), plastic(THREE, "#d8dcd9", 0.3));
  add(THREE, group, roundedBox(THREE, 0.03, STRAP_HALF_H * 2 + 0.006, 0.006, 0.002), dark, {p: [STRAP_RX * 0.71, strapY(Math.PI * 0.75), -STRAP_RZ - STRAP_RZ * 0.71], r: [0, Math.PI * 0.75, 0]});

  // Tilt bracket and housing.
  add(THREE, group, roundedBox(THREE, 0.05, 0.03, 0.008, 0.004), dark, {p: [0, cy, 0.004]});
  for (const side of [-1, 1]) add(THREE, group, new THREE.CylinderGeometry(0.006, 0.006, 0.006, 16), dark, {p: [side * 0.028, cy, 0.012], r: [0, 0, Math.PI / 2]});
  const hc = [0, cy, 0.024];
  add(THREE, group, blob(THREE, hc, hr, [3.4, 3.2], 56, 28), housing);
  const faceZ = hc[2] + hr[2];

  // Lens: bezel, reflector, LED, glass.
  const lx = -0.01;
  // The housing is solid, so the reflector is a shallow dish standing on its face (lathe y becomes +Z after the turn),
  // seen from inside (double-sided), with the LED in it and the glass over its rim.
  const dishDepth = 0.003;
  add(THREE, group, new THREE.TorusGeometry(0.0125, 0.0026, 10, 40), dark, {p: [lx, cy, faceZ + dishDepth * 0.6]});
  const reflector = metal(THREE, "#e6e8ea", 0.12);
  reflector.side = THREE.DoubleSide;
  add(THREE, group, lathe(THREE, [[0.002, 0], [0.006, dishDepth * 0.35], [0.0115, dishDepth]], 40), reflector, {p: [lx, cy, faceZ - 0.0005], r: [Math.PI / 2, 0, 0]});
  add(THREE, group, new THREE.SphereGeometry(0.0028, 16, 12), new THREE.MeshStandardMaterial({color: "#fff7e0", emissive: "#fff2c8", emissiveIntensity: 3}), {p: [lx, cy, faceZ + 0.0008]});
  add(THREE, group, new THREE.CylinderGeometry(0.0118, 0.0118, 0.002, 40), new THREE.MeshPhysicalMaterial({color: "#ffffff", roughness: 0.04, transmission: 0.92, thickness: 0.002, ior: 1.5}),
    {p: [lx, cy, faceZ + dishDepth + 0.0006], r: [Math.PI / 2, 0, 0]});
  add(THREE, group, new THREE.CylinderGeometry(0.0032, 0.0032, 0.002, 20), new THREE.MeshStandardMaterial({color: "#5a1a14", emissive: "#d2321f", emissiveIntensity: 0.6, roughness: 0.3}),
    {p: [0.016, cy + 0.009, faceZ - 0.002], r: [Math.PI / 2, 0, 0]});

  // Button on top and the lumens print.
  add(THREE, group, new THREE.CapsuleGeometry(0.0045, 0.012, 4, 12), dark, {p: [0.008, hc[1] + hr[1] - 0.001, hc[2]], r: [0, 0, Math.PI / 2]});
  const ink = inkOn(p.colour), lumenMap = canvasTexture(THREE, 256, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h); g.fillStyle = ink; g.textAlign = "center"; g.font = "bold 64px sans-serif"; g.fillText(String(p.lumens), w / 2, 70);
    g.font = "bold 30px sans-serif"; g.fillText("LUMENS", w / 2, 112);
  });
  if (lumenMap) add(THREE, group, new THREE.PlaneGeometry(0.022, 0.011), new THREE.MeshStandardMaterial({map: lumenMap, transparent: true, roughness: 0.5, depthWrite: false}),
    {p: [0.017, cy - 0.003, faceZ + 0.0004]});
  return group;
}

// ───────────────────────────── registry ─────────────────────────────

/**
 * Albedo scale for dielectric (non-metal) materials. The shop's viewer lights products brightly (key 2.2, hemisphere 0.6,
 * room environment, ACES tone mapping), which lifts a swatch-coloured surface to a pale pastel; scaling the albedo brings
 * the lit side back to about the swatch colour and keeps its saturation.
 */
const STUDIO_ALBEDO = 0.55;

/**
 * Command (mutates the materials of object). Scales every dielectric material's colour (and sheen colour) by STUDIO_ALBEDO,
 * once per material. Metals (they reflect the environment, the colour is a tint), glass (transmission) and emissive
 * lights are left alone.
 *
 *  toneForStudio(group) // the same group, its fabric and plastic colours darkened to 55 %
 */
function toneForStudio(object) {
  const seen = new Set();
  object.traverse(node => {
    if (!node.isMesh) return;
    for (const material of [node.material].flat()) {
      if (seen.has(material) || material.metalness >= 1 || material.transmission > 0 || (material.emissiveIntensity > 0 && material.emissive?.getHex())) continue;
      seen.add(material);
      material.color?.multiplyScalar(STUDIO_ALBEDO);
      material.sheenColor?.multiplyScalar(STUDIO_ALBEDO);
    }
  });
  return object;
}

/**
 * Pure function. Wraps a builder so its result is toned for the studio viewer (see toneForStudio).
 *
 *  studio(buildBottle)(THREE, {}, {colour: null}) // a bottle group with studio-toned materials
 */
function studio(build) {
  return (THREE, params, ctx) => toneForStudio(build(THREE, params, ctx));
}


/** Kind registry: label (admin menu), defaults (every param the builder reads; kinds.md) and build(THREE, params, ctx). */
export const kinds = {
  backpack: {label: "Backpack", build: studio(buildBackpack),
    defaults: {colour: "#2f6f6a", accent: "#e0703a", trim: "#2b2f33", style: "trek", height: 1.0, pockets: 2, lid: true, frontPanel: "zip"}},
  tent: {label: "Tent", build: studio(buildTent),
    defaults: {colour: "#e0703a", accent: "#d9d3c4", floor: "#3a3f44", style: "dome", doors: 2, vestibule: true, poles: 2}},
  "sleeping-bag": {label: "Sleeping bag", build: studio(buildSleepingBag),
    defaults: {colour: "#2f6f6a", lining: "#e0703a", style: "mummy", baffles: 9, loft: 1.0}},
  jacket: {label: "Jacket", build: studio(buildJacket),
    defaults: {colour: "#2f6f6a", accent: "#e0703a", style: "down", hood: true, baffles: 7, pockets: 2}},
  boots: {label: "Boots", build: studio(buildBoots),
    defaults: {colour: "#7a5a3c", accent: "#e0703a", sole: "#2b2f33", style: "mid", hooks: 3}},
  bottle: {label: "Bottle", build: studio(buildBottle),
    defaults: {colour: "#2f6f6a", cap: "#2b2f33", shape: "bottle", finish: "matte", height: 1.0}},
  stove: {label: "Stove", build: studio(buildStove),
    defaults: {colour: "#d9a441", accent: "#e0703a", canister: "small", arms: 3}},
  headlamp: {label: "Headlamp", build: studio(buildHeadlamp),
    defaults: {colour: "#2f6f6a", strap: "#2b2f33", strapPattern: "stripe", lumens: 400}},
};
