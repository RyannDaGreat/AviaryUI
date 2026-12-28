/**
 * Ember Hollow Roasters: procedural three.js product models, one entry per kind (see the shared spec in
 * agents/.scratchpad/store/ember/spec.md). THREE is passed in by the viewer; nothing here imports three.
 * Units are centimetres (the viewer centres and scales). Y is up, the front faces +Z, the floor is y = 0.
 * Labels, LED readouts and wood/paper grain are drawn on offscreen canvases (THREE.CanvasTexture).
 */

const TAU = Math.PI * 2;

/** Shared store palette (spec "Look") plus a few material colours. */
const PALETTE = {
  espresso: "#2b1d16", roast: "#5a3a28", caramel: "#a8703f", terracotta: "#b4532f", cream: "#efe6d6",
  linen: "#e7ddcf", sage: "#8a9a7b", walnut: "#6b4a33", rubber: "#1f1d1b", steel: "#c9c6c0", coffee: "#1e110a",
  crema: "#b5804c", paper: "#f6f1e7", tin: "#b9b4ab", charcoal: "#262321",
};

/** Physical look of each metal finish (kettle body, press frame, grinder). */
const FINISHES = {
  matte: {metalness: 0.25, roughness: 0.55, clearcoat: 0.15},     // powder coat over metal
  brushed: {metalness: 1, roughness: 0.3, anisotropy: 0.6},
  polished: {metalness: 1, roughness: 0.12},
};

/** Swatch label words that mean a bare metal finish, and the finish they get. */
const METAL_WORDS = [[/copper|polished|chrome/i, "polished"], [/steel|brass|gunmetal|silver|aluminium/i, "brushed"]];

// ───────────────────────────── colour maths (pure) ─────────────────────────────

/**
 * Pure function. Parse "#rrggbb" into [r, g, b] (0..255).
 *
 * Examples:
 *     rgbOf("#ff8000")  // [255, 128, 0]
 */
function rgbOf(hex) {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) throw new Error(`Not a #rrggbb colour: "${hex}"`);
  return [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
}

/**
 * Pure function. [r, g, b] (0..255) to "#rrggbb"; channels are rounded and clamped to the byte range.
 *
 * Examples:
 *     hexOf([255, 128, 0])  // "#ff8000"
 */
function hexOf(rgb) {
  return "#" + rgb.map(v => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("");
}

/**
 * Pure function. Mix two hex colours; t = 0 gives a, t = 1 gives b.
 *
 * Examples:
 *     mix("#000000", "#ffffff", 0.5)  // "#808080"
 */
function mix(a, b, t) {
  const [x, y] = [rgbOf(a), rgbOf(b)];
  return hexOf(x.map((v, i) => v + (y[i] - v) * t));
}

/**
 * Pure function. Lighten (amount > 0) or darken (amount < 0) a hex colour.
 *
 * Examples:
 *     shade("#808080", 0.5)  // "#c0c0c0"
 *     shade("#808080", -0.5)  // "#404040"
 */
function shade(hex, amount) {
  return amount >= 0 ? mix(hex, "#ffffff", amount) : mix(hex, "#000000", -amount);
}

/**
 * Pure function. Perceived lightness 0..1 (Rec. 709 weights on the sRGB bytes).
 *
 * Examples:
 *     luminance("#ffffff")  // 1
 *     luminance("#2b2623") < 0.2  // true
 */
function luminance(hex) {
  const [r, g, b] = rgbOf(hex);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

/**
 * Pure function. A readable ink for text on a background: espresso on light colours, cream on dark ones.
 *
 * Examples:
 *     inkOn("#e9b44c")  // "#2b1d16"
 *     inkOn("#5f7a63")  // "#efe6d6"
 */
function inkOn(background) {
  const LIGHT_BACKGROUND = 0.55;
  return luminance(background) > LIGHT_BACKGROUND ? PALETTE.espresso : PALETTE.cream;
}

/**
 * Pure function. A CSS rgba() string from a hex colour and an alpha.
 *
 * Examples:
 *     rgba("#ff8000", 0.5)  // "rgba(255,128,0,0.5)"
 */
function rgba(hex, alpha) {
  return `rgba(${rgbOf(hex).join(",")},${alpha})`;
}

// ───────────────────────────── params and product text (pure) ─────────────────────────────

/**
 * Pure function. The model's main colour: the chosen Colour swatch, else the params colour, else the kind default.
 *
 * Examples:
 *     bodyColour({colour: "#b87348"}, {colour: "#2a2826"}, "#000000")  // "#b87348"
 *     bodyColour({colour: null}, {}, "#2a2826")  // "#2a2826"
 */
function bodyColour(ctx, params, fallback) {
  return ctx.colour ?? params.colour ?? fallback;
}

/**
 * Pure function. The label of the product's Colour swatch matching ctx.colour ("" when the product has no such swatch).
 *
 * Examples:
 *     swatchLabel({colour: "#b87348", product: {options: [{name: "Colour", values: [{label: "Copper", swatch: "#B87348"}]}]}})  // "Copper"
 *     swatchLabel({colour: null, product: {options: []}})  // ""
 */
function swatchLabel(ctx) {
  const option = (ctx.product?.options ?? []).find(o => o.name === "Colour");
  const value = option?.values.find(v => v.swatch?.toLowerCase() === ctx.colour?.toLowerCase());
  return value?.label ?? "";
}

/**
 * Pure function. The metal finish to use: a bare-metal swatch name ("Copper", "Brushed Steel") wins over the param.
 *
 * Examples:
 *     finishFor("Copper", "matte")  // "polished"
 *     finishFor("Brushed Steel", "matte")  // "brushed"
 *     finishFor("Matte Black", "matte")  // "matte"
 */
function finishFor(label, finish) {
  return METAL_WORDS.find(([pattern]) => pattern.test(label))?.[1] ?? finish;
}

/**
 * Pure function. Filled roast dots (1 light, 2 medium, 3 dark) from a Roast attribute; 0 when there is none.
 *
 * Examples:
 *     roastDots("Light")  // 1
 *     roastDots("Medium-Dark")  // 3
 *     roastDots(undefined)  // 0
 */
function roastDots(roast) {
  const text = roast ?? "";
  return /dark/i.test(text) ? 3 : /medium/i.test(text) ? 2 : /light/i.test(text) ? 1 : 0;
}

/**
 * Pure function. Paper finish of a bag colour: "foil" (matte black), "coated" (white) or "kraft".
 *
 * Examples:
 *     paperStyle("#2b2623")  // "foil"
 *     paperStyle("#efe9df")  // "coated"
 *     paperStyle("#b48e62")  // "kraft"
 */
function paperStyle(hex) {
  const [DARK, LIGHT] = [0.2, 0.75];
  const light = luminance(hex);
  return light < DARK ? "foil" : light > LIGHT ? "coated" : "kraft";
}

/**
 * Pure function. Points of a circular arc as [x, y] pairs (for lathe profiles and shapes).
 *
 * Examples:
 *     arc(0, 0, 1, 0, Math.PI / 2, 2).map(([x, y]) => [Math.round(x), Math.round(y)])  // [[1, 0], [1, 1], [0, 1]]
 */
function arc(cx, cy, r, from, to, steps) {
  return Array.from({length: steps + 1}, (_, i) => {
    const a = from + (to - from) * i / steps;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  });
}

/**
 * Pure function. Split words into at most two lines with the most even lengths.
 *
 * Examples:
 *     twoLines("Night Shift Espresso")  // ["Night Shift", "Espresso"]
 *     twoLines("Gayo")  // ["Gayo"]
 */
function twoLines(text) {
  const words = text.split(/\s+/);
  if (words.length < 2) return [text];
  const splits = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(" "), words.slice(i + 1).join(" ")]);
  return splits.reduce((best, s) => Math.max(...s.map(t => t.length)) < Math.max(...best.map(t => t.length)) ? s : best);
}

// ───────────────────────────── three.js helpers ─────────────────────────────

/**
 * Near-pure function (allocates a new three.js object). A shadow-casting, shadow-receiving mesh placed in its parent.
 *
 * Examples:
 *     part(THREE, new THREE.BoxGeometry(), material, [0, 1, 0]).position.y  // 1
 */
function part(THREE, geometry, material, position = [0, 0, 0], rotation = [0, 0, 0]) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...position);
  mesh.rotation.set(...rotation);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Near-pure function (allocates a new three.js object). A group holding the given children.
 *
 * Examples:
 *     group(THREE, [a, b]).children.length  // 2
 */
function group(THREE, children, position = [0, 0, 0], rotation = [0, 0, 0]) {
  const g = new THREE.Group();
  children.forEach(child => g.add(child));
  g.position.set(...position);
  g.rotation.set(...rotation);
  return g;
}

/**
 * Near-pure function (allocates geometry). A lathe from [radius, y] profile points, swept around Y.
 * u runs around (u = 0 at +Z), v follows the profile point index.
 *
 * Examples:
 *     lathe(THREE, [[1, 0], [1, 2]], 8).type  // "LatheGeometry"
 */
function lathe(THREE, profile, segments = 72) {
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments);
}

/**
 * Near-pure function (allocates geometry). A tube along a CatmullRom curve through `points` whose radius goes
 * linearly from r0 to r1.
 *
 * Examples:
 *     taperedTube(THREE, [[0, 0, 0], [0, 5, 0], [3, 8, 0]], 0.9, 0.4).type  // "TubeGeometry"
 */
function taperedTube(THREE, points, r0, r1, segments = 64, radial = 16) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
  const geometry = new THREE.TubeGeometry(curve, segments, 1, radial, false);
  const position = geometry.attributes.position;
  const centre = new THREE.Vector3();
  const vertex = new THREE.Vector3();
  for (let i = 0; i <= segments; i++) {
    curve.getPointAt(i / segments, centre);
    const radius = r0 + (r1 - r0) * i / segments;
    for (let j = 0; j <= radial; j++) {
      const k = i * (radial + 1) + j;
      vertex.fromBufferAttribute(position, k).sub(centre).multiplyScalar(radius).add(centre);
      position.setXYZ(k, vertex.x, vertex.y, vertex.z);
    }
  }
  return geometry;
}

/**
 * Near-pure function (allocates geometry). A flat ribbon band through `points`, `width` wide along `axis`
 * ([x, y, z]), optionally a closed loop. Use a DoubleSide material.
 *
 * Examples:
 *     band(THREE, [[0, 0, 0], [5, 0, 0]], [0, 0, 1], 2).attributes.position.count  // 130 (65 pairs)
 */
function band(THREE, points, axis, width, closed = false, segments = 64) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), closed);
  const half = new THREE.Vector3(...axis).normalize().multiplyScalar(width / 2);
  const positions = [];
  const uvs = [];
  const index = [];
  for (let i = 0; i <= segments; i++) {
    const p = curve.getPointAt(i / segments);
    positions.push(...p.clone().sub(half).toArray(), ...p.clone().add(half).toArray());
    uvs.push(i / segments, 0, i / segments, 1);
    if (i < segments) index.push(2 * i, 2 * i + 2, 2 * i + 1, 2 * i + 1, 2 * i + 2, 2 * i + 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Near-pure function (allocates geometry). A parametric surface: `surface(u, v)` -> [x, y, z] sampled on an
 * (nu+1) x (nv+1) grid of u, v in [0, 1]; uv = (u, v). Wound so +u x +v faces out (u counter-clockwise from above,
 * v upwards gives outward normals).
 *
 * Examples:
 *     grid(THREE, 4, 2, (u, v) => [u, v, 0]).index.count  // 48 (16 triangles)
 */
function grid(THREE, nu, nv, surface) {
  const positions = [];
  const uvs = [];
  const index = [];
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) {
      positions.push(...surface(i / nu, j / nv));
      uvs.push(i / nu, j / nv);
    }
  }
  const row = nu + 1;
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const [a, b, c, d] = [j * row + i, j * row + i + 1, (j + 1) * row + i, (j + 1) * row + i + 1];
      index.push(a, c, b, b, c, d);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Near-pure function (allocates a THREE.Shape). A rounded rectangle centred on (cx, cy).
 *
 * Examples:
 *     roundedRect(THREE, 4, 2, 0.5).getPoints().length > 8  // true
 */
function roundedRect(THREE, width, height, radius, cx = 0, cy = 0) {
  const [x0, x1, y0, y1] = [cx - width / 2, cx + width / 2, cy - height / 2, cy + height / 2];
  const shape = new THREE.Shape();
  shape.moveTo(x0 + radius, y0);
  shape.lineTo(x1 - radius, y0);
  shape.absarc(x1 - radius, y0 + radius, radius, -Math.PI / 2, 0, false);
  shape.lineTo(x1, y1 - radius);
  shape.absarc(x1 - radius, y1 - radius, radius, 0, Math.PI / 2, false);
  shape.lineTo(x0 + radius, y1);
  shape.absarc(x0 + radius, y1 - radius, radius, Math.PI / 2, Math.PI, false);
  shape.lineTo(x0, y0 + radius);
  shape.absarc(x0 + radius, y0 + radius, radius, Math.PI, Math.PI * 1.5, false);
  return shape;
}

/**
 * Near-pure function (allocates geometry). A box with rounded vertical corners and bevelled edges: footprint
 * width (x) by depth (z), standing from y = 0 to y = height.
 *
 * Examples:
 *     roundedBox(THREE, 15, 15, 2.4, 2.6, 0.5).type  // "ExtrudeGeometry" spanning y 0..2.4
 */
function roundedBox(THREE, width, depth, height, radius, bevel = 0.15) {
  const MIN_RADIUS = 0.01;  // absarc needs a positive radius
  const shape = roundedRect(THREE, width - 2 * bevel, depth - 2 * bevel, Math.max(radius - bevel, MIN_RADIUS));
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: height - 2 * bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: 12,
  });
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, bevel, 0);
  return geometry;
}

/**
 * Near-pure function (allocates geometry). A cylinder whose side has `count` rounded vertical ribs (knurled grips,
 * fluted bands).
 *
 * Examples:
 *     ribbedCylinder(THREE, 2.8, 4, 40, 0.08).type  // "CylinderGeometry"
 */
function ribbedCylinder(THREE, radius, height, count, depth) {
  const SEGMENTS_PER_RIB = 4;
  const geometry = new THREE.CylinderGeometry(radius, radius, height, count * SEGMENTS_PER_RIB, 1, false);
  const position = geometry.attributes.position;
  for (let k = 0; k < position.count; k++) {
    const [x, y, z] = [position.getX(k), position.getY(k), position.getZ(k)];
    const r = Math.hypot(x, z);
    if (r < radius * 0.99) continue;  // cap centre vertices stay put
    const a = Math.atan2(x, z);
    const scale = (radius + depth * 0.5 * (1 + Math.cos(count * a))) / r;
    position.setXYZ(k, x * scale, y, z * scale);
  }
  geometry.computeVertexNormals();
  return geometry;
}

// ───────────────────────────── canvas textures ─────────────────────────────

/**
 * Near-pure function (creates a detached <canvas> through the browser's document). A canvas and its 2D context.
 *
 * Examples:
 *     makeCanvas(256, 128).canvas.width  // 256
 */
function makeCanvas(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return {canvas, g: canvas.getContext("2d")};
}

/**
 * Near-pure function (allocates a texture). A repeating CanvasTexture; `colour` true marks it sRGB (for .map /
 * .emissiveMap), false leaves it linear (roughness, bump, clearcoat data).
 *
 * Examples:
 *     canvasTexture(THREE, canvas, true, [2, 1]).repeat.x  // 2
 */
function canvasTexture(THREE, canvas, colour = true, repeat = [1, 1]) {
  const ANISOTROPY = 8;
  const texture = new THREE.CanvasTexture(canvas);
  if (colour) texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(...repeat);
  texture.anisotropy = ANISOTROPY;
  return texture;
}

/**
 * Near-pure function (advances rng; creates a canvas). A square paper swatch in `base`: kraft shows fibres and
 * mottling, coated paper a faint tooth, matte foil a fine speckle.
 *
 * Examples:
 *     paperCanvas("#b48e62", "kraft", rng).width  // 512
 */
function paperCanvas(base, style, rng) {
  const SIZE = 512;
  const {canvas, g} = makeCanvas(SIZE, SIZE);
  g.fillStyle = base;
  g.fillRect(0, 0, SIZE, SIZE);
  const mottles = {kraft: 90, coated: 20, foil: 30}[style];
  for (let i = 0; i < mottles; i++) {
    g.fillStyle = rgba(shade(base, rng() < 0.5 ? -0.08 : 0.06), 0.18);
    g.beginPath();
    g.ellipse(rng() * SIZE, rng() * SIZE, 10 + rng() * 40, 6 + rng() * 25, rng() * TAU, 0, TAU);
    g.fill();
  }
  const fibres = {kraft: 2600, coated: 500, foil: 1500}[style];
  const reach = {kraft: 14, coated: 5, foil: 1.5}[style];
  for (let i = 0; i < fibres; i++) {
    const [x, y, a, len] = [rng() * SIZE, rng() * SIZE, rng() * TAU, reach * (0.3 + rng())];
    g.strokeStyle = rgba(shade(base, rng() < 0.55 ? -0.22 : 0.25), style === "kraft" ? 0.35 : 0.2);
    g.lineWidth = 0.6 + rng() * 0.9;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + Math.cos(a + 0.6) * len / 2, y + Math.sin(a + 0.6) * len / 2, x + Math.cos(a) * len, y + Math.sin(a) * len);
    g.stroke();
  }
  return canvas;
}

/**
 * Near-pure function (advances rng; creates a canvas). Wood with long grain lines running down the canvas (v).
 *
 * Examples:
 *     woodCanvas("#6b4a33", rng).height  // 512
 */
function woodCanvas(base, rng) {
  const [WIDTH, HEIGHT, LINES] = [256, 512, 46];
  const {canvas, g} = makeCanvas(WIDTH, HEIGHT);
  g.fillStyle = base;
  g.fillRect(0, 0, WIDTH, HEIGHT);
  for (let i = 0; i < LINES; i++) {
    const [x0, amp, freq, phase] = [rng() * WIDTH, 2 + rng() * 6, 0.004 + rng() * 0.01, rng() * TAU];
    g.strokeStyle = rgba(shade(base, rng() < 0.6 ? -0.3 : 0.18), 0.25 + rng() * 0.35);
    g.lineWidth = 0.8 + rng() * 2.5;
    g.beginPath();
    for (let y = 0; y <= HEIGHT; y += 8) g.lineTo(x0 + Math.sin(y * freq + phase) * amp, y);
    g.stroke();
  }
  return canvas;
}

// ───────────────────────────── materials ─────────────────────────────

/**
 * Near-pure function (allocates a material). A non-metal standard material.
 *
 * Examples:
 *     matte(THREE, "#ff0000", 0.6).roughness  // 0.6
 */
function matte(THREE, colour, roughness = 0.8, extra = {}) {
  return new THREE.MeshStandardMaterial({color: colour, roughness, metalness: 0, ...extra});
}

/**
 * Near-pure function (allocates a material). Metal in one of FINISHES (matte powder coat, brushed, polished).
 *
 * Examples:
 *     metal(THREE, "#b87348", "polished").metalness  // 1
 */
function metal(THREE, colour, finish, extra = {}) {
  if (!FINISHES[finish]) throw new Error(`Unknown finish "${finish}" (use ${Object.keys(FINISHES).join(", ")})`);
  return new THREE.MeshPhysicalMaterial({color: colour, ...FINISHES[finish], ...extra});
}

/**
 * Near-pure function (allocates a material). Clear or tinted glass (transmission).
 *
 * Examples:
 *     glass(THREE).transmission  // 1
 */
function glass(THREE, tint = "#ffffff", extra = {}) {
  return new THREE.MeshPhysicalMaterial({color: tint, transmission: 1, roughness: 0.04, thickness: 0.4, ior: 1.5, metalness: 0, ...extra});
}

/**
 * Near-pure function (advances rng; allocates a material). Oiled wood with drawn grain.
 *
 * Examples:
 *     wood(THREE, "#6b4a33", rng).map.isTexture  // true
 */
function wood(THREE, colour, rng, repeat = [1, 1]) {
  return new THREE.MeshPhysicalMaterial({color: "#ffffff", map: canvasTexture(THREE, woodCanvas(colour, rng), true, repeat), roughness: 0.55, clearcoat: 0.25, clearcoatRoughness: 0.5});
}

/**
 * Near-pure function (allocates a mesh). Glass parts do not cast shadows: three.js shadow maps ignore transmission,
 * so a glass shadow would be as solid as a wall's.
 *
 * Examples:
 *     glassPart(THREE, geometry, glass(THREE)).castShadow  // false
 */
function glassPart(THREE, geometry, material, position = [0, 0, 0], rotation = [0, 0, 0]) {
  const mesh = part(THREE, geometry, material, position, rotation);
  mesh.castShadow = false;
  return mesh;
}

// ───────────────────────────── coffee bag ─────────────────────────────

/** Proportions of a 340 g stand-up pouch (cm). Fractions are of the half-width / body height. */
const BAG = {
  width: 12, height: 19, gusset: 7,
  flatDepth: 0.16,            // half-thickness where the panels meet at the sealed top
  fullness: 0.62,             // cross-section exponent: 1 is a pointed lens, lower is fuller and squarer
  seal: 2.0, seamWidth: 0.5,
  label: {halfWidth: 0.8, bottom: 0.1, top: 0.77},
  valveAt: 0.855, valveRadius: 0.72, zipAt: 0.94,
  roll: 0.62, rollFlap: 2.2,  // rolled-down top: roll radius, folded flap height
  tieWidth: 0.55, tieOverhang: 0.6, tieFold: 1.1,   // tin tie: strip width, length past each seam, folded-back end
};

/**
 * Pure function. Half-depth (front to centre) of the pouch at height fraction v: full gusset at the floor, flat
 * where the panels meet at the seal.
 *
 * Examples:
 *     bagHalfDepth(0)  // 3.5
 *     bagHalfDepth(1)  // 0.16
 */
function bagHalfDepth(v) {
  const BULGE = 1.15;  // >1 keeps the belly full a little higher before it flattens
  return BAG.flatDepth + (BAG.gusset / 2 - BAG.flatDepth) * Math.pow(Math.cos(v * Math.PI / 2), BULGE);
}

/**
 * Pure function. Front-panel z at x (cm from the centre) and height fraction v; 0 at the side seams.
 *
 * Examples:
 *     bagFrontZ(0, 0)  // 3.5
 *     bagFrontZ(6, 0.5)  // 0
 */
function bagFrontZ(x, v) {
  const t = Math.max(0, 1 - (x / (BAG.width / 2)) ** 2);  // rounding can push |x| a hair past the seam
  return bagHalfDepth(v) * t ** (BAG.fullness / 2);
}

/**
 * Pure function. Point on the pouch wall: u goes around from the right seam (u = 0) over the front (u = 0.25),
 * v from the floor up; `squash` (0..1) shrinks the section towards the centre (for the floor cap).
 *
 * Examples:
 *     bagPoint(0.25, 0).map(Math.round)  // [0, 0, 4]
 */
function bagPoint(u, v, squash = 1) {
  const [c, s] = [Math.cos(u * TAU), Math.sin(u * TAU)];
  const x = BAG.width / 2 * c;
  const z = bagHalfDepth(v) * Math.sign(s) * Math.abs(s) ** BAG.fullness;
  return [x * squash, v * BAG.height, z * squash];
}

/**
 * Near-pure function (advances rng; creates a canvas). The printed label: brand line, the pattern in `accent`,
 * the product name, origin · process, tasting notes and roast dots.
 *
 * Examples:
 *     bagLabelCanvas({label: "#a8432f", accent: "#f1e4cc", pattern: "mountains"}, product, rng).width  // 640
 */
function bagLabelCanvas(params, product, rng) {
  const [W, H] = [640, 860];
  const {canvas, g} = makeCanvas(W, H);
  const ink = inkOn(params.label);
  const attrs = product?.attrs ?? {};
  const name = product?.name ?? "Ember Hollow";
  g.drawImage(paperCanvas(params.label, "coated", rng), 0, 0, W, H);

  const art = {x: 0, y: 92, w: W, h: 300};
  g.save();
  g.beginPath();
  g.rect(art.x, art.y, art.w, art.h);
  g.clip();
  const drawPattern = PATTERNS[params.pattern];
  if (!drawPattern) throw new Error(`Unknown bag pattern "${params.pattern}" (use ${Object.keys(PATTERNS).join(", ")})`);
  drawPattern(g, art, params.accent, params.label, rng);
  g.restore();

  g.fillStyle = ink;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.letterSpacing = "6px";
  g.font = "bold 25px sans-serif";
  g.fillText("EMBER HOLLOW ROASTERS", W / 2, 54);

  const lines = fitName(g, name, W * 0.86);
  g.letterSpacing = "0px";
  g.font = `bold ${lines.size}px serif`;
  const LINE = 1.0;   // name line height, in font sizes
  const nameTop = art.y + art.h + (lines.text.length === 1 ? 40 : 16);
  lines.text.forEach((line, i) => g.fillText(line, W / 2, nameTop + lines.size * (0.55 + i * LINE)));

  const ruleY = nameTop + lines.size * lines.text.length * LINE + 14;
  g.fillRect(W * 0.3, ruleY, W * 0.4, 3);
  g.letterSpacing = "5px";
  g.font = "bold 27px sans-serif";
  const origin = [attrs.Origin, attrs.Process].filter(Boolean).join(" · ").toUpperCase();
  g.fillText(origin, W / 2, ruleY + 42, W * 0.9);
  g.letterSpacing = "1px";
  g.font = "italic 30px serif";
  g.fillText(attrs.Notes ?? "", W / 2, ruleY + 90, W * 0.9);

  const filled = roastDots(attrs.Roast);
  const [DOT_R, DOT_GAP, dotY] = [13, 40, 750];
  g.letterSpacing = "5px";
  g.font = "bold 22px sans-serif";
  g.textAlign = "right";
  g.fillText("ROAST", W / 2 - 34, dotY + 1);
  for (let i = 0; i < 3; i++) {
    g.beginPath();
    g.arc(W / 2 + 4 + i * DOT_GAP, dotY, DOT_R, 0, TAU);
    g.lineWidth = 3;
    g.strokeStyle = ink;
    if (i < filled) g.fill();
    else g.stroke();
  }
  g.strokeStyle = rgba(ink, 0.55);
  g.lineWidth = 2;
  g.strokeRect(16, 16, W - 32, H - 32);
  return canvas;
}

/**
 * Near-pure function (measures text with a canvas context). The largest bold serif size at which `name` fits
 * `maxWidth` on one line, or else on two balanced lines.
 *
 * Examples:
 *     fitName(g, "Night Shift Espresso", 550).text  // ["Night Shift", "Espresso"]
 *     fitName(g, "Gayo Ember", 550).text  // ["Gayo Ember"]
 */
function fitName(g, name, maxWidth) {
  const [ONE_LINE_MIN, START, STEP, SMALLEST] = [70, 96, 2, 8];  // SMALLEST only ends the loop
  const fits = (lines, size) => {
    g.font = `bold ${size}px serif`;
    return lines.every(line => g.measureText(line).width <= maxWidth);
  };
  for (let size = START; size >= ONE_LINE_MIN; size -= STEP) if (fits([name], size)) return {text: [name], size};
  const lines = twoLines(name);
  for (let size = START; size > SMALLEST; size -= STEP) if (fits(lines, size)) return {text: lines, size};
  return {text: lines, size: SMALLEST};
}

/** Label patterns, each `(g, rect, accent, label, rng)` drawing inside the clipped rect. */
const PATTERNS = {
  /** Near-pure function (draws on g). Rows of wavy lines. */
  waves(g, r, accent) {
    g.strokeStyle = accent;
    g.lineWidth = 7;
    for (let row = 0; row < 9; row++) {
      g.beginPath();
      for (let x = -10; x <= r.w + 10; x += 8) g.lineTo(r.x + x, r.y + 24 + row * 34 + Math.sin(x / 34 + row * 0.9) * 10);
      g.stroke();
    }
  },
  /** Near-pure function (draws on g). A halftone of dots shrinking downwards. */
  dots(g, r, accent) {
    g.fillStyle = accent;
    const STEP = 30;
    for (let row = 0; row * STEP < r.h + STEP; row++) {
      for (let col = -1; col * STEP < r.w + STEP; col++) {
        const radius = 2 + 11 * (1 - row * STEP / r.h);   // halftone fading downwards
        g.beginPath();
        g.arc(r.x + col * STEP + (row % 2) * STEP / 2, r.y + 12 + row * STEP, Math.max(radius, 1.5), 0, TAU);
        g.fill();
      }
    }
  },
  /** Near-pure function (draws on g). Three ranges of peaks fading into the distance under a sun. */
  mountains(g, r, accent, label) {
    g.fillStyle = mix(accent, label, 0.25);
    g.beginPath();
    g.arc(r.x + r.w * 0.7, r.y + r.h * 0.34, 46, 0, TAU);
    g.fill();
    [[0.62, 0.55, [0.08, 0.3, 0.5, 0.72, 0.95]], [0.35, 0.72, [0.0, 0.2, 0.45, 0.6, 0.85, 1.05]], [0, 0.86, [-0.05, 0.25, 0.55, 0.8, 1.1]]]
      .forEach(([fade, base, peaks]) => {
        g.fillStyle = mix(accent, label, fade);
        g.beginPath();
        g.moveTo(r.x, r.y + r.h);
        peaks.forEach((p, i) => {
          g.lineTo(r.x + (p - 0.12) * r.w, r.y + base * r.h);
          g.lineTo(r.x + p * r.w, r.y + (base - 0.28 - (i % 2) * 0.12) * r.h);
        });
        g.lineTo(r.x + r.w, r.y + base * r.h);
        g.lineTo(r.x + r.w, r.y + r.h);
        g.fill();
      });
  },
  /** Near-pure function (draws on g, advances rng). Three coffee sprigs with paired leaves and red cherries. */
  botanical(g, r, accent, label, rng) {
    g.strokeStyle = accent;
    g.fillStyle = accent;
    g.lineWidth = 5;
    /** Near-pure function (draws on g, advances rng). One curved stem rising from (x0, y0) with leaves and cherries. */
    const sprig = (x0, y0, length, lean, flip) => {
      g.beginPath();
      g.moveTo(x0, y0);
      g.quadraticCurveTo(x0 + lean, y0 - length / 2, x0 + lean * 0.4, y0 - length);
      g.stroke();
      for (let i = 1; i <= 5; i++) {
        const t = i / 6;
        const [x, y] = [x0 + lean * 1.2 * t * (1 - t) * 2 + lean * 0.4 * t * t, y0 - length * t];
        [-1, 1].forEach(side => {
          g.save();
          g.translate(x, y);
          g.rotate(side * (0.9 + flip * 0.1) - 0.2);
          g.beginPath();
          g.ellipse(0, -17, 9, 20, 0, 0, TAU);
          g.fill();
          g.restore();
        });
      }
      g.fillStyle = mix(accent, PALETTE.terracotta, 0.6);   // coffee cherries
      for (let i = 0; i < 3; i++) {
        g.beginPath();
        g.arc(x0 + 10 + i * 13 + rng() * 4, y0 - length * 0.3 + (i % 2) * 12, 8, 0, TAU);
        g.fill();
      }
      g.fillStyle = accent;
    };
    sprig(r.x + r.w * 0.2, r.y + r.h + 10, r.h * 0.95, 40, 0);
    sprig(r.x + r.w * 0.52, r.y + r.h + 10, r.h * 1.05, -30, 1);
    sprig(r.x + r.w * 0.82, r.y + r.h + 10, r.h * 0.9, 34, 0);
  },
  /** Near-pure function (draws on g). Rays and a half sun rising from the bottom edge. */
  sunburst(g, r, accent, label) {
    const [cx, cy, RAYS] = [r.x + r.w / 2, r.y + r.h, 28];
    g.fillStyle = accent;
    for (let i = 0; i < RAYS; i += 2) {
      const [a0, a1] = [Math.PI + i * Math.PI / RAYS, Math.PI + (i + 1) * Math.PI / RAYS];
      g.beginPath();
      g.moveTo(cx, cy);
      g.lineTo(cx + Math.cos(a0) * r.w, cy + Math.sin(a0) * r.w);
      g.lineTo(cx + Math.cos(a1) * r.w, cy + Math.sin(a1) * r.w);
      g.fill();
    }
    g.fillStyle = label;
    g.beginPath();
    g.arc(cx, cy, 104, 0, TAU);
    g.fill();
    g.fillStyle = accent;
    g.beginPath();
    g.arc(cx, cy, 82, 0, TAU);
    g.fill();
  },
  /** Near-pure function (draws on g). Bold diagonal stripes. */
  stripes(g, r, accent) {
    g.fillStyle = accent;
    const [STEP, WIDTH] = [52, 24];
    for (let x = -r.h; x < r.w; x += STEP) {
      g.beginPath();
      g.moveTo(r.x + x, r.y + r.h);
      g.lineTo(r.x + x + r.h, r.y);
      g.lineTo(r.x + x + r.h + WIDTH, r.y);
      g.lineTo(r.x + x + WIDTH, r.y + r.h);
      g.fill();
    }
  },
};

/**
 * Near-pure function (advances rng; allocates a material). The bag film: kraft paper (fibres, bumpy), matte black
 * foil (soft sheen) or white coated paper, chosen from the colour.
 *
 * Examples:
 *     bagMaterial(THREE, "#b48e62", rng).roughness  // 0.92
 */
function bagMaterial(THREE, colour, rng) {
  const style = paperStyle(colour);
  const texture = canvasTexture(THREE, paperCanvas(colour, style, rng), true, [2, 2]);
  const bump = canvasTexture(THREE, texture.image, false, [2, 2]);
  const look = {
    kraft: {roughness: 0.92, bumpScale: 1.2, color: "#c9bcac"},  // tint multiplier: the viewer's ACES tone mapping washes bare kraft out to beige
    foil: {roughness: 0.5, bumpScale: 0.3, sheen: 0.4, sheenColor: "#6d625a", sheenRoughness: 0.6, metalness: 0.15},
    coated: {roughness: 0.45, bumpScale: 0.2, clearcoat: 0.25, clearcoatRoughness: 0.4},
  }[style];
  return new THREE.MeshPhysicalMaterial({color: "#ffffff", map: texture, bumpMap: bump, side: THREE.DoubleSide, ...look});
}

/**
 * Near-pure function (advances ctx.rng; creates canvases). A stand-up coffee pouch with gusset, printed label,
 * one-way valve and either a heat seal with zip or a rolled top held by a tin tie.
 *
 * Examples:
 *     buildCoffeeBag(THREE, {pattern: "dots", tie: true}, {colour: null, rng, product}).type  // "Group"
 */
function buildCoffeeBag(THREE, params, ctx) {
  const p = {colour: "#b48e62", label: "#a8432f", accent: "#f1e4cc", pattern: "waves", tie: true, ...params};
  const colour = bodyColour(ctx, p, "#b48e62");
  const film = bagMaterial(THREE, colour, ctx.rng);
  const [H, halfW] = [BAG.height, BAG.width / 2];
  const parts = [
    part(THREE, grid(THREE, 96, 48, bagPoint), film),
    part(THREE, grid(THREE, 96, 6, (u, v) => bagPoint(1 - u, 0, 1 - v)), film),
  ];

  const L = BAG.label;
  const labelMaterial = new THREE.MeshPhysicalMaterial({
    map: canvasTexture(THREE, bagLabelCanvas(p, ctx.product, ctx.rng)), roughness: 0.55, clearcoat: 0.15,
    polygonOffset: true, polygonOffsetFactor: -2, side: THREE.DoubleSide,   // the patch winds towards -Z
  });
  const LABEL_LIFT = 0.03;
  parts.push(part(THREE, grid(THREE, 32, 24, (s, t) => {
    const x = (2 * s - 1) * L.halfWidth * halfW;
    const v = L.bottom + (L.top - L.bottom) * t;
    return [x, v * H, bagFrontZ(x, v) + LABEL_LIFT];
  }), labelMaterial));

  const seamHeight = p.tie ? H : H + BAG.seal;
  for (const side of [-1, 1]) {
    parts.push(part(THREE, new THREE.BoxGeometry(BAG.seamWidth, seamHeight, 0.1), film, [side * (halfW + BAG.seamWidth / 2 - 0.08), seamHeight / 2, 0]));
  }
  parts.push(valve(THREE, BAG.valveAt, colour));
  parts.push(...(p.tie ? rolledTop(THREE, film) : sealedTop(THREE, film)));
  return group(THREE, parts);
}

/**
 * Near-pure function (allocates meshes). The round one-way degassing valve, tilted to sit flat on the front panel.
 *
 * Examples:
 *     valve(THREE, 0.855, "#b48e62").children.length  // 3
 */
function valve(THREE, v, bagColour) {
  const STEP = 0.01;
  const slope = (bagFrontZ(0, v + STEP) - bagFrontZ(0, v - STEP)) / (2 * STEP * BAG.height);
  const plastic = matte(THREE, paperStyle(bagColour) === "foil" ? "#3a3532" : "#f3efe7", 0.35);
  const r = BAG.valveRadius;
  const face = group(THREE, [
    part(THREE, new THREE.CylinderGeometry(r, r, 0.1, 40), plastic),
    part(THREE, new THREE.CylinderGeometry(r * 0.55, r * 0.62, 0.22, 32), plastic, [0, 0.1, 0]),
    part(THREE, new THREE.TorusGeometry(r * 0.3, 0.05, 8, 24), matte(THREE, PALETTE.charcoal, 0.6), [0, 0.22, 0], [Math.PI / 2, 0, 0]),
  ]);
  face.position.set(0, v * BAG.height, bagFrontZ(0, v) + 0.04);
  face.rotation.x = Math.PI / 2 + Math.atan(slope);
  return face;
}

/**
 * Near-pure function (allocates meshes). Flat heat-sealed top band with crimp lines and a press-to-close zip ridge.
 *
 * Examples:
 *     sealedTop(THREE, film).length  // 3
 */
function sealedTop(THREE, film) {
  const [H, halfW] = [BAG.height, BAG.width / 2];
  const zipPoints = Array.from({length: 13}, (_, i) => {
    const x = (i / 12 * 2 - 1) * halfW * 0.97;
    return [x, BAG.zipAt * H, bagFrontZ(x, BAG.zipAt)];
  });
  const crimpCanvas = makeCanvas(256, 32);
  crimpCanvas.g.fillStyle = "#808080";
  crimpCanvas.g.fillRect(0, 0, 256, 32);
  crimpCanvas.g.fillStyle = "#ffffff";
  for (let x = 0; x < 256; x += 4) crimpCanvas.g.fillRect(x, 0, 2, 32);
  const sealFilm = film.clone();
  sealFilm.bumpMap = canvasTexture(THREE, crimpCanvas.canvas, false, [6, 1]);
  sealFilm.bumpScale = 2;
  return [
    part(THREE, new THREE.BoxGeometry(BAG.width, BAG.seal, BAG.flatDepth * 2), sealFilm, [0, H + BAG.seal / 2, 0]),
    part(THREE, taperedTube(THREE, zipPoints, 0.09, 0.09, 48, 6), film),
    part(THREE, new THREE.BoxGeometry(0.06, 0.5, BAG.flatDepth * 2.1), matte(THREE, PALETTE.charcoal, 0.9), [halfW - 0.6, H + BAG.seal * 0.35, 0]),
  ];
}

/**
 * Near-pure function (allocates meshes). The top rolled down twice towards the front and held by a tin tie whose
 * ends fold back around the side seams.
 *
 * Examples:
 *     rolledTop(THREE, film).length  // 6
 */
function rolledTop(THREE, film) {
  const [H, W] = [BAG.height, BAG.width];
  const r = BAG.roll;
  const tin = metal(THREE, PALETTE.tin, "brushed", {roughness: 0.4});
  const rollZ = BAG.flatDepth + r * 0.6;
  const tieZ = rollZ + r * 0.75;
  const tieLength = W + 2 * BAG.tieOverhang;
  const flap = new THREE.BoxGeometry(W, BAG.rollFlap, 0.12);
  return [
    part(THREE, flap, film, [0, H - BAG.rollFlap / 2 + r * 0.6, BAG.flatDepth + 0.07]),
    part(THREE, new THREE.CylinderGeometry(r, r, W, 32), film, [0, H + r * 0.7, rollZ - 0.2], [0, 0, Math.PI / 2]),
    part(THREE, new THREE.CylinderGeometry(r * 0.8, r * 0.8, W - 0.02, 32), film, [0, H + r * 0.55, rollZ + r * 0.45], [0, 0, Math.PI / 2]),
    part(THREE, new THREE.BoxGeometry(tieLength, BAG.tieWidth, 0.08), tin, [0, H + r * 0.6, tieZ]),
    ...[-1, 1].map(side => part(THREE, new THREE.BoxGeometry(0.08, BAG.tieWidth, BAG.tieFold), tin, [side * (tieLength / 2), H + r * 0.6, tieZ - BAG.tieFold / 2])),
  ];
}

// ───────────────────────────── mug / tasting cup ─────────────────────────────

/** Outer radius along the wall (t = 0 at the foot, 1 at the rim), height and wall of each mug shape (cm). */
const VESSELS = {
  mug: {height: 9.6, wall: 0.38, footHeight: 0.8, radiusAt: t => 4.05 + 0.25 * Math.sin(Math.PI * t * 0.85), handle: true},
  cup: {height: 5.6, wall: 0.32, footHeight: 0.7, radiusAt: t => 2.5 + 1.55 * Math.pow(t, 0.75), handle: false},
};

/**
 * Pure function. Lathe profile of a thrown vessel: recessed foot ring underneath, outer wall, rounded lip, inner
 * wall and floor. Returns the points and the index range of the outer wall (for painting the glaze line).
 *
 * Examples:
 *     vesselProfile(VESSELS.mug).wall  // {start: 6, end: 34}
 */
function vesselProfile(shape) {
  const WALL_STEPS = 28;
  const {height, wall, footHeight, radiusAt} = shape;
  const r0 = radiusAt(0);
  const underside = [[0.001, footHeight * 0.45], [r0 * 0.7, footHeight * 0.45], [r0 * 0.74, 0.04], [r0 * 0.78, 0], [r0 * 0.93, 0], [r0 * 0.98, footHeight * 0.45]];
  const yAt = t => footHeight + t * (height - footHeight);
  const outer = Array.from({length: WALL_STEPS + 1}, (_, i) => [radiusAt(i / WALL_STEPS), yAt(i / WALL_STEPS)]);
  const rTop = radiusAt(1);
  const lip = arc(rTop - wall / 2, height, wall / 2, 0.25, Math.PI - 0.1, 6).slice(1);
  const floorY = footHeight + wall * 1.2;
  const inner = [];
  for (let i = WALL_STEPS; i >= 0; i--) {
    const y = yAt(i / WALL_STEPS);
    if (y > floorY + wall) inner.push([radiusAt(i / WALL_STEPS) - wall, y]);
  }
  const rFloor = radiusAt(0) - wall;
  const floor = [[rFloor - wall * 0.6, floorY + 0.05], [rFloor * 0.5, floorY], [0.001, floorY]];
  return {points: [...underside, ...outer, ...lip, ...inner, ...floor], wall: {start: underside.length, end: underside.length + WALL_STEPS}};
}

/**
 * Near-pure function (advances rng; creates two canvases). Glaze painting for a vessel lathe: colour (glaze, iron
 * speckles, a darker pool along the drippy glaze line, a broken lighter rim, bare clay foot) and a data canvas
 * (R = clearcoat, G = roughness) with the same glaze line.
 *
 * Examples:
 *     glazeCanvases({glaze: "#b4532f", clay: "#a2795a", speckle: 0.6, drip: 0.5}, VESSELS.mug, profile, rng).colour.width  // 1024
 */
function glazeCanvases(look, shape, profile, rng) {
  const [W, H] = [1024, 512];
  const colour = makeCanvas(W, H);
  const data = makeCanvas(W, H);
  const count = profile.points.length - 1;
  const rowOf = index => H * (1 - index / count);           // lathe v = index / count; canvas row 0 is v = 1
  const wallRows = profile.wall.end - profile.wall.start;
  const GLAZE_LINE = 0.1;    // fraction of the outer wall left as bare clay above the foot
  const DRIP_REACH = 0.08;   // extra wall fraction a full drip runs down
  const lineAt = x => {
    const wobble = Math.sin(x / W * TAU * 3 + 1) * 0.5 + Math.sin(x / W * TAU * 7) * 0.3 + Math.max(0, Math.sin(x / W * TAU * 11 + 2)) ** 6 * 2;
    return rowOf(profile.wall.start + wallRows * (GLAZE_LINE - look.drip * DRIP_REACH * wobble * 0.5));
  };
  const glazeOutline = g => {
    g.beginPath();
    g.moveTo(0, 0);
    for (let x = 0; x <= W; x += 4) g.lineTo(x, lineAt(x));
    g.lineTo(W, 0);
    g.closePath();
  };
  const paint = (g, clay, glaze) => {
    g.fillStyle = clay;
    g.fillRect(0, 0, W, H);
    glazeOutline(g);
    g.fillStyle = glaze;
    g.fill();
  };
  paint(colour.g, look.clay, look.glaze);
  paint(data.g, "rgb(0,235,0)", "rgb(255,60,0)");

  const g = colour.g;
  g.save();
  glazeOutline(g);
  g.clip();
  const pool = g.createLinearGradient(0, rowOf(profile.wall.start + wallRows * 0.3), 0, rowOf(profile.wall.start));
  pool.addColorStop(0, rgba(look.glaze, 0));
  pool.addColorStop(1, rgba(shade(look.glaze, -0.35), 0.9));
  g.fillStyle = pool;
  g.fillRect(0, 0, W, H);
  const rimTop = rowOf(profile.wall.end + 4);
  const rim = g.createLinearGradient(0, rowOf(profile.wall.end - 3), 0, rimTop);
  rim.addColorStop(0, rgba(look.glaze, 0));
  rim.addColorStop(1, rgba(mix(look.glaze, look.clay, 0.55), 0.9));
  g.fillStyle = rim;
  g.fillRect(0, rimTop - 30, W, rowOf(profile.wall.end - 3) - rimTop + 30);
  const SPECKS = 1100;
  const pxPerCmAround = W / (TAU * shape.radiusAt(0.5));
  const pxPerCmUp = H * wallRows / count / (shape.height - shape.footHeight);
  for (let i = 0; i < SPECKS * look.speckle; i++) {
    const size = (0.25 + rng() ** 4 * 0.9) * pxPerCmAround * 0.1;   // 0.25..1.15 mm
    g.fillStyle = rgba(rng() < 0.85 ? "#2a1a10" : "#5b3a22", 0.55 + rng() * 0.4);
    g.beginPath();
    g.ellipse(rng() * W, rng() * H, size, size * pxPerCmUp / pxPerCmAround, 0, 0, TAU);
    g.fill();
  }
  g.restore();
  return {colour: colour.canvas, data: data.canvas};
}

/**
 * Near-pure function (advances rng; creates canvases). One stoneware vessel (mug or tasting cup) with optional
 * pulled handle on the +X side.
 *
 * Examples:
 *     vessel(THREE, "mug", {glaze: "#b4532f", clay: "#a2795a", speckle: 0.6, drip: 0.5}, rng).children.length  // 2
 */
function vessel(THREE, shapeName, look, rng) {
  const shape = VESSELS[shapeName];
  if (!shape) throw new Error(`Unknown mug shape "${shapeName}" (use ${Object.keys(VESSELS).join(", ")})`);
  const profile = vesselProfile(shape);
  const canvases = glazeCanvases(look, shape, profile, rng);
  const surface = canvasTexture(THREE, canvases.data, false);
  const ceramic = new THREE.MeshPhysicalMaterial({
    map: canvasTexture(THREE, canvases.colour), roughnessMap: surface, roughness: 1, clearcoatMap: surface, clearcoat: 1, clearcoatRoughness: 0.08,
  });
  const parts = [part(THREE, lathe(THREE, profile.points, 96), ceramic)];
  if (shape.handle) {
    const glazeOnly = new THREE.MeshPhysicalMaterial({color: look.glaze, roughness: 0.24, clearcoat: 1, clearcoatRoughness: 0.08});
    const r = t => shape.radiusAt(t) - 0.15;
    const handle = [[r(0.82), 7.9, 0], [r(0.82) + 2.1, 8.1, 0], [r(0.5) + 3.0, 6.0, 0], [r(0.3) + 2.5, 3.6, 0], [r(0.22), 2.9, 0]];
    parts.push(part(THREE, taperedTube(THREE, handle, 0.62, 0.5, 64, 16), glazeOnly));
  }
  return group(THREE, parts);
}

/**
 * Near-pure function (advances ctx.rng; creates canvases). A stoneware mug, or (shape "cup") a pair of handleless
 * cupping cups.
 *
 * Examples:
 *     buildMug(THREE, {shape: "cup"}, {colour: "#ebe6dd", rng}).children.length  // 2
 */
function buildMug(THREE, params, ctx) {
  const p = {colour: "#b4532f", shape: "mug", clay: "#a2795a", speckle: 0.5, drip: 0.5, ...params};
  const look = {glaze: bodyColour(ctx, p, "#b4532f"), clay: p.clay, speckle: p.speckle, drip: p.drip};
  if (p.shape !== "cup") return group(THREE, [vessel(THREE, p.shape, look, ctx.rng)], [0, 0, 0], [0, -0.35, 0]);
  const CUP_GAP = 4.3;
  return group(THREE, [
    vessel(THREE, "cup", look, ctx.rng).translateX(-CUP_GAP).translateZ(1.2),
    vessel(THREE, "cup", look, ctx.rng).translateX(CUP_GAP).translateZ(-1.2).rotateY(2),
  ]);
}

// ───────────────────────────── dripper ─────────────────────────────

/** Pour-over cone proportions (cm). */
const CONE = {baseR: 4.8, baseH: 0.6, neckR: 1.75, bottomY: 1.4, topY: 8.6, topR: 5.9, wall: 0.35, holeR: 0.95};

/**
 * Pure function. Inner radius of the cone at height y.
 *
 * Examples:
 *     Math.round(coneInnerR(8.6) * 100) / 100  // 5.55
 */
function coneInnerR(y) {
  const t = (y - CONE.bottomY) / (CONE.topY - CONE.bottomY);
  return CONE.neckR - CONE.wall - 0.15 + t * (CONE.topR - CONE.neckR + 0.15);
}

/**
 * Near-pure function (allocates meshes). A V60-style ceramic cone on a flat base ring, with a loop handle, inner
 * spiral ribs and 1 or 3 drain holes.
 *
 * Examples:
 *     dripperCone(THREE, "#ece4d6", 10, 1).children.length  // 12 (cone, handle, 10 ribs)
 */
function dripperCone(THREE, colour, ribs, holes) {
  const ceramic = new THREE.MeshPhysicalMaterial({color: colour, roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.15});
  const {baseR, baseH, neckR, bottomY, topY, topR, holeR} = CONE;
  const floorY = bottomY + 0.3;
  const throughHole = holes === 1;
  const profile = [
    [throughHole ? holeR : 0.001, 0], [baseR - 0.2, 0], [baseR, 0.15], [baseR, baseH - 0.1], [baseR - 0.2, baseH],
    [neckR + 0.4, baseH + 0.05], [neckR, bottomY - 0.3], [neckR, bottomY],
    ...Array.from({length: 12}, (_, i) => [neckR + (topR - neckR) * (i + 1) / 12, bottomY + (topY - bottomY) * (i + 1) / 12]),
    ...arc(topR + 0.05, topY + 0.25, 0.3, -Math.PI / 2, Math.PI * 0.9, 8),
    [coneInnerR(topY), topY + 0.2],
    ...Array.from({length: 12}, (_, i) => [coneInnerR(topY - (topY - floorY) * (i + 1) / 12), topY - (topY - floorY) * (i + 1) / 12]),
    ...(throughHole ? [[holeR, floorY - 0.05], [holeR, 0.001]] : [[0.001, floorY]]),
  ];
  const parts = [part(THREE, lathe(THREE, profile, 80), ceramic)];

  const handleShape = roundedRect(THREE, 3.6, 3.4, 1.2);
  handleShape.holes.push(roundedRect(THREE, 1.7, 1.9, 0.7, 0.35, 0));
  const handleGeometry = new THREE.ExtrudeGeometry(handleShape, {depth: 0.5, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.12, bevelSegments: 3, curveSegments: 16});
  handleGeometry.translate(0, 0, -0.25);
  parts.push(part(THREE, handleGeometry, ceramic, [topR - 0.6, 6.0, 0], [0, 0, -0.25]));

  const dark = matte(THREE, PALETTE.espresso, 0.9);
  if (!throughHole) {
    for (let k = 0; k < holes; k++) {
      const a = k * TAU / holes;
      parts.push(part(THREE, new THREE.CircleGeometry(0.22, 16), dark, [Math.sin(a) * 0.45, floorY + 0.01, Math.cos(a) * 0.45], [-Math.PI / 2, 0, 0]));
    }
  }
  const [RIB_LOW, RIB_HIGH, TWIST, RIB_R] = [floorY + 0.6, topY - 0.25, 0.7, 0.13];
  for (let k = 0; k < ribs; k++) {
    const start = k * TAU / ribs;
    const points = Array.from({length: 7}, (_, i) => {
      const t = i / 6;
      const y = RIB_LOW + (RIB_HIGH - RIB_LOW) * t;
      const r = coneInnerR(y) - 0.02;
      const a = start + TWIST * t;
      return [Math.sin(a) * r, y, Math.cos(a) * r];
    });
    parts.push(part(THREE, taperedTube(THREE, points, RIB_R * 0.6, RIB_R, 24, 6), ceramic));
  }
  return group(THREE, parts);
}

/**
 * Near-pure function (allocates meshes). A glass server (carafe) with a little coffee inside and a glass handle.
 *
 * Examples:
 *     carafe(THREE).userData.height  // 11.8
 */
function carafe(THREE) {
  const HEIGHT = 11.8;
  const outer = [[0.001, 0], [4.4, 0], [5.2, 0.5], [5.5, 2.2], [5.3, 6.8], [4.4, 9.8], [4.0, 11.0], [4.25, HEIGHT]];
  const inner = [[4.0, HEIGHT - 0.05], [3.8, 11.0], [4.2, 9.8], [5.1, 6.8], [5.3, 2.2], [5.0, 0.7], [4.2, 0.3], [0.001, 0.3]];
  const coffee = [[0.001, 0.32], [4.15, 0.32], [4.95, 0.75], [5.2, 2.0], [5.25, 3.2], [0.001, 3.2]];
  const g = group(THREE, [
    glassPart(THREE, lathe(THREE, [...outer, ...inner], 72), glass(THREE)),
    part(THREE, lathe(THREE, coffee, 64), new THREE.MeshPhysicalMaterial({color: PALETTE.coffee, roughness: 0.08, clearcoat: 1})),
    glassPart(THREE, taperedTube(THREE, [[-4.6, 9.6, 0], [-7.2, 9.0, 0], [-7.6, 6.2, 0], [-6.4, 3.6, 0], [-5.3, 3.1, 0]], 0.45, 0.4, 48, 12), glass(THREE)),
  ]);
  g.userData.height = HEIGHT;
  return g;
}

/**
 * Near-pure function (allocates meshes). Pour-over cone, optionally standing on a glass server.
 *
 * Examples:
 *     buildDripper(THREE, {carafe: true}, {colour: "#b8613f"}).children.length  // 2
 */
function buildDripper(THREE, params, ctx) {
  const p = {colour: "#ece4d6", ribs: 10, holes: 1, carafe: false, ...params};
  const cone = dripperCone(THREE, bodyColour(ctx, p, "#ece4d6"), p.ribs, p.holes);
  if (!p.carafe) return cone;
  const server = carafe(THREE);
  cone.position.y = server.userData.height;
  return group(THREE, [server, cone]);
}

// ───────────────────────────── kettle ─────────────────────────────

/**
 * Near-pure function (creates a canvas). A small thermometer dial face: ticks, a warm brew zone and numbers.
 *
 * Examples:
 *     dialCanvas().width  // 256
 */
function dialCanvas() {
  const SIZE = 256;
  const {canvas, g} = makeCanvas(SIZE, SIZE);
  const c = SIZE / 2;
  g.fillStyle = PALETTE.paper;
  g.fillRect(0, 0, SIZE, SIZE);
  g.strokeStyle = PALETTE.terracotta;
  g.lineWidth = 16;
  g.beginPath();
  g.arc(c, c, 92, -0.4, 0.5);
  g.stroke();
  g.strokeStyle = PALETTE.espresso;
  for (let i = 0; i <= 20; i++) {
    const a = Math.PI * 0.75 + i / 20 * Math.PI * 1.5;
    g.lineWidth = i % 5 ? 2 : 5;
    g.beginPath();
    g.moveTo(c + Math.cos(a) * (i % 5 ? 98 : 88), c + Math.sin(a) * (i % 5 ? 98 : 88));
    g.lineTo(c + Math.cos(a) * 110, c + Math.sin(a) * 110);
    g.stroke();
  }
  g.fillStyle = PALETTE.espresso;
  g.font = "bold 30px sans-serif";
  g.textAlign = "center";
  g.fillText("°C", c, c + 60);
  return canvas;
}

/**
 * Near-pure function (advances ctx.rng; creates canvases). A gooseneck pour-over kettle: wide lathe body, domed lid
 * with a wooden knob, a long S-curved tapered spout on the -X side, a wooden handle on +X, optional lid thermometer
 * and electric power base.
 *
 * Examples:
 *     buildKettle(THREE, {electric: true}, {colour: "#2a2826", rng, product}).type  // "Group"
 */
function buildKettle(THREE, params, ctx) {
  const p = {colour: "#2a2826", handle: "#6b4a33", finish: "matte", electric: true, thermometer: false, ...params};
  const colour = bodyColour(ctx, p, "#2a2826");
  const shell = metal(THREE, colour, finishFor(swatchLabel(ctx), p.finish), {side: THREE.DoubleSide});
  const timber = wood(THREE, p.handle, ctx.rng);
  const NECK_Y = 11.6;
  const body = [[0.001, 0], [5.6, 0], [6.5, 0.25], [7.1, 1.0], [7.35, 2.4], [7.3, 4.5], [7.0, 6.6], [6.4, 8.6], [5.5, 10.2], [4.6, 11.2], [4.35, NECK_Y], [4.5, NECK_Y + 0.15], [4.3, NECK_Y + 0.25]];
  const lid = [[4.25, NECK_Y + 0.2], [4.45, NECK_Y + 0.35], [4.2, NECK_Y + 0.7], ...arc(0, NECK_Y + 0.15, 4.2, 0.13, Math.PI / 2, 10).map(([x, y]) => [x, NECK_Y + 0.6 + (y - NECK_Y - 0.15) * 0.3])];
  const lidTop = NECK_Y + 0.6 + 4.2 * 0.3;
  const knob = [[0.001, lidTop - 0.1], [0.55, lidTop - 0.1], [0.5, lidTop + 0.5], [0.95, lidTop + 0.9], [1.0, lidTop + 1.4], [0.75, lidTop + 1.75], [0.001, lidTop + 1.82]];
  const spout = [[-6.9, 1.9, 0], [-8.4, 2.8, 0], [-9.9, 5.4, 0], [-10.9, 9.2, 0], [-11.9, 12.9, 0], [-13.6, 15.0, 0], [-15.6, 15.6, 0], [-16.6, 15.3, 0]];
  const parts = [
    part(THREE, lathe(THREE, body), shell),
    part(THREE, lathe(THREE, lid), shell),
    part(THREE, lathe(THREE, knob, 32), timber),
    part(THREE, taperedTube(THREE, spout, 0.95, 0.4, 96, 16), shell),
    part(THREE, new THREE.TorusGeometry(0.4, 0.07, 8, 24), shell, spout.at(-1), [0, Math.PI / 2 + 0.25, 0]),
    part(THREE, new THREE.SphereGeometry(1.2, 24, 16), shell, [-7.0, 2.0, 0], [0, 0, 0]),
  ];
  parts.at(-1).scale.set(0.6, 1, 1);
  const bracket = metal(THREE, colour, finishFor(swatchLabel(ctx), p.finish));
  parts.push(
    part(THREE, taperedTube(THREE, [[5.0, 10.1, 0], [6.4, 10.75, 0], [7.8, 11.0, 0]], 0.42, 0.42, 16, 10), bracket),
    part(THREE, taperedTube(THREE, [[7.6, 11.0, 0], [9.3, 10.6, 0], [10.3, 8.4, 0], [10.2, 5.6, 0], [9.2, 3.4, 0]], 0.85, 0.7, 64, 16), timber),
    part(THREE, new THREE.SphereGeometry(0.7, 16, 12), timber, [9.2, 3.4, 0]),
    part(THREE, taperedTube(THREE, [[9.3, 3.6, 0], [8.4, 3.0, 0], [7.2, 3.0, 0]], 0.3, 0.3, 12, 8), bracket),
  );
  if (p.thermometer) {
    const face = new THREE.MeshStandardMaterial({map: canvasTexture(THREE, dialCanvas()), roughness: 0.25});
    const dial = group(THREE, [
      part(THREE, new THREE.CylinderGeometry(1.05, 1.1, 0.45, 32), bracket),
      part(THREE, new THREE.CircleGeometry(0.88, 32), face, [0, 0.231, 0], [-Math.PI / 2, 0, 0]),
      part(THREE, new THREE.BoxGeometry(0.08, 0.04, 0.7), matte(THREE, PALETTE.terracotta, 0.5), [0.12, 0.26, -0.18], [0, 0.6, 0]),
    ], [2.2, lidTop - 0.35, 0.9], [0.32, 0, -0.18]);
    parts.push(dial);
  }
  const kettle = group(THREE, parts);
  if (!p.electric) return kettle;
  const BASE_H = 1.5;
  kettle.position.y = BASE_H;
  const plastic = matte(THREE, PALETTE.rubber, 0.55);
  const base = [[0.001, 0], [7.5, 0], [7.9, 0.25], [8.0, 1.0], [7.75, BASE_H], [0.001, BASE_H]];
  return group(THREE, [
    kettle,
    part(THREE, lathe(THREE, base, 72), plastic),
    part(THREE, new THREE.CylinderGeometry(0.7, 0.75, 0.8, 32), plastic, [0, BASE_H / 2, 8.0], [Math.PI / 2, 0, 0]),
    part(THREE, new THREE.CylinderGeometry(0.16, 0.16, 0.1, 16), matte(THREE, "#ff9a3c", 0.4, {emissive: "#ff7a1a", emissiveIntensity: 2}), [-1.6, BASE_H * 0.55, 7.98], [Math.PI / 2, 0, 0]),
  ]);
}

// ───────────────────────────── grinders ─────────────────────────────

/**
 * Near-pure function (advances rng; allocates meshes). A tall cylindrical hand grinder: catch cup, ribbed wooden grip,
 * domed top cap, adjustment nut, crank arm with a wooden knob.
 *
 * Examples:
 *     handGrinder(THREE, "#4a4c4f", "#7a5235", "brushed", rng).type  // "Group"
 */
function handGrinder(THREE, colour, accent, finish, rng) {
  const shell = metal(THREE, colour, finish);
  const dark = metal(THREE, shade(colour, -0.35), "matte");
  const steel = metal(THREE, PALETTE.steel, "brushed");
  const R = 2.75;
  const cup = [[0.001, 0], [R - 0.3, 0], [R, 0.3], [R, 6.0], [R - 0.1, 6.1], [0.001, 6.1]];
  const upper = [[0.001, 6.15], [R - 0.1, 6.15], [R, 6.25], [R, 12.6], ...arc(R - 0.5, 12.6, 0.5, 0, Math.PI / 2, 6), [1.6, 13.5], [1.2, 13.9], [0.001, 13.95]];
  const arm = new THREE.Shape();
  const [ARM, HUB, TIP] = [7.6, 1.0, 0.62];
  arm.moveTo(0, HUB);
  arm.lineTo(ARM, TIP);
  arm.absarc(ARM, 0, TIP, Math.PI / 2, -Math.PI / 2, true);
  arm.lineTo(0, -HUB);
  arm.absarc(0, 0, HUB, -Math.PI / 2, Math.PI / 2, true);
  const armGeometry = new THREE.ExtrudeGeometry(arm, {depth: 0.35, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.1, bevelSegments: 3, curveSegments: 16});
  armGeometry.rotateX(-Math.PI / 2);
  const knob = [[0.001, 0], [0.55, 0], [0.75, 0.4], [0.95, 1.3], [0.92, 2.1], [0.65, 2.55], [0.001, 2.65]];
  const crank = group(THREE, [
    part(THREE, armGeometry, steel),
    part(THREE, new THREE.CylinderGeometry(0.18, 0.18, 0.5, 12), steel, [ARM, 0.6, 0]),
    part(THREE, lathe(THREE, knob, 32), wood(THREE, accent, rng), [ARM, 0.75, 0]),
    part(THREE, new THREE.CylinderGeometry(0.42, 0.42, 0.35, 6), steel, [0, 0.55, 0]),
  ], [0, 15.1, 0], [0, -0.55, 0]);
  return group(THREE, [
    part(THREE, lathe(THREE, cup), shell),
    part(THREE, new THREE.TorusGeometry(R - 0.04, 0.05, 6, 72), dark, [0, 6.12, 0], [Math.PI / 2, 0, 0]),
    part(THREE, lathe(THREE, upper), shell),
    part(THREE, ribbedCylinder(THREE, R + 0.02, 4.2, 44, 0.12), wood(THREE, accent, rng), [0, 9.6, 0]),  // wooden grip band, as in the 2D art
    part(THREE, new THREE.CylinderGeometry(0.9, 1.0, 0.7, 6), steel, [0, 14.2, 0]),
    part(THREE, new THREE.CylinderGeometry(0.3, 0.3, 1.4, 16), steel, [0, 14.6, 0]),
    crank,
  ]);
}

/**
 * Near-pure function (advances rng; allocates meshes). An electric burr grinder in a C-shaped body: plinth, rear
 * tower, overhanging head with a grind dial, a grounds cup under the chute, a tinted hopper full of beans and a
 * wooden hopper lid.
 *
 * Examples:
 *     burrGrinder(THREE, "#2a2826", "#8a5a3a", "#a9b7b5", rng).type  // "Group"
 */
function burrGrinder(THREE, colour, accent, hopperTint, rng) {
  const shell = matte(THREE, colour, 0.5, {metalness: 0.1});
  const trim = metal(THREE, PALETTE.steel, "brushed");
  const dark = matte(THREE, PALETTE.charcoal, 0.6);
  const [W, D] = [12, 15];
  const HOPPER_Y = 20;
  const parts = [
    part(THREE, roundedBox(THREE, W, D, 2.2, 1.6, 0.4), shell, [0, 0, 0]),
    part(THREE, roundedBox(THREE, W, 8.5, 20 - 0.1, 1.6, 0.5), shell, [0, 0, -(D - 8.5) / 2]),
    part(THREE, roundedBox(THREE, W, D, 6.5, 1.6, 0.6), shell, [0, 13.4, 0]),
    part(THREE, roundedBox(THREE, 6.2, 5.2, 0.3, 1.0, 0.08), dark, [0, 2.2, 3.6]),
    part(THREE, new THREE.CylinderGeometry(0.9, 1.1, 1.0, 24), dark, [0, 12.95, 4.2]),
  ];
  const grounds = [[0.001, 0], [2.3, 0], [2.6, 0.3], [2.75, 5.2], [2.9, 5.4], [2.6, 5.45], [2.45, 5.25], [2.2, 0.55], [0.001, 0.5]];
  const cupMaterial = metal(THREE, PALETTE.steel, "brushed");
  parts.push(group(THREE, [
    part(THREE, lathe(THREE, grounds, 48), cupMaterial),
    part(THREE, lathe(THREE, [[0.001, 2.2], [2.35, 2.2], [2.35, 2.5], [0.001, 2.5]], 48), matte(THREE, PALETTE.coffee, 0.95)),
    part(THREE, taperedTube(THREE, [[2.6, 4.3, 0], [3.8, 4.0, 0], [4.1, 2.8, 0], [2.6, 1.6, 0]], 0.28, 0.28, 24, 8), cupMaterial),
  ], [0, 2.5, 4.2], [0, 0.4, 0]));
  const dialFace = matte(THREE, shade(colour, luminance(colour) > 0.5 ? -0.12 : 0.12), 0.4);
  parts.push(group(THREE, [
    part(THREE, ribbedCylinder(THREE, 2.2, 1.0, 30, 0.08), trim),
    part(THREE, new THREE.CylinderGeometry(1.9, 1.9, 1.05, 48), dialFace),
    part(THREE, new THREE.BoxGeometry(0.22, 0.1, 1.2), matte(THREE, PALETTE.terracotta, 0.5), [0, 0.55, 0.9]),
  ], [0, 16.7, D / 2 + 0.3], [Math.PI / 2, 0, 0]));
  for (let i = 0; i < 9; i++) {
    const a = -Math.PI * 0.75 + i / 8 * Math.PI * 1.5;
    parts.push(part(THREE, new THREE.BoxGeometry(0.1, 0.4, 0.05), dark, [Math.sin(a) * 2.6, 16.7 + Math.cos(a) * 2.6, D / 2 + 0.03], [0, 0, -a]));
  }
  parts.push(part(THREE, new THREE.CylinderGeometry(0.45, 0.45, 0.4, 24), trim, [W / 2, 4.5, -3.5], [0, 0, Math.PI / 2]));

  const hopperProfile = [[3.0, 0], [5.0, 9], [5.15, 9.1], [5.15, 9.3], [4.9, 9.3], [2.8, 0.25], [0.001, 0.25]];
  const hopper = group(THREE, [
    part(THREE, new THREE.CylinderGeometry(3.4, 3.6, 0.8, 48), trim, [0, 0.4, 0]),
    glassPart(THREE, lathe(THREE, hopperProfile, 64), glass(THREE, hopperTint, {thickness: 0.6, roughness: 0.08}), [0, 0.8, 0]),
    part(THREE, new THREE.CylinderGeometry(5.3, 5.3, 0.9, 64), wood(THREE, accent, rng), [0, 10.45, 0]),
    part(THREE, new THREE.SphereGeometry(0.8, 24, 12, 0, TAU, 0, Math.PI / 2), wood(THREE, shade(accent, -0.15), rng), [0, 10.9, 0]),
    beans(THREE, rng, 0.9, 4.6, y => 2.8 + (y - 0.9) * (2.0 / 9) - 0.45),
  ], [0, HOPPER_Y - 0.2, -1.5]);
  parts.push(hopper);
  return group(THREE, parts);
}

/**
 * Near-pure function (advances rng; allocates an instanced mesh). Roasted beans piled in a round container between
 * heights y0 and y1, inside radius `radiusAt(y)`.
 *
 * Examples:
 *     beans(THREE, rng, 1, 4, y => 3).count  // 170
 */
function beans(THREE, rng, y0, y1, radiusAt) {
  const COUNT = 170;
  const geometry = new THREE.SphereGeometry(1, 10, 6);
  geometry.scale(0.55, 0.36, 0.42);
  const material = new THREE.MeshPhysicalMaterial({color: "#ffffff", roughness: 0.45, clearcoat: 0.3});
  const mesh = new THREE.InstancedMesh(geometry, material, COUNT);
  const matrix = new THREE.Matrix4();
  const rotation = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const colour = new THREE.Color();
  for (let i = 0; i < COUNT; i++) {
    const y = y0 + (y1 - y0) * Math.sqrt(rng());
    const r = radiusAt(y) * Math.sqrt(rng());
    const a = rng() * TAU;
    euler.set(rng() * TAU, rng() * TAU, rng() * TAU);
    matrix.compose(new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r), rotation.setFromEuler(euler), new THREE.Vector3(1, 1, 1));
    mesh.setMatrixAt(i, matrix);
    mesh.setColorAt(i, colour.set(mix(PALETTE.caramel, PALETTE.roast, 0.4 + rng() * 0.6)));
  }
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Near-pure function (advances ctx.rng; creates canvases). A hand grinder (style "hand") or an electric burr
 * grinder (style "burr").
 *
 * Examples:
 *     buildGrinder(THREE, {style: "burr"}, {colour: "#e8dfcf", rng, product}).type  // "Group"
 */
function buildGrinder(THREE, params, ctx) {
  const p = {colour: "#4a4c4f", style: "hand", accent: "#7a5235", hopper: "#a9b7b5", ...params};
  const colour = bodyColour(ctx, p, "#4a4c4f");
  if (p.style === "hand") return handGrinder(THREE, colour, p.accent, finishFor(swatchLabel(ctx), "matte"), ctx.rng);
  if (p.style === "burr") return burrGrinder(THREE, colour, p.accent, p.hopper, ctx.rng);
  throw new Error(`Unknown grinder style "${p.style}" (use hand or burr)`);
}

// ───────────────────────────── canister ─────────────────────────────

/**
 * Near-pure function (creates a canvas). The lid's date dial: 31 numbered ticks around a disc.
 *
 * Examples:
 *     dateDialCanvas("#2a2826").width  // 256
 */
function dateDialCanvas(colour) {
  const [SIZE, DAYS] = [256, 31];
  const {canvas, g} = makeCanvas(SIZE, SIZE);
  const c = SIZE / 2;
  const ink = inkOn(colour);
  g.fillStyle = shade(colour, luminance(colour) > 0.5 ? -0.08 : 0.08);
  g.fillRect(0, 0, SIZE, SIZE);
  g.fillStyle = ink;
  g.strokeStyle = ink;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = "bold 15px sans-serif";
  for (let d = 1; d <= DAYS; d++) {
    const a = d / DAYS * TAU - Math.PI / 2;
    g.lineWidth = d % 5 ? 2 : 4;
    g.beginPath();
    g.moveTo(c + Math.cos(a) * 112, c + Math.sin(a) * 112);
    g.lineTo(c + Math.cos(a) * (d % 5 ? 104 : 98), c + Math.sin(a) * (d % 5 ? 104 : 98));
    g.stroke();
    if (d % 5 === 0 || d === 1) g.fillText(String(d), c + Math.cos(a) * 84, c + Math.sin(a) * 84);
  }
  g.font = "bold 22px sans-serif";
  g.fillText("ROASTED", c, c - 34);
  return canvas;
}

/**
 * Near-pure function (creates a canvas). A transparent decal with lines of letter-spaced text in `ink`.
 *
 * Examples:
 *     textDecal(["EMBER HOLLOW", "VAULT"], "#efe6d6", 512, 160).width  // 512
 */
function textDecal(lines, ink, width, height) {
  const {canvas, g} = makeCanvas(width, height);
  g.fillStyle = ink;
  g.textAlign = "center";
  g.textBaseline = "middle";
  lines.forEach(([text, font, spacing], i) => {
    g.font = font;
    g.letterSpacing = spacing;
    g.fillText(text, width / 2, height * (i + 1) / (lines.length + 1));
  });
  return canvas;
}

/**
 * Near-pure function (allocates a mesh). A decal wrapped on a cylinder of `radius`, centred on the front (+Z),
 * `arcAngle` radians wide and `height` tall, centred at height y.
 *
 * Examples:
 *     wrapDecal(THREE, canvas, 5.3, 0.9, 2.4, 7).type  // "Mesh"
 */
function wrapDecal(THREE, canvas, radius, arcAngle, height, y) {
  const material = new THREE.MeshStandardMaterial({map: canvasTexture(THREE, canvas), transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2});
  const geometry = new THREE.CylinderGeometry(radius, radius, height, 32, 1, true, -arcAngle / 2, arcAngle);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.y = y;
  return mesh;
}

/**
 * Near-pure function (advances ctx.rng; creates canvases). An airtight canister with a wood, steel or matching lid,
 * a one-way valve in the lid, a date dial and a small printed mark.
 *
 * Examples:
 *     buildCanister(THREE, {lid: "steel"}, {colour: "#8a9a7b", rng}).type  // "Group"
 */
function buildCanister(THREE, params, ctx) {
  const p = {colour: "#2a2826", lid: "wood", valve: true, ...params};
  const colour = bodyColour(ctx, p, "#2a2826");
  const shell = metal(THREE, colour, "matte");
  const [R, BODY_H, LID_H] = [5.2, 13.4, 2.2];
  const lidMaterial = {
    wood: () => wood(THREE, PALETTE.walnut, ctx.rng, [1, 1]),  // walnut, like the 2D lid
    steel: () => metal(THREE, PALETTE.steel, "brushed"),
    same: () => metal(THREE, shade(colour, 0.04), "matte"),
  }[p.lid];
  if (!lidMaterial) throw new Error(`Unknown canister lid "${p.lid}" (use wood, steel or same)`);
  const body = [[0.001, 0], [R - 0.35, 0], ...arc(R - 0.35, 0.35, 0.35, -Math.PI / 2, 0, 5).slice(1), [R, BODY_H - 0.3], [R - 0.12, BODY_H], [0.001, BODY_H]];
  const lidR = R + 0.12;
  const parts = [
    part(THREE, lathe(THREE, body, 80), shell),
    part(THREE, new THREE.CylinderGeometry(R - 0.1, R - 0.1, 0.35, 64), matte(THREE, PALETTE.charcoal, 0.8), [0, BODY_H + 0.1, 0]),
    part(THREE, new THREE.CylinderGeometry(lidR - 0.12, lidR, LID_H, 80), lidMaterial(), [0, BODY_H + 0.2 + LID_H / 2, 0]),
    wrapDecal(THREE, textDecal([["EMBER HOLLOW", "bold 40px sans-serif", "8px"], ["· VAULT ·", "26px serif", "8px"]], mix(inkOn(colour), colour, 0.25), 512, 200), R + 0.01, 1.3, 2.6, 7.2),
  ];
  const lidTop = BODY_H + 0.2 + LID_H;
  if (p.valve) {
    const silicone = matte(THREE, "#3a3532", 0.45);
    parts.push(
      part(THREE, new THREE.TorusGeometry(0.95, 0.16, 12, 40), metal(THREE, PALETTE.steel, "brushed"), [0, lidTop + 0.02, 0], [Math.PI / 2, 0, 0]),
      part(THREE, new THREE.CylinderGeometry(0.82, 0.88, 0.2, 40), silicone, [0, lidTop + 0.08, 0]),
      ...[0, 1, 2, 3].map(k => part(THREE, new THREE.CylinderGeometry(0.1, 0.1, 0.05, 10), matte(THREE, PALETTE.rubber, 0.9), [Math.sin(k * TAU / 4) * 0.38, lidTop + 0.2, Math.cos(k * TAU / 4) * 0.38])),
    );
  }
  const dialMaterial = new THREE.MeshStandardMaterial({map: canvasTexture(THREE, dateDialCanvas(colour)), roughness: 0.5});
  parts.push(group(THREE, [
    part(THREE, new THREE.CylinderGeometry(1.35, 1.4, 0.3, 48), shell),
    part(THREE, new THREE.CircleGeometry(1.3, 48), dialMaterial, [0, 0.16, 0], [-Math.PI / 2, 0, 0]),
    part(THREE, new THREE.ConeGeometry(0.16, 0.4, 3), matte(THREE, PALETTE.terracotta, 0.5), [0, 0.2, -1.55], [Math.PI / 2, 0, 0]),
  ], [0, lidTop + 0.1, 2.85], [0, 0, 0]));
  return group(THREE, parts);
}

// ───────────────────────────── french press ─────────────────────────────

/** Glass radius and height for the two press sizes (cups). */
const PRESS_SIZES = {3: {R: 3.9, H: 14.5}, 8: {R: 5.0, H: 21}};

/**
 * Near-pure function (advances ctx.rng; creates canvases). A French press: glass beaker of coffee with a crema
 * band, metal base cradle, side struts and band, domed lid, plunger rod with ball knob and raised mesh filter, and a
 * wooden C-handle on +X.
 *
 * Examples:
 *     buildFrenchPress(THREE, {cups: 3}, {colour: "#b8975a", rng, product}).type  // "Group"
 */
function buildFrenchPress(THREE, params, ctx) {
  const p = {colour: "#bdb9b2", handle: "#5c3f2c", cups: 8, ...params};
  const size = PRESS_SIZES[p.cups];
  if (!size) throw new Error(`French press cups must be ${Object.keys(PRESS_SIZES).join(" or ")}, got ${p.cups}`);
  const {R, H} = size;
  const colour = bodyColour(ctx, p, "#bdb9b2");
  const label = swatchLabel(ctx);
  const frame = metal(THREE, colour, finishFor(label, /black|matte/i.test(label) ? "matte" : "brushed"));
  const steel = metal(THREE, PALETTE.steel, "brushed", {roughness: 0.45});
  const BASE_H = 2.6;
  const coffeeTop = H * 0.7;
  const bandY = H * 0.74;
  const BAND_H = 1.3;
  const cradle = [[0.001, 0], [R + 0.25, 0], [R + 0.45, 0.2], [R + 0.45, BASE_H - 0.2], [R + 0.3, BASE_H], [R + 0.06, BASE_H], [R + 0.06, 0.6], [0.001, 0.6]];
  const ring = [[R + 0.06, bandY], [R + 0.38, bandY + 0.08], [R + 0.4, bandY + BAND_H - 0.08], [R + 0.06, bandY + BAND_H]];
  const beaker = [[0.001, 0.6], [R - 0.25, 0.6], [R, 0.85], [R, H], [R - 0.12, H + 0.08], [R - 0.25, H], [R - 0.25, 1.05], [R - 0.45, 0.85], [0.001, 0.85]];
  const coffee = [[0.001, 0.87], [R - 0.45, 0.87], [R - 0.27, 1.07], [R - 0.27, coffeeTop - 0.6], [0.001, coffeeTop - 0.6]];
  const crema = [[0.001, coffeeTop - 0.6], [R - 0.27, coffeeTop - 0.6], [R - 0.27, coffeeTop], [0.001, coffeeTop]];
  const lid = [[0.3, H + 0.05], [R - 0.15, H + 0.05], [R + 0.3, H - 0.3], [R + 0.42, H - 0.1], [R + 0.42, H + 0.35], [R + 0.2, H + 0.6], [R * 0.72, H + 1.25], [1.3, H + 1.6], [0.3, H + 1.65]];
  const strutH = bandY - BASE_H + 0.1;
  const parts = [
    part(THREE, lathe(THREE, cradle), frame),
    part(THREE, lathe(THREE, ring), frame),
    ...[-1, 1].map(side => part(THREE, new THREE.BoxGeometry(0.25, strutH, 1.0), frame, [side * (R + 0.3), BASE_H - 0.05 + strutH / 2, 0])),
    glassPart(THREE, lathe(THREE, beaker), glass(THREE, "#ffffff", {thickness: 0.25})),
    part(THREE, lathe(THREE, coffee), new THREE.MeshPhysicalMaterial({color: PALETTE.coffee, roughness: 0.1, clearcoat: 1})),
    part(THREE, lathe(THREE, crema), matte(THREE, PALETTE.crema, 0.6)),
    part(THREE, lathe(THREE, lid), frame),
    part(THREE, new THREE.CylinderGeometry(0.2, 0.2, H * 0.32 + 4, 16), steel, [0, H * 0.84 + (H * 0.32 + 4) / 2 - 2, 0]),
    part(THREE, new THREE.SphereGeometry(0.95, 32, 20), frame, [0, H + 3.4, 0]),
    part(THREE, new THREE.CylinderGeometry(R - 0.32, R - 0.32, 0.3, 64), steel, [0, H * 0.84, 0]),
    part(THREE, new THREE.TorusGeometry(R - 0.35, 0.1, 8, 64), steel, [0, H * 0.84 - 0.2, 0], [Math.PI / 2, 0, 0]),
  ];
  const top = bandY + BAND_H / 2;
  const handle = [[R + 0.35, top, 0], [R + 2.4, top + 0.5, 0], [R + 3.6, top - 1.2, 0], [R + 3.7, H * 0.38, 0], [R + 2.6, H * 0.2, 0], [R + 0.4, H * 0.17, 0]];
  parts.push(part(THREE, taperedTube(THREE, handle, 0.75, 0.55, 72, 16), wood(THREE, p.handle, ctx.rng)));
  return group(THREE, parts, [0, 0, 0], [0, -0.5, 0]);
}

// ───────────────────────────── scale ─────────────────────────────

/** Lit segments a–g of each seven-segment glyph (a top, then clockwise, g middle). */
const SEVEN_SEGMENTS = {
  0: "abcdef", 1: "bc", 2: "abdeg", 3: "abcdg", 4: "bcfg", 5: "acdfg", 6: "acdefg", 7: "abc", 8: "abcdefg", 9: "abcdfg",
};

/**
 * Near-pure function (draws on the given canvas context). Seven-segment digits, "." and ":" starting at x, top y.
 *
 * Examples:
 *     sevenSegment(g, "18.0", 20, 10, 60, "#f0a24a")  // draws "18.0" in amber; returns the x after it
 */
function sevenSegment(g, text, x, y, height, colour) {
  const [w, t] = [height * 0.52, height * 0.11];
  const h = height / 2;
  const segments = {
    a: [t / 2, 0, w - t, t], d: [t / 2, height - t, w - t, t], g: [t / 2, h - t / 2, w - t, t],
    f: [0, t / 2, t, h - t / 2], b: [w - t, t / 2, t, h - t / 2], e: [0, h, t, h - t / 2], c: [w - t, h, t, h - t / 2],
  };
  g.fillStyle = colour;
  g.shadowColor = colour;
  g.shadowBlur = height * 0.15;
  let cursor = x;
  for (const char of text) {
    if (char === ".") {
      g.fillRect(cursor - w * 0.12, y + height - t, t, t);
      cursor += t * 1.4;
    } else if (char === ":") {
      g.fillRect(cursor, y + height * 0.28, t, t);
      g.fillRect(cursor, y + height * 0.66, t, t);
      cursor += t * 2.6;
    } else {
      for (const s of SEVEN_SEGMENTS[char] ?? "") {
        const [sx, sy, sw, sh] = segments[s];
        g.fillRect(cursor + sx + (1 - (sy + sh / 2) / height) * height * 0.08, y + sy, sw, sh);
      }
      cursor += w + height * 0.16;
    }
  }
  g.shadowBlur = 0;
  return cursor;
}

/**
 * Near-pure function (creates a canvas). The scale's readout: grams on the left, the brew timer on the right, two
 * touch-button icons and unit labels, on transparent background.
 *
 * Examples:
 *     readoutCanvas("#f0a24a").width  // 1024
 */
function readoutCanvas(led) {
  const [W, H] = [1024, 220];
  const {canvas, g} = makeCanvas(W, H);
  const dim = rgba("#d8d2c8", 0.55);
  const end = sevenSegment(g, "18.0", 150, 52, 112, led);
  g.font = "bold 52px sans-serif";
  g.fillStyle = led;
  g.fillText("g", end + 4, 162);
  sevenSegment(g, "0:00", 620, 52, 112, led);
  g.strokeStyle = dim;
  g.fillStyle = dim;
  g.lineWidth = 5;
  g.beginPath();
  g.arc(70, 110, 26, -Math.PI * 0.3, Math.PI * 1.3);
  g.stroke();
  g.fillRect(67, 74, 6, 34);
  g.font = "bold 40px sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText("T", 954, 112);
  g.beginPath();
  g.arc(954, 112, 34, 0, TAU);
  g.stroke();
  return canvas;
}

/**
 * Near-pure function (creates canvases). A low square brew scale: rounded body, rubber weighing pad, a gloss black
 * display strip at the front with glowing LED grams and timer, and two touch icons.
 *
 * Examples:
 *     buildScale(THREE, {display: "#f0a24a"}, {colour: "#d9cfbf"}).type  // "Group"
 */
function buildScale(THREE, params, ctx) {
  const p = {colour: "#33302d", display: "#f0a24a", platform: "#1f1d1b", ...params};
  const colour = bodyColour(ctx, p, "#33302d");
  const [W, D, H] = [15, 15, 2.4];
  const [STRIP, MARGIN] = [3.0, 0.7];
  const padDepth = D - STRIP - 3 * MARGIN;
  const shell = matte(THREE, colour, 0.45, {metalness: 0.05});
  const pad = matte(THREE, p.platform, 0.95);
  const panel = new THREE.MeshPhysicalMaterial({color: "#121110", roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.05});
  const readout = new THREE.MeshBasicMaterial({map: canvasTexture(THREE, readoutCanvas(p.display)), transparent: true, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2});
  const stripZ = D / 2 - MARGIN - STRIP / 2;
  const padZ = -D / 2 + MARGIN + padDepth / 2;
  const rings = [3.2, 4.4].map(r => part(THREE, new THREE.TorusGeometry(r, 0.04, 6, 96), matte(THREE, shade(p.platform, 0.12), 0.9), [0, H + 0.3, padZ], [Math.PI / 2, 0, 0]));
  return group(THREE, [
    part(THREE, roundedBox(THREE, W, D, H, 2.4, 0.5), shell),
    part(THREE, roundedBox(THREE, W - 2 * MARGIN, padDepth, 0.3, 1.6, 0.1), pad, [0, H - 0.02, padZ]),
    ...rings,
    part(THREE, roundedBox(THREE, W - 2 * MARGIN, STRIP, 0.06, 0.6, 0.02), panel, [0, H - 0.02, stripZ]),
    part(THREE, new THREE.PlaneGeometry(W - 2 * MARGIN - 0.6, STRIP * 0.85), readout, [0, H + 0.045, stripZ], [-Math.PI / 2, 0, 0]),
  ]);
}

// ───────────────────────────── gift box ─────────────────────────────

/**
 * Near-pure function (creates a canvas). The paper gift tag: reinforced hole, store name and a bean.
 *
 * Examples:
 *     tagCanvas("#b4532f").height  // 400
 */
function tagCanvas(ribbon) {
  const [W, H] = [256, 400];
  const {canvas, g} = makeCanvas(W, H);
  g.fillStyle = PALETTE.paper;
  g.fillRect(0, 0, W, H);
  g.strokeStyle = rgba(PALETTE.roast, 0.5);
  g.lineWidth = 3;
  g.beginPath();
  g.arc(W / 2, 56, 26, 0, TAU);
  g.stroke();
  g.fillStyle = PALETTE.roast;
  g.textAlign = "center";
  g.font = "italic 44px serif";
  g.fillText("for you", W / 2, 180);
  g.font = "bold 20px sans-serif";
  g.letterSpacing = "4px";
  g.fillText("EMBER HOLLOW", W / 2, 330);
  g.fillStyle = ribbon;
  g.beginPath();
  g.ellipse(W / 2, 252, 22, 32, 0.5, 0, TAU);
  g.fill();
  g.strokeStyle = PALETTE.paper;
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(W / 2 - 12, 228);
  g.quadraticCurveTo(W / 2 + 8, 252, W / 2 + 10, 278);
  g.stroke();
  return canvas;
}

/**
 * Near-pure function (creates a canvas). A round rubber-stamp mark for the lid, on transparent background.
 *
 * Examples:
 *     stampCanvas().width  // 256
 */
function stampCanvas() {
  const SIZE = 256;
  const {canvas, g} = makeCanvas(SIZE, SIZE);
  const c = SIZE / 2;
  const ink = rgba(PALETTE.roast, 0.75);
  g.strokeStyle = ink;
  g.fillStyle = ink;
  g.lineWidth = 5;
  [118, 82].forEach(r => { g.beginPath(); g.arc(c, c, r, 0, TAU); g.stroke(); });
  g.font = "bold 22px sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  const text = "EMBER HOLLOW ROASTERS · SMALL BATCH · ";
  [...text].forEach((ch, i) => {
    g.save();
    g.translate(c, c);
    g.rotate(i / text.length * TAU);
    g.fillText(ch, 0, -100);
    g.restore();
  });
  g.beginPath();   // a flame over a bean
  g.moveTo(c, c - 52);
  g.bezierCurveTo(c + 34, c - 16, c + 30, c + 30, c, c + 40);
  g.bezierCurveTo(c - 30, c + 30, c - 34, c - 16, c, c - 52);
  g.fill();
  return canvas;
}

/**
 * Near-pure function (advances ctx.rng; creates canvases). A rigid kraft gift box with an overlapping lid, a satin
 * ribbon crossing the lid, a tied bow with tails, a stamped mark and (when `tag`) a paper tag on a string.
 *
 * Examples:
 *     buildGiftBox(THREE, {tag: false}, {colour: null, rng}).type  // "Group"
 */
function buildGiftBox(THREE, params, ctx) {
  const p = {colour: "#a98257", ribbon: "#b4532f", tag: true, ...params};
  const colour = bodyColour(ctx, p, "#a98257");
  const KRAFT_TILE = 0.08;   // texture repeats per cm on extruded faces (their uvs are in cm)
  const kraftTexture = canvasTexture(THREE, paperCanvas(colour, paperStyle(colour), ctx.rng), true, [KRAFT_TILE, KRAFT_TILE]);
  const kraft = new THREE.MeshStandardMaterial({map: kraftTexture, bumpMap: kraftTexture, bumpScale: 0.8, roughness: 0.9});
  const satin = new THREE.MeshPhysicalMaterial({color: p.ribbon, roughness: 0.38, sheen: 1, sheenColor: shade(p.ribbon, 0.35), sheenRoughness: 0.35, side: THREE.DoubleSide});
  const [W, D, H] = [24, 18, 9];
  const [LID_W, LID_D, LID_H] = [W + 0.6, D + 0.6, 3.4];
  const lidTop = H + 0.4;
  const [RIBBON, THIN] = [2.0, 0.06];
  const parts = [
    part(THREE, roundedBox(THREE, W, D, H, 0.4, 0.12), kraft),
    part(THREE, roundedBox(THREE, LID_W, LID_D, LID_H, 0.5, 0.14), kraft, [0, lidTop - LID_H, 0]),
    part(THREE, new THREE.BoxGeometry(LID_W + 0.08, THIN, RIBBON), satin, [0, lidTop + THIN / 2, 0]),
    part(THREE, new THREE.BoxGeometry(RIBBON, THIN, LID_D + 0.08), satin, [0, lidTop + THIN / 2 + 0.005, 0]),
    ...[-1, 1].map(s => part(THREE, new THREE.BoxGeometry(RIBBON, LID_H, THIN), satin, [0, lidTop - LID_H / 2, s * (LID_D / 2 + THIN / 2)])),
    ...[-1, 1].map(s => part(THREE, new THREE.BoxGeometry(THIN, LID_H, RIBBON), satin, [s * (LID_W / 2 + THIN / 2), lidTop - LID_H / 2, 0])),
  ];
  const loop = [[0, 0.3, 0], [-1.5, 1.6, 0], [-3.8, 2.7, 0], [-5.4, 2.0, 0], [-5.0, 0.6, 0], [-2.6, 0.35, 0]];
  const tail = [[0, 0.1, 0.4], [-0.9, 0.06, 2.8], [-2.0, 0.04, 5.6]];
  const bow = group(THREE, [
    group(THREE, [part(THREE, band(THREE, loop, [0, 0, 1], RIBBON * 0.95, true, 72), satin)], [0, 0, 0], [0, 0.3, 0.12]),
    group(THREE, [part(THREE, band(THREE, loop, [0, 0, 1], RIBBON * 0.95, true, 72), satin)], [0, 0, 0], [0, Math.PI - 0.3, 0.12]),
    part(THREE, band(THREE, tail, [1, 0, 0.35], RIBBON * 0.9, false, 24), satin),
    part(THREE, band(THREE, tail.map(([x, y, z]) => [-x * 1.4 + z * 0.3, y, z * 0.9]), [1, 0, -0.2], RIBBON * 0.9, false, 24), satin),
    part(THREE, new THREE.SphereGeometry(1, 24, 16), satin, [0, 0.55, 0]),
  ], [0, lidTop + 0.1, 0]);
  const BOW_SCALE = 1.3;   // loops read better a little larger than the ribbon width suggests
  bow.scale.setScalar(BOW_SCALE);
  bow.children.at(-1).scale.set(1.15, 0.8, 1.05);
  parts.push(bow);

  const stamp = new THREE.MeshStandardMaterial({map: canvasTexture(THREE, stampCanvas()), transparent: true, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2});
  parts.push(part(THREE, new THREE.PlaneGeometry(6, 6), stamp, [-7.4, lidTop + 0.01, 4.6], [-Math.PI / 2, 0, 0.2]));
  if (p.tag) {
    const [TAG_W, TAG_H, CLIP] = [3.4, 5.3, 0.9];
    const shape = new THREE.Shape();
    shape.moveTo(-TAG_W / 2, -TAG_H / 2);
    shape.lineTo(TAG_W / 2, -TAG_H / 2);
    shape.lineTo(TAG_W / 2, TAG_H / 2 - CLIP);
    shape.lineTo(TAG_W / 2 - CLIP, TAG_H / 2);
    shape.lineTo(-TAG_W / 2 + CLIP, TAG_H / 2);
    shape.lineTo(-TAG_W / 2, TAG_H / 2 - CLIP);
    shape.closePath();
    const hole = new THREE.Path();
    hole.absarc(0, TAG_H / 2 - 0.75, 0.22, 0, TAU, true);
    shape.holes.push(hole);
    const texture = canvasTexture(THREE, tagCanvas(p.ribbon), true, [1 / TAG_W, 1 / TAG_H]);
    texture.offset.set(0.5, 0.5);
    const tag = part(THREE, new THREE.ShapeGeometry(shape, 16), new THREE.MeshStandardMaterial({map: texture, roughness: 0.85, side: THREE.DoubleSide}),
      [6.2, lidTop + 0.14, 4.4], [-Math.PI / 2, 0, -0.5]);
    const holeAt = new THREE.Vector3(0, TAG_H / 2 - 0.75, 0).applyEuler(tag.rotation).add(tag.position);
    const string = [[0.4, lidTop + 0.5, 0.6], [2.6, lidTop + 0.35, 2.0], [holeAt.x - 0.6, lidTop + 0.2, holeAt.z - 0.4], holeAt.toArray()];
    parts.push(tag, part(THREE, taperedTube(THREE, string, 0.05, 0.05, 32, 6), matte(THREE, PALETTE.linen, 0.9)));
  }
  return group(THREE, parts);
}

// ───────────────────────────── registry ─────────────────────────────

export const kinds = {
  "coffee-bag": {label: "Coffee bag", build: buildCoffeeBag},
  mug: {label: "Mug / cup", build: buildMug},
  dripper: {label: "Pour-over dripper", build: buildDripper},
  kettle: {label: "Gooseneck kettle", build: buildKettle},
  grinder: {label: "Grinder", build: buildGrinder},
  canister: {label: "Canister", build: buildCanister},
  "french-press": {label: "French press", build: buildFrenchPress},
  scale: {label: "Brew scale", build: buildScale},
  "gift-box": {label: "Gift box", build: buildGiftBox},
};
